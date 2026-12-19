#!/usr/bin/env bash
# ==============================================================================
# init-server.sh：腾讯云香港轻量应用服务器（Ubuntu 24.04 LTS · 2C2G）一键初始化
#
# 用法：
#   1) 无域名（先用 IP 80 端口 HTTP 测试）：
#      sudo bash init-server.sh
#   2) 有域名或使用 sslip.io 临时免费 HTTPS（如 43.161.236.163.sslip.io）：
#      sudo bash init-server.sh 43.161.236.163.sslip.io
#
# 说明：
#   - 幂等设计，可重复安全执行
#   - 仅开放 22/80/443，严禁暴露 9527 / 6379 / 9528
#   - 不会擅自关闭 SSH 密码登录，请在你亲自验证密钥登录成功后按末尾提示加固
# ==============================================================================
set -euo pipefail

DOMAIN="${1:-}"
DEPLOY_USER="${DEPLOY_USER:-ubuntu}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${EUID}" -ne 0 ]]; then
  echo "错误：请使用 sudo 运行本脚本（sudo bash init-server.sh [域名]）"
  exit 1
fi

echo "============================================================"
echo " 初始化 MahjongHero 生产服务器（Ubuntu 24.04 LTS）"
echo "   部署用户: ${DEPLOY_USER}"
echo "   域名模式: ${DOMAIN:-IP HTTP (:80) 无域名模式}"
echo "============================================================"

# 1. 时区与基础依赖
echo "[1/8] 设置时区 (Asia/Shanghai) 并安装基础工具..."
timedatectl set-timezone Asia/Shanghai || true
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg lsb-release git ufw fail2ban logrotate \
  sqlite3 zstd jq rsync unzip htop cron \
  redis-server \
  build-essential cmake pkg-config \
  libprotobuf-dev protobuf-compiler libhiredis-dev

# 2. 创建 2GB Swap（2核2G 防止构建/峰值 OOM；若系统已启用 Swap 如 /swap.img 则复用）
echo "[2/8] 检查/配置 Swap..."
if [[ -n "$(swapon --show --noheadings)" ]]; then
  echo "   检测到系统已启用 Swap，直接复用："
  swapon --show
elif [[ ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
else
  swapon /swapfile || true
fi
sysctl -w vm.swappiness=10 >/dev/null
echo 'vm.swappiness=10' > /etc/sysctl.d/99-mahjong-swappiness.conf

# 3. 安装 Node.js 20 LTS（NodeSource）
echo "[3/8] 安装 Node.js 20 LTS..."
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
    | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_20.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  apt-get update -y
  apt-get install -y nodejs
fi
echo "   Node version: $(node -v)"

# 4. 安装 Caddy 2（官方源）
echo "[4/8] 安装 Caddy 2..."
if ! command -v caddy >/dev/null 2>&1; then
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
  curl -sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi
echo "   Caddy version: $(caddy version)"

# 5. 配置 Redis（仅本机监听 + 256MB 上限 + noeviction 防误删账号 + AOF+RDB）
echo "[5/8] 加固并持久化 Redis..."
REDIS_CONF="/etc/redis/redis.conf"
if [[ -f "${REDIS_CONF}" ]]; then
  sed -i 's/^bind .*/bind 127.0.0.1 -::1/' "${REDIS_CONF}"
  sed -i 's/^protected-mode .*/protected-mode yes/' "${REDIS_CONF}"
  sed -i 's/^appendonly .*/appendonly yes/' "${REDIS_CONF}"
  cat > /etc/redis/mahjong-tuning.conf <<'EOF'
# MahjongHero Redis 保护策略
maxmemory 256mb
maxmemory-policy noeviction
appendonly yes
appendfsync everysec
save 900 1
save 300 10
save 60 10000
EOF
  grep -q '^include /etc/redis/mahjong-tuning.conf' "${REDIS_CONF}" \
    || echo 'include /etc/redis/mahjong-tuning.conf' >> "${REDIS_CONF}"
fi
systemctl enable --now redis-server
systemctl restart redis-server
redis-cli ping

# 6. 创建目录结构 & 安装配置模板
echo "[6/8] 创建 /srv/mahjong 目录与服务配置..."
mkdir -p /srv/mahjong/{bin,web-dist,gateway,data,replays,spool,logs,backups,scripts}
chown -R "${DEPLOY_USER}:${DEPLOY_USER}" /srv/mahjong

# 占位首页（未上传前端 dist 前访问也能确认 Caddy 正常）
if [[ ! -f /srv/mahjong/web-dist/index.html ]]; then
  cat > /srv/mahjong/web-dist/index.html <<'EOF'
<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>MahjongHero Server Ready</title></head>
<body style="font-family:system-ui;max-width:640px;margin:80px auto;padding:0 20px">
  <h1>MahjongHero 服务器初始化完成</h1>
  <p>Caddy、Redis、Node.js 与防火墙已就绪，等待部署游戏服务端与前端静态资源。</p>
</body>
</html>
EOF
  chown "${DEPLOY_USER}:${DEPLOY_USER}" /srv/mahjong/web-dist/index.html
fi

# 安装环境变量模板（不覆盖已存在的正式配置）
if [[ -f "${SCRIPT_DIR}/gateway.env.example" && ! -f /srv/mahjong/gateway.env ]]; then
  cp "${SCRIPT_DIR}/gateway.env.example" /srv/mahjong/gateway.env
  if [[ -n "${DOMAIN}" ]]; then
    sed -i "s|^ALLOWED_ORIGINS=.*|ALLOWED_ORIGINS=https://${DOMAIN}|" /srv/mahjong/gateway.env
  fi
  chown "${DEPLOY_USER}:${DEPLOY_USER}" /srv/mahjong/gateway.env
  chmod 600 /srv/mahjong/gateway.env
fi

# 安装 backup.sh 与定时任务
if [[ -f "${SCRIPT_DIR}/backup.sh" ]]; then
  cp "${SCRIPT_DIR}/backup.sh" /srv/mahjong/scripts/backup.sh
  chmod +x /srv/mahjong/scripts/backup.sh
  chown "${DEPLOY_USER}:${DEPLOY_USER}" /srv/mahjong/scripts/backup.sh
  cat > /etc/cron.d/mahjong-backup <<EOF
0 4 * * * ${DEPLOY_USER} /srv/mahjong/scripts/backup.sh >> /srv/mahjong/logs/backup.log 2>&1
EOF
  chmod 644 /etc/cron.d/mahjong-backup
fi

# 安装 logrotate
if [[ -f "${SCRIPT_DIR}/logrotate-mahjong" ]]; then
  cp "${SCRIPT_DIR}/logrotate-mahjong" /etc/logrotate.d/mahjong
  chmod 644 /etc/logrotate.d/mahjong
fi

# 安装 systemd unit（暂不立即 start，待二进制与 gateway 代码上传后启动）
if [[ -f "${SCRIPT_DIR}/systemd/mahjong-hero-server.service" ]]; then
  cp "${SCRIPT_DIR}/systemd/mahjong-hero-server.service" /etc/systemd/system/
  sed -i "s|^User=.*|User=${DEPLOY_USER}|; s|^Group=.*|Group=${DEPLOY_USER}|" /etc/systemd/system/mahjong-hero-server.service
fi
if [[ -f "${SCRIPT_DIR}/systemd/mahjong-ws-gateway.service" ]]; then
  cp "${SCRIPT_DIR}/systemd/mahjong-ws-gateway.service" /etc/systemd/system/
  sed -i "s|^User=.*|User=${DEPLOY_USER}|; s|^Group=.*|Group=${DEPLOY_USER}|" /etc/systemd/system/mahjong-ws-gateway.service
fi
systemctl daemon-reload

# 安装 Caddyfile（日志写入 /var/log/caddy 保持权限隔离；用 caddy 用户 validate 防止生成 root 属主日志文件）
mkdir -p /var/log/caddy
chown -R caddy:caddy /var/log/caddy
if [[ -n "${DOMAIN}" && -f "${SCRIPT_DIR}/Caddyfile.tls.template" ]]; then
  sed "s|__DOMAIN__|${DOMAIN}|g" "${SCRIPT_DIR}/Caddyfile.tls.template" > /etc/caddy/Caddyfile
elif [[ -f "${SCRIPT_DIR}/Caddyfile.http" ]]; then
  cp "${SCRIPT_DIR}/Caddyfile.http" /etc/caddy/Caddyfile
fi
sudo -u caddy caddy validate --config /etc/caddy/Caddyfile
chown -R caddy:caddy /var/log/caddy
systemctl enable --now caddy
systemctl reload caddy

# 7. 配置 UFW 防火墙与 fail2ban
echo "[7/8] 配置 UFW 防火墙（仅放行 22/80/443）与 fail2ban..."
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP'
ufw allow 443/tcp comment 'HTTPS/WSS'
ufw allow 443/udp comment 'HTTP3'
ufw --force enable
systemctl enable --now fail2ban

# 8. 自检摘要
echo "[8/8] 初始化完成！状态自检："
echo "------------------------------------------------------------"
free -h
echo "------------------------------------------------------------"
swapon --show
echo "------------------------------------------------------------"
ufw status numbered
echo "------------------------------------------------------------"
echo "重要安全提醒："
echo "  1) 请确保腾讯云控制台【防火墙】已放通 TCP 443（若使用 HTTPS/WSS）。"
echo "  2) 请先在腾讯云控制台绑定你的本机 SSH 公钥，并用 ssh 亲自验证登录成功。"
echo "  3) 验证密钥登录成功后，再关闭密码登录（可选加固）："
echo "       sudo sed -i 's/^#\\?PasswordAuthentication .*/PasswordAuthentication no/' /etc/ssh/sshd_config"
echo "       sudo systemctl restart ssh"
echo "  4) 后续上传程序与前端产物到 /srv/mahjong/ 后，执行："
echo "       sudo systemctl enable --now mahjong-hero-server mahjong-ws-gateway"
echo "============================================================"

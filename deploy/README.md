# MahjongHero 云服务器初始化与部署指南

目标环境：Linux `Ubuntu Server 24.04 LTS`（推荐 `2C2G / 40GB SSD` 及以上）· 示例公网 IP：`<server-ip>` · 示例域名：`<your-domain>`

---

## 一、关于域名（能不能用 GitHub 域名？）

- **不能**把 `*.github.io` 直接指向你的云服务器 IP（那是 GitHub Pages 的托管域名，你无法给它添加 `A` 记录指向自己的后端/WebSocket）。
- 如果面向大陆用户直连，建议优先让自有域名同源反代前后端，减少跨域延迟与抖动。
- **推荐 2 个阶段选择**：
  1. **零成本联调**：先用 `http://<server-ip>`（`:80`）验证全栈连通；需要 `https://` / `wss://` 时可使用免费通配域名（如 `<server-ip>.sslip.io`，Caddy 可自动签发 Let's Encrypt 证书）。
  2. **正式对外**：购买自有域名（如在 Cloudflare Registrar 或 DNSPod），加一条 `A` 记录指向 `<server-ip>`。

---

## 二、文件清单

| 文件 | 作用 |
|---|---|
| `init-server.sh` | Ubuntu 24.04 一键幂等初始化脚本（装依赖、2GB Swap、Node 20、Caddy 2、Redis 持久化+限存、UFW 防火墙、fail2ban、logrotate、cron 备份） |
| `Caddyfile.http` | 无域名 HTTP (`:80`) 测试版配置（`ws://` + `/healthz` + 静态缓存） |
| `Caddyfile.tls.template` | 域名 / `sslip.io` HTTPS+WSS 自动证书模板 |
| `systemd/mahjong-hero-server.service` | C++17 游戏服守护配置（严格监听 `127.0.0.1:9527`） |
| `systemd/mahjong-ws-gateway.service` | Node WS↔TCP 网关守护配置（严格监听 `127.0.0.1:9528`） |
| `gateway.env.example` | 网关生产环境变量模板 |
| `logrotate-mahjong` | 日志每日轮转压缩（留 14 天、`maxsize 200M`、`copytruncate` 防爆盘） |
| `backup.sh` | `auth.db` / `game.db`（WAL `.backup`）+ `redis-dump.rdb` 每日热备份（`zstd` 压缩留 14 天，已预留 COS 上传位） |

---

## 三、初始化操作步骤（约 5 分钟）

### Step 1：在本机生成 SSH 密钥并绑定到服务器
```bash
ssh-keygen -t ed25519 -C "mahjong-server"
cat ~/.ssh/id_ed25519.pub
```
复制输出的那一行公钥，导入云厂商控制台并绑定到目标实例。

同时在防火墙放通 **`TCP 80`** 与 **`TCP 443`**（用于 HTTPS/WSS）。

### Step 2：上传 `deploy/` 目录到服务器并执行初始化
```bash
scp -r ./deploy <user>@<server-ip>:/tmp/mahjong-deploy
ssh <user>@<server-ip>
```

在服务器内执行（二选一）：
```bash
# 选项 A：先用纯 IP HTTP (:80) 初始化测试
sudo bash /tmp/mahjong-deploy/init-server.sh

# 选项 B：使用自有域名或通配域名开启自动 HTTPS/WSS（需先放通 TCP 443）
sudo bash /tmp/mahjong-deploy/init-server.sh <your-domain>
```

### Step 3：验证初始化
- 浏览器访问 `http://<server-ip>`（或 `https://<your-domain>`），看到 **“MahjongHero 服务器初始化完成”** 页面即表示 Caddy + 防火墙 + 证书全部就绪。
- 顺便在腾讯云控制台 → **`快照`** 拍一张干净的初始基线快照（实例自带 2 个免费快照额度）。

### Step 4：后续上线程序与前端（M3 准备就绪后）
1. 上传编译好的 C++ 二进制到 `/srv/mahjong/bin/mahjong_hero_server`（`chmod +x`）；
2. 上传 `MahjongHero-Web` 打包后的 `packages/shared` + `packages/ws-gateway`（含 `dist/` 与生产依赖）到 `/srv/mahjong/gateway/`；
3. 上传前端构建产物 `packages/web-client/dist/*` 到 `/srv/mahjong/web-dist/`；
4. 检查 `/srv/mahjong/gateway.env` 中的 `ALLOWED_ORIGINS`，执行：
   ```bash
   sudo systemctl enable --now mahjong-hero-server mahjong-ws-gateway
   sudo systemctl status mahjong-hero-server mahjong-ws-gateway
   ```

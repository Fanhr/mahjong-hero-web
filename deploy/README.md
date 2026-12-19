# MahjongHero 香港轻量服务器初始化与部署指南

目标服务器：腾讯云轻量应用服务器 · **中国香港（香港二区）**  
实例：`cameraholic` (`lhins-g4a25mo5`) · 公网 IP：`43.161.236.163` · `Ubuntu Server 24.04 LTS` · `2C2G / 40GB SSD / 200M 不限流量`

---

## 一、关于域名（能不能用 GitHub 域名？）

- **不能**把 `*.github.io` 直接指向你的腾讯云 IP（那是 GitHub Pages 的托管域名，你无法给它添加 `A` 记录指向自己的后端/WebSocket）。
- 也不建议把前端放在 GitHub Pages、后端放香港轻量：GitHub Pages 在中国大陆经常慢或间歇性不可达，会影响体验。
- **推荐 3 个阶段选择**：
  1. **现在零成本联调（推荐先用）**：先用 `http://43.161.236.163`（`:80`）验证服务器与全栈连通；需要 `https://` / `wss://` 时可直接用免费公共通配域名 **`43.161.236.163.sslip.io`**（自动解析到你的 IP，Caddy 可自动签发 Let's Encrypt 证书）。
  2. **正式对外低成本（强烈推荐）**：花 ¥15–70/年买一个自己的域名（`.xyz` / `.top` / `.com`，如在 Cloudflare Registrar 或腾讯云 DNSPod），加一条 `A` 记录指向 `43.161.236.163`（**先保持 DNS-only，不开启 CDN 代理**以保证大陆直连低延迟）。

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

### Step 1：在本机生成 SSH 密钥（你当前 Mac 上还没有 `.pub` 公钥）
```bash
ssh-keygen -t ed25519 -C "mahjong-hk"
cat ~/.ssh/id_ed25519.pub
```
复制输出的那一行公钥，去腾讯云轻量控制台 → **`SSH密钥`** → 创建/导入公钥 → **绑定到实例 `cameraholic`**。

同时在控制台 → **`防火墙`** → 添加规则放通 **`TCP 443`**（用于 HTTPS/WSS）。

### Step 2：上传 `deploy/` 目录到服务器并执行初始化
```bash
scp -r /Users/fanhongrui/Projects/MahjongHero-Web/deploy ubuntu@43.161.236.163:/tmp/mahjong-deploy
ssh ubuntu@43.161.236.163
```

在服务器内执行（二选一）：
```bash
# 选项 A：先用纯 IP HTTP (:80) 初始化测试
sudo bash /tmp/mahjong-deploy/init-server.sh

# 选项 B：直接用免费 sslip.io 开启自动 HTTPS/WSS（需先在控制台放通 TCP 443）
sudo bash /tmp/mahjong-deploy/init-server.sh 43.161.236.163.sslip.io
```

### Step 3：验证初始化
- 浏览器访问 `http://43.161.236.163`（或 `https://43.161.236.163.sslip.io`），看到 **“MahjongHero 服务器初始化完成”** 页面即表示 Caddy + 防火墙 + 证书全部就绪。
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

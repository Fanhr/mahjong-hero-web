# 版本管理与双环境发布规范（MahjongHero-Web）

## 一、双环境隔离架构（开发中 vs 线上正式）

| 环境 | 分支 / 触发条件 | 前端地址 | 后端与数据库 | 调试工具 |
|---|---|---|---|---|
| **开发中（Development）** | `develop` / `feat/*` / `fix/*` | 本地 Vite (`http://127.0.0.1:5173` / `4173`) | 本机 `dev:server` (`9527`) + `dev:gateway` (`9528`) + 本地 `./data/auth.db` | **开启**（`VITE_ENABLE_DEV_TOOLS=1`） |
| **线上正式（Production）** | `main`（合入即自动部署）+ `vX.Y.Z` Tag | GitHub Pages (`https://<user>.github.io/<repo>/`) | 香港轻量 `43.161.236.163`（`wss://43.161.236.163.sslip.io/ws` 或自有域名）+ `/srv/mahjong/data/auth.db` | **关闭**（`VITE_ENABLE_DEV_TOOLS=0`） |

> **关键约束**：
> - `develop` 与 `feat/*` 的推送不会影响线上站点；线上前端通过 `npm run deploy:pages` 发布到 `gh-pages` 分支（如后续为 `gh` CLI 补充 `workflow` 权限，可将 [deploy-pages.yml.template](deploy/deploy-pages.yml.template) 移至 `.github/workflows/deploy-pages.yml` 启用 Actions 自动发布）。
> - GitHub Pages（`*.github.io`）**不能**托管后端 Node/C++ 服务，只负责托管生产前端静态包；正式后端通过 `deploy/gateway.env` 配置 `COOKIE_SAMESITE=none` 和 `ALLOWED_ORIGINS=https://<user>.github.io,https://43.161.236.163.sslip.io` 接通跨域 WSS 与登录态。
> - 若未来购买自有域名（推荐），只需修改 GitHub Repository Variable `PROD_WS_URL` 并更新服务器 Caddyfile 即可无缝切到同源部署。

## 二、分支策略与语义化版本（SemVer）

| 分支 / 标签 | 用途 | 规则 |
|---|---|---|
| `main` | **线上正式主干** | 仅接受已通过完整门禁的 PR/合并；推送自动构建并发布 GitHub Pages |
| `develop` | **日常开发集成分支** | 日常功能与 UI 优化在此联调，验证稳定后再合入 `main` |
| `feat/<milestone>-<topic>` | **新功能分支** | 从 `develop` 切出，联调通过后合回 `develop` |
| `fix/<issue>` | **线上紧急热修分支** | 从对应线上 Tag 或 `main` 切出，验证后合入 `main` 并打补丁 Tag（如 `v0.3.1`），同时合回 `develop` |
| `vX.Y.Z`（Git Tag） | **不可变发布快照** | 线上后端发布目录与 GitHub Release 一一对应 |

### 常用命令
```bash
# 1. 开发验证门禁（合并前必跑）
npm run typecheck && npm run test && npm run build

# 2. 生产前端构建检查（同源部署 / GitHub Pages 子路径）
npm run build:prod
VITE_BASE_PATH=/MahjongHero-Web/ VITE_WS_URL=wss://43.161.236.163.sslip.io/ws npm run build:pages

# 3. 线上后端与静态包发版（需已配置 SSH 密钥）
chmod +x deploy/deploy-release.sh
bash deploy/deploy-release.sh v0.3.1 ubuntu@43.161.236.163
```

## 三、数据隔离与回滚
1. **敏感信息与运行时数据永不入库**：`*.env`（不含 `.example`）、`data/`、`*.db*`、`replays/`、`spool/`、`backups/` 均已加入 `.gitignore`。
2. **绝不拿线上数据库直接调试**：本地开发始终使用独立 `./data/auth.db`。
3. **线上秒级回滚**：每次发版保留 `/srv/mahjong/releases/<tag>/`；回滚时切回 `/srv/mahjong/current` 与 `/srv/mahjong/web-dist` 软链并 `sudo systemctl restart mahjong-ws-gateway`。
4. **原仓库红线**：`MahjongHero` 与 `KPL` 仓库保持只读，未经明确确认不向其提交改动。

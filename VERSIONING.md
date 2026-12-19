# 版本管理与多线开发规范（MahjongHero-Web）

## 一、分支策略（稳定主干 + 特性分支 + SemVer 标签）

| 分支 / 标签 | 用途 | 规则 |
|---|---|---|
| `main` | **稳定可发布主干** | 永远保持可构建、测试全绿、随时可上线的状态；不直接堆砌未验证的大改动 |
| `feat/<milestone>-<topic>` | **新功能开发分支**（如 `feat/m3-account-system`） | 从 `main` 切出；本地调试/联调/通过全部测试后再合并回 `main` |
| `fix/<issue>` | **线上缺陷修复分支** | 从对应线上版本标签或 `main` 切出，修完验证后合入并打补丁版本 tag（如 `v0.3.1`） |
| `vX.Y.Z`（Git Tag） | **不可变发布快照** | 线上服务器部署始终对应某个明确 Tag（例如 `v0.2.0`、`v0.3.0`） |

### 语义化版本号（SemVer）
- **`v0.2.0`**：M2 基线（2.5D 牌桌精修 + 部署初始化脚手架，未含正式账号系统）
- **`v0.3.0`**：M3 账号系统一期（SQLite `auth.db` + 游客秒开/账密绑定 + WS Ticket 网关防顶号）
- **`v0.3.x`**：线上小缺陷热修或 UI 微调

## 二、避免冲突与并行开发习惯
1. **一个功能一个分支**：同步推进不同模块时（如账号系统 vs 特效打磨），用独立分支或 `git worktree` 物理隔离，避免工作区互相踩踏。
2. **线上与本地解耦**：
   - 线上服务器只跑已打 Tag 的稳定版本；
   - 本地随时切分支修改、用本机 `dev:server` + `dev:gateway` + `dev:client` 做隔离测试，**绝不拿线上生产数据库直接调试**。
3. **合并前必过门禁**：
   ```bash
   npm run typecheck && npm test && npm run build
   # 若已编译本地 C++ 服务端：
   npm run verify:e2e
   ```
4. **敏感信息与运行时数据永不入库**：`*.env`、`data/`、`*.db*`、`replays/`、`spool/`、`backups/` 均已写入 `.gitignore`。
5. **原仓库红线**：`MahjongHero` 与 `KPL` 仓库保持只读，未经明确确认不向其提交改动。

## 三、线上回滚思路
每次发布保留 `/srv/mahjong/releases/<tag>/`，通过软链 `/srv/mahjong/current` 切换版本；若新版本出现问题，只需将软链切回上一个 `<tag>` 并 `systemctl restart` 即可秒级回滚。

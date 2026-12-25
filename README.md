# 《开战！麻神力攻学院》Web 客户端与网关

面向 PC / 移动端浏览器的 2.5D/3D 麻将对战 Web 客户端与 WebSocket↔TCP 网关 Monorepo。

## 工程结构

| 目录 | 说明 |
|---|---|
| `packages/shared` | 共享 Proto3（TS / BigInt）协议定义、帧编解码与公共类型 |
| `packages/ws-gateway` | Node.js WS↔TCP 二进制透传网关、账号认证、个人战绩与好友/友人赛服务 |
| `packages/web-client` | React + Zustand + Tailwind + Three.js/PixiJS Web 前端 |
| `deploy/` | 生产部署脚本、Caddy/systemd 配置模板与 GitHub Pages 发布脚本 |
| `scripts/` | 协议生成、配置同步、离线资产转码、本地服务端编译与端到端校验脚本 |

## 环境要求

- Node.js `>= 18.15.0`（推荐 20 LTS）
- npm workspaces（根目录统一 `npm install`）
- （可选）本地直连真实 C++ 权威服务端时，需自备 `MahjongHero` 源码、`protoc`、`libprotobuf` 与 `clang++`；仅开发前端时可直接使用内置 Mock 模式。

## 快速开始

```bash
git clone https://github.com/Fanhr/mahjong-hero-web.git
cd mahjong-hero-web
npm install
```

### 方式 A：纯前端 + Mock 网关（无需 C++ 服务端）

```bash
# 终端 1：启动 Mock 网关
npm run dev:gateway:mock

# 终端 2：启动 Web 前端（默认 http://127.0.0.1:5173）
npm run dev:client
```

### 方式 B：直连真实 C++ 权威服务端

将权威服务端仓库放在同级目录 `../MahjongHero`（或通过 `MAHJONG_SERVER_DIR` 指定路径）：

```bash
# 编译 C++ 服务端到 .tools/server-build/（out-of-source，不修改服务端仓库）
MAHJONG_SERVER_DIR=../MahjongHero npm run build:server

# 终端 1：启动 C++ 权威服务端（默认监听 127.0.0.1:9527）
npm run dev:server

# 终端 2：启动 WS↔TCP 网关（监听 ws://127.0.0.1:9528/ws）
npm run dev:gateway

# 终端 3：启动 Web 前端（默认 http://127.0.0.1:5173）
npm run dev:client
```

## 常用脚本

```bash
npm run typecheck       # 全包 TypeScript 严格类型检查
npm test                # 运行单元与网关集成测试
npm run build           # 构建 shared + ws-gateway + web-client
npm run build:prod      # 生产模式构建（关闭调试面板）
npm run verify:e2e      # 启动本地服务端与网关执行端到端流程验证
```

### 源资产与协议同步（可选，依赖外部源仓库环境变量）

```bash
MAHJONG_PROTO_DIR=../MahjongHero/proto npm run gen:proto
KPL_CONFIG_DIR=../KPL/Assets/Resources/ConfigTables SERVER_CARDS_CSV=../MahjongHero/config/cards.csv npm run sync:configs
KPL_RESOURCES_DIR=../KPL/Assets/Resources npm run convert:assets
```

## 文档

- 分支策略、双环境隔离与发布规范：[VERSIONING.md](./VERSIONING.md)
- 云服务器初始化、Caddy 反向代理与发版流程：[deploy/README.md](./deploy/README.md)

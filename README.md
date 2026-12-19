# 《开战！麻神力攻学院》2.5D Web 客户端与 WS 网关 Monorepo

> 独立新建工程，严格隔离于原始仓库 `/Users/fanhongrui/Projects/KPL` 与 `/Users/fanhongrui/Projects/MahjongHero`（零文件修改）。  
> 技术选型遵循 [ADR-001](../MahjongHero-Docs/04-decisions/adr-001-web-migration-direction.md) 与 [ADR-002](../MahjongHero-Docs/04-decisions/adr-002-tech-stack-selection.md)。

## 一键本机开玩（直连真实 C++17 权威服务端）

```bash
cd /Users/fanhongrui/Projects/MahjongHero-Web

# 首次编译真实 C++17 服务端到 .tools/server-build/（out-of-source，约 9 秒，不改动原仓库）
npm run build:server

# 终端 1：启动真实 C++17 权威服务端（监听 127.0.0.1:9527，无 Redis 自动降级内存模式）
npm run dev:server

# 终端 2：启动 WS↔TCP 二进制透传网关（监听 ws://127.0.0.1:9528/ws -> 127.0.0.1:9527）
npm run dev:gateway

# 终端 3：启动 2.5D Web 前端（浏览器打开 http://127.0.0.1:5173）
npm run dev:client
```

## 工程与验收脚本

```bash
npm run gen:proto       # 从 MahjongHero/proto/*.proto 只读生成 TS Proto3 (BigInt)
npm run sync:configs    # 同步 KPL 12 张 JSON 表并交叉核验服务端 cards.csv
npm run convert:assets  # 从 KPL/Assets 只读瘦身转码 418 个核心 WebP/M4A/MP4 资产
npm run typecheck       # 全包 TypeScript strict 检查
npm run build           # 全包构建（shared + ws-gateway + web-client 生产包）
npm test                # 单元 + 网关集成测试
npm run verify:e2e      # 启动真实 C++17 服务端 + WS 网关，自动通关 6 轮咯哒新手局 + 4人局 F5 断线重连
```

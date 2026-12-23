#!/usr/bin/env node
/**
 * verify-real-server-e2e.mjs
 * 真实全链路验收脚本（WebSocket Client <-> ws-gateway <-> 真实 C++17 mahjong_hero_server）：
 *   1. 通关完整 6 轮「咯哒新手教程局」，核对全链路 12 类协议交互、SettleDetail、GameOver 与终局血量
 *   2. 4 人正常局模拟 0 号玩家 F5 断线重连（LoginResp.resumableRoomId -> ResumeGameReq -> 恢复 StateSync）
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import {
  CommonProto,
  decodeServerPacket,
  encodeClientPacket,
  GameActionProto,
  GameStateProto,
  LoginProto,
  MatchProto,
  MsgId,
  RoomProto,
} from '../packages/shared/dist/index.js';
import { WsTcpGateway } from '../packages/ws-gateway/dist/gateway.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SERVER_BIN = path.join(ROOT, '.tools/server-build/mahjong_hero_server');

if (!fs.existsSync(SERVER_BIN)) {
  console.error(`[verify-e2e] 未找到编译后的服务端二进制: ${SERVER_BIN}，请先运行 npm run build:server`);
  process.exit(1);
}

class WsTestClient {
  constructor(url) {
    this.url = url;
    this.ws = null;
    this.seq = 1n;
    this.queue = [];
    this.waiters = [];
  }

  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
    this.ws.on('message', (data) => {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
      const pkt = decodeServerPacket(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
      if (this.waiters.length > 0) {
        const w = this.waiters.shift();
        w.resolve(pkt);
      } else {
        this.queue.push(pkt);
      }
    });
  }

  send(packet) {
    this.ws.send(encodeClientPacket(packet));
  }

  sendAction(partial) {
    const seq = this.seq++;
    this.send({
      msgId: MsgId.C_CLIENT_ACTION,
      body: GameActionProto.ClientAction.create({ ...partial, seq }),
    });
    return seq;
  }

  async nextPacket(timeoutMs = 15000) {
    if (this.queue.length > 0) return this.queue.shift();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.resolve === wrappedResolve);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new Error(`Timeout waiting for packet after ${timeoutMs}ms`));
      }, timeoutMs);
      const wrappedResolve = (pkt) => {
        clearTimeout(timer);
        resolve(pkt);
      };
      this.waiters.push({ resolve: wrappedResolve });
    });
  }

  close() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

async function runTutorial6RoundTest(wsUrl) {
  console.log('\n[Test A] 开始测试：6 轮「咯哒新手教程局」全链路通关...');
  const c = new WsTestClient(wsUrl);
  await c.connect();

  // 1. Login
  c.send({
    msgId: MsgId.C_LOGIN_REQ,
    body: LoginProto.LoginReq.create({
      account: 'e2e_geda_01',
      clientVer: 'web-e2e',
      isNewAccount: true,
    }),
  });
  let pkt = await c.nextPacket();
  assert.equal(pkt.msgId, MsgId.S_LOGIN_RESP);
  assert.equal(pkt.body.code, CommonProto.ErrorCode.ERR_OK);
  assert.equal(pkt.body.heroes.length, 5, '真实 C++ 服务端应下发 5 名英雄配置');

  // 2. Join Tutorial Match
  c.send({
    msgId: MsgId.C_JOIN_MATCH_REQ,
    body: MatchProto.JoinMatchReq.create({
      heroId: 3,
      mode: CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    }),
  });

  // 3. 剧本动作队列（完全对齐 MahjongHero/tools/tutorial_demo.cpp）
  const PK = GameStateProto.PendingAction_Kind;
  const RT = GameActionProto.RespondMeldAction_RespondType;
  const steps = [
    // R1
    { expect: PK.PENDING_DRAW_CARD, label: 'R1 抽卡选我要重开', act: () => c.sendAction({ chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({ chosen: CommonProto.CardId.CARD_WOYAO_CHONGKAI }) }) },
    { expect: PK.PENDING_SKILL, label: 'R1 施放我要重开(换1/4/7万)', act: () => c.sendAction({ playSkill: GameActionProto.PlaySkillAction.create({ cardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI, params: GameActionProto.SkillParams.create({ payTileIds: [0, 12, 24] }) }) }) },
    { expect: PK.PENDING_DISCARD, label: 'R1 切1条触发冲锋鸡', act: () => c.sendAction({ discard: GameActionProto.DiscardAction.create({ tileId: 75 }) }) },

    // R2
    { expect: PK.PENDING_DRAW_CARD, label: 'R2 抽卡跳过', act: () => c.sendAction({ chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({ chosen: CommonProto.CardId.CARD_NONE }) }) },
    { expect: PK.PENDING_SKILL, label: 'R2 结束技能阶段', act: () => c.sendAction({ endSkillPhase: GameActionProto.EndSkillPhaseAction.create({}) }) },
    { expect: PK.PENDING_DISCARD, label: 'R2 切白板听牌', act: () => c.sendAction({ discard: GameActionProto.DiscardAction.create({ tileId: 116 }) }) },

    // R3
    { expect: PK.PENDING_DRAW_CARD, label: 'R3 抽卡选我要验牌', act: () => c.sendAction({ chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({ chosen: CommonProto.CardId.CARD_WOYAO_YANPAI }) }) },
    { expect: PK.PENDING_SKILL, label: 'R3 结束技能阶段', act: () => c.sendAction({ endSkillPhase: GameActionProto.EndSkillPhaseAction.create({}) }) },
    {
      expect: PK.PENDING_DISCARD,
      expectCount: 2,
      label: 'R3 标4张安全牌并切4条',
      act: () => {
        c.sendAction({ setSafeTiles: GameActionProto.SetSafeTilesAction.create({ safeTileIds: [72, 76, 88, 92] }) });
        c.sendAction({ discard: GameActionProto.DiscardAction.create({ tileId: 85 }) });
      },
    },
    { expect: PK.PENDING_TRIBUTE_OFFER, label: 'R3 向A上贡红中', act: () => c.sendAction({ tributeOffer: GameActionProto.TributeOfferAction.create({ tileId: 124 }) }) },
    { expect: PK.PENDING_HERO_SKILL_WINDOW, label: 'R3 发动翻鸡', act: () => c.sendAction({ playSkill: GameActionProto.PlaySkillAction.create({ heroSkillId: 1202 }) }) },
    { expect: PK.PENDING_RESPOND_MELD, label: 'R3 荣和C淘汰C', act: () => c.sendAction({ respondMeld: GameActionProto.RespondMeldAction.create({ type: RT.RESPOND_RON }) }) },
    { expect: PK.PENDING_TRIBUTE_DECIDE, label: 'R3 上贡交换收1条回赠红中', act: () => c.sendAction({ tributeDecide: GameActionProto.TributeDecideAction.create({ swap: true, offeredTileId: 74, myTileId: 125 }) }) },
    { expect: PK.PENDING_HERO_SKILL_WINDOW, label: 'R3 跳过第二次翻鸡', act: () => c.sendAction({ endSkillPhase: GameActionProto.EndSkillPhaseAction.create({}) }) },

    // R4
    { expect: PK.PENDING_DRAW_CARD, label: 'R4 抽卡选早有防备', act: () => c.sendAction({ chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({ chosen: CommonProto.CardId.CARD_ZAOYOU_FANGBEI }) }) },
    { expect: PK.PENDING_SKILL, label: 'R4 结束技能阶段', act: () => c.sendAction({ endSkillPhase: GameActionProto.EndSkillPhaseAction.create({}) }) },
    { expect: PK.PENDING_DISCARD, label: 'R4 暗杠8888条', act: () => c.sendAction({ selfKan: GameActionProto.SelfKanAction.create({ kanType: CommonProto.MeldType.MELD_KAN_CLOSED, tileIds: [100, 101, 102, 103] }) }) },
    { expect: PK.PENDING_DISCARD, label: 'R4 杠尾补牌后切红中听5条', act: () => c.sendAction({ discard: GameActionProto.DiscardAction.create({ tileId: 124 }) }) },

    // R5
    { expect: PK.PENDING_DRAW_CARD, label: 'R5 抽卡跳过', act: () => c.sendAction({ chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({ chosen: CommonProto.CardId.CARD_NONE }) }) },
    { expect: PK.PENDING_SKILL, label: 'R5 施放早有防备(金身对A)', act: () => c.sendAction({ playSkill: GameActionProto.PlaySkillAction.create({ cardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI, params: GameActionProto.SkillParams.create({ targetSeats: [1] }) }) }) },
    { expect: PK.PENDING_DISCARD, label: 'R5 切9条触发A荣和被金身豁免', act: () => c.sendAction({ discard: GameActionProto.DiscardAction.create({ tileId: 106 }) }) },
    { expect: PK.PENDING_TRIBUTE_OFFER, label: 'R5 0番上贡交出7条', act: () => c.sendAction({ tributeOffer: GameActionProto.TributeOfferAction.create({ tileId: 96 }) }) },

    // R6
    { expect: PK.PENDING_DRAW_CARD, label: 'R6 抽卡跳过', act: () => c.sendAction({ chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({ chosen: CommonProto.CardId.CARD_NONE }) }) },
    { expect: PK.PENDING_SKILL, label: 'R6 结束技能阶段', act: () => c.sendAction({ endSkillPhase: GameActionProto.EndSkillPhaseAction.create({}) }) },
    { expect: PK.PENDING_DRAW_TILE, label: 'R6 清一色门清自摸双杀！', act: () => c.sendAction({ declareTsumo: GameActionProto.DeclareTsumoAction.create({ declare: true }) }) },
  ];

  let stepIdx = 0;
  let lastHandledVersion = -1n;
  let settleDetail = null;
  let gameOver = null;
  let lastSync = null;
  let sentReady = false;
  let awaitingAckCount = 0;

  while (!(settleDetail && gameOver)) {
    const p = await c.nextPacket(25000);
    if (p.msgId === MsgId.S_MATCH_FOUND && !sentReady) {
      sentReady = true;
      c.send({ msgId: MsgId.C_READY_REQ, body: RoomProto.ReadyReq.create({ ready: true }) });
      continue;
    }
    if (p.msgId !== MsgId.S_SERVER_MESSAGE) continue;
    const msg = p.body;

    if (msg.actionAck) {
      if (msg.actionAck.code !== CommonProto.ErrorCode.ERR_OK) {
        throw new Error(`服务端拒绝动作: ${CommonProto.errorCodeToJSON(msg.actionAck.code)} ${msg.actionAck.detail}`);
      }
      if (awaitingAckCount > 0) awaitingAckCount--;
    }
    if (msg.settleDetail) settleDetail = msg.settleDetail;
    if (msg.gameOver) gameOver = msg.gameOver;

    if (msg.stateSync) {
      lastSync = msg.stateSync;
      const pk = msg.stateSync.pending?.kind ?? PK.PENDING_NONE;
      if (pk === PK.PENDING_NONE || msg.stateSync.stateVersion === lastHandledVersion || awaitingAckCount > 0) {
        continue;
      }

      const cur = steps[stepIdx];
      if (!cur) continue;

      // 2026-09-01 规则：AP 耗尽后技能阶段仍保留，需显式发送 EndSkillPhase
      if (pk === PK.PENDING_SKILL && cur.expect !== PK.PENDING_SKILL) {
        lastHandledVersion = msg.stateSync.stateVersion;
        awaitingAckCount = 1;
        c.sendAction({ endSkillPhase: GameActionProto.EndSkillPhaseAction.create({}) });
        continue;
      }

      if (pk === cur.expect) {
        lastHandledVersion = msg.stateSync.stateVersion;
        console.log(`  ✓ [${stepIdx + 1}/${steps.length}] ${cur.label}`);
        awaitingAckCount = cur.expectCount ?? 1;
        cur.act();
        stepIdx++;
      }
    }
  }

  assert.equal(stepIdx, steps.length, '全部 25 个剧本步骤必须完整执行');
  assert.equal(gameOver.winnerSeat, 0, '新手局玩家(座位0)必须获胜');
  assert.equal(settleDetail.stats.length, 4, '终局 SettleDetail 必须包含 4 人榜单');
  assert.equal(lastSync.self.hpX10, 880, '终局玩家血量应为 88.0 (880)');
  const oppHp = Object.fromEntries(lastSync.opponents.map((o) => [o.seat, o.hpX10]));
  console.log(
    `[Test A] PASS! 终局胜者=座位${gameOver.winnerSeat} | 血量: 玩家=${lastSync.self.hpX10 / 10}, A=${oppHp[1] / 10}, B=${oppHp[2] / 10}, C=${oppHp[3] / 10}`,
  );
  c.close();
}

async function runReconnectTest(wsUrl) {
  console.log('\n[Test B] 开始测试：4 人正式局模拟 F5 刷新断线重连 (ResumeGameReq)...');
  const clients = [];
  for (let i = 0; i < 4; i++) {
    const cli = new WsTestClient(wsUrl);
    await cli.connect();
    cli.send({
      msgId: MsgId.C_LOGIN_REQ,
      body: LoginProto.LoginReq.create({
        account: `reconn_p_${i}`,
        clientVer: 'web-e2e',
        isNewAccount: true,
      }),
    });
    const lr = await cli.nextPacket();
    assert.equal(lr.msgId, MsgId.S_LOGIN_RESP);
    assert.equal(lr.body.code, CommonProto.ErrorCode.ERR_OK);
    clients.push(cli);
  }

  // 4 人全部加入正式匹配，立即开房
  for (let i = 0; i < 4; i++) {
    clients[i].send({
      msgId: MsgId.C_JOIN_MATCH_REQ,
      body: MatchProto.JoinMatchReq.create({
        heroId: (i % 4) + 1,
        mode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
      }),
    });
  }

  // 等待每人收到 MatchFound 并发送 Ready，直到 P0 收到第一条有效 StateSync
  let roomId = '';
  let initialHandCount = 0;
  await Promise.all(
    clients.map(async (cli, idx) => {
      let readySent = false;
      while (true) {
        const p = await cli.nextPacket(10000);
        if (p.msgId === MsgId.S_MATCH_FOUND && !readySent) {
          readySent = true;
          if (idx === 0) roomId = p.body.roomId;
          cli.send({ msgId: MsgId.C_READY_REQ, body: RoomProto.ReadyReq.create({ ready: true }) });
        }
        if (p.msgId === MsgId.S_SERVER_MESSAGE && p.body.stateSync) {
          if (idx === 0) initialHandCount = p.body.stateSync.self.handTiles.length;
          break;
        }
      }
    }),
  );

  assert.ok(roomId.length > 0, '必须分配到有效房间号');
  assert.ok(initialHandCount >= 13, `初始手牌数应 >= 13，实际=${initialHandCount}`);

  // 模拟 P0 浏览器 F5 刷新：硬断开旧 WS，开启全新 WS 并老生登录
  clients[0].close();
  await new Promise((r) => setTimeout(r, 250));

  const resumed = new WsTestClient(wsUrl);
  await resumed.connect();
  resumed.send({
    msgId: MsgId.C_LOGIN_REQ,
    body: LoginProto.LoginReq.create({
      account: 'reconn_p_0',
      clientVer: 'web-e2e',
      isNewAccount: false,
    }),
  });
  const loginResp = await resumed.nextPacket();
  assert.equal(loginResp.msgId, MsgId.S_LOGIN_RESP);
  assert.equal(loginResp.body.code, CommonProto.ErrorCode.ERR_OK);
  assert.equal(loginResp.body.resumableRoomId, roomId, '老生重登必须返回正在进行中的 resumableRoomId');

  // 发送 ResumeGameReq 拉回对局
  resumed.send({
    msgId: MsgId.C_RESUME_GAME_REQ,
    body: LoginProto.ResumeGameReq.create({ roomId }),
  });

  let resumeOk = false;
  let restoredSync = null;
  while (!(resumeOk && restoredSync)) {
    const p = await resumed.nextPacket(10000);
    if (p.msgId === MsgId.S_RESUME_GAME_RESP) {
      assert.equal(p.body.code, CommonProto.ErrorCode.ERR_OK);
      resumeOk = true;
    }
    if (p.msgId === MsgId.S_SERVER_MESSAGE && p.body.stateSync) {
      restoredSync = p.body.stateSync;
    }
  }

  assert.equal(restoredSync.roomId, roomId);
  assert.ok(restoredSync.self.handTiles.length >= 13, '重连后的全量 StateSync 必须完整恢复手牌');
  console.log(
    `[Test B] PASS! P0 断线重连恢复房间 ${roomId} 成功（手牌 ${restoredSync.self.handTiles.length} 张, v=${restoredSync.stateVersion}）`,
  );

  resumed.close();
  for (let i = 1; i < 4; i++) clients[i].close();
}

async function runAuthRealServerTest(tcpPort) {
  console.log('\n[Test C] 开始测试：真实 C++17 服务端 + AUTH_REQUIRED=1 游客/防顶号覆写/原地升级...');
  const authGateway = new WsTcpGateway({
    wsHost: '127.0.0.1',
    wsPort: 0,
    wsPath: '/ws',
    tcpHost: '127.0.0.1',
    tcpPort,
    allowedOrigins: [],
    maxConnections: 100,
    maxSendQueueBytes: 1024 * 1024,
    tcpConnectTimeoutMs: 5000,
    useMockTcp: false,
    authEnabled: true,
    authRequired: true,
    authDbPath: ':memory:',
    jwtSecret: 'e2e-auth-secret-0123456789abcdef',
    cookieSecureMode: 'never',
    accessTokenTtlSec: 900,
    refreshTokenTtlSec: 86400,
    wsTicketTtlSec: 30,
    authRateLimitRelaxed: true,
  });
  const wsAddr = await authGateway.start();
  const reqJson = (method, reqPath, body, token) =>
    new Promise((resolve, reject) => {
      const raw = body ? JSON.stringify(body) : '';
      const headers = {};
      if (body) {
        headers['content-type'] = 'application/json';
        headers['content-length'] = String(Buffer.byteLength(raw));
      }
      if (token) headers.authorization = `Bearer ${token}`;
      const r = http.request({ host: '127.0.0.1', port: wsAddr.port, method, path: reqPath, headers }, (res) => {
        let out = '';
        res.on('data', (c) => (out += c));
        res.on('end', () => resolve({ status: res.statusCode, json: out ? JSON.parse(out) : {} }));
      });
      r.on('error', reject);
      if (raw) r.write(raw);
      r.end();
    });

  try {
    // 1. Create guest
    const g = await reqJson('POST', '/api/auth/guest');
    assert.equal(g.status, 200);
    const pid = g.json.profile.playerId;
    const token = g.json.accessToken;

    // 2. Get ticket -> connect -> try spoofing "e2e_geda_01" (already exists in Test A!)
    const t1 = await reqJson('POST', '/api/auth/ws-ticket', undefined, token);
    const c1 = new WsTestClient(`ws://127.0.0.1:${wsAddr.port}/ws?ticket=${t1.json.ticket}`);
    await c1.connect();
    c1.send({
      msgId: MsgId.C_LOGIN_REQ,
      body: LoginProto.LoginReq.create({ account: 'e2e_geda_01', clientVer: 'web-e2e', isNewAccount: false }),
    });
    const r1 = await c1.nextPacket();
    assert.equal(r1.msgId, MsgId.S_LOGIN_RESP);
    assert.equal(r1.body.code, CommonProto.ErrorCode.ERR_OK);
    assert.equal(r1.body.playerId, pid, '网关必须覆写为认证后的 playerId，防止顶号 e2e_geda_01！');
    assert.equal(r1.body.account.nickname, g.json.profile.nickname);
    const coinsBefore = r1.body.account.coins;
    c1.close();

    // 3. Upgrade guest in-place -> relogin with username/password -> exact same playerId & coins
    const up = await reqJson(
      'POST',
      '/api/auth/upgrade',
      { username: 'e2e_hero', password: 'strong-password-99', nickname: '真实联调王' },
      token,
    );
    assert.equal(up.status, 200);
    assert.equal(up.json.profile.playerId, pid);

    const login2 = await reqJson('POST', '/api/auth/login', {
      username: 'e2e_hero',
      password: 'strong-password-99',
    });
    assert.equal(login2.status, 200);
    const t2 = await reqJson('POST', '/api/auth/ws-ticket', undefined, login2.json.accessToken);
    const c2 = new WsTestClient(`ws://127.0.0.1:${wsAddr.port}/ws?ticket=${t2.json.ticket}`);
    await c2.connect();
    c2.send({
      msgId: MsgId.C_LOGIN_REQ,
      body: LoginProto.LoginReq.create({ account: 'ignored', isNewAccount: true }),
    });
    const r2 = await c2.nextPacket();
    assert.equal(r2.msgId, MsgId.S_LOGIN_RESP);
    assert.equal(r2.body.code, CommonProto.ErrorCode.ERR_OK);
    assert.equal(r2.body.playerId, pid);
    assert.equal(r2.body.account.coins, coinsBefore);
    assert.equal(r2.body.account.nickname, '真实联调王');
    c2.close();
    console.log(`[Test C] PASS! 真实 C++ 服务端零改动防顶号验证通过 (pid=${pid}, coins=${coinsBefore}, nickname=真实联调王)`);
  } finally {
    await authGateway.stop();
  }
}

async function runFormalAsyncDrawTest(wsUrl) {
  console.log('\n[Test D] 开始测试：正式局非阻塞常驻异步商店（无强弹 / 技能阶段选卡实时可用 / 1AP重抽 / 回合末刷新）...');
  const clients = [];
  const latestSync = new Map();
  const ackQueue = new Map();

  const waitFor = async (cli, pred, timeoutMs = 15000, label = 'condition') => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const hit = pred();
      if (hit) return hit;
      const remain = Math.max(50, deadline - Date.now());
      let pkt;
      try {
        pkt = await cli.nextPacket(remain);
      } catch {
        break;
      }
      if (pkt.msgId === MsgId.S_MATCH_FOUND) {
        cli.send({ msgId: MsgId.C_READY_REQ, body: RoomProto.ReadyReq.create({ ready: true }) });
      } else if (pkt.msgId === MsgId.S_SERVER_MESSAGE) {
        if (pkt.body.stateSync) latestSync.set(cli, pkt.body.stateSync);
        if (pkt.body.actionAck) {
          const arr = ackQueue.get(cli) ?? [];
          arr.push(pkt.body.actionAck);
          ackQueue.set(cli, arr);
        }
      }
    }
    const lastHit = pred();
    if (lastHit) return lastHit;
    throw new Error(`Test D timeout waiting for: ${label}`);
  };

  try {
    for (let i = 0; i < 4; i++) {
      const cli = new WsTestClient(wsUrl);
      await cli.connect();
      cli.send({
        msgId: MsgId.C_LOGIN_REQ,
        body: LoginProto.LoginReq.create({
          account: `async_draw_p_${i}_${Date.now()}`,
          clientVer: 'web-e2e',
          isNewAccount: true,
        }),
      });
      const loginResp = await cli.nextPacket();
      assert.equal(loginResp.msgId, MsgId.S_LOGIN_RESP);
      assert.equal(loginResp.body.code, CommonProto.ErrorCode.ERR_OK);
      cli.send({
        msgId: MsgId.C_JOIN_MATCH_REQ,
        body: MatchProto.JoinMatchReq.create({
          mode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
          heroId: 3, // 咯哒，避免小幺定缺打断首回合时序
        }),
      });
      clients.push(cli);
    }

    // 1. 等待 4 名玩家全部收到首帧 StateSync，确认正式局 75 HP 与开局异步抽卡候选
    await Promise.all(
      clients.map((cli, i) =>
        waitFor(
          cli,
          () => {
            const s = latestSync.get(cli);
            return s && s.self && s.self.asyncDrawCandidates.length === 3 ? s : null;
          },
          10000,
          `player ${i} initial asyncDrawCandidates`,
        ),
      ),
    );

    const bySeat = new Map();
    for (const cli of clients) {
      const s = latestSync.get(cli);
      assert.equal(s.self.hpMaxX10, 750, '正式局初始血量应为 75 HP (750)');
      bySeat.set(s.self.seat, cli);
    }
    const dealerCli = bySeat.get(0);
    const nextCli = bySeat.get(1);
    const thirdCli = bySeat.get(2);
    assert.ok(dealerCli && nextCli && thirdCli, '必须能定位到 0/1/2 号座位客户端');

    // 2. 0 号玩家故意不提前选卡，验证开局准备期结束后直接进入 PENDING_SKILL（永不弹阻塞式 PENDING_DRAW_CARD）
    const dealerSkillSync = await waitFor(
      dealerCli,
      () => {
        const s = latestSync.get(dealerCli);
        const pk = s?.pending?.kind ?? GameStateProto.PendingAction_Kind.PENDING_NONE;
        if (pk === GameStateProto.PendingAction_Kind.PENDING_DRAW_CARD) {
          throw new Error('正式局未提前选卡也不得强制弹出 PENDING_DRAW_CARD！');
        }
        return pk === GameStateProto.PendingAction_Kind.PENDING_SKILL ? s : null;
      },
      10000,
      'dealer straight to PENDING_SKILL without blocking draw',
    );
    assert.equal(
      dealerSkillSync.self.asyncDrawCandidates.length,
      3,
      '未选卡进入自己回合后仍应保留 3 张商店候选',
    );
    assert.equal(dealerSkillSync.self.asyncDrawDone, false);

    // 3. 在 0 号玩家回合中，1 号玩家异步选卡 -> 立即入备用区 & 标记本轮已选卡
    const nextBefore = latestSync.get(nextCli);
    const nextPick = nextBefore.self.asyncDrawCandidates[0];
    const nextSeq = nextCli.sendAction({
      chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({
        chosen: nextPick,
        replaceTarget: CommonProto.CardId.CARD_NONE,
      }),
    });
    const nextAck = await waitFor(
      nextCli,
      () => (ackQueue.get(nextCli) ?? []).find((a) => a.seq === nextSeq) ?? null,
      5000,
      'seat 1 async chooseDrawCard ack',
    );
    assert.equal(nextAck.code, CommonProto.ErrorCode.ERR_OK, '对手回合异步选卡必须成功');
    const nextAfter = await waitFor(
      nextCli,
      () => {
        const s = latestSync.get(nextCli);
        return s?.self?.asyncDrawDone ? s : null;
      },
      5000,
      'seat 1 asyncDrawDone state',
    );
    assert.equal(nextAfter.self.asyncDrawCandidates.length, 0);
    assert.equal(nextAfter.self.holdCards.length, 1);
    assert.equal(nextAfter.self.holdCards[0], nextPick);

    // 4. 在 0 号玩家回合中，2 号玩家异步重抽 (消耗 1 AP -> 刷新 3 张候选)
    const thirdBefore = latestSync.get(thirdCli);
    const thirdApBefore = thirdBefore.self.ap;
    const thirdSeq = thirdCli.sendAction({
      redrawCard: GameActionProto.RedrawCardAction.create({}),
    });
    const thirdAck = await waitFor(
      thirdCli,
      () => (ackQueue.get(thirdCli) ?? []).find((a) => a.seq === thirdSeq) ?? null,
      5000,
      'seat 2 async redrawCard ack',
    );
    assert.equal(thirdAck.code, CommonProto.ErrorCode.ERR_OK, '对手回合异步重抽必须成功');
    const thirdAfter = await waitFor(
      thirdCli,
      () => {
        const s = latestSync.get(thirdCli);
        return s && s.self && s.self.ap === thirdApBefore - 1 && s.self.asyncDrawCandidates.length === 3
          ? s
          : null;
      },
      5000,
      'seat 2 ap deducted and candidates refreshed',
    );
    assert.equal(thirdAfter.self.ap, thirdApBefore - 1);

    // 5. 0 号玩家在自己的 PENDING_SKILL 阶段点击商店异步选卡 -> holdCards 与 playableCards 立即同步刷新
    const dealerPick = dealerSkillSync.self.asyncDrawCandidates[0];
    const dealerPickSeq = dealerCli.sendAction({
      chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({
        chosen: dealerPick,
        replaceTarget: CommonProto.CardId.CARD_NONE,
      }),
    });
    const dealerPickAck = await waitFor(
      dealerCli,
      () => (ackQueue.get(dealerCli) ?? []).find((a) => a.seq === dealerPickSeq) ?? null,
      5000,
      'dealer async chooseDrawCard during PENDING_SKILL ack',
    );
    assert.equal(dealerPickAck.code, CommonProto.ErrorCode.ERR_OK, '自己 PENDING_SKILL 中选卡必须成功');
    const dealerAfterPick = await waitFor(
      dealerCli,
      () => {
        const s = latestSync.get(dealerCli);
        const hasInPlayable = (s?.pending?.playableCards ?? []).some((pc) => pc.cardId === dealerPick);
        return s?.self?.asyncDrawDone && hasInPlayable ? s : null;
      },
      5000,
      'dealer holdCards and pending.playableCards updated after async pick',
    );
    assert.equal(dealerAfterPick.self.asyncDrawCandidates.length, 0);
    assert.equal(dealerAfterPick.self.holdCards[0], dealerPick);

    // 5.5 2 号玩家（备用区当前 0 张 -> 先入 1 张 -> 等下轮再测 replaceTarget? 先测 1 号玩家回合中直接替换已持有的 1 张！）
    // 先把 0 号玩家推进结束回合，0 号玩家回合末会刷新新 3 张候选
    dealerCli.sendAction({ endSkillPhase: GameActionProto.EndSkillPhaseAction.create({}) });

    const dealerDiscardSync = await waitFor(
      dealerCli,
      () => {
        const s = latestSync.get(dealerCli);
        return s?.pending?.kind === GameStateProto.PendingAction_Kind.PENDING_DISCARD ? s : null;
      },
      5000,
      'dealer PENDING_DISCARD',
    );
    dealerCli.sendAction({
      discard: GameActionProto.DiscardAction.create({
        tileId: dealerDiscardSync.self.handTiles[0].tileId,
      }),
    });

    // 若任何他家触发鸣牌窗口，自动发送过牌推进到 1 号玩家回合
    let nextTurnPending = null;
    const turnDeadline = Date.now() + 8000;
    while (Date.now() < turnDeadline && !nextTurnPending) {
      for (const [seat, cli] of bySeat.entries()) {
        const s = latestSync.get(cli);
        if (!s?.pending) continue;
        if (s.pending.kind === GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD) {
          cli.sendAction({
            respondMeld: GameActionProto.RespondMeldAction.create({
              type: GameActionProto.RespondMeldAction_RespondType.RESPOND_PASS,
            }),
          });
          s.pending = undefined;
        } else if (seat === 1 && s.pending.kind !== GameStateProto.PendingAction_Kind.PENDING_NONE) {
          nextTurnPending = s.pending.kind;
        }
      }
      if (nextTurnPending) break;
      await Promise.all(
        clients.map(async (cli) => {
          try {
            const pkt = await cli.nextPacket(150);
            if (pkt.msgId === MsgId.S_SERVER_MESSAGE && pkt.body.stateSync) {
              latestSync.set(cli, pkt.body.stateSync);
            }
          } catch {
            // poll timeout
          }
        }),
      );
    }

    assert.equal(
      nextTurnPending,
      GameStateProto.PendingAction_Kind.PENDING_SKILL,
      `提前选卡的 1 号玩家必须直进 PENDING_SKILL，实际=${nextTurnPending}`,
    );

    const dealerNextOffer = await waitFor(
      dealerCli,
      () => {
        const s = latestSync.get(dealerCli);
        return s?.self?.asyncDrawCandidates?.length === 3 && !s.self.asyncDrawDone ? s : null;
      },
      5000,
      'dealer fresh asyncDrawCandidates after own turn end',
    );
    assert.equal(dealerNextOffer.self.asyncDrawCandidates.length, 3);
    assert.equal(dealerNextOffer.self.asyncDrawDone, false);

    // 6. 验证备用区未满（仅 1 张）时也可拖拽指定 replaceTarget 直接原子替换
    const dealerOldCard = dealerNextOffer.self.holdCards[0];
    const dealerReplacePick = dealerNextOffer.self.asyncDrawCandidates[0];
    const replaceSeq = dealerCli.sendAction({
      chooseDrawCard: GameActionProto.ChooseDrawCardAction.create({
        chosen: dealerReplacePick,
        replaceTarget: dealerOldCard,
      }),
    });
    const replaceAck = await waitFor(
      dealerCli,
      () => (ackQueue.get(dealerCli) ?? []).find((a) => a.seq === replaceSeq) ?? null,
      5000,
      'dealer explicit replaceTarget when reserve size is 1',
    );
    assert.equal(replaceAck.code, CommonProto.ErrorCode.ERR_OK, '备用区未满时显式 replaceTarget 必须成功');
    const dealerAfterReplace = await waitFor(
      dealerCli,
      () => {
        const s = latestSync.get(dealerCli);
        return s?.self?.asyncDrawDone && s.self.holdCards[0] === dealerReplacePick ? s : null;
      },
      5000,
      'dealer holdCards replaced atomically',
    );
    assert.equal(dealerAfterReplace.self.holdCards.length, 1, '替换后备用区仍为 1 张，不额外占槽');

    console.log(
      '[Test D] PASS! 正式局非阻塞常驻异步商店全链路验证通过（75HP / 无强弹直进技能 / 对手回合选卡 / 1AP重抽 / 技能阶段即时选卡同步playableCards / 自己回合末刷新商店 / 未满3张也可显式替换）',
    );
  } finally {
    for (const cli of clients) cli.close();
  }
}

async function main() {
  const TCP_PORT = 19527;
  const serverProc = spawn(SERVER_BIN, ['--addr', '127.0.0.1', '--port', String(TCP_PORT), '--no-log-file', '--log-level', 'warn'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // 等待服务端监听就绪
  await new Promise((r) => setTimeout(r, 600));

  const gateway = new WsTcpGateway({
    wsHost: '127.0.0.1',
    wsPort: 0,
    wsPath: '/ws',
    tcpHost: '127.0.0.1',
    tcpPort: TCP_PORT,
    allowedOrigins: [],
    maxConnections: 100,
    maxSendQueueBytes: 1024 * 1024,
    tcpConnectTimeoutMs: 5000,
    useMockTcp: false,
    authEnabled: false,
    authRequired: false,
    authDbPath: ':memory:',
    jwtSecret: 'e2e-test-secret',
    cookieSecureMode: 'never',
    accessTokenTtlSec: 900,
    refreshTokenTtlSec: 86400,
    wsTicketTtlSec: 30,
    authRateLimitRelaxed: true,
  });

  const wsAddr = await gateway.start();
  const wsUrl = `ws://127.0.0.1:${wsAddr.port}/ws`;
  console.log(`[verify-e2e] 真实 C++17 服务端 (127.0.0.1:${TCP_PORT}) + WS 网关 (${wsUrl}) 已就绪`);

  try {
    await runTutorial6RoundTest(wsUrl);
    await runReconnectTest(wsUrl);
    await runAuthRealServerTest(TCP_PORT);
    await runFormalAsyncDrawTest(wsUrl);
    console.log('\n=== 全部真实服务端 E2E 验收通过！ ===');
  } finally {
    await gateway.stop();
    serverProc.kill('SIGINT');
    await new Promise((r) => setTimeout(r, 200));
  }
}

main().catch((err) => {
  console.error('[verify-e2e] FAILED:', err);
  process.exit(1);
});

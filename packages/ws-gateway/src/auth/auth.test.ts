import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { afterEach, describe, it } from 'node:test';
import WebSocket from 'ws';
import {
  CommonProto,
  decodeServerPacket,
  encodeClientPacket,
  encodeServerPacket,
  LoginProto,
  MatchProto,
  MsgId,
  RoomProto,
} from '@mahjong-web/shared';
import type { GatewayConfig } from '../config.js';
import { WsTcpGateway } from '../gateway.js';
import { MockMahjongTcpServer } from '../mockTcpServer.js';

function makeAuthConfig(tcpPort: number, overrides: Partial<GatewayConfig> = {}): GatewayConfig {
  return {
    wsHost: '127.0.0.1',
    wsPort: 0,
    wsPath: '/ws',
    tcpHost: '127.0.0.1',
    tcpPort,
    allowedOrigins: [],
    maxConnections: 100,
    maxSendQueueBytes: 1024 * 1024,
    tcpConnectTimeoutMs: 3000,
    useMockTcp: true,
    authEnabled: true,
    authRequired: true,
    authDbPath: ':memory:',
    jwtSecret: 'unit-test-secret-abcdef0123456789abcdef0123456789',
    cookieSecureMode: 'never',
    accessTokenTtlSec: 900,
    refreshTokenTtlSec: 86400,
    wsTicketTtlSec: 30,
    authRateLimitRelaxed: true,
    ...overrides,
  };
}

interface HttpResp {
  status: number;
  headers: http.IncomingHttpHeaders;
  json: Record<string, any>;
  cookie: string | null;
}

function httpJson(
  port: number,
  method: string,
  path: string,
  opts: { body?: unknown; token?: string; cookie?: string } = {},
): Promise<HttpResp> {
  return new Promise((resolve, reject) => {
    const raw = opts.body ? JSON.stringify(opts.body) : '';
    const headers: Record<string, string> = {};
    if (opts.body) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = String(Buffer.byteLength(raw));
    }
    if (opts.token) headers.authorization = `Bearer ${opts.token}`;
    if (opts.cookie) headers.cookie = opts.cookie;

    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        const setCookie = res.headers['set-cookie'];
        const firstCookie = Array.isArray(setCookie) && setCookie[0] ? setCookie[0].split(';')[0]! : null;
        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          json: data ? (JSON.parse(data) as Record<string, any>) : {},
          cookie: firstCookie,
        });
      });
    });
    req.on('error', reject);
    if (raw) req.write(raw);
    req.end();
  });
}

function nextBinaryMessage(ws: WebSocket): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const onMessage = (data: WebSocket.RawData, isBinary: boolean) => {
      cleanup();
      if (!isBinary) {
        reject(new Error('Expected binary frame'));
        return;
      }
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      resolve(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      cleanup();
      reject(new Error('WebSocket closed before receiving message'));
    };
    const cleanup = () => {
      ws.off('message', onMessage);
      ws.off('error', onError);
      ws.off('close', onClose);
    };
    ws.on('message', onMessage);
    ws.on('error', onError);
    ws.on('close', onClose);
  });
}

describe('M3 Account System Phase 1', () => {
  let mockTcp: MockMahjongTcpServer | null = null;
  let gateway: WsTcpGateway | null = null;

  afterEach(async () => {
    if (gateway) {
      await gateway.stop();
      gateway = null;
    }
    if (mockTcp) {
      await mockTcp.stop();
      mockTcp = null;
    }
  });

  it('guest -> WS ticket -> spoofed LoginReq overwritten -> upgrade preserves playerId -> relogin works', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpAddr = await mockTcp.start();
    gateway = new WsTcpGateway(makeAuthConfig(tcpAddr.port));
    const wsAddr = await gateway.start();

    // 1. Missing ticket rejected (401)
    await assert.rejects(async () => {
      await new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws`);
        ws.once('open', () => resolve());
        ws.once('error', reject);
      });
    });

    // 2. Create guest account
    const guestResp = await httpJson(wsAddr.port, 'POST', '/api/auth/guest');
    assert.equal(guestResp.status, 200);
    const guestPlayerId = guestResp.json.profile.playerId as string;
    const accessToken = guestResp.json.accessToken as string;
    assert.ok(guestPlayerId.startsWith('u_'));
    assert.equal(guestResp.json.profile.accountType, 'guest');
    assert.ok(guestResp.cookie?.startsWith('mh_rt='));

    // 3. Issue single-use WS ticket
    const ticketResp = await httpJson(wsAddr.port, 'POST', '/api/auth/ws-ticket', { token: accessToken });
    assert.equal(ticketResp.status, 200);
    const ticket = ticketResp.json.ticket as string;
    assert.ok(ticket.startsWith('wst_'));

    // 4. Connect WS with ticket and attempt to SPOOF another account ("victim_admin")
    const ws = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws?ticket=${encodeURIComponent(ticket)}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    const loginPromise = nextBinaryMessage(ws);
    ws.send(
      encodeClientPacket({
        msgId: MsgId.C_LOGIN_REQ,
        body: LoginProto.LoginReq.create({
          account: 'victim_admin', // Attempted spoofing!
          token: 'fake',
          clientVer: 'web-test',
          isNewAccount: false,
        }),
      }),
    );
    const pkt = decodeServerPacket(await loginPromise);
    assert.equal(pkt.msgId, MsgId.S_LOGIN_RESP);
    if (pkt.msgId === MsgId.S_LOGIN_RESP) {
      assert.equal(pkt.body.code, CommonProto.ErrorCode.ERR_OK);
      // Gateway MUST have overwritten account to guestPlayerId!
      assert.equal(pkt.body.playerId, guestPlayerId);
      assert.equal(pkt.body.account?.nickname, guestResp.json.profile.nickname);
    }
    ws.close();

    // 5. Reusing the SAME WS ticket MUST be rejected (401)
    await assert.rejects(async () => {
      await new Promise<void>((resolve, reject) => {
        const ws2 = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws?ticket=${encodeURIComponent(ticket)}`);
        ws2.once('open', () => resolve());
        ws2.once('error', reject);
      });
    });

    // 6. Upgrade guest in-place -> preserves playerId & updates nickname
    const upgradeResp = await httpJson(wsAddr.port, 'POST', '/api/auth/upgrade', {
      token: accessToken,
      body: {
        username: 'HeroPlayer01',
        password: 'strong-password-123',
        nickname: '雀神小明',
      },
    });
    assert.equal(upgradeResp.status, 200);
    assert.equal(upgradeResp.json.profile.playerId, guestPlayerId);
    assert.equal(upgradeResp.json.profile.accountType, 'registered');
    assert.equal(upgradeResp.json.profile.username, 'heroplayer01');
    assert.equal(upgradeResp.json.profile.nickname, '雀神小明');

    // 7. Re-login with username + password returns EXACT same playerId
    const relogin = await httpJson(wsAddr.port, 'POST', '/api/auth/login', {
      body: { username: 'heroplayer01', password: 'strong-password-123' },
    });
    assert.equal(relogin.status, 200);
    assert.equal(relogin.json.profile.playerId, guestPlayerId);

    // 8. Nickname update via PATCH /api/me
    const patchResp = await httpJson(wsAddr.port, 'PATCH', '/api/me', {
      token: relogin.json.accessToken as string,
      body: { nickname: '学院麻神' },
    });
    assert.equal(patchResp.status, 200);
    assert.equal(patchResp.json.profile.nickname, '学院麻神');

    // 9. Second WS login uses new nickname override AND auto-provisioned flag=false
    const ticket2 = await httpJson(wsAddr.port, 'POST', '/api/auth/ws-ticket', {
      token: relogin.json.accessToken as string,
    });
    const ws3 = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws?ticket=${ticket2.json.ticket}`);
    await new Promise<void>((resolve) => ws3.once('open', () => resolve()));
    const login2Promise = nextBinaryMessage(ws3);
    ws3.send(
      encodeClientPacket({
        msgId: MsgId.C_LOGIN_REQ,
        body: LoginProto.LoginReq.create({ account: 'ignored', isNewAccount: true }),
      }),
    );
    const pkt2 = decodeServerPacket(await login2Promise);
    assert.equal(pkt2.msgId, MsgId.S_LOGIN_RESP);
    if (pkt2.msgId === MsgId.S_LOGIN_RESP) {
      assert.equal(pkt2.body.code, CommonProto.ErrorCode.ERR_OK);
      assert.equal(pkt2.body.playerId, guestPlayerId);
      assert.equal(pkt2.body.account?.nickname, '学院麻神');
    }
    ws3.close();
  });

  it('rotates refresh tokens and revokes entire session family on replay attack', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpAddr = await mockTcp.start();
    gateway = new WsTcpGateway(makeAuthConfig(tcpAddr.port));
    const wsAddr = await gateway.start();

    const reg = await httpJson(wsAddr.port, 'POST', '/api/auth/register', {
      body: { username: 'replay_user', password: 'password-1234', nickname: '防重放' },
    });
    assert.equal(reg.status, 200);
    const cookie1 = reg.cookie!;
    assert.ok(cookie1);

    // Valid rotation: cookie1 -> cookie2
    const ref1 = await httpJson(wsAddr.port, 'POST', '/api/auth/refresh', { cookie: cookie1 });
    assert.equal(ref1.status, 200);
    const cookie2 = ref1.cookie!;
    assert.notEqual(cookie2, cookie1);

    // Replay old cookie1 -> 401 AND revokes entire family (including cookie2!)
    const replay = await httpJson(wsAddr.port, 'POST', '/api/auth/refresh', { cookie: cookie1 });
    assert.equal(replay.status, 401);
    assert.equal(replay.json.code, 'SESSION_REVOKED');

    const afterRevoke = await httpJson(wsAddr.port, 'POST', '/api/auth/refresh', { cookie: cookie2 });
    assert.equal(afterRevoke.status, 401);
  });

  it('enforces login brute-force lockout (5 failures -> 429) with anti-enumeration message', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpAddr = await mockTcp.start();
    gateway = new WsTcpGateway(makeAuthConfig(tcpAddr.port));
    const wsAddr = await gateway.start();

    await httpJson(wsAddr.port, 'POST', '/api/auth/register', {
      body: { username: 'lock_user', password: 'correct-password' },
    });

    for (let i = 0; i < 5; i++) {
      const r = await httpJson(wsAddr.port, 'POST', '/api/auth/login', {
        body: { username: 'lock_user', password: 'wrong-password' },
      });
      assert.equal(r.status, 401);
      assert.equal(r.json.message, '账号或密码错误');
    }

    const locked = await httpJson(wsAddr.port, 'POST', '/api/auth/login', {
      body: { username: 'lock_user', password: 'correct-password' },
    });
    assert.equal(locked.status, 429);
    assert.equal(locked.json.code, 'LOGIN_LOCKED');
  });

  it('auto-heals cpp_provisioned mismatch when C++ loses Redis account state', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpAddr = await mockTcp.start();
    gateway = new WsTcpGateway(makeAuthConfig(tcpAddr.port));
    const wsAddr = await gateway.start();

    const guest = await httpJson(wsAddr.port, 'POST', '/api/auth/guest');
    const pid = guest.json.profile.playerId as string;
    const token = guest.json.accessToken as string;

    // Simulate stale SQLite flag saying C++ already has the account when mock server doesn't!
    gateway.getAuthService()!.markCppProvisioned(pid, true);

    const ticketResp = await httpJson(wsAddr.port, 'POST', '/api/auth/ws-ticket', { token });
    const ws = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws?ticket=${ticketResp.json.ticket}`);
    await new Promise<void>((resolve) => ws.once('open', () => resolve()));

    const loginPromise = nextBinaryMessage(ws);
    ws.send(
      encodeClientPacket({
        msgId: MsgId.C_LOGIN_REQ,
        body: LoginProto.LoginReq.create({ account: pid, isNewAccount: false }),
      }),
    );
    const pkt = decodeServerPacket(await loginPromise);
    assert.equal(pkt.msgId, MsgId.S_LOGIN_RESP);
    if (pkt.msgId === MsgId.S_LOGIN_RESP) {
      // Gateway automatically retried with isNewAccount=true and healed!
      assert.equal(pkt.body.code, CommonProto.ErrorCode.ERR_OK);
      assert.equal(pkt.body.playerId, pid);
    }
    ws.close();
  });

  it('resolves nicknames via HTTP endpoint and rewrites S_MATCH_FOUND / S_ROOM_STATE frames', async () => {
    const regUsers: Array<{ playerId: string; nickname: string }> = [];
    const customTcp = net.createServer((sock) => {
      sock.once('data', () => {
        const mf = encodeServerPacket({
          msgId: MsgId.S_MATCH_FOUND,
          body: MatchProto.MatchFoundNotify.create({
            roomId: 'room_nick_test',
            seat: 0,
            players: [
              { playerId: regUsers[0]!.playerId, nickname: regUsers[0]!.playerId, seat: 0, heroId: 3 },
              { playerId: regUsers[1]!.playerId, nickname: regUsers[1]!.playerId, seat: 1, heroId: 1 },
              { playerId: 'ai_bot_1', nickname: '爱麻鹅A', seat: 2, heroId: 5 },
            ],
          }),
        });
        const rs = encodeServerPacket({
          msgId: MsgId.S_ROOM_STATE,
          body: RoomProto.RoomStateNotify.create({
            roomId: 'room_nick_test',
            mode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
            seats: [
              {
                seat: 0,
                playerId: regUsers[0]!.playerId,
                nickname: regUsers[0]!.playerId,
                heroId: 3,
                ready: true,
                connected: true,
              },
              {
                seat: 1,
                playerId: regUsers[1]!.playerId,
                nickname: regUsers[1]!.playerId,
                heroId: 1,
                ready: true,
                connected: true,
              },
              {
                seat: 2,
                playerId: 'ai_bot_1',
                nickname: '爱麻鹅A',
                heroId: 5,
                ready: true,
                connected: true,
              },
            ],
          }),
        });
        sock.write(Buffer.concat([mf, rs]));
      });
    });
    await new Promise<void>((resolve) => customTcp.listen(0, '127.0.0.1', () => resolve()));
    const tcpAddr = customTcp.address() as net.AddressInfo;

    try {
      gateway = new WsTcpGateway(makeAuthConfig(tcpAddr.port, { authRequired: false }));
      const wsAddr = await gateway.start();

      const u1 = await httpJson(wsAddr.port, 'POST', '/api/auth/register', {
        body: { username: 'nick_alpha', password: 'password-1234', nickname: '麻神小明' },
      });
      const u2 = await httpJson(wsAddr.port, 'POST', '/api/auth/register', {
        body: { username: 'nick_beta', password: 'password-1234', nickname: '雀圣小红' },
      });
      assert.equal(u1.status, 200);
      assert.equal(u2.status, 200);
      regUsers.push(
        { playerId: u1.json.profile.playerId, nickname: '麻神小明' },
        { playerId: u2.json.profile.playerId, nickname: '雀圣小红' },
      );

      // AuthService helper check
      const auth = gateway.getAuthService()!;
      assert.equal(auth.resolveNickname(regUsers[0]!.playerId), '麻神小明');
      assert.equal(auth.resolveNickname('ai_bot_1'), null);

      // HTTP fallback endpoint check
      const lookup = await httpJson(
        wsAddr.port,
        'GET',
        `/api/auth/nicknames?ids=${encodeURIComponent(`${regUsers[0]!.playerId},${regUsers[1]!.playerId},ai_bot_1`)}`,
      );
      assert.equal(lookup.status, 200);
      assert.deepEqual(lookup.json.nicknames, {
        [regUsers[0]!.playerId]: '麻神小明',
        [regUsers[1]!.playerId]: '雀圣小红',
      });

      // Gateway WS frame rewrite check (both S_MATCH_FOUND and S_ROOM_STATE)
      const ws = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws`);
      await new Promise<void>((resolve) => ws.once('open', () => resolve()));

      const frames: Uint8Array[] = [];
      const gotTwo = new Promise<void>((resolve) => {
        ws.on('message', (data: WebSocket.RawData) => {
          frames.push(new Uint8Array(data as Buffer));
          if (frames.length >= 2) resolve();
        });
      });
      ws.send(
        encodeClientPacket({
          msgId: MsgId.C_PING,
          body: LoginProto.Ping.create({ clientTimeMs: 1n }),
        }),
      );
      await gotTwo;

      const mfPkt = decodeServerPacket(frames[0]!);
      assert.equal(mfPkt.msgId, MsgId.S_MATCH_FOUND);
      if (mfPkt.msgId === MsgId.S_MATCH_FOUND) {
        assert.equal(mfPkt.body.players[0]!.nickname, '麻神小明');
        assert.equal(mfPkt.body.players[1]!.nickname, '雀圣小红');
        assert.equal(mfPkt.body.players[2]!.nickname, '爱麻鹅A');
      }

      const rsPkt = decodeServerPacket(frames[1]!);
      assert.equal(rsPkt.msgId, MsgId.S_ROOM_STATE);
      if (rsPkt.msgId === MsgId.S_ROOM_STATE) {
        assert.equal(rsPkt.body.seats[0]!.nickname, '麻神小明');
        assert.equal(rsPkt.body.seats[1]!.nickname, '雀圣小红');
        assert.equal(rsPkt.body.seats[2]!.nickname, '爱麻鹅A');
      }

      ws.close();
    } finally {
      await new Promise<void>((resolve) => customTcp.close(() => resolve()));
    }
  });
});

import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import WebSocket from 'ws';
import {
  CommonProto,
  decodeServerPacket,
  encodeClientPacket,
  LoginProto,
  MsgId,
} from '@mahjong-web/shared';
import type { GatewayConfig } from './config.js';
import { WsTcpGateway } from './gateway.js';
import { MockMahjongTcpServer } from './mockTcpServer.js';

function makeConfig(tcpPort: number, overrides: Partial<GatewayConfig> = {}): GatewayConfig {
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
    authEnabled: false,
    authRequired: false,
    authDbPath: ':memory:',
    jwtSecret: 'test-secret-0123456789abcdef',
    cookieSecureMode: 'never',
    accessTokenTtlSec: 900,
    refreshTokenTtlSec: 86400,
    wsTicketTtlSec: 30,
    authRateLimitRelaxed: true,
    ...overrides,
  };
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

describe('WsTcpGateway Integration', () => {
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

  it('bridges LoginReq/LoginResp (5 HeroConfig), Ping/Pong (monotonic BigInt), and /healthz', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpAddr = await mockTcp.start();
    gateway = new WsTcpGateway(makeConfig(tcpAddr.port));
    const wsAddr = await gateway.start();

    const ws = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    // 1) Register new account
    const loginPromise = nextBinaryMessage(ws);
    ws.send(
      encodeClientPacket({
        msgId: MsgId.C_LOGIN_REQ,
        body: LoginProto.LoginReq.create({
          account: 'web_tester_01',
          token: '',
          clientVer: 'web-0.1.0',
          isNewAccount: true,
        }),
      }),
    );
    const loginResp = decodeServerPacket(await loginPromise);
    assert.equal(loginResp.msgId, MsgId.S_LOGIN_RESP);
    if (loginResp.msgId === MsgId.S_LOGIN_RESP) {
      assert.equal(loginResp.body.code, CommonProto.ErrorCode.ERR_OK);
      assert.equal(loginResp.body.playerId, 'web_tester_01');
      assert.equal(loginResp.body.heroes.length, 5);
      assert.equal(loginResp.body.heroes[2]?.name, '咯哒');
    }

    // 2) Ping/Pong with monotonic BigInt timestamp
    const pongPromise = nextBinaryMessage(ws);
    ws.send(
      encodeClientPacket({
        msgId: MsgId.C_PING,
        body: LoginProto.Ping.create({ clientTimeMs: 55555n }),
      }),
    );
    const pongResp = decodeServerPacket(await pongPromise);
    assert.equal(pongResp.msgId, MsgId.S_PONG);
    if (pongResp.msgId === MsgId.S_PONG) {
      assert.equal(pongResp.body.clientTimeMs, 55555n);
      assert.ok(pongResp.body.serverTimeMs >= 100_000n);
    }

    // 3) Check /healthz
    const healthJson = await new Promise<string>((resolve, reject) => {
      http.get(`http://127.0.0.1:${wsAddr.port}/healthz`, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve(body));
      }).on('error', reject);
    });
    const health = JSON.parse(healthJson);
    assert.equal(health.status, 'ok');
    assert.equal(health.stats.activeConnections, 1);
    assert.equal(health.stats.framesClientToServer, 2);
    assert.equal(health.stats.framesServerToClient, 2);

    ws.close();
  });

  it('delivers S_KICK before closing WS when upstream kicks and closes TCP', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpAddr = await mockTcp.start();
    gateway = new WsTcpGateway(makeConfig(tcpAddr.port));
    const wsAddr = await gateway.start();

    const ws = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws`);
    await new Promise<void>((resolve) => ws.once('open', () => resolve()));

    const kickPromise = nextBinaryMessage(ws);
    const closePromise = new Promise<number>((resolve) => ws.once('close', (code) => resolve(code)));

    ws.send(
      encodeClientPacket({
        msgId: MsgId.C_LOGIN_REQ,
        body: LoginProto.LoginReq.create({
          account: '__kick_test__',
          isNewAccount: false,
        }),
      }),
    );

    const kick = decodeServerPacket(await kickPromise);
    assert.equal(kick.msgId, MsgId.S_KICK);
    if (kick.msgId === MsgId.S_KICK) {
      assert.equal(kick.body.reason, LoginProto.KickNotify_Reason.KICK_DUPLICATE_LOGIN);
    }
    const closeCode = await closePromise;
    assert.equal(closeCode, 1000);
  });

  it('enforces Origin allowlist and rejects non-binary frames', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpAddr = await mockTcp.start();
    gateway = new WsTcpGateway(
      makeConfig(tcpAddr.port, { allowedOrigins: ['https://game.example.com'] }),
    );
    const wsAddr = await gateway.start();

    // Forbidden origin -> 403
    await assert.rejects(async () => {
      await new Promise<void>((resolve, reject) => {
        const badWs = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws`, {
          headers: { Origin: 'https://evil.example.com' },
        });
        badWs.once('open', () => resolve());
        badWs.once('error', reject);
      });
    });

    // Allowed origin -> connects, but sending text frame closes with 1003
    const goodWs = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws`, {
      headers: { Origin: 'https://game.example.com' },
    });
    await new Promise<void>((resolve, reject) => {
      goodWs.once('open', () => resolve());
      goodWs.once('error', reject);
    });
    const closeCode = await new Promise<number>((resolve) => {
      goodWs.once('close', (code) => resolve(code));
      goodWs.send('plaintext-not-allowed');
    });
    assert.equal(closeCode, 1003);
  });
});

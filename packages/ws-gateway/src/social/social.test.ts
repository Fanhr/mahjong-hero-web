import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import Database from 'better-sqlite3';
import WebSocket from 'ws';
import {
  CommonProto,
  decodeServerPacket,
  encodeClientPacket,
  encodeServerPacket,
  GameStateProto,
  LoginProto,
  MatchProto,
  MsgId,
} from '@mahjong-web/shared';
import { AuthDatabase } from '../auth/authDb.js';
import { AuthError, AuthService } from '../auth/authService.js';
import type { GatewayConfig } from '../config.js';
import { WsTcpGateway } from '../gateway.js';
import { MockMahjongTcpServer } from '../mockTcpServer.js';
import { FriendRoomService } from './friendRoomService.js';
import { PresenceTracker } from './presenceTracker.js';
import { SocialService } from './socialService.js';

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
    authEnabled: true,
    authRequired: true,
    authDbPath: ':memory:',
    jwtSecret: 'social-test-secret-0123456789abcdef0123456789abcdef',
    cookieSecureMode: 'never',
    cookieSameSite: 'lax',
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
}

function httpJson(
  port: number,
  method: string,
  reqPath: string,
  opts: { body?: unknown; token?: string; headers?: Record<string, string> } = {},
): Promise<HttpResp> {
  return new Promise((resolve, reject) => {
    const raw = opts.body !== undefined ? JSON.stringify(opts.body) : '';
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    if (opts.body !== undefined) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = String(Buffer.byteLength(raw));
    }
    if (opts.token) headers.authorization = `Bearer ${opts.token}`;

    const req = http.request({ host: '127.0.0.1', port, method, path: reqPath, headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          json: data ? (JSON.parse(data) as Record<string, any>) : {},
        });
      });
    });
    req.on('error', reject);
    if (raw) req.write(raw);
    req.end();
  });
}

function makeAuthService(): AuthService {
  return new AuthService({
    dbPath: ':memory:',
    jwtSecret: 'unit-social-secret-0123456789abcdef0123456789abcdef',
    accessTokenTtlSec: 900,
    refreshTokenTtlSec: 86400,
    wsTicketTtlSec: 30,
    rateLimitRelaxed: true,
  });
}

async function createUser(auth: AuthService, username: string, nickname: string) {
  return auth.register(username, 'strong-pass-123', nickname, { ip: '127.0.0.1', userAgent: 'test' });
}

describe('Social, StudentCode & FriendRoom Backend', () => {
  let mockTcp: MockMahjongTcpServer | null = null;
  let gateway: WsTcpGateway | null = null;
  const tempDirs: string[] = [];

  afterEach(async () => {
    if (gateway) {
      await gateway.stop();
      gateway = null;
    }
    if (mockTcp) {
      await mockTcp.stop();
      mockTcp = null;
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('migrates legacy users table idempotently, assigns vanity UID to registered user and random UID to guests', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-auth-migrate-'));
    tempDirs.push(dir);
    const dbPath = path.join(dir, 'legacy.db');

    // Create legacy schema without student_code column or social tables
    const raw = new Database(dbPath);
    raw.exec(`
      CREATE TABLE users (
        player_id       TEXT PRIMARY KEY,
        nickname        TEXT NOT NULL,
        discriminator   TEXT NOT NULL,
        account_type    TEXT NOT NULL DEFAULT 'guest',
        status          TEXT NOT NULL DEFAULT 'active',
        ban_reason      TEXT,
        ban_until_ms    INTEGER,
        cpp_provisioned INTEGER NOT NULL DEFAULT 0,
        created_at_ms   INTEGER NOT NULL,
        updated_at_ms   INTEGER NOT NULL,
        last_login_ms   INTEGER NOT NULL
      );
      INSERT INTO users VALUES
        ('u_legacy1', '老玩家A', '0123', 'registered', 'active', NULL, NULL, 1, 1000, 1000, 1000),
        ('u_legacy2', '老玩家B', '4567', 'guest', 'active', NULL, NULL, 0, 2000, 2000, 2000),
        ('u_legacy3', '老玩家C', '8901', 'guest', 'active', NULL, NULL, 0, 3000, 3000, 3000);
    `);
    raw.close();

    // First migration run
    const migrated1 = new AuthDatabase(dbPath);
    const u1 = migrated1.findUserById('u_legacy1')!;
    const u2 = migrated1.findUserById('u_legacy2')!;
    const u3 = migrated1.findUserById('u_legacy3')!;
    assert.equal(u1.student_code, '001001');
    assert.match(u2.student_code, /^[1-9]\d{5}$/);
    assert.match(u3.student_code, /^[1-9]\d{5}$/);
    const codes = [u1.student_code, u2.student_code, u3.student_code];
    assert.equal(new Set(codes).size, 3);
    migrated1.close();

    // Second open must be idempotent and preserve assigned codes (including leading-zero vanity UID)
    const migrated2 = new AuthDatabase(dbPath);
    assert.equal(migrated2.findUserById('u_legacy1')!.student_code, '001001');
    assert.equal(migrated2.findUserById('u_legacy2')!.student_code, u2.student_code);
    assert.equal(migrated2.findUserById('u_legacy3')!.student_code, u3.student_code);
    migrated2.close();

    // Check unique index exists
    const verifyRaw = new Database(dbPath);
    const indexes = verifyRaw.pragma('index_list(users)') as Array<{ name: string; unique: number }>;
    assert.ok(indexes.some((i) => i.name === 'idx_users_student_code' && i.unique === 1));
    verifyRaw.close();
  });

  it('allocates sequential vanity UIDs 001001..001100 to first 100 registered users, upgrades guests, and resolves strictly by 6-digit UID', async () => {
    const auth = makeAuthService();
    try {
      const a = await createUser(auth, 'alpha', 'HeroAlpha');
      assert.equal(a.profile.studentCode, '001001');
      assert.equal(a.profile.displayName, 'HeroAlpha');
      assert.ok(a.profile.playerId.startsWith('u_'));

      // Guest receives random 6-digit non-vanity UID
      const guest = auth.createGuest({ ip: '127.0.0.1', userAgent: 'test' });
      assert.match(guest.profile.studentCode, /^[1-9]\d{5}$/);
      assert.equal(guest.profile.displayName, guest.profile.nickname);

      // Upgrading guest assigns next available vanity UID while preserving playerId
      const upgraded = await auth.upgradeGuest(
        guest.profile.playerId,
        'guest_upgraded',
        'strong-pass-123',
        '转正雀士',
        { ip: '127.0.0.1', userAgent: 'test' },
      );
      assert.equal(upgraded.playerId, guest.profile.playerId);
      assert.equal(upgraded.studentCode, '001002');
      assert.equal(upgraded.displayName, '转正雀士');

      // Pure 6-digit UID lookups succeed (both vanity with leading zeros and random)
      assert.equal(auth.resolveUserByFriendQuery('001001').player_id, a.profile.playerId);
      assert.equal(auth.resolveUserByFriendQuery('001002').player_id, upgraded.playerId);

      // Rejects #, fullwidth ＃, nickname#code, legacy 4-digit discriminator, wrong length, and text
      assert.throws(() => auth.resolveUserByFriendQuery('#001001'), AuthError);
      assert.throws(() => auth.resolveUserByFriendQuery('＃001001'), AuthError);
      assert.throws(() => auth.resolveUserByFriendQuery('HeroAlpha#001001'), AuthError);
      assert.throws(() => auth.resolveUserByFriendQuery(`heroalpha#${a.profile.discriminator}`), AuthError);
      assert.throws(() => auth.resolveUserByFriendQuery('   '), AuthError);
      assert.throws(() => auth.resolveUserByFriendQuery('123'), AuthError);
      assert.throws(() => auth.resolveUserByFriendQuery('onlyname'), AuthError);
      assert.throws(
        () => auth.resolveUserByFriendQuery('001999'),
        (err: unknown) => err instanceof AuthError && err.statusCode === 404,
      );

      // Fill remaining 98 vanity slots (001003..001100), then confirm 101st falls back to random 6-digit UID
      for (let idx = 3; idx <= 100; idx++) {
        const u = await createUser(auth, `early_${idx}`, `早鸟${idx}`);
        assert.equal(u.profile.studentCode, String(1000 + idx).padStart(6, '0'));
      }
      const user101 = await createUser(auth, 'user_101', '第101位');
      assert.match(user101.profile.studentCode, /^[1-9]\d{5}$/);
      assert.equal(auth.resolveUserByFriendQuery(user101.profile.studentCode).player_id, user101.profile.playerId);
    } finally {
      auth.close();
    }
  });

  it('handles PresenceTracker deduplication, 5s online-count cache, and 20s heartbeat staleness', () => {
    const tracker = new PresenceTracker();
    const t0 = 1_000_000;

    tracker.onConnectionOpen(1, 'u_a');
    tracker.onConnectionOpen(2, 'u_a'); // duplicate tab for u_a
    tracker.onConnectionOpen(3, null); // anonymous WS
    tracker.recordHeartbeat('u_a', 'lobby', t0);
    tracker.recordHeartbeat('u_b', 'room', t0);
    tracker.recordHeartbeat('u_c', 'battle', t0);

    // Deduplicated: u_a, u_b, u_c + 1 anon = 4
    const count1 = tracker.getOnlineCount(t0);
    assert.equal(count1.onlineCount, 4);

    // Within 5s cache window -> still returns cached value (4) even after u_d arrives
    tracker.recordHeartbeat('u_d', 'lobby', t0 + 2_000);
    assert.equal(tracker.getOnlineCount(t0 + 4_999).onlineCount, 4);

    // At 5s cache refreshes -> now 5
    assert.equal(tracker.getOnlineCount(t0 + 5_000).onlineCount, 5);

    assert.equal(tracker.getPlayerStatus('u_a', t0 + 10_000), 'online');
    assert.equal(tracker.getPlayerStatus('u_b', t0 + 10_000), 'in_room');
    assert.equal(tracker.getPlayerStatus('u_c', t0 + 10_000), 'in_battle');
    assert.equal(tracker.getPlayerStatus('u_a', t0 + 10_000, true), 'in_room');

    // After >20s stale heartbeat: u_a stays online (active WS), u_b/u_c/u_d go offline
    assert.equal(tracker.getPlayerStatus('u_a', t0 + 25_000), 'online');
    assert.equal(tracker.getPlayerStatus('u_b', t0 + 25_000), 'offline');
    assert.equal(tracker.getPlayerStatus('u_c', t0 + 25_000), 'offline');

    // Closing both WS for u_a marks u_a offline
    tracker.onConnectionClose(1);
    assert.equal(tracker.getPlayerStatus('u_a', t0 + 25_000), 'online');
    tracker.onConnectionClose(2);
    assert.equal(tracker.getPlayerStatus('u_a', t0 + 25_000), 'offline');
  });

  it('auto-accepts mutual friend requests, sorts friends by status, and blocks self/duplicate', async () => {
    const auth = makeAuthService();
    const presence = new PresenceTracker();
    const social = new SocialService(auth, presence);
    try {
      const a = await createUser(auth, 'user_a', '雀士甲');
      const b = await createUser(auth, 'user_b', '雀士乙');
      const c = await createUser(auth, 'user_c', '雀士丙');
      const d = await createUser(auth, 'user_d', '雀士丁');

      // Self-add rejected
      assert.throws(
        () => social.sendFriendRequest(a.profile.playerId, a.profile.studentCode),
        (err: unknown) => err instanceof AuthError && err.statusCode === 400,
      );

      // A -> B pending
      const r1 = social.sendFriendRequest(a.profile.playerId, b.profile.studentCode);
      assert.equal(r1.status, 'pending');
      assert.equal(social.countPendingIncoming(b.profile.playerId), 1);

      // Duplicate A -> B rejected
      assert.throws(
        () => social.sendFriendRequest(a.profile.playerId, b.profile.studentCode),
        (err: unknown) => err instanceof AuthError && err.statusCode === 409,
      );

      // Reverse B -> A auto-accepts both directions!
      const r2 = social.sendFriendRequest(b.profile.playerId, a.profile.studentCode);
      assert.equal(r2.status, 'accepted');
      assert.equal(social.countPendingIncoming(b.profile.playerId), 0);
      assert.equal(social.areFriends(a.profile.playerId, b.profile.playerId), true);

      // Already friends rejected
      assert.throws(
        () => social.sendFriendRequest(a.profile.playerId, b.profile.studentCode),
        (err: unknown) => err instanceof AuthError && err.statusCode === 409,
      );

      // Add C (in_battle) and D (online idle), keep B offline
      social.sendFriendRequest(a.profile.playerId, c.profile.studentCode);
      const cIn = social.listFriendsPayload(c.profile.playerId).incomingRequests[0]!;
      social.respondFriendRequest(c.profile.playerId, cIn.id, true);

      social.sendFriendRequest(a.profile.playerId, d.profile.studentCode);
      const dIn = social.listFriendsPayload(d.profile.playerId).incomingRequests[0]!;
      social.respondFriendRequest(d.profile.playerId, dIn.id, true);

      const nowMs = Date.now();
      presence.recordHeartbeat(c.profile.playerId, 'battle', nowMs);
      presence.recordHeartbeat(d.profile.playerId, 'lobby', nowMs);

      const list = social.listFriendsPayload(a.profile.playerId, nowMs);
      assert.deepEqual(
        list.friends.map((f) => [f.playerId, f.status]),
        [
          [d.profile.playerId, 'online'],
          [c.profile.playerId, 'in_battle'],
          [b.profile.playerId, 'offline'],
        ],
      );

      // Remove and re-add B
      social.removeFriend(a.profile.playerId, b.profile.playerId);
      assert.equal(social.areFriends(a.profile.playerId, b.profile.playerId), false);
      const reReq = social.sendFriendRequest(a.profile.playerId, b.profile.studentCode);
      assert.equal(reReq.status, 'pending');
    } finally {
      auth.close();
    }
  });

  it('supports friend room CRUD, kick, host transfer, invite validation/expiry, auto-join, and launchToken grace', async () => {
    const auth = makeAuthService();
    const presence = new PresenceTracker();
    const social = new SocialService(auth, presence);
    const rooms = new FriendRoomService(auth, presence, social);
    social.setFriendRoomCodeResolver((pid) => rooms.getPlayerRoomCode(pid));

    try {
      const host = await createUser(auth, 'fr_host', '房主');
      const p2 = await createUser(auth, 'fr_p2', '好友二');
      const p3 = await createUser(auth, 'fr_p3', '好友三');
      const stranger = await createUser(auth, 'fr_stranger', '路人');

      // Befriend host <-> p2 and host <-> p3
      social.sendFriendRequest(host.profile.playerId, p2.profile.studentCode);
      social.sendFriendRequest(p2.profile.playerId, host.profile.studentCode);
      social.sendFriendRequest(host.profile.playerId, p3.profile.studentCode);
      social.sendFriendRequest(p3.profile.playerId, host.profile.studentCode);

      const t0 = 2_000_000;
      presence.recordHeartbeat(host.profile.playerId, 'lobby', t0);
      presence.recordHeartbeat(p2.profile.playerId, 'lobby', t0);
      presence.recordHeartbeat(p3.profile.playerId, 'battle', t0);
      presence.recordHeartbeat(stranger.profile.playerId, 'lobby', t0);

      // Create room
      const room = rooms.createRoom(host.profile.playerId, 3, t0);
      assert.match(room.code, /^[1-9]\d{5}$/);
      assert.equal(room.hostPlayerId, host.profile.playerId);
      assert.equal(room.members[0]!.ready, true);
      assert.equal(room.members[0]!.isHost, true);

      // Non-friend invite blocked
      assert.throws(
        () => rooms.sendInvite(host.profile.playerId, room.code, stranger.profile.playerId, t0),
        (err: unknown) => err instanceof AuthError && err.statusCode === 403,
      );

      // In-battle invite blocked with exact message
      assert.throws(
        () => rooms.sendInvite(host.profile.playerId, room.code, p3.profile.playerId, t0),
        (err: unknown) =>
          err instanceof AuthError &&
          err.statusCode === 409 &&
          err.message === '对方正在对局中，暂时无法邀请',
      );

      // Offline invite blocked with exact message
      assert.throws(
        () => rooms.sendInvite(host.profile.playerId, room.code, p2.profile.playerId, t0 + 25_000),
        (err: unknown) =>
          err instanceof AuthError &&
          err.statusCode === 409 &&
          err.message === '对方当前不在线',
      );

      // Online invite succeeds and expires after 60s
      const inv1 = rooms.sendInvite(host.profile.playerId, room.code, p2.profile.playerId, t0);
      assert.equal(inv1.expiresAtMs, t0 + 60_000);
      assert.equal(rooms.listPendingInvites(p2.profile.playerId, t0 + 1_000).length, 1);
      assert.equal(rooms.getCurrentRoom(host.profile.playerId, t0 + 1_000)!.pendingInvitedIds[0], p2.profile.playerId);
      assert.equal(rooms.listPendingInvites(p2.profile.playerId, t0 + 60_001).length, 0);

      // Re-invite & accept -> auto-joins
      const inv2 = rooms.sendInvite(host.profile.playerId, room.code, p2.profile.playerId, t0 + 1_000);
      const joinedRes = rooms.respondInvite(p2.profile.playerId, inv2.inviteId, true, 5, t0 + 2_000);
      assert.equal(joinedRes.ok, true);
      assert.equal(joinedRes.room!.members.length, 2);
      assert.equal(joinedRes.room!.members[1]!.ready, false);
      assert.equal(joinedRes.room!.pendingInvitedIds.length, 0);

      // Start blocked while p2 unready
      assert.throws(
        () => rooms.startRoom(host.profile.playerId, room.code, t0 + 3_000),
        (err: unknown) => err instanceof AuthError && err.statusCode === 409,
      );

      // Non-host cannot kick or start
      assert.throws(
        () => rooms.kickMember(p2.profile.playerId, room.code, host.profile.playerId, t0 + 3_000),
        (err: unknown) => err instanceof AuthError && err.statusCode === 403,
      );
      assert.throws(
        () => rooms.startRoom(p2.profile.playerId, room.code, t0 + 3_000),
        (err: unknown) => err instanceof AuthError && err.statusCode === 403,
      );

      // Kick p2 works
      const afterKick = rooms.kickMember(host.profile.playerId, room.code, p2.profile.playerId, t0 + 4_000);
      assert.equal(afterKick.members.length, 1);
      assert.equal(rooms.getCurrentRoom(p2.profile.playerId, t0 + 4_000), null);

      // p2 & p3 rejoin; host leaves -> transfers host to p2
      rooms.joinRoom(p2.profile.playerId, room.code, 2, t0 + 5_000);
      rooms.joinRoom(p3.profile.playerId, room.code, 4, t0 + 5_100);
      const leaveRes = rooms.leaveRoom(host.profile.playerId, room.code, t0 + 6_000);
      assert.equal(leaveRes, null);
      const transferred = rooms.getCurrentRoom(p2.profile.playerId, t0 + 6_000)!;
      assert.equal(transferred.hostPlayerId, p2.profile.playerId);
      assert.equal(transferred.members.find((m) => m.playerId === p2.profile.playerId)!.ready, true);

      // p3 readies up -> p2 starts room -> launchToken format check
      rooms.updateMember(p3.profile.playerId, room.code, { ready: true }, t0 + 6_500);
      const launched = rooms.startRoom(p2.profile.playerId, room.code, t0 + 7_000);
      assert.equal(launched.status, 'launching');
      assert.match(launched.launchToken!, new RegExp(`^fr:${room.code}:2:[0-9a-f]{8}$`));

      // Launching room stays visible during 15s grace period
      assert.equal(rooms.getCurrentRoom(p3.profile.playerId, t0 + 17_000)!.launchToken, launched.launchToken);
      // Clearing p2 leaves p3 visible until p3 clears
      rooms.clearPlayerRoomOnMatchStart(p2.profile.playerId, t0 + 17_500);
      assert.equal(rooms.getCurrentRoom(p2.profile.playerId, t0 + 17_500), null);
      assert.equal(rooms.getCurrentRoom(p3.profile.playerId, t0 + 17_500)!.launchToken, launched.launchToken);
      rooms.clearPlayerRoomOnMatchStart(p3.profile.playerId, t0 + 18_000);
      assert.equal(rooms.getCurrentRoom(p3.profile.playerId, t0 + 18_000), null);
    } finally {
      auth.close();
    }
  });

  it('serves all social HTTP endpoints, CORS DELETE, and updates presence on WS match/gameOver', async () => {
    let customSockRef: net.Socket | null = null;
    const customTcp = net.createServer((sock) => {
      customSockRef = sock;
      sock.on('data', (chunk) => {
        // Respond to C_LOGIN_REQ with S_LOGIN_RESP ERR_OK
        const buf = new Uint8Array(chunk);
        const msgId = (buf[4]! << 8) | buf[5]!;
        if (msgId === MsgId.C_LOGIN_REQ) {
          sock.write(
            encodeServerPacket({
              msgId: MsgId.S_LOGIN_RESP,
              body: LoginProto.LoginResp.create({
                code: CommonProto.ErrorCode.ERR_OK,
                playerId: 'will_be_overwritten',
                account: { nickname: 'init', playerId: 'will_be_overwritten' },
              }),
            }),
          );
        }
      });
    });
    await new Promise<void>((resolve) => customTcp.listen(0, '127.0.0.1', () => resolve()));
    const tcpAddr = customTcp.address() as net.AddressInfo;

    try {
      gateway = new WsTcpGateway(makeConfig(tcpAddr.port));
      const wsAddr = await gateway.start();

      // CORS preflight allows DELETE
      const corsResp = await httpJson(wsAddr.port, 'OPTIONS', '/api/friends/u_x', {
        headers: { Origin: 'http://localhost:5173' },
      });
      assert.equal(corsResp.status, 204);
      assert.ok(String(corsResp.headers['access-control-allow-methods']).includes('DELETE'));

      // Public online-count endpoint (no auth)
      const oc0 = await httpJson(wsAddr.port, 'GET', '/api/social/online-count');
      assert.equal(oc0.status, 200);
      assert.equal(oc0.json.onlineCount, 0);

      // Register two users
      const u1 = await httpJson(wsAddr.port, 'POST', '/api/auth/register', {
        body: { username: 'http_u1', password: 'password-1234', nickname: '雀友一' },
      });
      const u2 = await httpJson(wsAddr.port, 'POST', '/api/auth/register', {
        body: { username: 'http_u2', password: 'password-1234', nickname: '雀友二' },
      });
      const t1 = u1.json.accessToken as string;
      const t2 = u2.json.accessToken as string;
      const p1 = u1.json.profile.playerId as string;
      const p2 = u2.json.profile.playerId as string;
      const c2 = u2.json.profile.studentCode as string;

      // Heartbeat + friend request flow
      const hb1 = await httpJson(wsAddr.port, 'POST', '/api/social/heartbeat', {
        token: t1,
        body: { screen: 'lobby' },
      });
      assert.equal(hb1.status, 200);
      assert.equal(hb1.json.pendingFriendRequests, 0);

      await httpJson(wsAddr.port, 'POST', '/api/social/heartbeat', {
        token: t2,
        body: { screen: 'lobby' },
      });

      const addReq = await httpJson(wsAddr.port, 'POST', '/api/friends/request', {
        token: t1,
        body: { query: c2 },
      });
      assert.equal(addReq.status, 200);
      assert.equal(addReq.json.status, 'pending');

      const f2List = await httpJson(wsAddr.port, 'GET', '/api/friends', { token: t2 });
      assert.equal(f2List.json.incomingRequests.length, 1);
      const reqId = f2List.json.incomingRequests[0].id as number;

      const acceptReq = await httpJson(wsAddr.port, 'POST', `/api/friends/requests/${reqId}/respond`, {
        token: t2,
        body: { accept: true },
      });
      assert.equal(acceptReq.status, 200);
      assert.equal(acceptReq.json.status, 'accepted');

      // Create friend room & invite via HTTP
      const createResp = await httpJson(wsAddr.port, 'POST', '/api/friend-rooms', {
        token: t1,
        body: { heroId: 3 },
      });
      assert.equal(createResp.status, 200);
      const code = createResp.json.room.code as string;

      const invResp = await httpJson(wsAddr.port, 'POST', `/api/friend-rooms/${code}/invite`, {
        token: t1,
        body: { targetPlayerId: p2 },
      });
      assert.equal(invResp.status, 200);
      const inviteId = invResp.json.invite.inviteId as string;

      const hb2 = await httpJson(wsAddr.port, 'POST', '/api/social/heartbeat', {
        token: t2,
        body: { screen: 'lobby' },
      });
      assert.equal(hb2.json.pendingInvites.length, 1);

      const joinResp = await httpJson(wsAddr.port, 'POST', `/api/friend-rooms/invites/${inviteId}/respond`, {
        token: t2,
        body: { accept: true, heroId: 1 },
      });
      assert.equal(joinResp.status, 200);
      assert.equal(joinResp.json.room.code, code);

      // Update ready & start
      await httpJson(wsAddr.port, 'PATCH', `/api/friend-rooms/${code}/me`, {
        token: t2,
        body: { ready: true },
      });
      const startResp = await httpJson(wsAddr.port, 'POST', `/api/friend-rooms/${code}/start`, {
        token: t1,
      });
      assert.equal(startResp.status, 200);
      assert.equal(startResp.json.room.status, 'launching');
      assert.match(startResp.json.room.launchToken, new RegExp(`^fr:${code}:2:[0-9a-f]{8}$`));

      // WS connect for u1 -> login -> receive S_MATCH_FOUND -> clears room & sets in_battle -> gameOver sets lobby
      const ticketResp = await httpJson(wsAddr.port, 'POST', '/api/auth/ws-ticket', { token: t1 });
      const ws = new WebSocket(`ws://127.0.0.1:${wsAddr.port}/ws?ticket=${ticketResp.json.ticket}`);
      await new Promise<void>((resolve) => ws.once('open', () => resolve()));

      const frames: Uint8Array[] = [];
      ws.on('message', (d: WebSocket.RawData) => frames.push(new Uint8Array(d as Buffer)));

      ws.send(
        encodeClientPacket({
          msgId: MsgId.C_LOGIN_REQ,
          body: LoginProto.LoginReq.create({ account: p1, isNewAccount: true }),
        }),
      );
      await new Promise((r) => setTimeout(r, 50));

      assert.ok(customSockRef);
      const customSock = customSockRef as net.Socket;
      customSock.write(
        encodeServerPacket({
          msgId: MsgId.S_MATCH_FOUND,
          body: MatchProto.MatchFoundNotify.create({
            roomId: 'fr_test',
            seat: 0,
            players: [
              { playerId: p1, nickname: p1, seat: 0, heroId: 3 },
              { playerId: p2, nickname: p2, seat: 1, heroId: 1 },
            ],
          }),
        }),
      );
      await new Promise((r) => setTimeout(r, 50));

      // Nickname rewrite still worked!
      const mfFrame = frames.find((f) => decodeServerPacket(f).msgId === MsgId.S_MATCH_FOUND);
      assert.ok(mfFrame);
      const mfPkt = decodeServerPacket(mfFrame!);
      if (mfPkt.msgId === MsgId.S_MATCH_FOUND) {
        assert.equal(mfPkt.body.players[0]!.nickname, '雀友一');
        assert.equal(mfPkt.body.players[1]!.nickname, '雀友二');
      }

      // u1 cleared from launching room and marked in_battle
      const cur1 = await httpJson(wsAddr.port, 'GET', '/api/friend-rooms/current', { token: t1 });
      assert.equal(cur1.json.room, null);
      assert.equal(gateway.getPresenceTracker().getPlayerStatus(p1), 'in_battle');

      // gameOver transitions u1 back to online (lobby)
      customSock.write(
        encodeServerPacket({
          msgId: MsgId.S_SERVER_MESSAGE,
          body: GameStateProto.ServerMessage.create({
            gameOver: GameStateProto.GameOverEvent.create({}),
          }),
        }),
      );
      await new Promise((r) => setTimeout(r, 50));
      assert.equal(gateway.getPresenceTracker().getPlayerStatus(p1), 'online');

      // Delete friend via DELETE endpoint
      const delResp = await httpJson(wsAddr.port, 'DELETE', `/api/friends/${p2}`, { token: t1 });
      assert.equal(delResp.status, 200);
      const f1After = await httpJson(wsAddr.port, 'GET', '/api/friends', { token: t1 });
      assert.equal(f1After.json.friends.length, 0);

      ws.close();
    } finally {
      await new Promise<void>((resolve) => customTcp.close(() => resolve()));
    }
  });
});

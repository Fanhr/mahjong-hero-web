import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import Database from 'better-sqlite3';
import { CommonProto, GameStateProto } from '@mahjong-web/shared';
import type { GatewayConfig } from '../config.js';
import { WsTcpGateway } from '../gateway.js';
import { MockMahjongTcpServer } from '../mockTcpServer.js';
import { PresenceTracker } from '../social/presenceTracker.js';
import { SocialService } from '../social/socialService.js';
import { AuthError, AuthService } from './authService.js';
import { DEFAULT_AVATAR_ID } from './avatarCatalog.js';

function makeAuthService(): AuthService {
  return new AuthService({
    dbPath: ':memory:',
    jwtSecret: 'unit-profile-secret-0123456789abcdef0123456789abcdef',
    accessTokenTtlSec: 900,
    refreshTokenTtlSec: 86400,
    wsTicketTtlSec: 30,
    rateLimitRelaxed: true,
  });
}

function makeGatewayConfig(tcpPort: number): GatewayConfig {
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
    jwtSecret: 'http-profile-secret-0123456789abcdef0123456789abcdef',
    cookieSecureMode: 'never',
    cookieSameSite: 'lax',
    accessTokenTtlSec: 900,
    refreshTokenTtlSec: 86400,
    wsTicketTtlSec: 30,
    authRateLimitRelaxed: true,
  };
}

function httpJson(
  port: number,
  method: string,
  reqPath: string,
  opts: { body?: unknown; token?: string } = {},
): Promise<{ status: number; json: Record<string, any> }> {
  return new Promise((resolve, reject) => {
    const raw = opts.body !== undefined ? JSON.stringify(opts.body) : '';
    const headers: Record<string, string> = {};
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
          json: data ? (JSON.parse(data) as Record<string, any>) : {},
        });
      });
    });
    req.on('error', reject);
    if (raw) req.write(raw);
    req.end();
  });
}

function makeSettleDetail(opts: {
  mySeat?: number;
  settleOrder: number;
  dealtDamageTotalX10: number;
  winCount: number;
  rankScore: number;
  wins?: GameStateProto.WinRecordDetail[];
}): GameStateProto.SettleDetail {
  return GameStateProto.SettleDetail.create({
    mySeat: opts.mySeat ?? 0,
    stats: [
      {
        seat: opts.mySeat ?? 0,
        settleOrder: opts.settleOrder,
        dealtDamageTotalX10: opts.dealtDamageTotalX10,
        winCount: opts.winCount,
        totalCoinEarned: 100n,
        rankScore: opts.rankScore,
      },
    ],
    myWinRecords: opts.wins ?? [],
    bestWinRecord: opts.wins?.[0],
  });
}

function makeWinRecord(opts: {
  roundIndex: number;
  totalFan: number;
  yakumanCount?: number;
  yaku: CommonProto.YakuId;
  damageX10: number;
}): GameStateProto.WinRecordDetail {
  return GameStateProto.WinRecordDetail.create({
    winnerSeat: 0,
    winType: CommonProto.WinType.WIN_TSUMO,
    roundIndex: opts.roundIndex,
    totalFan: opts.totalFan,
    yakumanCount: opts.yakumanCount ?? 0,
    dBaseX10: opts.damageX10,
    yakus: [{ yaku: opts.yaku, fan: opts.yakumanCount ? 0 : opts.totalFan }],
    damages: [{ targetSeat: 1, damageX10: opts.damageX10, hpAfterX10: 500, baseAfterSplitX10: opts.damageX10 }],
    hand: {
      handTiles: [
        { suit: CommonProto.Suit.SUIT_WAN, rank: 1, tileId: 1 },
        { suit: CommonProto.Suit.SUIT_WAN, rank: 2, tileId: 2 },
        { suit: CommonProto.Suit.SUIT_WAN, rank: 3, tileId: 3 },
      ],
      melds: [],
      winningTileId: 3,
      menzen: true,
      winningTile: { suit: CommonProto.Suit.SUIT_WAN, rank: 3, tileId: 3 },
    },
  });
}

describe('Personal Profile, Match History & Custom Avatars', () => {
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

  it('defaults to hero_3, permits 12 starter avatars, blocks locked avatars, and exposes avatarId to friends', async () => {
    const auth = makeAuthService();
    const presence = new PresenceTracker();
    const social = new SocialService(auth, presence);
    try {
      const a = await auth.register('alice_av', 'strong-pass-123', '爱丽丝', { ip: '127.0.0.1', userAgent: 't' });
      const b = await auth.register('bob_av', 'strong-pass-123', '鲍勃', { ip: '127.0.0.1', userAgent: 't' });
      assert.equal(a.profile.avatarId, DEFAULT_AVATAR_ID);

      const initialProfile = auth.getPersonalProfile(a.profile.playerId);
      assert.equal(initialProfile.avatars.unlockedIds.length, 12);
      assert.equal(initialProfile.avatars.catalog.length, 20);
      assert.equal(initialProfile.stats.rankedMatches, 0);
      assert.equal(initialProfile.stats.favoriteHeroId, null);

      // Starter hero & emote switching succeeds
      const updatedHero = auth.updateProfile(a.profile.playerId, { avatarId: 'hero_1' });
      assert.equal(updatedHero.avatarId, 'hero_1');
      const updatedEmote = auth.updateProfile(a.profile.playerId, { avatarId: 'emote_2_02' });
      assert.equal(updatedEmote.avatarId, 'emote_2_02');

      // Locked achievement avatars are rejected
      assert.throws(
        () => auth.updateProfile(a.profile.playerId, { avatarId: 'emote_1_03' }),
        (err: unknown) => err instanceof AuthError && err.statusCode === 403 && err.code === 'AVATAR_LOCKED',
      );
      assert.throws(
        () => auth.updateProfile(a.profile.playerId, { avatarId: 'emote_2_04' }),
        (err: unknown) => err instanceof AuthError && err.statusCode === 403 && err.code === 'AVATAR_LOCKED',
      );
      assert.throws(
        () => auth.updateProfile(a.profile.playerId, { avatarId: 'emote_1_09' }),
        (err: unknown) => err instanceof AuthError && err.statusCode === 400 && err.code === 'INVALID_AVATAR',
      );

      // Social friend list carries custom avatarId
      social.sendFriendRequest(a.profile.playerId, b.profile.studentCode);
      const bFriends = social.listFriendsPayload(b.profile.playerId);
      assert.equal(bFriends.incomingRequests[0]?.fromAvatarId, 'emote_2_02');
      social.respondFriendRequest(b.profile.playerId, bFriends.incomingRequests[0]!.id, true);
      const afterFriends = social.listFriendsPayload(b.profile.playerId);
      assert.equal(afterFriends.friends[0]?.avatarId, 'emote_2_02');
    } finally {
      auth.close();
    }
  });

  it('aggregates ranked stats, idempotently ignores duplicates/friend matches, records big hands, and unlocks tier-1 avatars', async () => {
    const auth = makeAuthService();
    try {
      const reg = await auth.register('stat_user', 'strong-pass-123', '统计员', { ip: '127.0.0.1', userAgent: 't' });
      const pid = reg.profile.playerId;

      // Ranked match 1 (hero 2, 1st place win, 3-fan big hand)
      auth.recordMatchSettlement({
        playerId: pid,
        roomId: 'room-r1',
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        heroId: 2,
        finishedAtMs: 1000,
        settleDetail: makeSettleDetail({
          settleOrder: 4,
          dealtDamageTotalX10: 420,
          winCount: 2,
          rankScore: 5,
          wins: [
            makeWinRecord({ roundIndex: 0, totalFan: 1, yaku: CommonProto.YakuId.YAKU_DUANYAO, damageX10: 100 }),
            makeWinRecord({ roundIndex: 1, totalFan: 3, yaku: CommonProto.YakuId.YAKU_HUNYISE, damageX10: 320 }),
          ],
        }),
      });

      // Duplicate roomId should be ignored (idempotent reconnect safety)
      auth.recordMatchSettlement({
        playerId: pid,
        roomId: 'room-r1',
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        heroId: 2,
        finishedAtMs: 1100,
        settleDetail: makeSettleDetail({
          settleOrder: 4,
          dealtDamageTotalX10: 999,
          winCount: 5,
          rankScore: 10,
        }),
      });

      // Friend room match should NOT count toward ranked stats or big hands
      auth.recordMatchSettlement({
        playerId: pid,
        roomId: 'room-friend',
        matchMode: CommonProto.MatchMode.MATCH_MODE_FRIEND,
        heroId: 4,
        finishedAtMs: 1500,
        settleDetail: makeSettleDetail({
          settleOrder: 4,
          dealtDamageTotalX10: 880,
          winCount: 1,
          rankScore: 0,
          wins: [
            makeWinRecord({ roundIndex: 0, totalFan: 6, yaku: CommonProto.YakuId.YAKU_QINGYISE, damageX10: 880 }),
          ],
        }),
      });

      // Ranked match 2 (hero 2, 2nd place loss)
      auth.recordMatchSettlement({
        playerId: pid,
        roomId: 'room-r2',
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        heroId: 2,
        finishedAtMs: 2000,
        settleDetail: makeSettleDetail({
          settleOrder: 3,
          dealtDamageTotalX10: 180,
          winCount: 1,
          rankScore: 2,
        }),
      });

      // Ranked match 3 (hero 1, 3rd place loss, yakuman!)
      auth.recordMatchSettlement({
        playerId: pid,
        roomId: 'room-r3',
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        heroId: 1,
        finishedAtMs: 3000,
        settleDetail: makeSettleDetail({
          settleOrder: 2,
          dealtDamageTotalX10: 750,
          winCount: 1,
          rankScore: 8,
          wins: [
            makeWinRecord({
              roundIndex: 0,
              totalFan: 0,
              yakumanCount: 1,
              yaku: CommonProto.YakuId.YAKU_DASANYUAN,
              damageX10: 750,
            }),
          ],
        }),
      });

      const prof = auth.getPersonalProfile(pid);
      assert.equal(prof.stats.rankedMatches, 3);
      assert.equal(prof.stats.rankedWins, 1);
      assert.equal(prof.stats.recentSampleSize, 3);
      assert.equal(prof.stats.recentWins, 1);
      assert.equal(prof.stats.recentTop2, 2);
      assert.equal(prof.stats.recentWinRatePct, 33.3);
      assert.equal(prof.stats.recentTop2RatePct, 66.7);
      assert.equal(prof.stats.totalWinCount, 4);
      assert.equal(prof.stats.maxDealtDamageX10, 750);
      assert.equal(prof.stats.favoriteHeroId, 2);

      // Only big hands (>= 3 fan or yakuman) from ranked matches
      assert.equal(prof.isFallbackHands, false);
      assert.equal(prof.recentBigHands.length, 2);
      assert.equal(prof.recentBigHands[0]?.yakumanCount, 1);
      assert.equal(prof.recentBigHands[0]?.yakus[0]?.name, '大三元');
      assert.equal(prof.recentBigHands[1]?.totalFan, 3);
      assert.equal(prof.recentBigHands[1]?.yakus[0]?.name, '混一色');

      // Tier-1 avatars (3 ranked matches) are now unlocked! Tier-2 (10 matches) remain locked
      assert.equal(prof.avatars.unlockedIds.length, 16);
      assert.equal(prof.profile.unseenAvatarCount, 4);
      assert.equal(prof.avatars.newlyUnlockedIds.length, 4);
      assert.equal(auth.getUnseenAvatarCount(pid), 4);
      const equipped = auth.updateProfile(pid, { avatarId: 'emote_1_03' });
      assert.equal(equipped.avatarId, 'emote_1_03');
      // Selecting one newly unlocked avatar clears only its red dot
      assert.equal(equipped.unseenAvatarCount, 3);
      const cleared = auth.markAvatarsSeen(pid);
      assert.equal(cleared.unseenAvatarCount, 0);
      assert.equal(auth.getUnseenAvatarCount(pid), 0);
      assert.throws(
        () => auth.updateProfile(pid, { avatarId: 'emote_1_04' }),
        (err: unknown) =>
          err instanceof AuthError && err.code === 'AVATAR_LOCKED' && err.message === '暂未获得该头像',
      );
    } finally {
      auth.close();
    }
  });

  it('enforces hardened password rules (8~24 chars, ASCII allowlist, letters+digits, weak blocklist)', async () => {
    const auth = makeAuthService();
    try {
      const meta = { ip: '127.0.0.1', userAgent: 't' };
      const badPasswords: Array<[string, string]> = [
        ['12345678', 'pure digits'],
        ['abcdefgh', 'pure letters'],
        ['Ab1'.repeat(9), 'over 24 chars'],
        ["Pass123' OR 1=1", 'SQL/space chars'],
        ['Pass 1234', 'space char'],
        ['password123', 'common blocklist'],
        ['abc12345', 'common blocklist'],
        ['aa11aa11', 'low unique chars (<4)'],
        ['user2026', 'same as username'],
      ];
      for (const [pwd, reason] of badPasswords) {
        await assert.rejects(
          () => auth.register('user2026', pwd, '安全测试', meta),
          (err: unknown) => err instanceof AuthError && err.code === 'INVALID_PASSWORD',
          `should reject ${reason}: ${pwd}`,
        );
      }

      const ok = await auth.register('user2026', 'Hero!2026Pass', '安全达人', meta);
      assert.equal(ok.profile.accountType, 'registered');
    } finally {
      auth.close();
    }
  });

  it('reclaims inactive disposable guest UIDs without touching registered accounts or re-allocating on restart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-guest-reclaim-'));
    const dbPath = path.join(tmpDir, 'auth.sqlite');
    const auth = new AuthService({
      dbPath,
      jwtSecret: 'reclaim-test-secret-0123456789abcdef0123456789abcdef',
      accessTokenTtlSec: 900,
      refreshTokenTtlSec: 86400,
      wsTicketTtlSec: 30,
      rateLimitRelaxed: true,
    });
    const meta = { ip: '127.0.0.1', userAgent: 't' };

    try {
      const gEmpty = auth.createGuest(meta);
      const gPlayed = auth.createGuest(meta);
      const reg = await auth.register('keep_me', 'SafePass2026', '常驻玩家', meta);

      // Give gPlayed one match record so it's protected by 30-day TTL
      auth.recordMatchSettlement({
        playerId: gPlayed.profile.playerId,
        roomId: 'guest-match-1',
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        heroId: 1,
        settleDetail: makeSettleDetail({
          settleOrder: 4,
          dealtDamageTotalX10: 200,
          winCount: 1,
          rankScore: 2,
        }),
      });

      const baseNow = Date.now();
      // Age all three accounts by 8 days and expire refresh sessions
      const rawDb = new Database(dbPath);
      const eightDaysAgo = baseNow - 8 * 24 * 60 * 60 * 1000;
      rawDb.prepare('UPDATE users SET last_login_ms = ?').run(eightDaysAgo);
      rawDb.prepare('UPDATE refresh_sessions SET expires_at_ms = ?').run(eightDaysAgo);
      rawDb.close();

      // At day 8: only empty throwaway guest is reclaimed
      const reclaimedDay8 = auth.reclaimInactiveGuests(baseNow);
      assert.equal(reclaimedDay8, 1);
      assert.equal(auth.getDatabase().findUserById(gEmpty.profile.playerId)?.status, 'deleted');
      assert.equal(auth.getDatabase().findUserById(gEmpty.profile.playerId)?.student_code, null);
      assert.equal(auth.getDatabase().studentCodeExists(gEmpty.profile.studentCode), false);
      assert.equal(auth.getDatabase().findUserById(gPlayed.profile.playerId)?.status, 'active');
      assert.equal(auth.getDatabase().findUserById(reg.profile.playerId)?.status, 'active');

      // At day 31: played guest is reclaimed, registered user untouched
      const rawDb2 = new Database(dbPath);
      const thirtyOneDaysAgo = baseNow - 31 * 24 * 60 * 60 * 1000;
      rawDb2.prepare('UPDATE users SET last_login_ms = ?').run(thirtyOneDaysAgo);
      rawDb2.close();

      const reclaimedDay31 = auth.reclaimInactiveGuests(baseNow);
      assert.equal(reclaimedDay31, 1);
      assert.equal(auth.getDatabase().findUserById(gPlayed.profile.playerId)?.status, 'deleted');
      assert.equal(auth.getDatabase().findUserById(gPlayed.profile.playerId)?.student_code, null);
      assert.equal(auth.getDatabase().findUserById(reg.profile.playerId)?.status, 'active');
      assert.equal(auth.getDatabase().findUserById(reg.profile.playerId)?.student_code, reg.profile.studentCode);
      auth.close();

      // Re-open DB (runs migrateStudentCodes): deleted guests must NOT receive UIDs again
      const auth2 = new AuthService({
        dbPath,
        jwtSecret: 'reclaim-test-secret-0123456789abcdef0123456789abcdef',
        accessTokenTtlSec: 900,
        refreshTokenTtlSec: 86400,
        wsTicketTtlSec: 30,
        rateLimitRelaxed: true,
      });
      assert.equal(auth2.getDatabase().findUserById(gEmpty.profile.playerId)?.student_code, null);
      assert.equal(auth2.getDatabase().findUserById(gPlayed.profile.playerId)?.student_code, null);
      assert.equal(auth2.getDatabase().findUserById(reg.profile.playerId)?.student_code, reg.profile.studentCode);
      auth2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('serves GET /api/me/profile, PATCH /api/me, POST /api/me/avatars/seen and heartbeat unseenAvatarCount over HTTP', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpPort = await mockTcp.start();
    gateway = new WsTcpGateway(makeGatewayConfig(tcpPort));
    const { port } = await gateway.start();

    const reg = await httpJson(port, 'POST', '/api/auth/register', {
      body: { username: 'http_prof', password: 'HeroPass2026', nickname: '档案侠' },
    });
    assert.equal(reg.status, 200);
    const token = reg.json.accessToken as string;
    const pid = reg.json.profile.playerId as string;
    assert.equal(reg.json.profile.avatarId, 'hero_3');

    const profileResp = await httpJson(port, 'GET', '/api/me/profile', { token });
    assert.equal(profileResp.status, 200);
    assert.equal(profileResp.json.profile.nickname, '档案侠');
    assert.equal(profileResp.json.avatars.unlockedIds.length, 12);
    assert.equal(profileResp.json.avatars.newlyUnlockedIds.length, 0);
    assert.equal('unlockLabel' in profileResp.json.avatars.catalog[0], false);

    // Record 3 ranked matches -> heartbeat reports 4 unseen newly unlocked avatars
    for (let i = 1; i <= 3; i++) {
      gateway.getAuthService()!.recordMatchSettlement({
        playerId: pid,
        roomId: `http-room-${i}`,
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        heroId: 3,
        settleDetail: makeSettleDetail({
          settleOrder: 4,
          dealtDamageTotalX10: 300,
          winCount: 1,
          rankScore: 3,
        }),
      });
    }
    const hb1 = await httpJson(port, 'POST', '/api/social/heartbeat', {
      token,
      body: { screen: 'lobby' },
    });
    assert.equal(hb1.status, 200);
    assert.equal(hb1.json.unseenAvatarCount, 4);

    const seenResp = await httpJson(port, 'POST', '/api/me/avatars/seen', { token, body: {} });
    assert.equal(seenResp.status, 200);
    assert.equal(seenResp.json.unseenAvatarCount, 0);

    const hb2 = await httpJson(port, 'POST', '/api/social/heartbeat', {
      token,
      body: { screen: 'lobby' },
    });
    assert.equal(hb2.status, 200);
    assert.equal(hb2.json.unseenAvatarCount, 0);

    const patchOk = await httpJson(port, 'PATCH', '/api/me', {
      token,
      body: { avatarId: 'emote_3_01' },
    });
    assert.equal(patchOk.status, 200);
    assert.equal(patchOk.json.profile.avatarId, 'emote_3_01');

    const patchLocked = await httpJson(port, 'PATCH', '/api/me', {
      token,
      body: { avatarId: 'emote_3_04' },
    });
    assert.equal(patchLocked.status, 403);
    assert.equal(patchLocked.json.code, 'AVATAR_LOCKED');
    assert.equal(patchLocked.json.message, '暂未获得该头像');
  });

  it('defaults new guests and registered accounts to onboardingCompleted=false', async () => {
    const auth = makeAuthService();
    try {
      const meta = { ip: '127.0.0.1', userAgent: 't' };
      const guest = auth.createGuest(meta);
      assert.equal(guest.profile.onboardingCompleted, false);
      assert.equal(auth.getProfile(guest.profile.playerId).onboardingCompleted, false);

      const reg = await auth.register('new_student', 'HeroPass2026', '新同学', meta);
      assert.equal(reg.profile.onboardingCompleted, false);
      assert.equal(auth.getProfile(reg.profile.playerId).onboardingCompleted, false);
    } finally {
      auth.close();
    }
  });

  it('migrates legacy SQLite DB without onboarding_completed by marking existing users completed', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-onboarding-mig-'));
    const dbPath = path.join(tmpDir, 'legacy.sqlite');
    try {
      const legacy = new Database(dbPath);
      legacy.exec(`
        CREATE TABLE users (
          player_id TEXT PRIMARY KEY,
          nickname TEXT NOT NULL,
          discriminator TEXT NOT NULL,
          student_code TEXT,
          avatar_id TEXT NOT NULL DEFAULT 'hero_3',
          seen_avatar_ids_json TEXT,
          account_type TEXT NOT NULL DEFAULT 'registered',
          status TEXT NOT NULL DEFAULT 'active',
          ban_reason TEXT,
          ban_until_ms INTEGER,
          cpp_provisioned INTEGER NOT NULL DEFAULT 0,
          created_at_ms INTEGER NOT NULL,
          updated_at_ms INTEGER NOT NULL,
          last_login_ms INTEGER NOT NULL
        );
      `);
      const now = Date.now();
      legacy
        .prepare(
          `INSERT INTO users (
            player_id, nickname, discriminator, student_code, account_type, status,
            created_at_ms, updated_at_ms, last_login_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('u_legacy_1', '老同学', '0001', '001001', 'registered', 'active', now, now, now);
      legacy.close();

      const auth1 = new AuthService({
        dbPath,
        jwtSecret: 'mig-test-secret-0123456789abcdef0123456789abcdef',
        accessTokenTtlSec: 900,
        refreshTokenTtlSec: 86400,
        wsTicketTtlSec: 30,
        rateLimitRelaxed: true,
      });
      assert.equal(auth1.getProfile('u_legacy_1').onboardingCompleted, true);
      const freshGuest = auth1.createGuest({ ip: '127.0.0.1', userAgent: 't' });
      assert.equal(freshGuest.profile.onboardingCompleted, false);
      auth1.close();

      // Re-open to verify migration is idempotent and does NOT overwrite brand-new user's false flag
      const auth2 = new AuthService({
        dbPath,
        jwtSecret: 'mig-test-secret-0123456789abcdef0123456789abcdef',
        accessTokenTtlSec: 900,
        refreshTokenTtlSec: 86400,
        wsTicketTtlSec: 30,
        rateLimitRelaxed: true,
      });
      assert.equal(auth2.getProfile('u_legacy_1').onboardingCompleted, true);
      assert.equal(auth2.getProfile(freshGuest.profile.playerId).onboardingCompleted, false);
      auth2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('persists onboarding completion via POST /api/me/onboarding/complete', async () => {
    mockTcp = new MockMahjongTcpServer();
    const tcpPort = await mockTcp.start();
    gateway = new WsTcpGateway(makeGatewayConfig(tcpPort));
    const { port } = await gateway.start();

    const unauth = await httpJson(port, 'POST', '/api/me/onboarding/complete', { body: {} });
    assert.equal(unauth.status, 401);

    const guest = await httpJson(port, 'POST', '/api/auth/guest', { body: {} });
    assert.equal(guest.status, 200);
    assert.equal(guest.json.profile.onboardingCompleted, false);
    const token = guest.json.accessToken as string;
    const pid = guest.json.profile.playerId as string;

    const completeResp = await httpJson(port, 'POST', '/api/me/onboarding/complete', { token, body: {} });
    assert.equal(completeResp.status, 200);
    assert.equal(completeResp.json.profile.onboardingCompleted, true);

    // Persists across /api/me and /api/me/profile fetches
    const meResp = await httpJson(port, 'GET', '/api/me', { token });
    assert.equal(meResp.status, 200);
    assert.equal(meResp.json.profile.onboardingCompleted, true);

    const profResp = await httpJson(port, 'GET', '/api/me/profile', { token });
    assert.equal(profResp.status, 200);
    assert.equal(profResp.json.profile.onboardingCompleted, true);

    // Idempotent repeat call keeps completed=true
    const repeatResp = await httpJson(port, 'POST', '/api/me/onboarding/complete', { token, body: {} });
    assert.equal(repeatResp.status, 200);
    assert.equal(repeatResp.json.profile.onboardingCompleted, true);
    assert.equal(gateway.getAuthService()!.getProfile(pid).onboardingCompleted, true);
  });
});

import { CommonProto, type GameStateProto, yakuName } from '@mahjong-web/shared';
import {
  generateDiscriminator,
  generateGuestNickname,
  generateOpaqueToken,
  generatePlayerId,
  generateStudentCode,
  generateUuid,
  hashPassword,
  isVanityUid,
  sha256Hex,
  signAccessJwt,
  verifyAccessJwt,
  verifyPassword,
} from './authCrypto.js';
import { AuthDatabase, type AccountType, type UserRow } from './authDb.js';
import {
  DEFAULT_AVATAR_ID,
  DEFAULT_UNLOCKED_AVATAR_IDS,
  getServerAvatarDef,
  isAvatarUnlocked,
  normalizeAvatarId,
  SERVER_AVATAR_CATALOG,
} from './avatarCatalog.js';

export interface AuthConfig {
  dbPath: string;
  jwtSecret: string;
  accessTokenTtlSec: number;
  refreshTokenTtlSec: number;
  wsTicketTtlSec: number;
  rateLimitRelaxed?: boolean;
}

export interface AuthProfile {
  playerId: string;
  nickname: string;
  discriminator: string;
  studentCode: string;
  avatarId: string;
  unseenAvatarCount: number;
  displayName: string;
  accountType: AccountType;
  username: string | null;
  cppProvisioned: boolean;
  onboardingCompleted: boolean;
  createdAtMs: number;
  lastLoginMs: number;
}

export interface SerializedTile {
  suit: number;
  rank: number;
  tileId: number;
}

export interface SerializedWinYaku {
  yakuId: number;
  name: string;
  fan: number;
  isYakuman: boolean;
}

export interface SerializedWinHand {
  handTiles: SerializedTile[];
  melds: Array<{ type: number; tiles: SerializedTile[] }>;
  winningTile: SerializedTile | null;
  menzen: boolean;
}

export interface BigHandRecordView {
  id: number;
  roomId: string;
  heroId: number;
  winType: number;
  totalFan: number;
  yakumanCount: number;
  dBaseX10: number;
  dealtDamageX10: number;
  yakus: SerializedWinYaku[];
  hand: SerializedWinHand | null;
  createdAtMs: number;
}

export interface AvatarCatalogEntryView {
  id: string;
  category: 'hero' | 'emote';
  heroId: number;
  emoteIndex?: number;
  unlocked: boolean;
  isNew: boolean;
}

export interface PersonalProfilePayload {
  profile: AuthProfile;
  stats: {
    rankedMatches: number;
    rankedWins: number;
    recentSampleSize: number;
    recentWins: number;
    recentTop2: number;
    recentWinRatePct: number;
    recentTop2RatePct: number;
    totalWinCount: number;
    maxDealtDamageX10: number;
    favoriteHeroId: number | null;
    heroUsage: Array<{ heroId: number; matches: number; wins: number }>;
  };
  recentBigHands: BigHandRecordView[];
  isFallbackHands: boolean;
  avatars: {
    selectedAvatarId: string;
    unlockedIds: string[];
    newlyUnlockedIds: string[];
    catalog: AvatarCatalogEntryView[];
  };
}

export interface AuthTokenBundle {
  accessToken: string;
  expiresIn: number; // seconds
  refreshToken: string;
  profile: AuthProfile;
}

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export interface VerifiedWsTicket {
  playerId: string;
  nickname: string;
  cppProvisioned: boolean;
}

export class AuthError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

class SlidingWindowLimiter {
  private readonly buckets = new Map<string, number[]>();

  check(key: string, maxHits: number, windowMs: number, nowMs = Date.now()): boolean {
    const cutoff = nowMs - windowMs;
    const list = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length >= maxHits) {
      this.buckets.set(key, list);
      return false;
    }
    list.push(nowMs);
    this.buckets.set(key, list);
    if (this.buckets.size > 5000) {
      for (const [k, v] of this.buckets) {
        if (v.length === 0 || v[v.length - 1]! <= cutoff) this.buckets.delete(k);
      }
    }
    return true;
  }

  recordFailure(key: string, windowMs: number, nowMs = Date.now()): void {
    const cutoff = nowMs - windowMs;
    const list = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);
    list.push(nowMs);
    this.buckets.set(key, list);
  }

  count(key: string, windowMs: number, nowMs = Date.now()): number {
    const cutoff = nowMs - windowMs;
    const list = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length === 0) {
      this.buckets.delete(key);
    } else {
      this.buckets.set(key, list);
    }
    return list.length;
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
const NICKNAME_MAX_LEN = 16;
const NICKNAME_MIN_LEN = 2;

function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AuthError(400, 'INVALID_USERNAME', '请输入有效的用户名');
  }
  const trimmed = raw.trim().toLowerCase();
  if (!USERNAME_RE.test(trimmed)) {
    throw new AuthError(400, 'INVALID_USERNAME', '用户名需为 3~24 位字母、数字、下划线或点号');
  }
  return trimmed;
}

export const PASSWORD_MIN_LEN = 8;
export const PASSWORD_MAX_LEN = 24;
const PASSWORD_ALLOWED_RE = /^[A-Za-z0-9!@#$%^&*()_+\-=.?~]+$/;
const PASSWORD_HAS_LETTER_RE = /[A-Za-z]/;
const PASSWORD_HAS_DIGIT_RE = /[0-9]/;
const WEAK_PASSWORD_BLOCKLIST = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'a1234567',
  'a12345678',
  'abc12345',
  'abc123456',
  'abcd1234',
  'qwerty12',
  'qwerty123',
  'password1',
  'password12',
  'password123',
  'admin123',
  'admin1234',
  'welcome1',
  'iloveyou1',
  'mahjong123',
]);

function normalizePassword(raw: unknown, username?: string): string {
  if (typeof raw !== 'string') {
    throw new AuthError(400, 'INVALID_PASSWORD', '请输入有效的密码');
  }
  if (raw.length < PASSWORD_MIN_LEN || raw.length > PASSWORD_MAX_LEN) {
    throw new AuthError(
      400,
      'INVALID_PASSWORD',
      `密码长度需为 ${PASSWORD_MIN_LEN}~${PASSWORD_MAX_LEN} 位`,
    );
  }
  if (!PASSWORD_ALLOWED_RE.test(raw)) {
    throw new AuthError(
      400,
      'INVALID_PASSWORD',
      '密码仅支持英文字母、数字与常见符号（不可包含空格或特殊引号）',
    );
  }
  if (!PASSWORD_HAS_LETTER_RE.test(raw) || !PASSWORD_HAS_DIGIT_RE.test(raw)) {
    throw new AuthError(
      400,
      'INVALID_PASSWORD',
      '密码需同时包含字母和数字，不可使用纯数字或纯字母',
    );
  }
  if (new Set(raw).size < 4) {
    throw new AuthError(400, 'INVALID_PASSWORD', '密码过于简单，请增加字符组合');
  }
  const lower = raw.toLowerCase();
  if (username && lower === username.toLowerCase()) {
    throw new AuthError(400, 'INVALID_PASSWORD', '密码不能与用户名相同');
  }
  if (WEAK_PASSWORD_BLOCKLIST.has(lower)) {
    throw new AuthError(400, 'INVALID_PASSWORD', '密码过于常见，请更换更安全的组合');
  }
  return raw;
}

function normalizeNickname(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;
  if (trimmed.length < NICKNAME_MIN_LEN || trimmed.length > NICKNAME_MAX_LEN) {
    throw new AuthError(400, 'INVALID_NICKNAME', '昵称长度需为 2~16 个字符');
  }
  return trimmed;
}

export class AuthService {
  private readonly db: AuthDatabase;
  private readonly cfg: AuthConfig;
  private readonly limiter = new SlidingWindowLimiter();
  private readonly wsTickets = new Map<string, { playerId: string; expiresAtMs: number }>();
  private lastGuestReclaimMs = 0;

  constructor(cfg: AuthConfig) {
    this.cfg = cfg;
    this.db = new AuthDatabase(cfg.dbPath);
    this.reclaimInactiveGuests();
  }

  reclaimInactiveGuests(
    nowMs = Date.now(),
    opts?: { emptyTtlMs?: number; inactiveTtlMs?: number },
  ): number {
    this.lastGuestReclaimMs = nowMs;
    return this.db.reclaimInactiveGuests(nowMs, opts);
  }

  close(): void {
    this.db.close();
  }

  getDatabase(): AuthDatabase {
    return this.db;
  }

  private allocateDiscriminator(nickname: string): string {
    for (let i = 0; i < 20; i++) {
      const disc = generateDiscriminator();
      if (!this.db.nickDiscExists(nickname, disc)) return disc;
    }
    return String(Math.floor(Date.now() % 10000)).padStart(4, '0');
  }

  private allocateStudentCode(accountType: 'guest' | 'registered'): string {
    if (accountType === 'registered') {
      const vanity = this.db.findNextAvailableVanityCode();
      if (vanity) return vanity;
    }
    for (let i = 0; i < 50; i++) {
      const code = generateStudentCode();
      if (!this.db.studentCodeExists(code)) return code;
    }
    this.reclaimInactiveGuests(Date.now());
    const base = Number.parseInt(generateStudentCode(), 10);
    for (let offset = 1; offset < 900000; offset++) {
      const candidate = String(100000 + ((base - 100000 + offset) % 900000));
      if (!this.db.studentCodeExists(candidate)) return candidate;
    }
    throw new AuthError(500, 'STUDENT_CODE_EXHAUSTED', '学籍 UID 已耗尽');
  }

  isUserActive(user: UserRow, nowMs = Date.now()): boolean {
    if (user.status === 'deleted') return false;
    if (user.status === 'banned') {
      if (user.ban_until_ms !== null && user.ban_until_ms <= nowMs) return true;
      return false;
    }
    return true;
  }

  private parseSeenAvatarIds(raw: string | null | undefined): Set<string> {
    if (!raw) return new Set(DEFAULT_UNLOCKED_AVATAR_IDS);
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const set = new Set<string>(DEFAULT_UNLOCKED_AVATAR_IDS);
        for (const item of parsed) {
          if (typeof item === 'string' && getServerAvatarDef(item)) set.add(item);
        }
        return set;
      }
    } catch {
      // fall back to starter defaults
    }
    return new Set(DEFAULT_UNLOCKED_AVATAR_IDS);
  }

  private computeAvatarState(user: UserRow): {
    rankedMatches: number;
    rankedWins: number;
    unlockedIds: string[];
    seenSet: Set<string>;
    newlyUnlockedIds: string[];
  } {
    const stats = this.db.getRankedMatchStats(user.player_id, 1);
    const unlockStats = { rankedMatches: stats.rankedMatches, rankedWins: stats.rankedWins };
    const unlockedIds = SERVER_AVATAR_CATALOG.filter((def) => isAvatarUnlocked(def, unlockStats)).map(
      (def) => def.id,
    );
    const seenSet = this.parseSeenAvatarIds(user.seen_avatar_ids_json);
    const newlyUnlockedIds = unlockedIds.filter((id) => !seenSet.has(id));
    return {
      rankedMatches: stats.rankedMatches,
      rankedWins: stats.rankedWins,
      unlockedIds,
      seenSet,
      newlyUnlockedIds,
    };
  }

  getUnseenAvatarCount(playerId: string): number {
    const user = this.db.findUserById(playerId);
    if (!user || !this.isUserActive(user)) return 0;
    return this.computeAvatarState(user).newlyUnlockedIds.length;
  }

  private buildProfile(user: UserRow): AuthProfile {
    const identities = this.db.findIdentitiesByPlayer(user.player_id);
    const usernameId = identities.find((i) => i.provider === 'username');
    const avatarState = this.computeAvatarState(user);
    return {
      playerId: user.player_id,
      nickname: user.nickname,
      discriminator: user.discriminator,
      studentCode: user.student_code,
      avatarId: normalizeAvatarId(user.avatar_id),
      unseenAvatarCount: avatarState.newlyUnlockedIds.length,
      displayName: user.nickname,
      accountType: user.account_type,
      username: usernameId?.identifier ?? null,
      cppProvisioned: user.cpp_provisioned === 1,
      onboardingCompleted: user.onboarding_completed === 1,
      createdAtMs: user.created_at_ms,
      lastLoginMs: user.last_login_ms,
    };
  }

  /**
   * 按唯一 6 位数字学籍 UID 查找目标用户（保留前导零，如 001001）
   */
  resolveUserByFriendQuery(rawQuery: string): UserRow {
    if (typeof rawQuery !== 'string') {
      throw new AuthError(400, 'INVALID_FRIEND_QUERY', '请直接输入对方的 6 位数字学籍 UID');
    }
    const normalized = rawQuery.trim();
    if (!/^\d{6}$/.test(normalized)) {
      throw new AuthError(400, 'INVALID_FRIEND_QUERY', '请直接输入对方的 6 位数字学籍 UID');
    }
    const user = this.db.findUserByStudentCode(normalized);
    if (!user || !this.isUserActive(user)) {
      throw new AuthError(404, 'USER_NOT_FOUND', '未找到该学籍 UID 对应的雀士');
    }
    return user;
  }

  private issueTokens(
    user: UserRow,
    meta: RequestMeta,
    existingFamilyId?: string,
    nowMs = Date.now(),
  ): AuthTokenBundle {
    const accessToken = signAccessJwt(user.player_id, this.cfg.jwtSecret, this.cfg.accessTokenTtlSec);
    const refreshToken = generateOpaqueToken(32);
    const familyId = existingFamilyId ?? generateUuid();
    this.db.insertRefreshSession({
      session_id: generateUuid(),
      player_id: user.player_id,
      token_hash: sha256Hex(refreshToken),
      family_id: familyId,
      user_agent: meta.userAgent ? meta.userAgent.slice(0, 256) : null,
      ip_addr: meta.ip,
      expires_at_ms: nowMs + this.cfg.refreshTokenTtlSec * 1000,
      created_at_ms: nowMs,
    });
    return {
      accessToken,
      expiresIn: this.cfg.accessTokenTtlSec,
      refreshToken,
      profile: this.buildProfile(user),
    };
  }

  private isLocalIp(ip: string | null): boolean {
    if (!ip) return false;
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  }

  /**
   * 游客一键开玩：零摩擦生成不可变 player_id 与学院随机昵称
   */
  createGuest(meta: RequestMeta): AuthTokenBundle {
    const ipKey = `guest:${meta.ip ?? 'unknown'}`;
    if (!(this.cfg.rateLimitRelaxed && this.isLocalIp(meta.ip))) {
      if (!this.limiter.check(ipKey, 10, 60 * 60 * 1000)) {
        throw new AuthError(429, 'RATE_LIMITED', '创建游客账号过于频繁，请稍后再试');
      }
    }

    const nowMs = Date.now();
    if (nowMs - this.lastGuestReclaimMs > 60 * 60 * 1000) {
      this.reclaimInactiveGuests(nowMs);
    }
    let playerId = generatePlayerId();
    while (this.db.findUserById(playerId)) {
      playerId = generatePlayerId();
    }
    const nickname = generateGuestNickname();
    const discriminator = this.allocateDiscriminator(nickname);
    const guestIdentifier = generateOpaqueToken(18);

    this.db.transaction(() => {
      const studentCode = this.allocateStudentCode('guest');
      this.db.insertUser({
        player_id: playerId,
        nickname,
        discriminator,
        student_code: studentCode,
        avatar_id: DEFAULT_AVATAR_ID,
        account_type: 'guest',
        status: 'active',
        onboarding_completed: 0,
        created_at_ms: nowMs,
        updated_at_ms: nowMs,
        last_login_ms: nowMs,
      });
      this.db.insertIdentity({
        playerId,
        provider: 'guest',
        identifier: guestIdentifier,
        secretHash: null,
        verified: 0,
        createdAtMs: nowMs,
      });
      this.db.insertAuditLog({
        playerId,
        eventType: 'guest_create',
        ipAddr: meta.ip,
        createdAtMs: nowMs,
      });
    });

    const user = this.db.findUserById(playerId)!;
    return this.issueTokens(user, meta, undefined, nowMs);
  }

  /**
   * 正式账号注册（用户名 + 密码）
   */
  async register(
    rawUsername: unknown,
    rawPassword: unknown,
    rawNickname: unknown,
    meta: RequestMeta,
  ): Promise<AuthTokenBundle> {
    const ipKey = `reg:${meta.ip ?? 'unknown'}`;
    if (!(this.cfg.rateLimitRelaxed && this.isLocalIp(meta.ip))) {
      if (!this.limiter.check(ipKey, 10, 60 * 60 * 1000)) {
        throw new AuthError(429, 'RATE_LIMITED', '注册请求过于频繁，请稍后再试');
      }
    }

    const username = normalizeUsername(rawUsername);
    const password = normalizePassword(rawPassword, username);
    const nickname = normalizeNickname(rawNickname) ?? username.slice(0, NICKNAME_MAX_LEN);

    if (this.db.findIdentity('username', username)) {
      throw new AuthError(409, 'USERNAME_EXISTS', '该用户名已被注册，请换一个或直接登录');
    }

    const secretHash = await hashPassword(password);
    const nowMs = Date.now();
    if (nowMs - this.lastGuestReclaimMs > 60 * 60 * 1000) {
      this.reclaimInactiveGuests(nowMs);
    }
    let playerId = generatePlayerId();
    while (this.db.findUserById(playerId)) {
      playerId = generatePlayerId();
    }
    const discriminator = this.allocateDiscriminator(nickname);

    this.db.transaction(() => {
      const studentCode = this.allocateStudentCode('registered');
      this.db.insertUser({
        player_id: playerId,
        nickname,
        discriminator,
        student_code: studentCode,
        avatar_id: DEFAULT_AVATAR_ID,
        account_type: 'registered',
        status: 'active',
        onboarding_completed: 0,
        created_at_ms: nowMs,
        updated_at_ms: nowMs,
        last_login_ms: nowMs,
      });
      this.db.insertIdentity({
        playerId,
        provider: 'username',
        identifier: username,
        secretHash,
        verified: 0,
        createdAtMs: nowMs,
      });
      this.db.insertAuditLog({
        playerId,
        eventType: 'register',
        ipAddr: meta.ip,
        detail: { username },
        createdAtMs: nowMs,
      });
    });

    const user = this.db.findUserById(playerId)!;
    return this.issueTokens(user, meta, undefined, nowMs);
  }

  /**
   * 账号密码登录（防枚举 + 滑动窗口防爆破）
   */
  async login(rawUsername: unknown, rawPassword: unknown, meta: RequestMeta): Promise<AuthTokenBundle> {
    if (typeof rawUsername !== 'string' || typeof rawPassword !== 'string') {
      throw new AuthError(400, 'INVALID_CREDENTIALS', '请输入用户名和密码');
    }
    if (rawPassword.length === 0 || rawPassword.length > 64) {
      throw new AuthError(401, 'INVALID_CREDENTIALS', '账号或密码错误');
    }
    const username = rawUsername.trim().toLowerCase();
    const failKey = `login_fail:${meta.ip ?? 'unknown'}:${username}`;
    if (this.limiter.count(failKey, 15 * 60 * 1000) >= 5) {
      throw new AuthError(429, 'LOGIN_LOCKED', '失败次数过多，请 15 分钟后再试');
    }

    const identity = this.db.findIdentity('username', username);
    const ok = identity ? await verifyPassword(rawPassword, identity.secret_hash) : false;
    const nowMs = Date.now();

    if (!identity || !ok) {
      this.limiter.recordFailure(failKey, 15 * 60 * 1000, nowMs);
      this.db.insertAuditLog({
        playerId: identity?.player_id ?? null,
        eventType: 'login_fail',
        ipAddr: meta.ip,
        detail: { username },
        createdAtMs: nowMs,
      });
      throw new AuthError(401, 'INVALID_CREDENTIALS', '账号或密码错误');
    }

    const user = this.db.findUserById(identity.player_id);
    if (!user || !this.isUserActive(user, nowMs)) {
      throw new AuthError(403, 'ACCOUNT_DISABLED', '该账号当前不可登录');
    }

    this.limiter.reset(failKey);
    this.db.updateLastLogin(user.player_id, nowMs);
    this.db.insertAuditLog({
      playerId: user.player_id,
      eventType: 'login_ok',
      ipAddr: meta.ip,
      createdAtMs: nowMs,
    });
    return this.issueTokens(this.db.findUserById(user.player_id)!, meta, undefined, nowMs);
  }

  /**
   * 游客原地转正升级：保留原 player_id 与 C++ 侧全部雀币/段位分！
   */
  async upgradeGuest(
    playerId: string,
    rawUsername: unknown,
    rawPassword: unknown,
    rawNickname: unknown,
    meta: RequestMeta,
  ): Promise<AuthProfile> {
    const user = this.db.findUserById(playerId);
    if (!user || !this.isUserActive(user)) {
      throw new AuthError(404, 'USER_NOT_FOUND', '账号不存在');
    }
    if (user.account_type !== 'guest') {
      throw new AuthError(409, 'ALREADY_REGISTERED', '当前账号已是正式账号');
    }

    const username = normalizeUsername(rawUsername);
    const password = normalizePassword(rawPassword, username);
    const nickname = normalizeNickname(rawNickname);

    if (this.db.findIdentity('username', username)) {
      throw new AuthError(409, 'USERNAME_EXISTS', '该用户名已被占用，请换一个');
    }

    const secretHash = await hashPassword(password);
    const nowMs = Date.now();
    const disc = nickname ? this.allocateDiscriminator(nickname) : null;

    this.db.transaction(() => {
      this.db.insertIdentity({
        playerId,
        provider: 'username',
        identifier: username,
        secretHash,
        verified: 0,
        createdAtMs: nowMs,
      });
      const vanityCode = isVanityUid(user.student_code)
        ? null
        : this.db.findNextAvailableVanityCode();
      this.db.upgradeUserToRegistered(playerId, nickname, disc, nowMs, vanityCode);
      this.db.insertAuditLog({
        playerId,
        eventType: 'upgrade',
        ipAddr: meta.ip,
        detail: { username },
        createdAtMs: nowMs,
      });
    });

    return this.buildProfile(this.db.findUserById(playerId)!);
  }

  /**
   * Refresh Token 轮换（检测重放攻击立即吊销整族会话）
   */
  refresh(rawRefreshToken: string | null, meta: RequestMeta): AuthTokenBundle {
    if (!rawRefreshToken) {
      throw new AuthError(401, 'NO_REFRESH_TOKEN', '登录已过期，请重新登录');
    }
    const nowMs = Date.now();
    const session = this.db.findRefreshSessionByHash(sha256Hex(rawRefreshToken));
    if (!session) {
      throw new AuthError(401, 'INVALID_REFRESH_TOKEN', '登录状态无效，请重新登录');
    }

    if (session.revoked_at_ms !== null) {
      // 重放攻击检测：已轮换/已吊销的旧 Token 再次出现 → 吊销整个 family
      this.db.revokeSessionFamily(session.family_id, nowMs);
      this.db.insertAuditLog({
        playerId: session.player_id,
        eventType: 'refresh_replay_detected',
        ipAddr: meta.ip,
        detail: { familyId: session.family_id },
        createdAtMs: nowMs,
      });
      throw new AuthError(401, 'SESSION_REVOKED', '检测到异常登录状态，请重新登录');
    }

    if (session.expires_at_ms <= nowMs) {
      this.db.revokeRefreshSession(session.session_id, nowMs);
      throw new AuthError(401, 'REFRESH_EXPIRED', '登录已过期，请重新登录');
    }

    const user = this.db.findUserById(session.player_id);
    if (!user || !this.isUserActive(user, nowMs)) {
      this.db.revokeRefreshSession(session.session_id, nowMs);
      throw new AuthError(403, 'ACCOUNT_DISABLED', '账号不可用');
    }

    this.db.revokeRefreshSession(session.session_id, nowMs);
    this.db.updateLastLogin(user.player_id, nowMs);
    return this.issueTokens(this.db.findUserById(user.player_id)!, meta, session.family_id, nowMs);
  }

  logout(rawRefreshToken: string | null, allDevices = false): void {
    if (!rawRefreshToken) return;
    const session = this.db.findRefreshSessionByHash(sha256Hex(rawRefreshToken));
    if (!session) return;
    const nowMs = Date.now();
    if (allDevices) {
      this.db.revokeAllPlayerSessions(session.player_id, nowMs);
    } else {
      this.db.revokeRefreshSession(session.session_id, nowMs);
    }
  }

  authenticateAccessToken(token: string | null): string {
    if (!token) {
      throw new AuthError(401, 'UNAUTHORIZED', '缺少登录凭证');
    }
    const payload = verifyAccessJwt(token, this.cfg.jwtSecret);
    if (!payload) {
      throw new AuthError(401, 'INVALID_ACCESS_TOKEN', '登录凭证已过期');
    }
    const user = this.db.findUserById(payload.sub);
    if (!user || !this.isUserActive(user)) {
      throw new AuthError(403, 'ACCOUNT_DISABLED', '账号不可用');
    }
    return payload.sub;
  }

  getProfile(playerId: string): AuthProfile {
    const user = this.db.findUserById(playerId);
    if (!user) throw new AuthError(404, 'USER_NOT_FOUND', '账号不存在');
    return this.buildProfile(user);
  }

  /** 只读查询单个玩家昵称（供网关覆写匹配/房间/局内昵称） */
  resolveNickname(playerId: string): string | null {
    const trimmed = playerId.trim();
    if (!trimmed) return null;
    const user = this.db.findUserById(trimmed);
    return user ? user.nickname : null;
  }

  /** 批量只读查询昵称（最多 16 个 ID，供断线重连后前端兜底解析对手昵称） */
  resolveNicknames(playerIds: string[]): Record<string, string> {
    const result: Record<string, string> = {};
    const unique = Array.from(new Set(playerIds.map((id) => id.trim()).filter(Boolean))).slice(0, 16);
    for (const id of unique) {
      const nick = this.resolveNickname(id);
      if (nick) result[id] = nick;
    }
    return result;
  }

  updateNickname(playerId: string, rawNickname: unknown): AuthProfile {
    return this.updateProfile(playerId, { nickname: rawNickname });
  }

  updateProfile(
    playerId: string,
    patch: { nickname?: unknown; avatarId?: unknown },
  ): AuthProfile {
    const hasNickname = patch.nickname !== undefined;
    const hasAvatar = patch.avatarId !== undefined;
    if (!hasNickname && !hasAvatar) {
      throw new AuthError(400, 'EMPTY_UPDATE', '请提供要更新的昵称或头像');
    }

    const user = this.db.findUserById(playerId);
    if (!user) throw new AuthError(404, 'USER_NOT_FOUND', '账号不存在');
    const nowMs = Date.now();

    let nextNickname: string | null = null;
    if (hasNickname) {
      nextNickname = normalizeNickname(patch.nickname);
      if (!nextNickname) {
        throw new AuthError(400, 'INVALID_NICKNAME', '昵称不能为空');
      }
    }

    let nextAvatarId: string | null = null;
    if (hasAvatar) {
      if (typeof patch.avatarId !== 'string') {
        throw new AuthError(400, 'INVALID_AVATAR', '无效的头像编号');
      }
      const trimmed = patch.avatarId.trim();
      const def = getServerAvatarDef(trimmed);
      if (!def) {
        throw new AuthError(400, 'INVALID_AVATAR', '无效的头像编号');
      }
      const rankedStats = this.db.getRankedMatchStats(playerId, 1);
      if (!isAvatarUnlocked(def, { rankedMatches: rankedStats.rankedMatches, rankedWins: rankedStats.rankedWins })) {
        throw new AuthError(403, 'AVATAR_LOCKED', '暂未获得该头像');
      }
      nextAvatarId = def.id;
    }

    this.db.transaction(() => {
      if (nextNickname) {
        const disc = this.allocateDiscriminator(nextNickname);
        this.db.updateUserNickname(playerId, nextNickname, disc, nowMs);
      }
      if (nextAvatarId) {
        this.db.updateUserAvatar(playerId, nextAvatarId, nowMs);
        const seenSet = this.parseSeenAvatarIds(user.seen_avatar_ids_json);
        if (!seenSet.has(nextAvatarId)) {
          seenSet.add(nextAvatarId);
          this.db.updateUserSeenAvatars(playerId, Array.from(seenSet), nowMs);
        }
      }
    });

    return this.buildProfile(this.db.findUserById(playerId)!);
  }

  markAvatarsSeen(
    playerId: string,
    rawAvatarIds?: unknown,
  ): { unseenAvatarCount: number; newlyUnlockedIds: string[] } {
    const user = this.db.findUserById(playerId);
    if (!user || !this.isUserActive(user)) {
      throw new AuthError(404, 'USER_NOT_FOUND', '账号不存在');
    }
    const state = this.computeAvatarState(user);
    const unlockedSet = new Set(state.unlockedIds);
    const nextSeen = new Set(state.seenSet);

    if (Array.isArray(rawAvatarIds) && rawAvatarIds.length > 0) {
      for (const id of rawAvatarIds) {
        if (typeof id === 'string' && unlockedSet.has(id)) {
          nextSeen.add(id);
        }
      }
    } else {
      for (const id of state.unlockedIds) {
        nextSeen.add(id);
      }
    }

    this.db.updateUserSeenAvatars(playerId, Array.from(nextSeen), Date.now());
    const remaining = state.unlockedIds.filter((id) => !nextSeen.has(id));
    return {
      unseenAvatarCount: remaining.length,
      newlyUnlockedIds: remaining,
    };
  }

  /**
   * 拦截 S_SERVER_MESSAGE(settleDetail) 持久化段位战绩与和牌番种记录（按 (playerId, roomId) 幂等去重）
   */
  recordMatchSettlement(params: {
    playerId: string;
    roomId: string;
    matchMode: CommonProto.MatchMode;
    heroId: number;
    settleDetail: GameStateProto.SettleDetail;
    finishedAtMs?: number;
  }): boolean {
    const user = this.db.findUserById(params.playerId);
    if (!user) return false;
    const roomId = params.roomId.trim();
    if (!roomId) return false;

    const myStat = params.settleDetail.stats.find((s) => s.seat === params.settleDetail.mySeat);
    if (!myStat) return false;

    const finishedAtMs = params.finishedAtMs ?? Date.now();
    const heroId = params.heroId >= 1 && params.heroId <= 4 ? params.heroId : 3;
    const matchMode = Number(params.matchMode);
    const placement = Math.max(1, Math.min(4, 5 - (myStat.settleOrder || 1)));
    const isWin = myStat.settleOrder === 4 ? 1 : 0;

    const winRecords =
      params.settleDetail.myWinRecords.length > 0
        ? params.settleDetail.myWinRecords
        : params.settleDetail.bestWinRecord
          ? [params.settleDetail.bestWinRecord]
          : [];

    this.db.transaction(() => {
      this.db.upsertMatchRecord({
        player_id: params.playerId,
        room_id: roomId,
        match_mode: matchMode,
        hero_id: heroId,
        seat: params.settleDetail.mySeat,
        settle_order: myStat.settleOrder,
        placement,
        is_win: isWin,
        win_count: myStat.winCount,
        dealt_damage_x10: myStat.dealtDamageTotalX10,
        rank_score: myStat.rankScore,
        finished_at_ms: finishedAtMs,
      });

      if (matchMode !== CommonProto.MatchMode.MATCH_MODE_NORMAL) {
        return;
      }

      for (const rec of winRecords) {
        const serializedYakus: SerializedWinYaku[] = rec.yakus.map((y) => ({
          yakuId: y.yaku,
          name: yakuName(y.yaku),
          fan: y.fan,
          isYakuman: y.yaku >= CommonProto.YakuId.YAKU_TIANHE,
        }));

        const positiveDamageSum = rec.damages.reduce(
          (sum, d) => sum + Math.max(0, d.damageX10),
          0,
        );
        const dealtDamageX10 = positiveDamageSum > 0 ? positiveDamageSum : Math.max(0, rec.dBaseX10);

        const serializedHand: SerializedWinHand | null = rec.hand
          ? {
              handTiles: rec.hand.handTiles.map((t) => ({
                suit: t.suit,
                rank: t.rank,
                tileId: t.tileId,
              })),
              melds: rec.hand.melds.map((m) => ({
                type: m.type,
                tiles: m.tiles.map((t) => ({
                  suit: t.suit,
                  rank: t.rank,
                  tileId: t.tileId,
                })),
              })),
              winningTile: rec.hand.winningTile
                ? {
                    suit: rec.hand.winningTile.suit,
                    rank: rec.hand.winningTile.rank,
                    tileId: rec.hand.winningTile.tileId,
                  }
                : null,
              menzen: Boolean(rec.hand.menzen),
            }
          : null;

        this.db.insertMatchWinRecord({
          player_id: params.playerId,
          room_id: roomId,
          match_mode: matchMode,
          hero_id: heroId,
          round_index: rec.roundIndex,
          win_type: rec.winType,
          total_fan: rec.totalFan,
          yakuman_count: rec.yakumanCount,
          d_base_x10: rec.dBaseX10,
          max_damage_x10: dealtDamageX10,
          yakus_json: JSON.stringify(serializedYakus),
          hand_json: serializedHand ? JSON.stringify(serializedHand) : null,
          created_at_ms: finishedAtMs,
        });
      }
    });

    return true;
  }

  getPersonalProfile(playerId: string): PersonalProfilePayload {
    const user = this.db.findUserById(playerId);
    if (!user) throw new AuthError(404, 'USER_NOT_FOUND', '账号不存在');
    const profile = this.buildProfile(user);
    const agg = this.db.getRankedMatchStats(playerId, 20);

    const recentSampleSize = agg.recentMatches.length;
    const recentWins = agg.recentMatches.filter((m) => m.is_win === 1).length;
    const recentTop2 = agg.recentMatches.filter((m) => m.placement <= 2).length;
    const recentWinRatePct =
      recentSampleSize > 0 ? Math.round((recentWins / recentSampleSize) * 1000) / 10 : 0;
    const recentTop2RatePct =
      recentSampleSize > 0 ? Math.round((recentTop2 / recentSampleSize) * 1000) / 10 : 0;

    const heroUsage = agg.heroUsage.map((h) => ({
      heroId: h.hero_id,
      matches: h.count,
      wins: h.wins,
    }));
    const favoriteHeroId = heroUsage.length > 0 ? heroUsage[0]!.heroId : null;

    let winRows = this.db.listRecentBigHands(playerId, 8);
    let isFallbackHands = false;
    if (winRows.length === 0) {
      winRows = this.db.listRecentTopHands(playerId, 4);
      isFallbackHands = winRows.length > 0;
    }

    const recentBigHands: BigHandRecordView[] = winRows.map((row) => {
      let yakus: SerializedWinYaku[] = [];
      let hand: SerializedWinHand | null = null;
      try {
        const parsed = JSON.parse(row.yakus_json);
        if (Array.isArray(parsed)) yakus = parsed as SerializedWinYaku[];
      } catch {
        yakus = [];
      }
      if (row.hand_json) {
        try {
          hand = JSON.parse(row.hand_json) as SerializedWinHand;
        } catch {
          hand = null;
        }
      }
      return {
        id: row.id,
        roomId: row.room_id,
        heroId: row.hero_id,
        winType: row.win_type,
        totalFan: row.total_fan,
        yakumanCount: row.yakuman_count,
        dBaseX10: row.d_base_x10,
        dealtDamageX10: row.max_damage_x10,
        yakus,
        hand,
        createdAtMs: row.created_at_ms,
      };
    });

    const unlockStats = { rankedMatches: agg.rankedMatches, rankedWins: agg.rankedWins };
    const seenSet = this.parseSeenAvatarIds(user.seen_avatar_ids_json);
    const catalog: AvatarCatalogEntryView[] = SERVER_AVATAR_CATALOG.map((def) => {
      const unlocked = isAvatarUnlocked(def, unlockStats);
      return {
        id: def.id,
        category: def.category,
        heroId: def.heroId,
        ...(def.emoteIndex !== undefined ? { emoteIndex: def.emoteIndex } : {}),
        unlocked,
        isNew: unlocked && !seenSet.has(def.id),
      };
    });
    const unlockedIds = catalog.filter((c) => c.unlocked).map((c) => c.id);
    const newlyUnlockedIds = catalog.filter((c) => c.isNew).map((c) => c.id);

    return {
      profile: { ...profile, unseenAvatarCount: newlyUnlockedIds.length },
      stats: {
        rankedMatches: agg.rankedMatches,
        rankedWins: agg.rankedWins,
        recentSampleSize,
        recentWins,
        recentTop2,
        recentWinRatePct,
        recentTop2RatePct,
        totalWinCount: agg.totalWinCount,
        maxDealtDamageX10: agg.maxDealtDamageX10,
        favoriteHeroId,
        heroUsage,
      },
      recentBigHands,
      isFallbackHands,
      avatars: {
        selectedAvatarId: profile.avatarId,
        unlockedIds,
        newlyUnlockedIds,
        catalog,
      },
    };
  }

  markCppProvisioned(playerId: string, provisioned: boolean): void {
    this.db.setCppProvisioned(playerId, provisioned, Date.now());
  }

  completeOnboarding(playerId: string): AuthProfile {
    const user = this.db.findUserById(playerId);
    if (!user || !this.isUserActive(user)) {
      throw new AuthError(404, 'USER_NOT_FOUND', '账号不存在');
    }
    const nowMs = Date.now();
    if (user.onboarding_completed !== 1) {
      this.db.transaction(() => {
        this.db.setOnboardingCompleted(playerId, true, nowMs);
        this.db.insertAuditLog({
          playerId,
          eventType: 'onboarding_completed',
          ipAddr: null,
          createdAtMs: nowMs,
        });
      });
    }
    return this.buildProfile(this.db.findUserById(playerId)!);
  }

  /**
   * 签发 30 秒一次性 WS 握手票据（避免长效凭证出现在 URL 访问日志中）
   */
  issueWsTicket(playerId: string): { ticket: string; expiresIn: number } {
    const nowMs = Date.now();
    // 顺带清理过期票据
    if (this.wsTickets.size > 1000) {
      for (const [k, v] of this.wsTickets) {
        if (v.expiresAtMs <= nowMs) this.wsTickets.delete(k);
      }
    }
    const ticket = `wst_${generateOpaqueToken(18)}`;
    this.wsTickets.set(ticket, {
      playerId,
      expiresAtMs: nowMs + this.cfg.wsTicketTtlSec * 1000,
    });
    return { ticket, expiresIn: this.cfg.wsTicketTtlSec };
  }

  /**
   * 原子消费一次性 WS 票据（读后即删，不可复用）
   */
  consumeWsTicket(ticket: string | null): VerifiedWsTicket | null {
    if (!ticket) return null;
    const entry = this.wsTickets.get(ticket);
    if (!entry) return null;
    this.wsTickets.delete(ticket);
    if (entry.expiresAtMs <= Date.now()) return null;
    const user = this.db.findUserById(entry.playerId);
    if (!user || !this.isUserActive(user)) return null;
    return {
      playerId: user.player_id,
      nickname: user.nickname,
      cppProvisioned: user.cpp_provisioned === 1,
    };
  }
}

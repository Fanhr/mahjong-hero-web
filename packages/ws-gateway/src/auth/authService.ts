import {
  generateDiscriminator,
  generateGuestNickname,
  generateOpaqueToken,
  generatePlayerId,
  generateStudentCode,
  generateUuid,
  hashPassword,
  sha256Hex,
  signAccessJwt,
  verifyAccessJwt,
  verifyPassword,
} from './authCrypto.js';
import { AuthDatabase, type AccountType, type UserRow } from './authDb.js';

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
  displayName: string; // "nickname#studentCode"
  accountType: AccountType;
  username: string | null;
  cppProvisioned: boolean;
  createdAtMs: number;
  lastLoginMs: number;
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

function normalizePassword(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AuthError(400, 'INVALID_PASSWORD', '请输入有效的密码');
  }
  if (raw.length < 8 || raw.length > 64) {
    throw new AuthError(400, 'INVALID_PASSWORD', '密码长度需为 8~64 位');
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

  constructor(cfg: AuthConfig) {
    this.cfg = cfg;
    this.db = new AuthDatabase(cfg.dbPath);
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

  private allocateStudentCode(): string {
    for (let i = 0; i < 50; i++) {
      const code = generateStudentCode();
      if (!this.db.studentCodeExists(code)) return code;
    }
    const base = Number.parseInt(generateStudentCode(), 10);
    for (let offset = 1; offset < 900000; offset++) {
      const candidate = String(100000 + ((base - 100000 + offset) % 900000));
      if (!this.db.studentCodeExists(candidate)) return candidate;
    }
    throw new AuthError(500, 'STUDENT_CODE_EXHAUSTED', '学籍编号已耗尽');
  }

  isUserActive(user: UserRow, nowMs = Date.now()): boolean {
    if (user.status === 'deleted') return false;
    if (user.status === 'banned') {
      if (user.ban_until_ms !== null && user.ban_until_ms <= nowMs) return true;
      return false;
    }
    return true;
  }

  private buildProfile(user: UserRow): AuthProfile {
    const identities = this.db.findIdentitiesByPlayer(user.player_id);
    const usernameId = identities.find((i) => i.provider === 'username');
    return {
      playerId: user.player_id,
      nickname: user.nickname,
      discriminator: user.discriminator,
      studentCode: user.student_code,
      displayName: `${user.nickname}#${user.student_code}`,
      accountType: user.account_type,
      username: usernameId?.identifier ?? null,
      cppProvisioned: user.cpp_provisioned === 1,
      createdAtMs: user.created_at_ms,
      lastLoginMs: user.last_login_ms,
    };
  }

  /**
   * 按好友检索条件解析目标用户：
   * - 支持全角 ＃ 归一化为 #，纯数字前导 # 自动去除
   * - 纯数字：按 student_code 精确查找
   * - nickname#code：优先按 student_code 查找；若为 4 位且未命中则回退 (nickname, discriminator)
   *   若编号命中但昵称不匹配（忽略大小写），抛出 NICKNAME_MISMATCH
   */
  resolveUserByFriendQuery(rawQuery: string): UserRow {
    if (typeof rawQuery !== 'string') {
      throw new AuthError(400, 'INVALID_FRIEND_QUERY', '请输入 6 位学籍编号或 昵称#编号');
    }
    let normalized = rawQuery.trim().replace(/\uFF03/g, '#');
    if (/^#\d+$/.test(normalized)) {
      normalized = normalized.slice(1);
    }
    if (!normalized) {
      throw new AuthError(400, 'INVALID_FRIEND_QUERY', '请输入 6 位学籍编号或 昵称#编号');
    }

    if (/^\d+$/.test(normalized)) {
      if (normalized.length !== 6) {
        throw new AuthError(400, 'INVALID_FRIEND_QUERY', '请输入 6 位数字学籍编号，或 昵称#编号');
      }
      const user = this.db.findUserByStudentCode(normalized);
      if (!user || !this.isUserActive(user)) {
        throw new AuthError(404, 'USER_NOT_FOUND', '未找到该学籍编号对应的雀士');
      }
      return user;
    }

    const hashIdx = normalized.lastIndexOf('#');
    if (hashIdx === -1) {
      throw new AuthError(400, 'INVALID_FRIEND_QUERY', '格式不正确，请输入 6 位学籍编号或 昵称#编号');
    }

    const nickPart = normalized.slice(0, hashIdx).trim();
    const codePart = normalized.slice(hashIdx + 1).trim();
    if (!nickPart || !/^\d+$/.test(codePart)) {
      throw new AuthError(400, 'INVALID_FRIEND_QUERY', '格式不正确，请输入 6 位学籍编号或 昵称#编号');
    }

    const byCode = this.db.findUserByStudentCode(codePart);
    if (byCode) {
      if (!this.isUserActive(byCode)) {
        throw new AuthError(404, 'USER_NOT_FOUND', '未找到该雀士');
      }
      if (byCode.nickname.trim().toLowerCase() !== nickPart.toLowerCase()) {
        throw new AuthError(400, 'NICKNAME_MISMATCH', '昵称与该学籍编号不匹配，请核对后重试');
      }
      return byCode;
    }

    if (codePart.length === 4) {
      const legacy = this.db.findUserByNickAndDisc(nickPart, codePart);
      if (legacy && this.isUserActive(legacy)) {
        return legacy;
      }
    }

    throw new AuthError(404, 'USER_NOT_FOUND', '未找到该雀士，请核对昵称与学籍编号');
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
    let playerId = generatePlayerId();
    while (this.db.findUserById(playerId)) {
      playerId = generatePlayerId();
    }
    const nickname = generateGuestNickname();
    const discriminator = this.allocateDiscriminator(nickname);
    const studentCode = this.allocateStudentCode();
    const guestIdentifier = generateOpaqueToken(18);

    this.db.transaction(() => {
      this.db.insertUser({
        player_id: playerId,
        nickname,
        discriminator,
        student_code: studentCode,
        account_type: 'guest',
        status: 'active',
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
    const password = normalizePassword(rawPassword);
    const nickname = normalizeNickname(rawNickname) ?? username.slice(0, NICKNAME_MAX_LEN);

    if (this.db.findIdentity('username', username)) {
      throw new AuthError(409, 'USERNAME_EXISTS', '该用户名已被注册，请换一个或直接登录');
    }

    const secretHash = await hashPassword(password);
    const nowMs = Date.now();
    let playerId = generatePlayerId();
    while (this.db.findUserById(playerId)) {
      playerId = generatePlayerId();
    }
    const discriminator = this.allocateDiscriminator(nickname);
    const studentCode = this.allocateStudentCode();

    this.db.transaction(() => {
      this.db.insertUser({
        player_id: playerId,
        nickname,
        discriminator,
        student_code: studentCode,
        account_type: 'registered',
        status: 'active',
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
    const password = normalizePassword(rawPassword);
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
      this.db.upgradeUserToRegistered(playerId, nickname, disc, nowMs);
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
    const nickname = normalizeNickname(rawNickname);
    if (!nickname) {
      throw new AuthError(400, 'INVALID_NICKNAME', '昵称不能为空');
    }
    const user = this.db.findUserById(playerId);
    if (!user) throw new AuthError(404, 'USER_NOT_FOUND', '账号不存在');
    const disc = this.allocateDiscriminator(nickname);
    this.db.updateUserNickname(playerId, nickname, disc, Date.now());
    return this.buildProfile(this.db.findUserById(playerId)!);
  }

  markCppProvisioned(playerId: string, provisioned: boolean): void {
    this.db.setCppProvisioned(playerId, provisioned, Date.now());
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

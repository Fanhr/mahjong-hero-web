import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import {
  formatVanityUid,
  generateStudentCode,
  VANITY_UID_END,
  VANITY_UID_START,
} from './authCrypto.js';
import { DEFAULT_AVATAR_ID, DEFAULT_UNLOCKED_AVATAR_IDS } from './avatarCatalog.js';

export type AccountType = 'guest' | 'registered';
export type AccountStatus = 'active' | 'banned' | 'deleted';
export type IdentityProvider = 'guest' | 'username' | 'email';
export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface UserRow {
  player_id: string;
  nickname: string;
  discriminator: string;
  student_code: string;
  avatar_id: string;
  seen_avatar_ids_json: string | null;
  account_type: AccountType;
  status: AccountStatus;
  ban_reason: string | null;
  ban_until_ms: number | null;
  cpp_provisioned: number;
  onboarding_completed: number;
  created_at_ms: number;
  updated_at_ms: number;
  last_login_ms: number;
}

export interface MatchRecordRow {
  id: number;
  player_id: string;
  room_id: string;
  match_mode: number;
  hero_id: number;
  seat: number;
  settle_order: number;
  placement: number;
  is_win: number;
  win_count: number;
  dealt_damage_x10: number;
  rank_score: number;
  finished_at_ms: number;
}

export type MatchRecordInsert = Omit<MatchRecordRow, 'id'>;

export interface MatchWinRecordRow {
  id: number;
  player_id: string;
  room_id: string;
  match_mode: number;
  hero_id: number;
  round_index: number;
  win_type: number;
  total_fan: number;
  yakuman_count: number;
  d_base_x10: number;
  max_damage_x10: number;
  yakus_json: string;
  hand_json: string | null;
  created_at_ms: number;
}

export type MatchWinRecordInsert = Omit<MatchWinRecordRow, 'id'>;

export interface RankedMatchStatsRow {
  rankedMatches: number;
  rankedWins: number;
  totalWinCount: number;
  maxDealtDamageX10: number;
  recentMatches: MatchRecordRow[];
  heroUsage: Array<{ hero_id: number; count: number; wins: number }>;
}

export interface FriendshipRow {
  user_a: string;
  user_b: string;
  created_at_ms: number;
}

export interface FriendRequestRow {
  id: number;
  from_player: string;
  to_player: string;
  status: FriendRequestStatus;
  created_at_ms: number;
  updated_at_ms: number;
}

export interface IdentityRow {
  id: number;
  player_id: string;
  provider: IdentityProvider;
  identifier: string;
  secret_hash: string | null;
  verified: number;
  created_at_ms: number;
}

export interface RefreshSessionRow {
  session_id: string;
  player_id: string;
  token_hash: string;
  family_id: string;
  user_agent: string | null;
  ip_addr: string | null;
  expires_at_ms: number;
  revoked_at_ms: number | null;
  created_at_ms: number;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  player_id            TEXT PRIMARY KEY,
  nickname             TEXT NOT NULL,
  discriminator        TEXT NOT NULL,
  student_code         TEXT,
  avatar_id            TEXT NOT NULL DEFAULT '${DEFAULT_AVATAR_ID}',
  seen_avatar_ids_json TEXT,
  account_type         TEXT NOT NULL DEFAULT 'guest',
  status               TEXT NOT NULL DEFAULT 'active',
  ban_reason           TEXT,
  ban_until_ms         INTEGER,
  cpp_provisioned      INTEGER NOT NULL DEFAULT 0,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  created_at_ms        INTEGER NOT NULL,
  updated_at_ms        INTEGER NOT NULL,
  last_login_ms        INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_nick_disc ON users(nickname, discriminator);

CREATE TABLE IF NOT EXISTS match_records (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id             TEXT NOT NULL REFERENCES users(player_id) ON DELETE CASCADE,
  room_id               TEXT NOT NULL,
  match_mode            INTEGER NOT NULL DEFAULT 1,
  hero_id               INTEGER NOT NULL DEFAULT 3,
  seat                  INTEGER NOT NULL DEFAULT 0,
  settle_order          INTEGER NOT NULL DEFAULT 1,
  placement             INTEGER NOT NULL DEFAULT 4,
  is_win                INTEGER NOT NULL DEFAULT 0,
  win_count             INTEGER NOT NULL DEFAULT 0,
  dealt_damage_x10      INTEGER NOT NULL DEFAULT 0,
  rank_score            INTEGER NOT NULL DEFAULT 0,
  finished_at_ms        INTEGER NOT NULL,
  UNIQUE(player_id, room_id)
);
CREATE INDEX IF NOT EXISTS idx_match_records_player_mode_time
  ON match_records(player_id, match_mode, finished_at_ms DESC);

CREATE TABLE IF NOT EXISTS match_win_records (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id             TEXT NOT NULL REFERENCES users(player_id) ON DELETE CASCADE,
  room_id               TEXT NOT NULL,
  match_mode            INTEGER NOT NULL DEFAULT 1,
  hero_id               INTEGER NOT NULL DEFAULT 3,
  round_index           INTEGER NOT NULL DEFAULT 0,
  win_type              INTEGER NOT NULL DEFAULT 0,
  total_fan             INTEGER NOT NULL DEFAULT 0,
  yakuman_count         INTEGER NOT NULL DEFAULT 0,
  d_base_x10            INTEGER NOT NULL DEFAULT 0,
  max_damage_x10        INTEGER NOT NULL DEFAULT 0,
  yakus_json            TEXT NOT NULL DEFAULT '[]',
  hand_json             TEXT,
  created_at_ms         INTEGER NOT NULL,
  UNIQUE(player_id, room_id, round_index, total_fan, yakuman_count, d_base_x10)
);
CREATE INDEX IF NOT EXISTS idx_match_win_records_player_time
  ON match_win_records(player_id, created_at_ms DESC);

CREATE TABLE IF NOT EXISTS friendships (
  user_a          TEXT NOT NULL,
  user_b          TEXT NOT NULL,
  created_at_ms   INTEGER NOT NULL,
  PRIMARY KEY (user_a, user_b)
);
CREATE INDEX IF NOT EXISTS idx_friendships_user_b ON friendships(user_b);

CREATE TABLE IF NOT EXISTS friend_requests (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  from_player     TEXT NOT NULL,
  to_player       TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending',
  created_at_ms   INTEGER NOT NULL,
  updated_at_ms   INTEGER NOT NULL,
  UNIQUE(from_player, to_player)
);
CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_player, status);
CREATE INDEX IF NOT EXISTS idx_friend_requests_from ON friend_requests(from_player, status);

CREATE TABLE IF NOT EXISTS user_identities (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id       TEXT NOT NULL REFERENCES users(player_id) ON DELETE CASCADE,
  provider        TEXT NOT NULL,
  identifier      TEXT NOT NULL,
  secret_hash     TEXT,
  verified        INTEGER NOT NULL DEFAULT 0,
  created_at_ms   INTEGER NOT NULL,
  UNIQUE(provider, identifier)
);
CREATE INDEX IF NOT EXISTS idx_identities_player ON user_identities(player_id);

CREATE TABLE IF NOT EXISTS refresh_sessions (
  session_id      TEXT PRIMARY KEY,
  player_id       TEXT NOT NULL REFERENCES users(player_id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL UNIQUE,
  family_id       TEXT NOT NULL,
  user_agent      TEXT,
  ip_addr         TEXT,
  expires_at_ms   INTEGER NOT NULL,
  revoked_at_ms   INTEGER,
  created_at_ms   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_player ON refresh_sessions(player_id);
CREATE INDEX IF NOT EXISTS idx_sessions_family ON refresh_sessions(family_id);

CREATE TABLE IF NOT EXISTS auth_audit_logs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id       TEXT,
  event_type      TEXT NOT NULL,
  ip_addr         TEXT,
  detail_json     TEXT,
  created_at_ms   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_player_time ON auth_audit_logs(player_id, created_at_ms DESC);
`;

export class AuthDatabase {
  private readonly db: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('synchronous = NORMAL');
    this.db.exec(SCHEMA_SQL);
    this.migrateStudentCodes();
    this.migrateAvatarColumn();
    this.migrateSeenAvatarsColumn();
    this.migrateOnboardingColumn();
  }

  private migrateOnboardingColumn(): void {
    const columns = this.db.pragma('table_info(users)') as Array<{ name: string }>;
    const hasOnboarding = columns.some((c) => c.name === 'onboarding_completed');
    if (!hasOnboarding) {
      this.db.exec('ALTER TABLE users ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 0');
      this.db.exec('UPDATE users SET onboarding_completed = 1');
    }
  }

  private migrateSeenAvatarsColumn(): void {
    const columns = this.db.pragma('table_info(users)') as Array<{ name: string }>;
    const hasSeen = columns.some((c) => c.name === 'seen_avatar_ids_json');
    if (!hasSeen) {
      this.db.exec('ALTER TABLE users ADD COLUMN seen_avatar_ids_json TEXT');
    }
    this.db
      .prepare('UPDATE users SET seen_avatar_ids_json = ? WHERE seen_avatar_ids_json IS NULL')
      .run(JSON.stringify(DEFAULT_UNLOCKED_AVATAR_IDS));
  }

  private migrateAvatarColumn(): void {
    const columns = this.db.pragma('table_info(users)') as Array<{ name: string }>;
    const hasAvatarId = columns.some((c) => c.name === 'avatar_id');
    if (!hasAvatarId) {
      this.db.exec(`ALTER TABLE users ADD COLUMN avatar_id TEXT NOT NULL DEFAULT '${DEFAULT_AVATAR_ID}'`);
    }
    this.db
      .prepare(`UPDATE users SET avatar_id = ? WHERE avatar_id IS NULL OR avatar_id = ''`)
      .run(DEFAULT_AVATAR_ID);
  }

  private migrateStudentCodes(): void {
    const columns = this.db.pragma('table_info(users)') as Array<{ name: string }>;
    const hasStudentCode = columns.some((c) => c.name === 'student_code');
    if (!hasStudentCode) {
      this.db.exec('ALTER TABLE users ADD COLUMN student_code TEXT');
    }

    const rows = this.db
      .prepare(
        `SELECT player_id, student_code, account_type
         FROM users
         WHERE status != 'deleted'
         ORDER BY created_at_ms ASC, player_id ASC`,
      )
      .all() as Array<{ player_id: string; student_code: string | null; account_type: AccountType }>;

    const used = new Set<string>();
    const toBackfill: Array<{ player_id: string; account_type: AccountType }> = [];
    for (const row of rows) {
      const code = row.student_code?.trim() ?? '';
      if (/^\d{6}$/.test(code) && !used.has(code)) {
        used.add(code);
      } else {
        toBackfill.push({ player_id: row.player_id, account_type: row.account_type });
      }
    }

    if (toBackfill.length > 0) {
      const updateStmt = this.db.prepare('UPDATE users SET student_code = ? WHERE player_id = ?');
      const nextVanity = (): string | null => {
        for (let n = VANITY_UID_START; n <= VANITY_UID_END; n++) {
          const candidate = formatVanityUid(n);
          if (!used.has(candidate)) return candidate;
        }
        return null;
      };
      this.transaction(() => {
        for (const item of toBackfill) {
          let code: string | null = item.account_type === 'registered' ? nextVanity() : null;
          if (!code) {
            code = generateStudentCode();
            let guard = 0;
            while (used.has(code)) {
              guard++;
              if (guard > 200) {
                // Deterministic fallback scan across 100000..999999
                const base = Number.parseInt(code, 10);
                for (let offset = 1; offset < 900000; offset++) {
                  const candidate = String(100000 + ((base - 100000 + offset) % 900000));
                  if (!used.has(candidate)) {
                    code = candidate;
                    break;
                  }
                }
                break;
              }
              code = generateStudentCode();
            }
          }
          used.add(code);
          updateStmt.run(code, item.player_id);
        }
      });
    }

    this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_student_code ON users(student_code)');
  }

  close(): void {
    this.db.close();
  }

  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  insertUser(
    user: Omit<
      UserRow,
      | 'ban_reason'
      | 'ban_until_ms'
      | 'cpp_provisioned'
      | 'avatar_id'
      | 'seen_avatar_ids_json'
      | 'onboarding_completed'
    > & {
      avatar_id?: string;
      seen_avatar_ids_json?: string | null;
      onboarding_completed?: number;
    },
  ): void {
    this.db
      .prepare(
        `INSERT INTO users (
          player_id, nickname, discriminator, student_code, avatar_id, seen_avatar_ids_json,
          account_type, status, cpp_provisioned, onboarding_completed, created_at_ms, updated_at_ms, last_login_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      )
      .run(
        user.player_id,
        user.nickname,
        user.discriminator,
        user.student_code,
        user.avatar_id ?? DEFAULT_AVATAR_ID,
        user.seen_avatar_ids_json ?? JSON.stringify(DEFAULT_UNLOCKED_AVATAR_IDS),
        user.account_type,
        user.status,
        user.onboarding_completed ?? 0,
        user.created_at_ms,
        user.updated_at_ms,
        user.last_login_ms,
      );
  }

  findUserById(playerId: string): UserRow | null {
    const row = this.db.prepare('SELECT * FROM users WHERE player_id = ?').get(playerId);
    return (row as UserRow | undefined) ?? null;
  }

  findUserByStudentCode(studentCode: string): UserRow | null {
    const row = this.db.prepare('SELECT * FROM users WHERE student_code = ?').get(studentCode);
    return (row as UserRow | undefined) ?? null;
  }

  findUserByNickAndDisc(nickname: string, discriminator: string): UserRow | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(nickname) = LOWER(?) AND discriminator = ? LIMIT 1')
      .get(nickname, discriminator);
    return (row as UserRow | undefined) ?? null;
  }

  studentCodeExists(studentCode: string): boolean {
    const row = this.db.prepare('SELECT 1 FROM users WHERE student_code = ?').get(studentCode);
    return Boolean(row);
  }

  findNextAvailableVanityCode(): string | null {
    const minCode = formatVanityUid(VANITY_UID_START);
    const maxCode = formatVanityUid(VANITY_UID_END);
    const rows = this.db
      .prepare('SELECT student_code FROM users WHERE student_code >= ? AND student_code <= ?')
      .all(minCode, maxCode) as Array<{ student_code: string }>;
    const used = new Set(rows.map((r) => r.student_code));
    for (let n = VANITY_UID_START; n <= VANITY_UID_END; n++) {
      const candidate = formatVanityUid(n);
      if (!used.has(candidate)) return candidate;
    }
    return null;
  }

  nickDiscExists(nickname: string, discriminator: string): boolean {
    const row = this.db
      .prepare('SELECT 1 FROM users WHERE nickname = ? AND discriminator = ?')
      .get(nickname, discriminator);
    return Boolean(row);
  }

  updateLastLogin(playerId: string, nowMs: number): void {
    this.db
      .prepare('UPDATE users SET last_login_ms = ?, updated_at_ms = ? WHERE player_id = ?')
      .run(nowMs, nowMs, playerId);
  }

  setCppProvisioned(playerId: string, provisioned: boolean, nowMs: number): void {
    this.db
      .prepare('UPDATE users SET cpp_provisioned = ?, updated_at_ms = ? WHERE player_id = ?')
      .run(provisioned ? 1 : 0, nowMs, playerId);
  }

  setOnboardingCompleted(playerId: string, completed: boolean, nowMs: number): void {
    this.db
      .prepare('UPDATE users SET onboarding_completed = ?, updated_at_ms = ? WHERE player_id = ?')
      .run(completed ? 1 : 0, nowMs, playerId);
  }

  upgradeUserToRegistered(
    playerId: string,
    nickname: string | null,
    discriminator: string | null,
    nowMs: number,
    newStudentCode?: string | null,
  ): void {
    const sets: string[] = [`account_type = 'registered'`, 'updated_at_ms = ?'];
    const params: unknown[] = [nowMs];
    if (nickname && discriminator) {
      sets.push('nickname = ?', 'discriminator = ?');
      params.push(nickname, discriminator);
    }
    if (newStudentCode) {
      sets.push('student_code = ?');
      params.push(newStudentCode);
    }
    params.push(playerId);
    this.db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE player_id = ?`).run(...params);
  }

  updateUserNickname(playerId: string, nickname: string, discriminator: string, nowMs: number): void {
    this.db
      .prepare('UPDATE users SET nickname = ?, discriminator = ?, updated_at_ms = ? WHERE player_id = ?')
      .run(nickname, discriminator, nowMs, playerId);
  }

  updateUserAvatar(playerId: string, avatarId: string, nowMs: number): void {
    this.db
      .prepare('UPDATE users SET avatar_id = ?, updated_at_ms = ? WHERE player_id = ?')
      .run(avatarId, nowMs, playerId);
  }

  updateUserSeenAvatars(playerId: string, seenIds: string[], nowMs: number): void {
    this.db
      .prepare('UPDATE users SET seen_avatar_ids_json = ?, updated_at_ms = ? WHERE player_id = ?')
      .run(JSON.stringify(seenIds), nowMs, playerId);
  }

  /**
   * 回收长期未活跃的临时游客账号及其 6 位学籍 UID（绝不影响正式账号与靓号）
   */
  reclaimInactiveGuests(
    nowMs = Date.now(),
    opts: { emptyTtlMs?: number; inactiveTtlMs?: number } = {},
  ): number {
    const emptyTtlMs = opts.emptyTtlMs ?? 7 * 24 * 60 * 60 * 1000;
    const inactiveTtlMs = opts.inactiveTtlMs ?? 30 * 24 * 60 * 60 * 1000;
    const emptyCutoff = nowMs - emptyTtlMs;
    const inactiveCutoff = nowMs - inactiveTtlMs;

    return this.transaction(() => {
      const candidates = this.db
        .prepare(
          `SELECT player_id, student_code
           FROM users
           WHERE account_type = 'guest'
             AND status = 'active'
             AND student_code IS NOT NULL
             AND (
               (
                 last_login_ms < ?
                 AND NOT EXISTS (SELECT 1 FROM match_records mr WHERE mr.player_id = users.player_id)
                 AND NOT EXISTS (SELECT 1 FROM friendships f WHERE f.user_a = users.player_id OR f.user_b = users.player_id)
               )
               OR (
                 last_login_ms < ?
                 AND NOT EXISTS (
                   SELECT 1 FROM refresh_sessions rs
                   WHERE rs.player_id = users.player_id
                     AND rs.revoked_at_ms IS NULL
                     AND rs.expires_at_ms > ?
                 )
               )
             )`,
        )
        .all(emptyCutoff, inactiveCutoff, nowMs) as Array<{ player_id: string; student_code: string }>;

      if (candidates.length === 0) return 0;

      const clearUserStmt = this.db.prepare(
        `UPDATE users SET student_code = NULL, status = 'deleted', updated_at_ms = ? WHERE player_id = ?`,
      );
      const revokeSessionsStmt = this.db.prepare(
        `UPDATE refresh_sessions SET revoked_at_ms = ? WHERE player_id = ? AND revoked_at_ms IS NULL`,
      );
      const deleteFriendshipsStmt = this.db.prepare(
        `DELETE FROM friendships WHERE user_a = ? OR user_b = ?`,
      );
      const deleteFriendRequestsStmt = this.db.prepare(
        `DELETE FROM friend_requests WHERE from_player = ? OR to_player = ?`,
      );
      const auditStmt = this.db.prepare(
        `INSERT INTO auth_audit_logs (player_id, event_type, ip_addr, detail_json, created_at_ms)
         VALUES (?, 'guest_uid_reclaimed', NULL, ?, ?)`,
      );

      for (const row of candidates) {
        clearUserStmt.run(nowMs, row.player_id);
        revokeSessionsStmt.run(nowMs, row.player_id);
        deleteFriendshipsStmt.run(row.player_id, row.player_id);
        deleteFriendRequestsStmt.run(row.player_id, row.player_id);
        auditStmt.run(
          row.player_id,
          JSON.stringify({ reclaimedUid: row.student_code }),
          nowMs,
        );
      }

      return candidates.length;
    });
  }

  upsertMatchRecord(row: MatchRecordInsert): void {
    this.db
      .prepare(
        `INSERT INTO match_records (
          player_id, room_id, match_mode, hero_id, seat, settle_order, placement,
          is_win, win_count, dealt_damage_x10, rank_score, finished_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(player_id, room_id) DO NOTHING`,
      )
      .run(
        row.player_id,
        row.room_id,
        row.match_mode,
        row.hero_id,
        row.seat,
        row.settle_order,
        row.placement,
        row.is_win,
        row.win_count,
        row.dealt_damage_x10,
        row.rank_score,
        row.finished_at_ms,
      );
  }

  insertMatchWinRecord(row: MatchWinRecordInsert): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO match_win_records (
          player_id, room_id, match_mode, hero_id, round_index, win_type,
          total_fan, yakuman_count, d_base_x10, max_damage_x10,
          yakus_json, hand_json, created_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        row.player_id,
        row.room_id,
        row.match_mode,
        row.hero_id,
        row.round_index,
        row.win_type,
        row.total_fan,
        row.yakuman_count,
        row.d_base_x10,
        row.max_damage_x10,
        row.yakus_json,
        row.hand_json,
        row.created_at_ms,
      );
  }

  getRankedMatchStats(playerId: string, recentLimit = 20): RankedMatchStatsRow {
    const agg = this.db
      .prepare(
        `SELECT
           COUNT(*) AS ranked_matches,
           COALESCE(SUM(is_win), 0) AS ranked_wins,
           COALESCE(SUM(win_count), 0) AS total_win_count,
           COALESCE(MAX(dealt_damage_x10), 0) AS max_dealt_damage_x10
         FROM match_records
         WHERE player_id = ? AND match_mode = 1`,
      )
      .get(playerId) as {
      ranked_matches: number;
      ranked_wins: number;
      total_win_count: number;
      max_dealt_damage_x10: number;
    };

    const recentMatches = this.db
      .prepare(
        `SELECT * FROM match_records
         WHERE player_id = ? AND match_mode = 1
         ORDER BY finished_at_ms DESC, id DESC
         LIMIT ?`,
      )
      .all(playerId, recentLimit) as MatchRecordRow[];

    const heroUsage = this.db
      .prepare(
        `SELECT hero_id, COUNT(*) AS count, COALESCE(SUM(is_win), 0) AS wins
         FROM match_records
         WHERE player_id = ? AND match_mode = 1
         GROUP BY hero_id
         ORDER BY count DESC, wins DESC, hero_id ASC`,
      )
      .all(playerId) as Array<{ hero_id: number; count: number; wins: number }>;

    return {
      rankedMatches: agg.ranked_matches,
      rankedWins: agg.ranked_wins,
      totalWinCount: agg.total_win_count,
      maxDealtDamageX10: agg.max_dealt_damage_x10,
      recentMatches,
      heroUsage,
    };
  }

  listRecentBigHands(playerId: string, limit = 8): MatchWinRecordRow[] {
    return this.db
      .prepare(
        `SELECT * FROM match_win_records
         WHERE player_id = ? AND (yakuman_count > 0 OR total_fan >= 3)
         ORDER BY created_at_ms DESC, id DESC
         LIMIT ?`,
      )
      .all(playerId, limit) as MatchWinRecordRow[];
  }

  listRecentTopHands(playerId: string, limit = 4): MatchWinRecordRow[] {
    return this.db
      .prepare(
        `SELECT * FROM match_win_records
         WHERE player_id = ?
         ORDER BY yakuman_count DESC, total_fan DESC, max_damage_x10 DESC, created_at_ms DESC, id DESC
         LIMIT ?`,
      )
      .all(playerId, limit) as MatchWinRecordRow[];
  }

  insertIdentity(params: {
    playerId: string;
    provider: IdentityProvider;
    identifier: string;
    secretHash: string | null;
    verified?: number;
    createdAtMs: number;
  }): void {
    this.db
      .prepare(
        `INSERT INTO user_identities (player_id, provider, identifier, secret_hash, verified, created_at_ms)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        params.playerId,
        params.provider,
        params.identifier,
        params.secretHash,
        params.verified ?? 0,
        params.createdAtMs,
      );
  }

  findIdentity(provider: IdentityProvider, identifier: string): IdentityRow | null {
    const row = this.db
      .prepare('SELECT * FROM user_identities WHERE provider = ? AND identifier = ?')
      .get(provider, identifier);
    return (row as IdentityRow | undefined) ?? null;
  }

  findIdentitiesByPlayer(playerId: string): IdentityRow[] {
    return this.db
      .prepare('SELECT * FROM user_identities WHERE player_id = ? ORDER BY id ASC')
      .all(playerId) as IdentityRow[];
  }

  insertRefreshSession(row: Omit<RefreshSessionRow, 'revoked_at_ms'>): void {
    this.db
      .prepare(
        `INSERT INTO refresh_sessions (
          session_id, player_id, token_hash, family_id, user_agent, ip_addr,
          expires_at_ms, revoked_at_ms, created_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      )
      .run(
        row.session_id,
        row.player_id,
        row.token_hash,
        row.family_id,
        row.user_agent,
        row.ip_addr,
        row.expires_at_ms,
        row.created_at_ms,
      );
  }

  findRefreshSessionByHash(tokenHash: string): RefreshSessionRow | null {
    const row = this.db
      .prepare('SELECT * FROM refresh_sessions WHERE token_hash = ?')
      .get(tokenHash);
    return (row as RefreshSessionRow | undefined) ?? null;
  }

  revokeRefreshSession(sessionId: string, nowMs: number): void {
    this.db
      .prepare('UPDATE refresh_sessions SET revoked_at_ms = ? WHERE session_id = ? AND revoked_at_ms IS NULL')
      .run(nowMs, sessionId);
  }

  revokeSessionFamily(familyId: string, nowMs: number): void {
    this.db
      .prepare('UPDATE refresh_sessions SET revoked_at_ms = ? WHERE family_id = ? AND revoked_at_ms IS NULL')
      .run(nowMs, familyId);
  }

  revokeAllPlayerSessions(playerId: string, nowMs: number): void {
    this.db
      .prepare('UPDATE refresh_sessions SET revoked_at_ms = ? WHERE player_id = ? AND revoked_at_ms IS NULL')
      .run(nowMs, playerId);
  }

  insertAuditLog(params: {
    playerId: string | null;
    eventType: string;
    ipAddr: string | null;
    detail?: Record<string, unknown>;
    createdAtMs: number;
  }): void {
    this.db
      .prepare(
        `INSERT INTO auth_audit_logs (player_id, event_type, ip_addr, detail_json, created_at_ms)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        params.playerId,
        params.eventType,
        params.ipAddr,
        params.detail ? JSON.stringify(params.detail) : null,
        params.createdAtMs,
      );
  }

  // ---- Friendships & Friend Requests (no chat) ----

  private canonicalPair(a: string, b: string): [string, string] {
    return a < b ? [a, b] : [b, a];
  }

  areFriends(a: string, b: string): boolean {
    const [userA, userB] = this.canonicalPair(a, b);
    const row = this.db
      .prepare('SELECT 1 FROM friendships WHERE user_a = ? AND user_b = ?')
      .get(userA, userB);
    return Boolean(row);
  }

  addFriendship(a: string, b: string, nowMs: number): void {
    const [userA, userB] = this.canonicalPair(a, b);
    this.db
      .prepare('INSERT OR IGNORE INTO friendships (user_a, user_b, created_at_ms) VALUES (?, ?, ?)')
      .run(userA, userB, nowMs);
  }

  removeFriendship(a: string, b: string): boolean {
    const [userA, userB] = this.canonicalPair(a, b);
    const info = this.db
      .prepare('DELETE FROM friendships WHERE user_a = ? AND user_b = ?')
      .run(userA, userB);
    return info.changes > 0;
  }

  listFriendIds(playerId: string): string[] {
    const rows = this.db
      .prepare(
        `SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END AS friend_id
         FROM friendships
         WHERE user_a = ? OR user_b = ?`,
      )
      .all(playerId, playerId, playerId) as Array<{ friend_id: string }>;
    return rows.map((r) => r.friend_id);
  }

  findFriendRequestById(id: number): FriendRequestRow | null {
    const row = this.db.prepare('SELECT * FROM friend_requests WHERE id = ?').get(id);
    return (row as FriendRequestRow | undefined) ?? null;
  }

  findFriendRequestBetween(fromPlayer: string, toPlayer: string): FriendRequestRow | null {
    const row = this.db
      .prepare('SELECT * FROM friend_requests WHERE from_player = ? AND to_player = ?')
      .get(fromPlayer, toPlayer);
    return (row as FriendRequestRow | undefined) ?? null;
  }

  upsertPendingFriendRequest(fromPlayer: string, toPlayer: string, nowMs: number): FriendRequestRow {
    this.db
      .prepare(
        `INSERT INTO friend_requests (from_player, to_player, status, created_at_ms, updated_at_ms)
         VALUES (?, ?, 'pending', ?, ?)
         ON CONFLICT(from_player, to_player) DO UPDATE SET
           status = 'pending',
           created_at_ms = excluded.created_at_ms,
           updated_at_ms = excluded.updated_at_ms`,
      )
      .run(fromPlayer, toPlayer, nowMs, nowMs);
    return this.findFriendRequestBetween(fromPlayer, toPlayer)!;
  }

  updateFriendRequestStatus(id: number, status: FriendRequestStatus, nowMs: number): void {
    this.db
      .prepare('UPDATE friend_requests SET status = ?, updated_at_ms = ? WHERE id = ?')
      .run(status, nowMs, id);
  }

  listIncomingPendingRequests(playerId: string): FriendRequestRow[] {
    return this.db
      .prepare(
        `SELECT * FROM friend_requests
         WHERE to_player = ? AND status = 'pending'
         ORDER BY created_at_ms DESC, id DESC`,
      )
      .all(playerId) as FriendRequestRow[];
  }

  listOutgoingPendingRequests(playerId: string): FriendRequestRow[] {
    return this.db
      .prepare(
        `SELECT * FROM friend_requests
         WHERE from_player = ? AND status = 'pending'
         ORDER BY created_at_ms DESC, id DESC`,
      )
      .all(playerId) as FriendRequestRow[];
  }

  countIncomingPendingRequests(playerId: string): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM friend_requests
         WHERE to_player = ? AND status = 'pending'`,
      )
      .get(playerId) as { cnt: number };
    return row.cnt;
  }
}

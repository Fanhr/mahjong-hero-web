import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { generateStudentCode } from './authCrypto.js';

export type AccountType = 'guest' | 'registered';
export type AccountStatus = 'active' | 'banned' | 'deleted';
export type IdentityProvider = 'guest' | 'username' | 'email';
export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface UserRow {
  player_id: string;
  nickname: string;
  discriminator: string;
  student_code: string;
  account_type: AccountType;
  status: AccountStatus;
  ban_reason: string | null;
  ban_until_ms: number | null;
  cpp_provisioned: number;
  created_at_ms: number;
  updated_at_ms: number;
  last_login_ms: number;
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
  player_id       TEXT PRIMARY KEY,
  nickname        TEXT NOT NULL,
  discriminator   TEXT NOT NULL,
  student_code    TEXT,
  account_type    TEXT NOT NULL DEFAULT 'guest',
  status          TEXT NOT NULL DEFAULT 'active',
  ban_reason      TEXT,
  ban_until_ms    INTEGER,
  cpp_provisioned INTEGER NOT NULL DEFAULT 0,
  created_at_ms   INTEGER NOT NULL,
  updated_at_ms   INTEGER NOT NULL,
  last_login_ms   INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_nick_disc ON users(nickname, discriminator);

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
  }

  private migrateStudentCodes(): void {
    const columns = this.db.pragma('table_info(users)') as Array<{ name: string }>;
    const hasStudentCode = columns.some((c) => c.name === 'student_code');
    if (!hasStudentCode) {
      this.db.exec('ALTER TABLE users ADD COLUMN student_code TEXT');
    }

    const rows = this.db
      .prepare('SELECT player_id, student_code FROM users ORDER BY created_at_ms ASC, player_id ASC')
      .all() as Array<{ player_id: string; student_code: string | null }>;

    const used = new Set<string>();
    const toBackfill: string[] = [];
    for (const row of rows) {
      const code = row.student_code?.trim() ?? '';
      if (/^[1-9]\d{5}$/.test(code) && !used.has(code)) {
        used.add(code);
      } else {
        toBackfill.push(row.player_id);
      }
    }

    if (toBackfill.length > 0) {
      const updateStmt = this.db.prepare('UPDATE users SET student_code = ? WHERE player_id = ?');
      this.transaction(() => {
        for (const playerId of toBackfill) {
          let code = generateStudentCode();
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
          used.add(code);
          updateStmt.run(code, playerId);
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

  insertUser(user: Omit<UserRow, 'ban_reason' | 'ban_until_ms' | 'cpp_provisioned'>): void {
    this.db
      .prepare(
        `INSERT INTO users (
          player_id, nickname, discriminator, student_code, account_type, status,
          cpp_provisioned, created_at_ms, updated_at_ms, last_login_ms
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      )
      .run(
        user.player_id,
        user.nickname,
        user.discriminator,
        user.student_code,
        user.account_type,
        user.status,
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

  upgradeUserToRegistered(playerId: string, nickname: string | null, discriminator: string | null, nowMs: number): void {
    if (nickname && discriminator) {
      this.db
        .prepare(
          `UPDATE users
           SET account_type = 'registered', nickname = ?, discriminator = ?, updated_at_ms = ?
           WHERE player_id = ?`,
        )
        .run(nickname, discriminator, nowMs, playerId);
    } else {
      this.db
        .prepare(`UPDATE users SET account_type = 'registered', updated_at_ms = ? WHERE player_id = ?`)
        .run(nowMs, playerId);
    }
  }

  updateUserNickname(playerId: string, nickname: string, discriminator: string, nowMs: number): void {
    this.db
      .prepare('UPDATE users SET nickname = ?, discriminator = ?, updated_at_ms = ? WHERE player_id = ?')
      .run(nickname, discriminator, nowMs, playerId);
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

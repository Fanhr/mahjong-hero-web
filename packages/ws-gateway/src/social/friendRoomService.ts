import crypto from 'node:crypto';
import { generateOpaqueToken } from '../auth/authCrypto.js';
import { normalizeAvatarId } from '../auth/avatarCatalog.js';
import { AuthError, type AuthService } from '../auth/authService.js';
import type { PresenceTracker } from './presenceTracker.js';
import type { SocialService } from './socialService.js';

export interface FriendRoomMemberSnapshot {
  playerId: string;
  nickname: string;
  studentCode: string;
  avatarId: string;
  displayName: string;
  heroId: number;
  ready: boolean;
  isHost: boolean;
}

export interface FriendRoomSnapshot {
  code: string;
  hostPlayerId: string;
  status: 'waiting' | 'launching';
  launchToken: string | null;
  members: FriendRoomMemberSnapshot[];
  pendingInvitedIds: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FriendInviteItem {
  inviteId: string;
  roomCode: string;
  fromPlayerId: string;
  fromNickname: string;
  fromStudentCode: string;
  fromAvatarId: string;
  fromDisplayName: string;
  toPlayerId: string;
  createdAtMs: number;
  expiresAtMs: number;
}

interface FriendRoomMemberInternal {
  playerId: string;
  heroId: number;
  ready: boolean;
  joinedAtMs: number;
}

interface FriendRoomInternal {
  code: string;
  hostPlayerId: string;
  status: 'waiting' | 'launching';
  launchToken: string | null;
  launchingAtMs: number | null;
  members: FriendRoomMemberInternal[];
  pendingInvitedIds: Set<string>;
  createdAtMs: number;
  updatedAtMs: number;
}

interface FriendInviteInternal {
  inviteId: string;
  roomCode: string;
  fromPlayerId: string;
  toPlayerId: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface FriendRoomServiceOptions {
  roomIdleTtlMs?: number;
  inviteTtlMs?: number;
  launchingGraceMs?: number;
}

const DEFAULT_ROOM_IDLE_TTL_MS = 30 * 60 * 1000;
const DEFAULT_INVITE_TTL_MS = 60 * 1000;
const DEFAULT_LAUNCHING_GRACE_MS = 15 * 1000;
const MAX_ROOM_MEMBERS = 4;

function normalizeHeroId(rawHeroId: unknown): number {
  if (rawHeroId === undefined || rawHeroId === null) return 1;
  if (typeof rawHeroId !== 'number' || !Number.isInteger(rawHeroId) || rawHeroId < 0 || rawHeroId > 99) {
    throw new AuthError(400, 'INVALID_HERO_ID', '无效的出战角色');
  }
  return rawHeroId;
}

function normalizeRoomCode(rawCode: string): string {
  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    throw new AuthError(400, 'INVALID_ROOM_CODE', '房间号需为 6 位数字');
  }
  return code;
}

/**
 * 友人房内存态管理服务：
 * - 6 位数字房间号（100000..999999），空闲 TTL 30 分钟
 * - 邀请 60 秒过期，仅限好友且对方在线且不在对局中
 * - startRoom 生成 launchToken = "fr:${code}:${members.length}:${nonce}"
 *   并在 15s 宽限期内保持房间对所有成员可见，直至各自收到 S_MATCH_FOUND / S_GAME_START 清理
 */
export class FriendRoomService {
  private readonly auth: AuthService;
  private readonly presence: PresenceTracker;
  private readonly social: SocialService;
  private readonly roomIdleTtlMs: number;
  private readonly inviteTtlMs: number;
  private readonly launchingGraceMs: number;

  private readonly rooms = new Map<string, FriendRoomInternal>();
  private readonly playerToRoom = new Map<string, string>();
  private readonly invites = new Map<string, FriendInviteInternal>();

  constructor(
    auth: AuthService,
    presence: PresenceTracker,
    social: SocialService,
    opts: FriendRoomServiceOptions = {},
  ) {
    this.auth = auth;
    this.presence = presence;
    this.social = social;
    this.roomIdleTtlMs = opts.roomIdleTtlMs ?? DEFAULT_ROOM_IDLE_TTL_MS;
    this.inviteTtlMs = opts.inviteTtlMs ?? DEFAULT_INVITE_TTL_MS;
    this.launchingGraceMs = opts.launchingGraceMs ?? DEFAULT_LAUNCHING_GRACE_MS;
  }

  private allocateRoomCode(): string {
    for (let i = 0; i < 100; i++) {
      const code = String(crypto.randomInt(100000, 1000000));
      if (!this.rooms.has(code)) return code;
    }
    const base = crypto.randomInt(100000, 1000000);
    for (let offset = 1; offset < 900000; offset++) {
      const candidate = String(100000 + ((base - 100000 + offset) % 900000));
      if (!this.rooms.has(candidate)) return candidate;
    }
    throw new AuthError(503, 'ROOM_CAPACITY_FULL', '当前友人房数量已满，请稍后重试');
  }

  private deleteRoom(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    for (const member of room.members) {
      if (this.playerToRoom.get(member.playerId) === code) {
        this.playerToRoom.delete(member.playerId);
      }
    }
    this.rooms.delete(code);
    this.clearInvitesForRoom(code);
  }

  private clearInvitesForRoom(roomCode: string): void {
    for (const [id, inv] of this.invites) {
      if (inv.roomCode === roomCode) {
        this.invites.delete(id);
      }
    }
  }

  private removeInviteById(inviteId: string): void {
    const inv = this.invites.get(inviteId);
    if (!inv) return;
    this.invites.delete(inviteId);
    const room = this.rooms.get(inv.roomCode);
    if (!room) return;
    let stillPending = false;
    for (const other of this.invites.values()) {
      if (other.roomCode === inv.roomCode && other.toPlayerId === inv.toPlayerId) {
        stillPending = true;
        break;
      }
    }
    if (!stillPending) {
      room.pendingInvitedIds.delete(inv.toPlayerId);
    }
  }

  private clearInvitesForRoomAndTarget(roomCode: string, targetPlayerId: string): void {
    for (const [id, inv] of this.invites) {
      if (inv.roomCode === roomCode && inv.toPlayerId === targetPlayerId) {
        this.invites.delete(id);
      }
    }
    const room = this.rooms.get(roomCode);
    room?.pendingInvitedIds.delete(targetPlayerId);
  }

  private pruneExpired(nowMs = Date.now()): void {
    for (const [code, room] of this.rooms) {
      if (room.members.length === 0) {
        this.deleteRoom(code);
        continue;
      }
      if (room.status === 'waiting' && nowMs - room.updatedAtMs > this.roomIdleTtlMs) {
        this.deleteRoom(code);
        continue;
      }
      if (
        room.status === 'launching' &&
        room.launchingAtMs !== null &&
        nowMs - room.launchingAtMs > this.launchingGraceMs
      ) {
        this.deleteRoom(code);
      }
    }

    for (const [id, inv] of this.invites) {
      const room = this.rooms.get(inv.roomCode);
      if (inv.expiresAtMs <= nowMs || !room || room.status !== 'waiting') {
        this.removeInviteById(id);
      }
    }
  }

  private hydrateRoom(room: FriendRoomInternal): FriendRoomSnapshot {
    const db = this.auth.getDatabase();
    const members: FriendRoomMemberSnapshot[] = room.members.map((m) => {
      const user = db.findUserById(m.playerId);
      const nickname = user?.nickname ?? m.playerId;
      const studentCode = user?.student_code ?? '';
      return {
        playerId: m.playerId,
        nickname,
        studentCode,
        avatarId: normalizeAvatarId(user?.avatar_id),
        displayName: nickname,
        heroId: m.heroId,
        ready: m.playerId === room.hostPlayerId ? true : m.ready,
        isHost: m.playerId === room.hostPlayerId,
      };
    });

    return {
      code: room.code,
      hostPlayerId: room.hostPlayerId,
      status: room.status,
      launchToken: room.launchToken,
      members,
      pendingInvitedIds: Array.from(room.pendingInvitedIds),
      createdAtMs: room.createdAtMs,
      updatedAtMs: room.updatedAtMs,
    };
  }

  private hydrateInvite(inv: FriendInviteInternal): FriendInviteItem | null {
    const fromUser = this.auth.getDatabase().findUserById(inv.fromPlayerId);
    if (!fromUser) return null;
    return {
      inviteId: inv.inviteId,
      roomCode: inv.roomCode,
      fromPlayerId: fromUser.player_id,
      fromNickname: fromUser.nickname,
      fromStudentCode: fromUser.student_code,
      fromAvatarId: normalizeAvatarId(fromUser.avatar_id),
      fromDisplayName: fromUser.nickname,
      toPlayerId: inv.toPlayerId,
      createdAtMs: inv.createdAtMs,
      expiresAtMs: inv.expiresAtMs,
    };
  }

  private removeMemberFromRoom(playerId: string, room: FriendRoomInternal, nowMs: number): void {
    const idx = room.members.findIndex((m) => m.playerId === playerId);
    if (idx !== -1) {
      room.members.splice(idx, 1);
    }
    if (this.playerToRoom.get(playerId) === room.code) {
      this.playerToRoom.delete(playerId);
    }
    if (room.members.length === 0) {
      this.deleteRoom(room.code);
      return;
    }
    if (room.hostPlayerId === playerId && room.status === 'waiting') {
      room.hostPlayerId = room.members[0]!.playerId;
      room.members[0]!.ready = true;
    }
    room.updatedAtMs = nowMs;
  }

  getPlayerRoomCode(playerId: string, nowMs = Date.now()): string | null {
    this.pruneExpired(nowMs);
    const code = this.playerToRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room || !room.members.some((m) => m.playerId === playerId)) {
      this.playerToRoom.delete(playerId);
      return null;
    }
    return code;
  }

  getCurrentRoom(playerId: string, nowMs = Date.now()): FriendRoomSnapshot | null {
    this.pruneExpired(nowMs);
    const code = this.playerToRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room || !room.members.some((m) => m.playerId === playerId)) {
      this.playerToRoom.delete(playerId);
      return null;
    }
    return this.hydrateRoom(room);
  }

  createRoom(playerId: string, rawHeroId?: unknown, nowMs = Date.now()): FriendRoomSnapshot {
    this.pruneExpired(nowMs);
    const heroId = normalizeHeroId(rawHeroId);
    const existingCode = this.playerToRoom.get(playerId);
    if (existingCode) {
      const existing = this.rooms.get(existingCode);
      if (existing) {
        this.removeMemberFromRoom(playerId, existing, nowMs);
      } else {
        this.playerToRoom.delete(playerId);
      }
    }

    const code = this.allocateRoomCode();
    const room: FriendRoomInternal = {
      code,
      hostPlayerId: playerId,
      status: 'waiting',
      launchToken: null,
      launchingAtMs: null,
      members: [{ playerId, heroId, ready: true, joinedAtMs: nowMs }],
      pendingInvitedIds: new Set(),
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    this.rooms.set(code, room);
    this.playerToRoom.set(playerId, code);
    return this.hydrateRoom(room);
  }

  joinRoom(playerId: string, rawCode: string, rawHeroId?: unknown, nowMs = Date.now()): FriendRoomSnapshot {
    this.pruneExpired(nowMs);
    const code = normalizeRoomCode(rawCode);
    const heroId = normalizeHeroId(rawHeroId);
    const room = this.rooms.get(code);
    if (!room) {
      throw new AuthError(404, 'ROOM_NOT_FOUND', '房间不存在或已解散');
    }

    const existingMember = room.members.find((m) => m.playerId === playerId);
    if (existingMember) {
      if (rawHeroId !== undefined && room.status === 'waiting') {
        existingMember.heroId = heroId;
        room.updatedAtMs = nowMs;
      }
      return this.hydrateRoom(room);
    }

    if (room.status !== 'waiting') {
      throw new AuthError(409, 'ROOM_LAUNCHING', '该房间已开始匹配，无法加入');
    }
    if (room.members.length >= MAX_ROOM_MEMBERS) {
      throw new AuthError(409, 'ROOM_FULL', '房间已满（最多 4 人）');
    }

    const prevCode = this.playerToRoom.get(playerId);
    if (prevCode && prevCode !== code) {
      const prevRoom = this.rooms.get(prevCode);
      if (prevRoom) {
        this.removeMemberFromRoom(playerId, prevRoom, nowMs);
      } else {
        this.playerToRoom.delete(playerId);
      }
    }

    room.members.push({ playerId, heroId, ready: false, joinedAtMs: nowMs });
    this.playerToRoom.set(playerId, code);
    this.clearInvitesForRoomAndTarget(code, playerId);
    room.updatedAtMs = nowMs;
    return this.hydrateRoom(room);
  }

  updateMember(
    playerId: string,
    rawCode: string,
    patch: { heroId?: unknown; ready?: unknown },
    nowMs = Date.now(),
  ): FriendRoomSnapshot {
    this.pruneExpired(nowMs);
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new AuthError(404, 'ROOM_NOT_FOUND', '房间不存在或已解散');
    }
    const member = room.members.find((m) => m.playerId === playerId);
    if (!member) {
      throw new AuthError(403, 'NOT_IN_ROOM', '你不在该友人房中');
    }
    if (room.status !== 'waiting') {
      throw new AuthError(409, 'ROOM_LAUNCHING', '房间已开始匹配，无法修改状态');
    }

    if (patch.heroId !== undefined) {
      member.heroId = normalizeHeroId(patch.heroId);
    }
    if (patch.ready !== undefined) {
      if (typeof patch.ready !== 'boolean') {
        throw new AuthError(400, 'INVALID_READY', '准备状态无效');
      }
      member.ready = playerId === room.hostPlayerId ? true : patch.ready;
    }
    room.updatedAtMs = nowMs;
    return this.hydrateRoom(room);
  }

  leaveRoom(playerId: string, rawCode?: string, nowMs = Date.now()): FriendRoomSnapshot | null {
    this.pruneExpired(nowMs);
    const code = rawCode ? normalizeRoomCode(rawCode) : this.playerToRoom.get(playerId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) {
      if (this.playerToRoom.get(playerId) === code) {
        this.playerToRoom.delete(playerId);
      }
      return null;
    }
    this.removeMemberFromRoom(playerId, room, nowMs);
    return null;
  }

  kickMember(
    hostPlayerId: string,
    rawCode: string,
    targetPlayerId: string,
    nowMs = Date.now(),
  ): FriendRoomSnapshot {
    this.pruneExpired(nowMs);
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new AuthError(404, 'ROOM_NOT_FOUND', '房间不存在或已解散');
    }
    if (room.hostPlayerId !== hostPlayerId) {
      throw new AuthError(403, 'NOT_HOST', '只有房主可以踢出成员');
    }
    if (room.status !== 'waiting') {
      throw new AuthError(409, 'ROOM_LAUNCHING', '房间已开始匹配，无法踢出成员');
    }
    const target = targetPlayerId.trim();
    if (!target || target === hostPlayerId) {
      throw new AuthError(400, 'INVALID_TARGET', '房主不能踢出自己，请使用离开房间');
    }
    if (!room.members.some((m) => m.playerId === target)) {
      throw new AuthError(404, 'MEMBER_NOT_FOUND', '该玩家不在房间中');
    }
    this.removeMemberFromRoom(target, room, nowMs);
    return this.hydrateRoom(room);
  }

  sendInvite(
    fromPlayerId: string,
    rawCode: string,
    targetPlayerId: string,
    nowMs = Date.now(),
  ): FriendInviteItem {
    this.pruneExpired(nowMs);
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new AuthError(404, 'ROOM_NOT_FOUND', '房间不存在或已解散');
    }
    if (!room.members.some((m) => m.playerId === fromPlayerId)) {
      throw new AuthError(403, 'NOT_IN_ROOM', '你不在该友人房中');
    }
    if (room.status !== 'waiting') {
      throw new AuthError(409, 'ROOM_LAUNCHING', '房间已开始匹配，无法邀请好友');
    }
    if (room.members.length >= MAX_ROOM_MEMBERS) {
      throw new AuthError(409, 'ROOM_FULL', '房间已满，无法继续邀请');
    }

    const target = targetPlayerId.trim();
    if (!target || target === fromPlayerId) {
      throw new AuthError(400, 'INVALID_TARGET', '不能邀请自己');
    }
    if (room.members.some((m) => m.playerId === target)) {
      throw new AuthError(409, 'ALREADY_IN_ROOM', '对方已经在当前房间中');
    }
    if (!this.social.areFriends(fromPlayerId, target)) {
      throw new AuthError(403, 'NOT_FRIENDS', '只能邀请好友加入友人房');
    }

    const targetRoomCode = this.getPlayerRoomCode(target, nowMs);
    const status = this.presence.getPlayerStatus(target, nowMs, Boolean(targetRoomCode));
    if (status === 'in_battle') {
      throw new AuthError(409, 'TARGET_IN_BATTLE', '对方正在对局中，暂时无法邀请');
    }
    if (status === 'offline') {
      throw new AuthError(409, 'TARGET_OFFLINE', '对方当前不在线');
    }

    // 刷新同房间同目标的既有待处理邀请
    this.clearInvitesForRoomAndTarget(code, target);

    const invite: FriendInviteInternal = {
      inviteId: `inv_${generateOpaqueToken(12)}`,
      roomCode: code,
      fromPlayerId,
      toPlayerId: target,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + this.inviteTtlMs,
    };
    this.invites.set(invite.inviteId, invite);
    room.pendingInvitedIds.add(target);
    room.updatedAtMs = nowMs;

    const hydrated = this.hydrateInvite(invite);
    if (!hydrated) {
      this.removeInviteById(invite.inviteId);
      throw new AuthError(404, 'USER_NOT_FOUND', '邀请人账号不存在');
    }
    return hydrated;
  }

  listPendingInvites(playerId: string, nowMs = Date.now()): FriendInviteItem[] {
    this.pruneExpired(nowMs);
    const list: FriendInviteItem[] = [];
    for (const inv of this.invites.values()) {
      if (inv.toPlayerId !== playerId) continue;
      const room = this.rooms.get(inv.roomCode);
      if (!room || room.status !== 'waiting' || room.members.length >= MAX_ROOM_MEMBERS) continue;
      if (!room.members.some((m) => m.playerId === inv.fromPlayerId)) continue;
      const hydrated = this.hydrateInvite(inv);
      if (hydrated) list.push(hydrated);
    }
    list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return list;
  }

  respondInvite(
    playerId: string,
    inviteId: string,
    accept: boolean,
    rawHeroId?: unknown,
    nowMs = Date.now(),
  ): { ok: true; room: FriendRoomSnapshot | null } {
    this.pruneExpired(nowMs);
    const inv = this.invites.get(inviteId.trim());
    if (!inv || inv.toPlayerId !== playerId) {
      throw new AuthError(404, 'INVITE_EXPIRED', '邀请已过期或已失效');
    }
    this.removeInviteById(inv.inviteId);
    if (!accept) {
      return { ok: true, room: null };
    }
    const room = this.joinRoom(playerId, inv.roomCode, rawHeroId, nowMs);
    return { ok: true, room };
  }

  startRoom(hostPlayerId: string, rawCode: string, nowMs = Date.now()): FriendRoomSnapshot {
    this.pruneExpired(nowMs);
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      throw new AuthError(404, 'ROOM_NOT_FOUND', '房间不存在或已解散');
    }
    if (room.hostPlayerId !== hostPlayerId) {
      throw new AuthError(403, 'NOT_HOST', '只有房主可以开始对局');
    }
    if (room.status === 'launching') {
      return this.hydrateRoom(room);
    }

    const unready = room.members.some((m) => m.playerId !== room.hostPlayerId && !m.ready);
    if (unready) {
      throw new AuthError(409, 'MEMBERS_NOT_READY', '还有好友未准备，请等待全员准备就绪');
    }

    const nonce = crypto.randomBytes(4).toString('hex');
    room.status = 'launching';
    room.launchingAtMs = nowMs;
    room.launchToken = `fr:${room.code}:${room.members.length}:${nonce}`;
    room.updatedAtMs = nowMs;
    room.pendingInvitedIds.clear();
    this.clearInvitesForRoom(room.code);
    return this.hydrateRoom(room);
  }

  clearPlayerRoomOnMatchStart(playerId: string, nowMs = Date.now()): void {
    const code = this.playerToRoom.get(playerId);
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room) {
      this.playerToRoom.delete(playerId);
      return;
    }
    this.removeMemberFromRoom(playerId, room, nowMs);
  }
}

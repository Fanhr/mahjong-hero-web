import type { FriendRequestRow, UserRow } from '../auth/authDb.js';
import { normalizeAvatarId } from '../auth/avatarCatalog.js';
import { AuthError, type AuthService } from '../auth/authService.js';
import type { PlayerPresenceStatus, PresenceTracker } from './presenceTracker.js';

export interface FriendItem {
  playerId: string;
  nickname: string;
  studentCode: string;
  avatarId: string;
  displayName: string;
  status: PlayerPresenceStatus;
  friendRoomCode: string | null;
}

export interface FriendRequestItem {
  id: number;
  fromPlayerId: string;
  fromNickname: string;
  fromStudentCode: string;
  fromAvatarId: string;
  fromDisplayName: string;
  toPlayerId: string;
  toNickname: string;
  toStudentCode: string;
  toAvatarId: string;
  toDisplayName: string;
  status: string;
  createdAtMs: number;
}

export interface FriendsPayload {
  friends: FriendItem[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
}

const STATUS_SORT_RANK: Record<PlayerPresenceStatus, number> = {
  online: 0,
  in_room: 1,
  in_battle: 2,
  offline: 3,
};

/**
 * 好友系统服务（纯好友关系与在线状态，不含任何聊天功能）
 */
export class SocialService {
  private readonly auth: AuthService;
  private readonly presence: PresenceTracker;
  private getFriendRoomCode: ((playerId: string) => string | null) | null = null;

  constructor(
    auth: AuthService,
    presence: PresenceTracker,
    getFriendRoomCode?: (playerId: string) => string | null,
  ) {
    this.auth = auth;
    this.presence = presence;
    this.getFriendRoomCode = getFriendRoomCode ?? null;
  }

  setFriendRoomCodeResolver(resolver: (playerId: string) => string | null): void {
    this.getFriendRoomCode = resolver;
  }

  areFriends(a: string, b: string): boolean {
    return this.auth.getDatabase().areFriends(a, b);
  }

  private mapRequestRow(row: FriendRequestRow): FriendRequestItem | null {
    const db = this.auth.getDatabase();
    const fromUser = db.findUserById(row.from_player);
    const toUser = db.findUserById(row.to_player);
    if (!fromUser || !toUser) return null;
    if (!this.auth.isUserActive(fromUser) || !this.auth.isUserActive(toUser)) return null;
    return {
      id: row.id,
      fromPlayerId: fromUser.player_id,
      fromNickname: fromUser.nickname,
      fromStudentCode: fromUser.student_code,
      fromAvatarId: normalizeAvatarId(fromUser.avatar_id),
      fromDisplayName: fromUser.nickname,
      toPlayerId: toUser.player_id,
      toNickname: toUser.nickname,
      toStudentCode: toUser.student_code,
      toAvatarId: normalizeAvatarId(toUser.avatar_id),
      toDisplayName: toUser.nickname,
      status: row.status,
      createdAtMs: row.created_at_ms,
    };
  }

  private mapFriendItem(user: UserRow, nowMs: number): FriendItem {
    const friendRoomCode = this.getFriendRoomCode ? this.getFriendRoomCode(user.player_id) : null;
    const status = this.presence.getPlayerStatus(user.player_id, nowMs, Boolean(friendRoomCode));
    return {
      playerId: user.player_id,
      nickname: user.nickname,
      studentCode: user.student_code,
      avatarId: normalizeAvatarId(user.avatar_id),
      displayName: user.nickname,
      status,
      friendRoomCode: status === 'offline' ? null : friendRoomCode,
    };
  }

  listFriendsPayload(playerId: string, nowMs = Date.now()): FriendsPayload {
    const db = this.auth.getDatabase();
    const friendIds = db.listFriendIds(playerId);
    const friends: FriendItem[] = [];
    for (const fid of friendIds) {
      const user = db.findUserById(fid);
      if (!user || !this.auth.isUserActive(user, nowMs)) continue;
      friends.push(this.mapFriendItem(user, nowMs));
    }

    friends.sort((a, b) => {
      const rankDiff = STATUS_SORT_RANK[a.status] - STATUS_SORT_RANK[b.status];
      if (rankDiff !== 0) return rankDiff;
      return a.displayName.localeCompare(b.displayName, 'zh-CN');
    });

    const incomingRequests = db
      .listIncomingPendingRequests(playerId)
      .map((r) => this.mapRequestRow(r))
      .filter((r): r is FriendRequestItem => r !== null);

    const outgoingRequests = db
      .listOutgoingPendingRequests(playerId)
      .map((r) => this.mapRequestRow(r))
      .filter((r): r is FriendRequestItem => r !== null);

    return { friends, incomingRequests, outgoingRequests };
  }

  sendFriendRequest(
    fromPlayerId: string,
    rawQuery: unknown,
    nowMs = Date.now(),
  ): { status: 'accepted' | 'pending'; message: string } {
    const db = this.auth.getDatabase();
    const fromUser = db.findUserById(fromPlayerId);
    if (!fromUser || !this.auth.isUserActive(fromUser, nowMs)) {
      throw new AuthError(404, 'USER_NOT_FOUND', '当前账号不存在');
    }
    if (typeof rawQuery !== 'string') {
      throw new AuthError(400, 'INVALID_FRIEND_QUERY', '请直接输入对方的 6 位数字学籍 UID');
    }

    const target = this.auth.resolveUserByFriendQuery(rawQuery);
    if (target.player_id === fromPlayerId) {
      throw new AuthError(400, 'CANNOT_ADD_SELF', '不能添加自己为好友');
    }
    if (db.areFriends(fromPlayerId, target.player_id)) {
      throw new AuthError(409, 'ALREADY_FRIENDS', '你们已经是好友了');
    }

    const targetDisplay = target.nickname;
    return db.transaction(() => {
      const reverse = db.findFriendRequestBetween(target.player_id, fromPlayerId);
      const existing = db.findFriendRequestBetween(fromPlayerId, target.player_id);

      if (reverse && reverse.status === 'pending') {
        db.updateFriendRequestStatus(reverse.id, 'accepted', nowMs);
        if (existing && existing.status === 'pending') {
          db.updateFriendRequestStatus(existing.id, 'accepted', nowMs);
        }
        db.addFriendship(fromPlayerId, target.player_id, nowMs);
        return {
          status: 'accepted' as const,
          message: `已与 ${targetDisplay} 互加好友`,
        };
      }

      if (existing && existing.status === 'pending') {
        throw new AuthError(409, 'REQUEST_ALREADY_SENT', '已向对方发送过好友申请，请等待确认');
      }

      db.upsertPendingFriendRequest(fromPlayerId, target.player_id, nowMs);
      return {
        status: 'pending' as const,
        message: `已向 ${targetDisplay} 发送好友申请`,
      };
    });
  }

  respondFriendRequest(
    playerId: string,
    requestId: number,
    accept: boolean,
    nowMs = Date.now(),
  ): { ok: true; status: 'accepted' | 'rejected' } {
    if (!Number.isInteger(requestId) || requestId <= 0) {
      throw new AuthError(400, 'INVALID_REQUEST_ID', '无效的好友申请编号');
    }
    const db = this.auth.getDatabase();
    return db.transaction(() => {
      const reqRow = db.findFriendRequestById(requestId);
      if (!reqRow || reqRow.to_player !== playerId) {
        throw new AuthError(404, 'REQUEST_NOT_FOUND', '好友申请不存在');
      }
      if (reqRow.status !== 'pending') {
        throw new AuthError(409, 'REQUEST_ALREADY_HANDLED', '该好友申请已处理');
      }

      if (accept) {
        db.updateFriendRequestStatus(reqRow.id, 'accepted', nowMs);
        const reverse = db.findFriendRequestBetween(playerId, reqRow.from_player);
        if (reverse && reverse.status === 'pending') {
          db.updateFriendRequestStatus(reverse.id, 'accepted', nowMs);
        }
        db.addFriendship(reqRow.from_player, reqRow.to_player, nowMs);
        return { ok: true as const, status: 'accepted' as const };
      }

      db.updateFriendRequestStatus(reqRow.id, 'rejected', nowMs);
      return { ok: true as const, status: 'rejected' as const };
    });
  }

  removeFriend(playerId: string, targetPlayerId: string): { ok: true } {
    const trimmed = targetPlayerId.trim();
    if (!trimmed) {
      throw new AuthError(400, 'INVALID_PLAYER_ID', '无效的好友 ID');
    }
    this.auth.getDatabase().removeFriendship(playerId, trimmed);
    return { ok: true };
  }

  countPendingIncoming(playerId: string): number {
    return this.auth.getDatabase().countIncomingPendingRequests(playerId);
  }
}

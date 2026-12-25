import { AuthApiError, resolveApiBaseUrl } from './authClient.js';

export type SocialScreen = 'lobby' | 'room' | 'battle';
export type PlayerPresenceStatus = 'offline' | 'online' | 'in_room' | 'in_battle';

export interface OnlineCountResponse {
  onlineCount: number;
  updatedAtMs: number;
}

export interface FriendItem {
  playerId: string;
  nickname: string;
  studentCode: string;
  avatarId?: string;
  displayName: string;
  status: PlayerPresenceStatus;
  friendRoomCode: string | null;
}

export interface FriendRequestItem {
  id: number;
  fromPlayerId: string;
  fromNickname: string;
  fromStudentCode: string;
  fromAvatarId?: string;
  fromDisplayName: string;
  toPlayerId: string;
  toNickname: string;
  toStudentCode: string;
  toAvatarId?: string;
  toDisplayName: string;
  status: string;
  createdAtMs: number;
}

export interface FriendRoomMember {
  playerId: string;
  nickname: string;
  studentCode: string;
  avatarId?: string;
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
  members: FriendRoomMember[];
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
  fromAvatarId?: string;
  fromDisplayName: string;
  toPlayerId: string;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface SocialHeartbeatResponse {
  onlineCount: number;
  pendingFriendRequests: number;
  pendingInvites: FriendInviteItem[];
  currentFriendRoom: FriendRoomSnapshot | null;
  unseenAvatarCount?: number;
}

export interface FriendsListResponse {
  friends: FriendItem[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
}

export interface SendFriendRequestResponse {
  status: 'pending' | 'accepted';
  message: string;
}

export interface RespondFriendRequestResponse {
  ok: true;
  status: string;
}

export interface FriendRoomResponse {
  room: FriendRoomSnapshot;
}

export interface CurrentFriendRoomResponse {
  room: FriendRoomSnapshot | null;
}

export interface LeaveFriendRoomResponse {
  ok: true;
  room: FriendRoomSnapshot | null;
}

export interface InviteFriendResponse {
  invite: FriendInviteItem;
}

export interface RespondInviteResponse {
  ok: true;
  room: FriendRoomSnapshot | null;
}

async function socialRequestJson<T>(
  wsUrl: string,
  path: string,
  init: { method: string; body?: unknown; accessToken?: string | null },
): Promise<T> {
  const base = resolveApiBaseUrl(wsUrl);
  const headers: Record<string, string> = {};
  if (init.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (init.accessToken) {
    headers.authorization = `Bearer ${init.accessToken}`;
  }

  let resp: Response;
  try {
    resp = await fetch(`${base}${path}`, {
      method: init.method,
      headers,
      credentials: 'include',
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new AuthApiError(0, 'NETWORK_ERROR', '暂时无法连接到游戏服务器，请检查网络后重试');
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await resp.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }

  if (!resp.ok) {
    throw new AuthApiError(
      resp.status,
      typeof data.code === 'string' ? data.code : 'SOCIAL_ERROR',
      typeof data.message === 'string' ? data.message : `请求失败 (${resp.status})`,
    );
  }

  return data as T;
}

export function apiGetOnlineCount(wsUrl: string): Promise<OnlineCountResponse> {
  return socialRequestJson<OnlineCountResponse>(wsUrl, '/api/social/online-count', {
    method: 'GET',
  });
}

export function apiSocialHeartbeat(
  wsUrl: string,
  accessToken: string,
  screen: SocialScreen,
): Promise<SocialHeartbeatResponse> {
  return socialRequestJson<SocialHeartbeatResponse>(wsUrl, '/api/social/heartbeat', {
    method: 'POST',
    accessToken,
    body: { screen },
  });
}

export function apiListFriends(
  wsUrl: string,
  accessToken: string,
): Promise<FriendsListResponse> {
  return socialRequestJson<FriendsListResponse>(wsUrl, '/api/friends', {
    method: 'GET',
    accessToken,
  });
}

export function apiSendFriendRequest(
  wsUrl: string,
  accessToken: string,
  query: string,
): Promise<SendFriendRequestResponse> {
  return socialRequestJson<SendFriendRequestResponse>(wsUrl, '/api/friends/request', {
    method: 'POST',
    accessToken,
    body: { query: query.trim() },
  });
}

export function apiRespondFriendRequest(
  wsUrl: string,
  accessToken: string,
  requestId: number,
  accept: boolean,
): Promise<RespondFriendRequestResponse> {
  return socialRequestJson<RespondFriendRequestResponse>(
    wsUrl,
    `/api/friends/requests/${encodeURIComponent(String(requestId))}/respond`,
    {
      method: 'POST',
      accessToken,
      body: { accept },
    },
  );
}

export function apiRemoveFriend(
  wsUrl: string,
  accessToken: string,
  playerId: string,
): Promise<{ ok: true }> {
  return socialRequestJson<{ ok: true }>(
    wsUrl,
    `/api/friends/${encodeURIComponent(playerId)}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}

export function apiCreateFriendRoom(
  wsUrl: string,
  accessToken: string,
  heroId: number,
): Promise<FriendRoomResponse> {
  return socialRequestJson<FriendRoomResponse>(wsUrl, '/api/friend-rooms', {
    method: 'POST',
    accessToken,
    body: { heroId },
  });
}

export function apiGetCurrentFriendRoom(
  wsUrl: string,
  accessToken: string,
): Promise<CurrentFriendRoomResponse> {
  return socialRequestJson<CurrentFriendRoomResponse>(wsUrl, '/api/friend-rooms/current', {
    method: 'GET',
    accessToken,
  });
}

export function apiJoinFriendRoom(
  wsUrl: string,
  accessToken: string,
  code: string,
  heroId: number,
): Promise<FriendRoomResponse> {
  return socialRequestJson<FriendRoomResponse>(
    wsUrl,
    `/api/friend-rooms/${encodeURIComponent(code.trim())}/join`,
    {
      method: 'POST',
      accessToken,
      body: { heroId },
    },
  );
}

export function apiUpdateFriendRoomMe(
  wsUrl: string,
  accessToken: string,
  code: string,
  patch: { heroId?: number; ready?: boolean },
): Promise<FriendRoomResponse> {
  return socialRequestJson<FriendRoomResponse>(
    wsUrl,
    `/api/friend-rooms/${encodeURIComponent(code.trim())}/me`,
    {
      method: 'PATCH',
      accessToken,
      body: patch,
    },
  );
}

export function apiLeaveFriendRoom(
  wsUrl: string,
  accessToken: string,
  code: string,
): Promise<LeaveFriendRoomResponse> {
  return socialRequestJson<LeaveFriendRoomResponse>(
    wsUrl,
    `/api/friend-rooms/${encodeURIComponent(code.trim())}/leave`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function apiKickFriendRoomMember(
  wsUrl: string,
  accessToken: string,
  code: string,
  targetPlayerId: string,
): Promise<FriendRoomResponse> {
  return socialRequestJson<FriendRoomResponse>(
    wsUrl,
    `/api/friend-rooms/${encodeURIComponent(code.trim())}/kick`,
    {
      method: 'POST',
      accessToken,
      body: { targetPlayerId },
    },
  );
}

export function apiInviteFriendToRoom(
  wsUrl: string,
  accessToken: string,
  code: string,
  targetPlayerId: string,
): Promise<InviteFriendResponse> {
  return socialRequestJson<InviteFriendResponse>(
    wsUrl,
    `/api/friend-rooms/${encodeURIComponent(code.trim())}/invite`,
    {
      method: 'POST',
      accessToken,
      body: { targetPlayerId },
    },
  );
}

export function apiStartFriendRoom(
  wsUrl: string,
  accessToken: string,
  code: string,
): Promise<FriendRoomResponse> {
  return socialRequestJson<FriendRoomResponse>(
    wsUrl,
    `/api/friend-rooms/${encodeURIComponent(code.trim())}/start`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function apiRespondFriendInvite(
  wsUrl: string,
  accessToken: string,
  inviteId: string,
  accept: boolean,
  heroId?: number,
): Promise<RespondInviteResponse> {
  return socialRequestJson<RespondInviteResponse>(
    wsUrl,
    `/api/friend-rooms/invites/${encodeURIComponent(inviteId)}/respond`,
    {
      method: 'POST',
      accessToken,
      body: heroId !== undefined ? { accept, heroId } : { accept },
    },
  );
}

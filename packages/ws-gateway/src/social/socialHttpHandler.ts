import type http from 'node:http';
import {
  buildCorsHeaders,
  getBearerToken,
  readJsonBody,
  sendJson,
} from '../auth/authHttpHandler.js';
import { AuthError, type AuthService } from '../auth/authService.js';
import type { FriendRoomService } from './friendRoomService.js';
import type { PresenceScreen, PresenceTracker } from './presenceTracker.js';
import type { SocialService } from './socialService.js';

export interface SocialHttpOptions {
  allowedOrigins: string[];
}

export interface SocialHttpDeps {
  auth: AuthService;
  presence: PresenceTracker;
  social: SocialService;
  friendRooms: FriendRoomService;
}

function decodePathParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new AuthError(400, 'INVALID_PATH_PARAM', '请求参数编码错误');
  }
}

function normalizeScreen(raw: unknown): PresenceScreen {
  if (raw === 'room' || raw === 'battle' || raw === 'lobby') {
    return raw;
  }
  return 'lobby';
}

/**
 * 处理 /api/social/*, /api/friends*, /api/friend-rooms* 请求（不含任何聊天接口）
 */
export async function handleSocialHttpRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
  deps: SocialHttpDeps,
  opts: SocialHttpOptions,
): Promise<boolean> {
  const path = url.pathname;
  const isSocial = path.startsWith('/api/social/');
  const isFriends = path === '/api/friends' || path.startsWith('/api/friends/');
  const isFriendRooms = path === '/api/friend-rooms' || path.startsWith('/api/friend-rooms/');
  if (!isSocial && !isFriends && !isFriendRooms) {
    return false;
  }

  const cors = buildCorsHeaders(req, opts.allowedOrigins, 'GET, POST, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    res.end();
    return true;
  }

  try {
    // 1. 公开在线人数（无需鉴权）
    if (path === '/api/social/online-count' && req.method === 'GET') {
      sendJson(res, 200, deps.presence.getOnlineCount(), cors);
      return true;
    }

    // 2. 在线心跳 + 未读提醒 + 当前友人房快照
    if (path === '/api/social/heartbeat' && req.method === 'POST') {
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));
      const body = await readJsonBody(req);
      const screen = normalizeScreen(body.screen);
      const nowMs = Date.now();
      deps.presence.recordHeartbeat(playerId, screen, nowMs);
      const { onlineCount } = deps.presence.getOnlineCount(nowMs);
      const pendingFriendRequests = deps.social.countPendingIncoming(playerId);
      const pendingInvites = deps.friendRooms.listPendingInvites(playerId, nowMs);
      const currentFriendRoom = deps.friendRooms.getCurrentRoom(playerId, nowMs);
      const unseenAvatarCount = deps.auth.getUnseenAvatarCount(playerId);
      sendJson(
        res,
        200,
        {
          onlineCount,
          pendingFriendRequests,
          pendingInvites,
          currentFriendRoom,
          unseenAvatarCount,
        },
        cors,
      );
      return true;
    }

    // 3. 好友列表与申请
    if (path === '/api/friends' && req.method === 'GET') {
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));
      sendJson(res, 200, deps.social.listFriendsPayload(playerId), cors);
      return true;
    }

    if (path === '/api/friends/request' && req.method === 'POST') {
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));
      const body = await readJsonBody(req);
      sendJson(res, 200, deps.social.sendFriendRequest(playerId, body.query), cors);
      return true;
    }

    const reqRespondMatch = path.match(/^\/api\/friends\/requests\/([^/]+)\/respond$/);
    if (reqRespondMatch && req.method === 'POST') {
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));
      const rawId = decodePathParam(reqRespondMatch[1]!);
      if (!/^\d+$/.test(rawId)) {
        throw new AuthError(400, 'INVALID_REQUEST_ID', '无效的好友申请编号');
      }
      const body = await readJsonBody(req);
      if (typeof body.accept !== 'boolean') {
        throw new AuthError(400, 'INVALID_ACCEPT', '缺少 accept 布尔字段');
      }
      sendJson(res, 200, deps.social.respondFriendRequest(playerId, Number(rawId), body.accept), cors);
      return true;
    }

    const deleteFriendMatch = path.match(/^\/api\/friends\/([^/]+)$/);
    if (deleteFriendMatch && req.method === 'DELETE') {
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));
      const targetPlayerId = decodePathParam(deleteFriendMatch[1]!);
      sendJson(res, 200, deps.social.removeFriend(playerId, targetPlayerId), cors);
      return true;
    }

    // 4. 友人房 CRUD 与邀请
    if (path === '/api/friend-rooms' && req.method === 'POST') {
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));
      const body = await readJsonBody(req);
      const room = deps.friendRooms.createRoom(playerId, body.heroId);
      sendJson(res, 200, { room }, cors);
      return true;
    }

    if (path === '/api/friend-rooms/current' && req.method === 'GET') {
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));
      const room = deps.friendRooms.getCurrentRoom(playerId);
      sendJson(res, 200, { room }, cors);
      return true;
    }

    const inviteRespondMatch = path.match(/^\/api\/friend-rooms\/invites\/([^/]+)\/respond$/);
    if (inviteRespondMatch && req.method === 'POST') {
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));
      const inviteId = decodePathParam(inviteRespondMatch[1]!);
      const body = await readJsonBody(req);
      if (typeof body.accept !== 'boolean') {
        throw new AuthError(400, 'INVALID_ACCEPT', '缺少 accept 布尔字段');
      }
      const result = deps.friendRooms.respondInvite(playerId, inviteId, body.accept, body.heroId);
      sendJson(res, 200, result, cors);
      return true;
    }

    const roomActionMatch = path.match(/^\/api\/friend-rooms\/([^/]+)\/(join|me|leave|kick|invite|start)$/);
    if (roomActionMatch) {
      const code = decodePathParam(roomActionMatch[1]!);
      const action = roomActionMatch[2]!;
      const playerId = deps.auth.authenticateAccessToken(getBearerToken(req));

      if (action === 'join' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const room = deps.friendRooms.joinRoom(playerId, code, body.heroId);
        sendJson(res, 200, { room }, cors);
        return true;
      }

      if (action === 'me' && req.method === 'PATCH') {
        const body = await readJsonBody(req);
        const room = deps.friendRooms.updateMember(playerId, code, {
          heroId: body.heroId,
          ready: body.ready,
        });
        sendJson(res, 200, { room }, cors);
        return true;
      }

      if (action === 'leave' && req.method === 'POST') {
        const room = deps.friendRooms.leaveRoom(playerId, code);
        sendJson(res, 200, { ok: true, room }, cors);
        return true;
      }

      if (action === 'kick' && req.method === 'POST') {
        const body = await readJsonBody(req);
        if (typeof body.targetPlayerId !== 'string') {
          throw new AuthError(400, 'INVALID_TARGET', '缺少 targetPlayerId');
        }
        const room = deps.friendRooms.kickMember(playerId, code, body.targetPlayerId);
        sendJson(res, 200, { room }, cors);
        return true;
      }

      if (action === 'invite' && req.method === 'POST') {
        const body = await readJsonBody(req);
        if (typeof body.targetPlayerId !== 'string') {
          throw new AuthError(400, 'INVALID_TARGET', '缺少 targetPlayerId');
        }
        const invite = deps.friendRooms.sendInvite(playerId, code, body.targetPlayerId);
        sendJson(res, 200, { invite }, cors);
        return true;
      }

      if (action === 'start' && req.method === 'POST') {
        const room = deps.friendRooms.startRoom(playerId, code);
        sendJson(res, 200, { room }, cors);
        return true;
      }
    }

    sendJson(res, 404, { code: 'NOT_FOUND', message: '接口不存在' }, cors);
    return true;
  } catch (err) {
    if (err instanceof AuthError) {
      sendJson(res, err.statusCode, { code: err.code, message: err.message }, cors);
      return true;
    }
    console.error('[ws-gateway][social] unexpected error:', err);
    sendJson(res, 500, { code: 'INTERNAL_ERROR', message: '服务暂不可用，请稍后重试' }, cors);
    return true;
  }
}

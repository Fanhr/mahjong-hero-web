export type AuthAccountType = 'guest' | 'registered';

export interface AuthProfile {
  playerId: string;
  nickname: string;
  discriminator: string;
  studentCode: string;
  avatarId: string;
  unseenAvatarCount?: number;
  onboardingCompleted?: boolean;
  displayName: string;
  accountType: AuthAccountType;
  username: string | null;
  cppProvisioned: boolean;
  createdAtMs: number;
  lastLoginMs: number;
}

export interface ProfileTileSnapshot {
  suit: number;
  rank: number;
  tileId: number;
}

export interface ProfileBigHandYaku {
  yakuId: number;
  name: string;
  fan: number;
  isYakuman: boolean;
}

export interface ProfileBigHand {
  id: number;
  roomId: string;
  heroId: number;
  winType: number;
  totalFan: number;
  yakumanCount: number;
  dBaseX10: number;
  dealtDamageX10: number;
  yakus: ProfileBigHandYaku[];
  hand: {
    handTiles: ProfileTileSnapshot[];
    melds: Array<{ type: number; tiles: ProfileTileSnapshot[] }>;
    winningTile: ProfileTileSnapshot | null;
    menzen: boolean;
  } | null;
  createdAtMs: number;
}

export interface ProfileAvatarCatalogEntry {
  id: string;
  category: 'hero' | 'emote';
  heroId: number;
  emoteIndex?: number;
  unlocked: boolean;
  isNew: boolean;
}

export interface PersonalProfileResponse {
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
  recentBigHands: ProfileBigHand[];
  isFallbackHands: boolean;
  avatars: {
    selectedAvatarId: string;
    unlockedIds: string[];
    newlyUnlockedIds: string[];
    catalog: ProfileAvatarCatalogEntry[];
  };
}

export interface AuthTokenResponse {
  accessToken: string;
  expiresIn: number;
  profile: AuthProfile;
}

export class AuthApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * 由 WebSocket 网关地址推导 HTTP Auth API 基地址：
 *   ws://127.0.0.1:9528/ws            -> http://127.0.0.1:9528
 *   wss://game.example.com/ws  -> https://game.example.com
 */
export function resolveApiBaseUrl(wsUrl: string): string {
  try {
    const parsed = new URL(wsUrl);
    const httpProto = parsed.protocol === 'wss:' ? 'https:' : 'http:';
    return `${httpProto}//${parsed.host}`;
  } catch {
    if (typeof window !== 'undefined') return window.location.origin;
    return 'http://127.0.0.1:9528';
  }
}

async function requestJson<T>(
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
      typeof data.code === 'string' ? data.code : 'AUTH_ERROR',
      typeof data.message === 'string' ? data.message : `请求失败 (${resp.status})`,
    );
  }

  return data as T;
}

export function apiGuestLogin(wsUrl: string): Promise<AuthTokenResponse> {
  return requestJson<AuthTokenResponse>(wsUrl, '/api/auth/guest', { method: 'POST' });
}

export function apiRegister(
  wsUrl: string,
  username: string,
  password: string,
  nickname?: string,
): Promise<AuthTokenResponse> {
  return requestJson<AuthTokenResponse>(wsUrl, '/api/auth/register', {
    method: 'POST',
    body: { username, password, nickname: nickname?.trim() || undefined },
  });
}

export function apiLogin(
  wsUrl: string,
  username: string,
  password: string,
): Promise<AuthTokenResponse> {
  return requestJson<AuthTokenResponse>(wsUrl, '/api/auth/login', {
    method: 'POST',
    body: { username, password },
  });
}

export function apiRefresh(wsUrl: string): Promise<AuthTokenResponse> {
  return requestJson<AuthTokenResponse>(wsUrl, '/api/auth/refresh', { method: 'POST' });
}

export function apiLogout(wsUrl: string): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(wsUrl, '/api/auth/logout', { method: 'POST' });
}

export function apiUpgradeGuest(
  wsUrl: string,
  accessToken: string,
  username: string,
  password: string,
  nickname?: string,
): Promise<{ profile: AuthProfile }> {
  return requestJson<{ profile: AuthProfile }>(wsUrl, '/api/auth/upgrade', {
    method: 'POST',
    accessToken,
    body: { username, password, nickname: nickname?.trim() || undefined },
  });
}

export function apiIssueWsTicket(
  wsUrl: string,
  accessToken: string,
): Promise<{ ticket: string; expiresIn: number }> {
  return requestJson<{ ticket: string; expiresIn: number }>(wsUrl, '/api/auth/ws-ticket', {
    method: 'POST',
    accessToken,
  });
}

export function apiUpdateNickname(
  wsUrl: string,
  accessToken: string,
  nickname: string,
): Promise<{ profile: AuthProfile }> {
  return requestJson<{ profile: AuthProfile }>(wsUrl, '/api/me', {
    method: 'PATCH',
    accessToken,
    body: { nickname: nickname.trim() },
  });
}

export function apiUpdateAvatar(
  wsUrl: string,
  accessToken: string,
  avatarId: string,
): Promise<{ profile: AuthProfile }> {
  return requestJson<{ profile: AuthProfile }>(wsUrl, '/api/me', {
    method: 'PATCH',
    accessToken,
    body: { avatarId },
  });
}

export function apiGetPersonalProfile(
  wsUrl: string,
  accessToken: string,
): Promise<PersonalProfileResponse> {
  return requestJson<PersonalProfileResponse>(wsUrl, '/api/me/profile', {
    method: 'GET',
    accessToken,
  });
}

export function apiMarkAvatarsSeen(
  wsUrl: string,
  accessToken: string,
  avatarIds?: string[],
): Promise<{ unseenAvatarCount: number; newlyUnlockedIds: string[] }> {
  return requestJson<{ unseenAvatarCount: number; newlyUnlockedIds: string[] }>(
    wsUrl,
    '/api/me/avatars/seen',
    {
      method: 'POST',
      accessToken,
      body: avatarIds && avatarIds.length > 0 ? { avatarIds } : {},
    },
  );
}

export function apiCompleteOnboarding(
  wsUrl: string,
  accessToken: string,
): Promise<{ profile: AuthProfile }> {
  return requestJson<{ profile: AuthProfile }>(wsUrl, '/api/me/onboarding/complete', {
    method: 'POST',
    accessToken,
  });
}

/** 批量解析 playerId -> 展示昵称（失败静默降级为空对象，不影响无 Auth 开发模式） */
export async function apiResolveNicknames(
  wsUrl: string,
  playerIds: string[],
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(playerIds.map((id) => id.trim()).filter(Boolean)));
  if (unique.length === 0) return {};
  try {
    const data = await requestJson<{ nicknames?: Record<string, string> }>(
      wsUrl,
      `/api/auth/nicknames?ids=${encodeURIComponent(unique.join(','))}`,
      { method: 'GET' },
    );
    return data.nicknames ?? {};
  } catch {
    return {};
  }
}

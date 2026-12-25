import type http from 'node:http';
import { AuthError, type AuthService, type RequestMeta } from './authService.js';

const MAX_JSON_BODY_BYTES = 16 * 1024;
export const REFRESH_COOKIE_NAME = 'mh_rt';

export interface AuthHttpOptions {
  allowedOrigins: string[];
  cookieSecureMode: 'auto' | 'always' | 'never';
  cookieSameSite?: 'lax' | 'none';
  refreshTokenTtlSec: number;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function getBearerToken(req: http.IncomingMessage): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

function getClientIp(req: http.IncomingMessage): string | null {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0]!.trim();
  }
  return req.socket.remoteAddress ?? null;
}

function shouldSetSecureCookie(req: http.IncomingMessage, mode: AuthHttpOptions['cookieSecureMode']): boolean {
  if (mode === 'always') return true;
  if (mode === 'never') return false;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]!.trim() === 'https') {
    return true;
  }
  return Boolean((req.socket as { encrypted?: boolean }).encrypted);
}

export function buildCorsHeaders(
  req: http.IncomingMessage,
  allowedOrigins: string[],
  allowedMethods = 'GET, POST, PATCH, OPTIONS',
): Record<string, string> {
  const origin = req.headers.origin;
  if (!origin) return {};
  if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
    return {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'Content-Type, Authorization',
      'access-control-allow-methods': allowedMethods,
      vary: 'Origin',
    };
  }
  return {};
}

export async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.byteLength;
      if (size > MAX_JSON_BODY_BYTES) {
        reject(new AuthError(413, 'PAYLOAD_TOO_LARGE', '请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          resolve(parsed as Record<string, unknown>);
        } else {
          reject(new AuthError(400, 'INVALID_JSON', '请求格式错误'));
        }
      } catch {
        reject(new AuthError(400, 'INVALID_JSON', 'JSON 解析失败'));
      }
    });
    req.on('error', () => reject(new AuthError(400, 'READ_ERROR', '读取请求失败')));
  });
}

export function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: unknown,
  extraHeaders: Record<string, string | string[]> = {},
): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

function makeRefreshCookie(
  token: string,
  maxAgeSec: number,
  secure: boolean,
  sameSite: 'lax' | 'none' = 'lax',
): string {
  const isCrossSite = sameSite === 'none';
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    isCrossSite ? 'SameSite=None' : 'SameSite=Lax',
    'Path=/api/auth',
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure || isCrossSite) parts.push('Secure');
  return parts.join('; ');
}

/**
 * 处理 /api/auth/* 与 /api/me 请求；若路径不匹配则返回 false 交给网关默认路由
 */
export async function handleAuthHttpRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
  auth: AuthService,
  opts: AuthHttpOptions,
): Promise<boolean> {
  const path = url.pathname;
  if (
    !path.startsWith('/api/auth/') &&
    path !== '/api/me' &&
    path !== '/api/me/profile' &&
    path !== '/api/me/avatars/seen' &&
    path !== '/api/me/onboarding/complete'
  ) {
    return false;
  }

  const cors = buildCorsHeaders(req, opts.allowedOrigins);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    res.end();
    return true;
  }

  const meta: RequestMeta = {
    ip: getClientIp(req),
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
  };
  const secure = shouldSetSecureCookie(req, opts.cookieSecureMode);
  const sameSite = opts.cookieSameSite ?? 'lax';

  try {
    // 1. 游客一键建号
    if (path === '/api/auth/guest' && req.method === 'POST') {
      const bundle = auth.createGuest(meta);
      sendJson(
        res,
        200,
        { accessToken: bundle.accessToken, expiresIn: bundle.expiresIn, profile: bundle.profile },
        { ...cors, 'set-cookie': makeRefreshCookie(bundle.refreshToken, opts.refreshTokenTtlSec, secure, sameSite) },
      );
      return true;
    }

    // 2. 用户名+密码注册
    if (path === '/api/auth/register' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const bundle = await auth.register(body.username, body.password, body.nickname, meta);
      sendJson(
        res,
        200,
        { accessToken: bundle.accessToken, expiresIn: bundle.expiresIn, profile: bundle.profile },
        { ...cors, 'set-cookie': makeRefreshCookie(bundle.refreshToken, opts.refreshTokenTtlSec, secure, sameSite) },
      );
      return true;
    }

    // 3. 用户名+密码登录
    if (path === '/api/auth/login' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const bundle = await auth.login(body.username, body.password, meta);
      sendJson(
        res,
        200,
        { accessToken: bundle.accessToken, expiresIn: bundle.expiresIn, profile: bundle.profile },
        { ...cors, 'set-cookie': makeRefreshCookie(bundle.refreshToken, opts.refreshTokenTtlSec, secure, sameSite) },
      );
      return true;
    }

    // 4. 游客原地转正升级（保留 player_id）
    if (path === '/api/auth/upgrade' && req.method === 'POST') {
      const playerId = auth.authenticateAccessToken(getBearerToken(req));
      const body = await readJsonBody(req);
      const profile = await auth.upgradeGuest(playerId, body.username, body.password, body.nickname, meta);
      sendJson(res, 200, { profile }, cors);
      return true;
    }

    // 5. Refresh Token 静默续期与轮换
    if (path === '/api/auth/refresh' && req.method === 'POST') {
      const cookies = parseCookies(req.headers.cookie);
      const bundle = auth.refresh(cookies[REFRESH_COOKIE_NAME] ?? null, meta);
      sendJson(
        res,
        200,
        { accessToken: bundle.accessToken, expiresIn: bundle.expiresIn, profile: bundle.profile },
        { ...cors, 'set-cookie': makeRefreshCookie(bundle.refreshToken, opts.refreshTokenTtlSec, secure, sameSite) },
      );
      return true;
    }

    // 6. 退出登录
    if (path === '/api/auth/logout' && req.method === 'POST') {
      const cookies = parseCookies(req.headers.cookie);
      const all = url.searchParams.get('all') === 'true';
      auth.logout(cookies[REFRESH_COOKIE_NAME] ?? null, all);
      sendJson(
        res,
        200,
        { ok: true },
        { ...cors, 'set-cookie': makeRefreshCookie('', 0, secure, sameSite) },
      );
      return true;
    }

    // 7. 申请 30s 一次性 WS 握手 Ticket
    if (path === '/api/auth/ws-ticket' && req.method === 'POST') {
      const playerId = auth.authenticateAccessToken(getBearerToken(req));
      const result = auth.issueWsTicket(playerId);
      sendJson(res, 200, result, cors);
      return true;
    }

    // 7b. 只读批量解析玩家昵称（断线重连后局内兜底将 u_xxx 还原为昵称）
    if (path === '/api/auth/nicknames' && req.method === 'GET') {
      const rawIds = url.searchParams.get('ids') ?? '';
      const ids = rawIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      sendJson(res, 200, { nicknames: auth.resolveNicknames(ids) }, cors);
      return true;
    }

    // 8. 个人资料查询、个人主页战绩与改昵称/头像
    if (path === '/api/me' && req.method === 'GET') {
      const playerId = auth.authenticateAccessToken(getBearerToken(req));
      sendJson(res, 200, { profile: auth.getProfile(playerId) }, cors);
      return true;
    }

    if (path === '/api/me/profile' && req.method === 'GET') {
      const playerId = auth.authenticateAccessToken(getBearerToken(req));
      sendJson(res, 200, auth.getPersonalProfile(playerId), cors);
      return true;
    }

    if (path === '/api/me/avatars/seen' && req.method === 'POST') {
      const playerId = auth.authenticateAccessToken(getBearerToken(req));
      const body = await readJsonBody(req);
      sendJson(res, 200, auth.markAvatarsSeen(playerId, body.avatarIds), cors);
      return true;
    }

    if (path === '/api/me/onboarding/complete' && req.method === 'POST') {
      const playerId = auth.authenticateAccessToken(getBearerToken(req));
      sendJson(res, 200, { profile: auth.completeOnboarding(playerId) }, cors);
      return true;
    }

    if (path === '/api/me' && req.method === 'PATCH') {
      const playerId = auth.authenticateAccessToken(getBearerToken(req));
      const body = await readJsonBody(req);
      sendJson(
        res,
        200,
        { profile: auth.updateProfile(playerId, { nickname: body.nickname, avatarId: body.avatarId }) },
        cors,
      );
      return true;
    }

    sendJson(res, 404, { code: 'NOT_FOUND', message: '接口不存在' }, cors);
    return true;
  } catch (err) {
    if (err instanceof AuthError) {
      sendJson(res, err.statusCode, { code: err.code, message: err.message }, cors);
      return true;
    }
    console.error('[ws-gateway][auth] unexpected error:', err);
    sendJson(res, 500, { code: 'INTERNAL_ERROR', message: '服务暂不可用，请稍后重试' }, cors);
    return true;
  }
}

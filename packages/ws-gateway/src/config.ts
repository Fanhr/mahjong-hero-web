import crypto from 'node:crypto';

export interface GatewayConfig {
  wsHost: string;
  wsPort: number;
  wsPath: string;
  tcpHost: string;
  tcpPort: number;
  allowedOrigins: string[];
  maxConnections: number;
  maxSendQueueBytes: number;
  tcpConnectTimeoutMs: number;
  useMockTcp: boolean;

  // M3 Account System Phase 1
  authEnabled: boolean;
  authRequired: boolean;
  authDbPath: string;
  jwtSecret: string;
  cookieSecureMode: 'auto' | 'always' | 'never';
  cookieSameSite: 'lax' | 'none';
  accessTokenTtlSec: number;
  refreshTokenTtlSec: number;
  wsTicketTtlSec: number;
  authRateLimitRelaxed: boolean;
}

function parseIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function parseBoolEnv(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  if (raw === '1' || raw === 'true' || raw === 'yes') return true;
  if (raw === '0' || raw === 'false' || raw === 'no') return false;
  return fallback;
}

function parseCookieSecureMode(): 'auto' | 'always' | 'never' {
  const raw = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (raw === 'always' || raw === '1' || raw === 'true') return 'always';
  if (raw === 'never' || raw === '0' || raw === 'false') return 'never';
  return 'auto';
}

function parseCookieSameSite(): 'lax' | 'none' {
  const raw = process.env.COOKIE_SAMESITE?.trim().toLowerCase();
  return raw === 'none' ? 'none' : 'lax';
}

export function loadGatewayConfig(): GatewayConfig {
  const originsRaw = process.env.ALLOWED_ORIGINS?.trim() ?? '';
  const allowedOrigins = originsRaw
    ? originsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const authEnabled = parseBoolEnv('AUTH_ENABLED', true);
  const authRequired = authEnabled && parseBoolEnv('AUTH_REQUIRED', false);
  let jwtSecret = process.env.JWT_SECRET?.trim() ?? '';
  if (authEnabled && !jwtSecret) {
    jwtSecret = crypto.randomBytes(32).toString('hex');
    if (authRequired) {
      console.warn(
        '[ws-gateway] WARNING: JWT_SECRET not set! Generated ephemeral secret (restarts will invalidate active Access Tokens). Set JWT_SECRET in production.',
      );
    }
  }

  return {
    wsHost: process.env.WS_HOST || '0.0.0.0',
    wsPort: parseIntEnv('WS_PORT', 9528),
    wsPath: process.env.WS_PATH || '/ws',
    tcpHost: process.env.TCP_HOST || '127.0.0.1',
    tcpPort: parseIntEnv('TCP_PORT', 9527),
    allowedOrigins,
    maxConnections: parseIntEnv('MAX_CONNECTIONS', 2000),
    maxSendQueueBytes: parseIntEnv('MAX_SEND_QUEUE_BYTES', 1024 * 1024),
    tcpConnectTimeoutMs: parseIntEnv('TCP_CONNECT_TIMEOUT_MS', 5000),
    useMockTcp: parseBoolEnv('MOCK_TCP', false),

    authEnabled,
    authRequired,
    authDbPath: process.env.AUTH_DB_PATH || './data/auth.db',
    jwtSecret,
    cookieSecureMode: parseCookieSecureMode(),
    cookieSameSite: parseCookieSameSite(),
    accessTokenTtlSec: parseIntEnv('ACCESS_TOKEN_TTL_SEC', 900),
    refreshTokenTtlSec: parseIntEnv('REFRESH_TOKEN_TTL_SEC', 30 * 24 * 60 * 60),
    wsTicketTtlSec: parseIntEnv('WS_TICKET_TTL_SEC', 30),
    authRateLimitRelaxed: parseBoolEnv('AUTH_RATE_LIMIT_RELAXED', process.env.NODE_ENV !== 'production'),
  };
}

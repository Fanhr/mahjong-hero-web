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
}

function parseIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function loadGatewayConfig(): GatewayConfig {
  const originsRaw = process.env.ALLOWED_ORIGINS?.trim() ?? '';
  const allowedOrigins = originsRaw
    ? originsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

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
    useMockTcp: process.env.MOCK_TCP === '1' || process.env.MOCK_TCP === 'true',
  };
}

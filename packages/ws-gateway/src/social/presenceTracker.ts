export type PresenceScreen = 'lobby' | 'room' | 'battle';
export type PlayerPresenceStatus = 'offline' | 'online' | 'in_room' | 'in_battle';

export interface PresenceTrackerOptions {
  heartbeatTtlMs?: number;
  onlineCountCacheMs?: number;
}

const DEFAULT_HEARTBEAT_TTL_MS = 20_000;
const DEFAULT_ONLINE_COUNT_CACHE_MS = 5_000;

/**
 * 内存态在线人数与玩家状态追踪器：
 * - 追踪活跃 WS 连接（支持实名 playerId 与匿名连接）
 * - 追踪客户端心跳 screen 状态（'lobby' | 'room' | 'battle'）
 * - getOnlineCount() 去重统计并缓存 5s，避免高频扫描
 */
export class PresenceTracker {
  private readonly heartbeatTtlMs: number;
  private readonly onlineCountCacheMs: number;
  private readonly connections = new Map<number, string | null>();
  private readonly playerConnCounts = new Map<string, number>();
  private readonly heartbeats = new Map<string, { screen: PresenceScreen; lastSeenMs: number }>();
  private cachedOnlineCount: { onlineCount: number; updatedAtMs: number } | null = null;

  constructor(opts: PresenceTrackerOptions = {}) {
    this.heartbeatTtlMs = opts.heartbeatTtlMs ?? DEFAULT_HEARTBEAT_TTL_MS;
    this.onlineCountCacheMs = opts.onlineCountCacheMs ?? DEFAULT_ONLINE_COUNT_CACHE_MS;
  }

  private incrementPlayerConn(playerId: string): void {
    this.playerConnCounts.set(playerId, (this.playerConnCounts.get(playerId) ?? 0) + 1);
  }

  private decrementPlayerConn(playerId: string): void {
    const next = (this.playerConnCounts.get(playerId) ?? 0) - 1;
    if (next <= 0) {
      this.playerConnCounts.delete(playerId);
    } else {
      this.playerConnCounts.set(playerId, next);
    }
  }

  onConnectionOpen(connectionId: number, playerId: string | null): void {
    if (this.connections.has(connectionId)) {
      const prev = this.connections.get(connectionId) ?? null;
      if (prev === playerId) return;
      if (prev) this.decrementPlayerConn(prev);
    }
    this.connections.set(connectionId, playerId);
    if (playerId) {
      this.incrementPlayerConn(playerId);
    }
  }

  onConnectionAuth(connectionId: number, playerId: string): void {
    if (!this.connections.has(connectionId)) {
      this.connections.set(connectionId, playerId);
      this.incrementPlayerConn(playerId);
      return;
    }
    const prev = this.connections.get(connectionId) ?? null;
    if (prev === playerId) return;
    if (prev) this.decrementPlayerConn(prev);
    this.connections.set(connectionId, playerId);
    this.incrementPlayerConn(playerId);
  }

  onConnectionClose(connectionId: number): void {
    if (!this.connections.has(connectionId)) return;
    const prev = this.connections.get(connectionId) ?? null;
    this.connections.delete(connectionId);
    if (prev) this.decrementPlayerConn(prev);
  }

  recordHeartbeat(playerId: string, screen: PresenceScreen, nowMs = Date.now()): void {
    this.heartbeats.set(playerId, { screen, lastSeenMs: nowMs });
    if (this.heartbeats.size > 5000) {
      const cutoff = nowMs - this.heartbeatTtlMs;
      for (const [pid, hb] of this.heartbeats) {
        if (hb.lastSeenMs < cutoff) {
          this.heartbeats.delete(pid);
        }
      }
    }
  }

  setScreen(playerId: string, screen: PresenceScreen, nowMs = Date.now()): void {
    this.recordHeartbeat(playerId, screen, nowMs);
  }

  getPlayerStatus(playerId: string, nowMs = Date.now(), isInFriendRoom = false): PlayerPresenceStatus {
    const hasWs = (this.playerConnCounts.get(playerId) ?? 0) > 0;
    const hb = this.heartbeats.get(playerId);
    const hasFreshHeartbeat = hb !== undefined && nowMs - hb.lastSeenMs <= this.heartbeatTtlMs;

    if (!hasWs && !hasFreshHeartbeat) {
      return 'offline';
    }
    if (hasFreshHeartbeat && hb.screen === 'battle') {
      return 'in_battle';
    }
    if ((hasFreshHeartbeat && hb.screen === 'room') || isInFriendRoom) {
      return 'in_room';
    }
    return 'online';
  }

  getOnlineCount(nowMs = Date.now()): { onlineCount: number; updatedAtMs: number } {
    if (
      this.cachedOnlineCount &&
      nowMs >= this.cachedOnlineCount.updatedAtMs &&
      nowMs - this.cachedOnlineCount.updatedAtMs < this.onlineCountCacheMs
    ) {
      return { ...this.cachedOnlineCount };
    }

    const uniquePlayers = new Set<string>();
    let anonymousConns = 0;

    for (const playerId of this.connections.values()) {
      if (playerId) {
        uniquePlayers.add(playerId);
      } else {
        anonymousConns++;
      }
    }

    for (const [playerId, hb] of this.heartbeats) {
      if (nowMs - hb.lastSeenMs <= this.heartbeatTtlMs) {
        uniquePlayers.add(playerId);
      } else {
        this.heartbeats.delete(playerId);
      }
    }

    const result = {
      onlineCount: uniquePlayers.size + anonymousConns,
      updatedAtMs: nowMs,
    };
    this.cachedOnlineCount = result;
    return { ...result };
  }
}

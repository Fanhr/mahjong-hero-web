import { isNoDeadline } from '@mahjong-web/shared';

export interface ClockSyncSnapshot {
  synced: boolean;
  rttMs: number;
  /** serverTimeMs ≈ BigInt(Math.round(performance.now())) + serverOffsetMs */
  serverOffsetMs: bigint;
  lastPongServerMs: bigint;
  sampleCount: number;
}

/**
 * 单调时钟同步器：
 * MahjongHero 服务端使用 std::chrono::steady_clock（进程启动起单调毫秒，非 Unix Epoch），
 * 严禁与 Date.now() 比较。本类基于 Ping/Pong 维护 local performance.now() -> server_time_ms 映射。
 */
export class ClockSync {
  private synced = false;
  private rttMs = 0;
  private serverOffsetMs = 0n;
  private lastPongServerMs = 0n;
  private sampleCount = 0;

  /** 记录一次 Pong 样本（clientSentPerfMs 由 performance.now() 取整后发出） */
  recordPong(clientSentPerfMs: bigint, serverTimeMs: bigint, nowPerfMs = BigInt(Math.round(performance.now()))): ClockSyncSnapshot {
    const rtt = Number(nowPerfMs - clientSentPerfMs);
    const clampedRtt = Math.max(0, rtt);
    const halfRtt = BigInt(Math.round(clampedRtt / 2));
    const estimatedServerNow = serverTimeMs + halfRtt;
    const rawOffset = estimatedServerNow - nowPerfMs;

    if (!this.synced) {
      this.serverOffsetMs = rawOffset;
      this.rttMs = clampedRtt;
      this.synced = true;
    } else {
      // 平滑滤波，避免单次网络抖动导致倒计时跳变
      this.serverOffsetMs = (this.serverOffsetMs * 3n + rawOffset) / 4n;
      this.rttMs = Math.round(this.rttMs * 0.7 + clampedRtt * 0.3);
    }

    this.lastPongServerMs = serverTimeMs;
    this.sampleCount++;
    return this.getSnapshot();
  }

  estimateServerNowMs(nowPerfMs = BigInt(Math.round(performance.now()))): bigint {
    return nowPerfMs + this.serverOffsetMs;
  }

  /** 计算距服务端 deadlineMs 还剩多少毫秒；若为新手局无超时哨兵则返回 null */
  remainingMs(deadlineMs: bigint, nowPerfMs = BigInt(Math.round(performance.now()))): number | null {
    if (isNoDeadline(deadlineMs)) return null;
    if (!this.synced) return null;
    const diff = deadlineMs - this.estimateServerNowMs(nowPerfMs);
    return diff > 0n ? Number(diff) : 0;
  }

  getSnapshot(): ClockSyncSnapshot {
    return {
      synced: this.synced,
      rttMs: this.rttMs,
      serverOffsetMs: this.serverOffsetMs,
      lastPongServerMs: this.lastPongServerMs,
      sampleCount: this.sampleCount,
    };
  }

  reset(): void {
    this.synced = false;
    this.rttMs = 0;
    this.serverOffsetMs = 0n;
    this.lastPongServerMs = 0n;
    this.sampleCount = 0;
  }
}

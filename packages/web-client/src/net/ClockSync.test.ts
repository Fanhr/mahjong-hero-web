import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TUTORIAL_NO_DEADLINE_MS } from '@mahjong-web/shared';
import { ClockSync } from './ClockSync.js';

describe('ClockSync monotonic server clock estimator', () => {
  it('computes server offset using half-RTT and smooths subsequent samples', () => {
    const sync = new ClockSync();
    // Sent at local perf=1000ms, received at local perf=1040ms (RTT=40ms), server reported 500000ms
    const s1 = sync.recordPong(1000n, 500_000n, 1040n);
    assert.equal(s1.synced, true);
    assert.equal(s1.rttMs, 40);
    // estimatedServerNow = 500000 + 20 = 500020 -> offset = 500020 - 1040 = 498980
    assert.equal(s1.serverOffsetMs, 498_980n);

    // Remaining time to a deadline 10s ahead
    const rem = sync.remainingMs(510_020n, 1040n);
    assert.equal(rem, 10_000);
  });

  it('returns null remaining time for kTutorialNoDeadline (BigInt > MAX_SAFE_INTEGER)', () => {
    const sync = new ClockSync();
    sync.recordPong(100n, 100_000n, 120n);
    assert.equal(sync.remainingMs(TUTORIAL_NO_DEADLINE_MS, 120n), null);
    assert.equal(sync.remainingMs(0n, 120n), null);
  });
});

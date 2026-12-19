import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto } from '@mahjong-web/shared';
import { computeWaitingKinds } from './tenpaiHint.js';

describe('Tenpai & Waiting Kinds Analyzer', () => {
  it('detects standard multi-sided wait (234m 567p 345s 78s 99s -> waits 6s/9s)', () => {
    // 1-3m(0,1,2), 4-6p(12,13,14), 3-5s(20,21,22), 7-8s(24,25), 99s(26,26)
    const waits = computeWaitingKinds([0, 1, 2, 12, 13, 14, 20, 21, 22, 24, 25, 26, 26], 0);
    assert.deepEqual(waits, [23, 26]);
  });

  it('detects Chiitoitsu (Seven Pairs) single wait', () => {
    const waits = computeWaitingKinds([0, 0, 2, 2, 5, 5, 9, 9, 15, 15, 27, 27, 31], 0);
    assert.deepEqual(waits, [31]);
  });

  it('detects Kokushi Musou 13-sided wait', () => {
    const waits = computeWaitingKinds([0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33], 0);
    assert.equal(waits.length, 13);
  });

  it('respects XiaoYao DingQue void suit restriction', () => {
    // Hand still holds 1m (kind 0) while SUIT_WAN is void -> no valid waits
    const blocked = computeWaitingKinds(
      [0, 1, 2, 12, 13, 14, 20, 21, 22, 24, 25, 26, 26],
      0,
      CommonProto.Suit.SUIT_WAN,
    );
    assert.deepEqual(blocked, []);
  });
});

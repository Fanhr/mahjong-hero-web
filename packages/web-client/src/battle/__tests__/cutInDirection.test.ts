import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCutInDirection } from '../CutInBanner.js';

test('resolveCutInDirection maps relative seat to screen edge across all selfSeat positions', () => {
  for (let selfSeat = 0; selfSeat < 4; selfSeat++) {
    assert.equal(resolveCutInDirection(selfSeat, selfSeat), 'self');
    assert.equal(resolveCutInDirection((selfSeat + 1) % 4, selfSeat), 'right');
    assert.equal(resolveCutInDirection((selfSeat + 2) % 4, selfSeat), 'top');
    assert.equal(resolveCutInDirection((selfSeat + 3) % 4, selfSeat), 'left');
  }
});

test('resolveCutInDirection handles negative/wraparound seat arithmetic safely', () => {
  assert.equal(resolveCutInDirection(0, 3), 'right');
  assert.equal(resolveCutInDirection(1, 3), 'top');
  assert.equal(resolveCutInDirection(2, 3), 'left');
  assert.equal(resolveCutInDirection(3, 3), 'self');
});

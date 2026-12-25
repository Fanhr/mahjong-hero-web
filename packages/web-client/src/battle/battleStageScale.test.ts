import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BATTLE_FOOTER_PADDING_X,
  BATTLE_STAGE_HEIGHT,
  BATTLE_STAGE_WIDTH,
  calcBattleFooterRowWidth,
  calcBattleStageScale,
} from './battleStageScale.js';

describe('Fixed 16:9 Battle Stage Scaling', () => {
  it('scales proportionally to fit width or height while preserving 16:9 ratio', () => {
    assert.equal(BATTLE_STAGE_WIDTH, 1600);
    assert.equal(BATTLE_STAGE_HEIGHT, 900);
    assert.equal(calcBattleStageScale(1920, 1080), 1.2);
    assert.equal(calcBattleStageScale(1440, 900), 0.9);
    assert.equal(calcBattleStageScale(800, 600), 0.5);
    assert.equal(calcBattleStageScale(1280, 450), 0.5);
  });

  it('clamps extremely tiny viewports and guards invalid sizes', () => {
    assert.equal(calcBattleStageScale(200, 100), 0.25);
    assert.equal(calcBattleStageScale(0, 900), 1);
    assert.equal(calcBattleStageScale(1600, Number.NaN), 1);
  });

  it('fits 14 hand tiles (with separated draw) + self card + 3 reserve slots inside 16:9 footer width', () => {
    const innerWidth = BATTLE_STAGE_WIDTH - BATTLE_FOOTER_PADDING_X * 2;
    assert.ok(
      calcBattleFooterRowWidth(14, true) <= innerWidth,
      `14-tile footer width ${calcBattleFooterRowWidth(14, true)} exceeds ${innerWidth}`,
    );
    assert.ok(
      calcBattleFooterRowWidth(13, false) <= innerWidth,
      `13-tile footer width ${calcBattleFooterRowWidth(13, false)} exceeds ${innerWidth}`,
    );
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BATTLE_STAGE_PROFILE,
  MENU_STAGE_PROFILE,
  calcStageLayout,
} from './stageLayout.js';

describe('Flexible 16:9 ~ 18:9 stage layout', () => {
  it('keeps design height fixed and stretches width with device aspect inside the supported range', () => {
    const wide169 = calcStageLayout(1920, 1080, BATTLE_STAGE_PROFILE);
    assert.deepEqual(wide169, { width: 1600, height: 900, scale: 1.2 });

    const wide185 = calcStageLayout(1665, 900, BATTLE_STAGE_PROFILE);
    assert.equal(wide185.width, 1665);
    assert.equal(wide185.height, 900);
    assert.equal(wide185.scale, 1);

    const wide189 = calcStageLayout(1800, 900, BATTLE_STAGE_PROFILE);
    assert.equal(wide189.width, 1800);
    assert.equal(wide189.scale, 1);
  });

  it('letterboxes narrower-than-16:9 viewports without shrinking the minimum logical width', () => {
    const tablet = calcStageLayout(800, 600, BATTLE_STAGE_PROFILE);
    assert.equal(tablet.width, 1600);
    assert.equal(tablet.scale, 0.5);

    const laptop = calcStageLayout(1440, 900, BATTLE_STAGE_PROFILE);
    assert.equal(laptop.width, 1600);
    assert.equal(laptop.scale, 0.9);
  });

  it('pillarboxes ultra-wide phones beyond 18:9 and never exceeds the maximum logical width', () => {
    const phone = calcStageLayout(844, 390, BATTLE_STAGE_PROFILE);
    assert.equal(phone.width, 1800);
    assert.ok(Math.abs(phone.scale - 390 / 900) < 1e-9);
    assert.ok(phone.width * phone.scale <= 844 + 1e-6);

    const menuPhone = calcStageLayout(844, 390, MENU_STAGE_PROFILE);
    assert.equal(menuPhone.width, 1440);
    assert.ok(Math.abs(menuPhone.scale - 390 / 720) < 1e-9);
    assert.ok(menuPhone.width * menuPhone.scale <= 844 + 1e-6);
  });

  it('supports menu profile and guards invalid or tiny viewports', () => {
    assert.deepEqual(calcStageLayout(1280, 720, MENU_STAGE_PROFILE), { width: 1280, height: 720, scale: 1 });
    assert.deepEqual(calcStageLayout(0, 720, MENU_STAGE_PROFILE), { width: 1280, height: 720, scale: 1 });
    assert.deepEqual(calcStageLayout(Number.NaN, 720, BATTLE_STAGE_PROFILE), {
      width: 1600,
      height: 900,
      scale: 1,
    });
    assert.equal(calcStageLayout(100, 50, BATTLE_STAGE_PROFILE).scale, 0.25);
  });
});

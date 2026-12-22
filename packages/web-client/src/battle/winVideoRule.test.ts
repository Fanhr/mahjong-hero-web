import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto } from '@mahjong-web/shared';
import { shouldPlayGreatWinVideo } from './winVideoRule.js';

describe('Great-win full-screen video trigger rule', () => {
  it('triggers on ron with base damage >= 30.0 (4+ han)', () => {
    const res = shouldPlayGreatWinVideo({
      winnerHeroId: 3,
      winType: CommonProto.WinType.WIN_RON,
      damages: [{ damageX10: 150, baseAfterSplitX10: 300 }],
    });
    assert.equal(res.play, true);
    assert.equal(res.reconstructedBaseX10, 300);
    assert.match(res.videoUrl ?? '', /geda-win\.mp4$/);
  });

  it('reconstructs base damage accurately for 3-opponent tsumo', () => {
    // 4 han -> d_base = 300 -> 1.5 * 300 / 3 = 150 per opponent
    const res = shouldPlayGreatWinVideo({
      winnerHeroId: 1,
      winType: CommonProto.WinType.WIN_TSUMO,
      damages: [
        { damageX10: 150, baseAfterSplitX10: 150 },
        { damageX10: 150, baseAfterSplitX10: 150 },
        { damageX10: 150, baseAfterSplitX10: 150 },
      ],
    });
    assert.equal(res.play, true);
    assert.equal(res.reconstructedBaseX10, 300);
    assert.match(res.videoUrl ?? '', /xiaoyao-win\.mp4$/);
  });

  it('triggers when any single target takes >= 30.0 actual damage even if base < 30.0', () => {
    const res = shouldPlayGreatWinVideo({
      winnerHeroId: 4,
      winType: CommonProto.WinType.WIN_RON,
      damages: [{ damageX10: 330, baseAfterSplitX10: 180 }],
    });
    assert.equal(res.play, true);
    assert.equal(res.maxTargetDamageX10, 330);
    assert.match(res.videoUrl ?? '', /ling-win\.mp4$/);
  });

  it('does not trigger on low-han ordinary win', () => {
    const res = shouldPlayGreatWinVideo({
      winnerHeroId: 2,
      winType: CommonProto.WinType.WIN_RON,
      damages: [{ damageX10: 180, baseAfterSplitX10: 180 }],
    });
    assert.equal(res.play, false);
    assert.equal(res.reconstructedBaseX10, 180);
  });

  it('never triggers for NPC AiMaE (heroId=5) without a video asset', () => {
    const res = shouldPlayGreatWinVideo({
      winnerHeroId: 5,
      winType: CommonProto.WinType.WIN_RON,
      damages: [{ damageX10: 780, baseAfterSplitX10: 780 }],
    });
    assert.equal(res.play, false);
    assert.equal(res.videoUrl, null);
  });
});

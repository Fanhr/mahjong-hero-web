import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto, isDisguisedTile, tileKindFromSuitRank } from '@mahjong-web/shared';
import { makeDemoSuitRange, makeDemoTile } from './onboardingDemoTile.js';

const S = CommonProto.Suit;

describe('onboardingDemoTile', () => {
  it('generates canonical non-disguised tileIds for all 34 kinds and 4 copies', () => {
    const suitSpecs: Array<[CommonProto.Suit, number]> = [
      [S.SUIT_WAN, 9],
      [S.SUIT_TONG, 9],
      [S.SUIT_TIAO, 9],
      [S.SUIT_HONOR, 7],
    ];

    let kindCount = 0;
    for (const [suit, maxRank] of suitSpecs) {
      for (let rank = 1; rank <= maxRank; rank++) {
        kindCount++;
        const expectedKind = tileKindFromSuitRank(suit, rank);
        assert.ok(expectedKind >= 0, `Expected valid kind for suit=${suit}, rank=${rank}`);
        for (let copy = 0; copy < 4; copy++) {
          const tile = makeDemoTile(suit, rank, copy);
          assert.equal(tile.suit, suit);
          assert.equal(tile.rank, rank);
          assert.ok(tile.tileId >= 0);
          assert.equal(tile.tileId, expectedKind * 4 + copy);
          assert.equal(
            isDisguisedTile(tile),
            false,
            `Tile suit=${suit} rank=${rank} copy=${copy} should not be flagged as disguised`,
          );
        }
      }
    }
    assert.equal(kindCount, 34);
  });

  it('wraps negative or >=4 copy indices safely within 0..3', () => {
    const t1 = makeDemoTile(S.SUIT_WAN, 1, 5);
    const t2 = makeDemoTile(S.SUIT_WAN, 1, -1);
    assert.equal(isDisguisedTile(t1), false);
    assert.equal(isDisguisedTile(t2), false);
    assert.equal(t1.tileId, 1);
    assert.equal(t2.tileId, 3);
  });

  it('builds complete 1..9 non-disguised ranges for numbered suits', () => {
    for (const suit of [S.SUIT_WAN, S.SUIT_TONG, S.SUIT_TIAO]) {
      const range = makeDemoSuitRange(suit);
      assert.equal(range.length, 9);
      range.forEach((tile, idx) => {
        assert.equal(tile.rank, idx + 1);
        assert.equal(isDisguisedTile(tile), false);
      });
    }
  });
});

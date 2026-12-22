import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto, GameStateProto } from '@mahjong-web/shared';
import { organizeWinningHand } from './settleHand.js';

function makeTile(suit: CommonProto.Suit, rank: number, tileId: number): CommonProto.Tile {
  return CommonProto.Tile.create({ suit, rank, tileId });
}

describe('Settle hand organizer', () => {
  it('sorts standing tiles in Wan-Tong-Tiao-Honor order and separates winningTile', () => {
    const tHonor = makeTile(CommonProto.Suit.SUIT_HONOR, CommonProto.HonorRank.HONOR_ZHONG, 124);
    const tTiao7 = makeTile(CommonProto.Suit.SUIT_TIAO, 7, 96);
    const tWan2 = makeTile(CommonProto.Suit.SUIT_WAN, 2, 4);
    const tTong5 = makeTile(CommonProto.Suit.SUIT_TONG, 5, 52);
    const tWin = makeTile(CommonProto.Suit.SUIT_TONG, 4, 48);

    const hand = GameStateProto.WinningHand.create({
      handTiles: [tHonor, tTiao7, tWin, tWan2, tTong5],
      winningTileId: 48,
      winningTile: tWin,
      melds: [
        CommonProto.Meld.create({
          type: CommonProto.MeldType.MELD_CHI,
          tiles: [
            makeTile(CommonProto.Suit.SUIT_TIAO, 4, 84),
            makeTile(CommonProto.Suit.SUIT_TIAO, 2, 76),
            makeTile(CommonProto.Suit.SUIT_TIAO, 3, 80),
          ],
        }),
      ],
    });

    const organized = organizeWinningHand(hand);
    assert.deepEqual(
      organized.standingTiles.map((t) => t.tileId),
      [4, 52, 96, 124],
    );
    assert.equal(organized.winningTile?.tileId, 48);
    assert.deepEqual(
      organized.melds[0]?.tiles.map((t) => t.tileId),
      [76, 80, 84],
    );
  });

  it('falls back to hand.winningTile when winningTileId is not present in handTiles', () => {
    const tWin = makeTile(CommonProto.Suit.SUIT_WAN, 9, 32);
    const hand = GameStateProto.WinningHand.create({
      handTiles: [
        makeTile(CommonProto.Suit.SUIT_TIAO, 1, 72),
        makeTile(CommonProto.Suit.SUIT_WAN, 1, 0),
      ],
      winningTileId: 32,
      winningTile: tWin,
      melds: [],
    });

    const organized = organizeWinningHand(hand);
    assert.deepEqual(
      organized.standingTiles.map((t) => t.tileId),
      [0, 72],
    );
    assert.equal(organized.winningTile?.tileId, 32);
  });
});

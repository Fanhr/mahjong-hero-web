import { CommonProto, tileKindFromSuitRank } from '@mahjong-web/shared';

export function makeDemoTile(
  suit: CommonProto.Suit,
  rank: number,
  copyIndex = 0,
): CommonProto.Tile {
  const kind = tileKindFromSuitRank(suit, rank);
  const safeCopy = ((copyIndex % 4) + 4) % 4;
  return CommonProto.Tile.create({
    suit,
    rank,
    tileId: kind >= 0 ? kind * 4 + safeCopy : -1,
  });
}

export function makeDemoSuitRange(suit: CommonProto.Suit): CommonProto.Tile[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map((rank) => makeDemoTile(suit, rank, 0));
}

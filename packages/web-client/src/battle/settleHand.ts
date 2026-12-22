import { sortHandTiles, type CommonProto, type GameStateProto } from '@mahjong-web/shared';

export interface OrganizedWinningHand {
  standingTiles: CommonProto.Tile[];
  winningTile: CommonProto.Tile | null;
  melds: Array<{
    meld: CommonProto.Meld;
    tiles: CommonProto.Tile[];
  }>;
}

/**
 * 整理结算页和牌牌型：
 * - 将唯一一张和牌张（winningTileId）从手牌中抽出单独置于右侧展示
 * - 其余手牌与每组副露均按标准顺序理牌（万 → 筒 → 条 → 字，点数升序）
 */
export function organizeWinningHand(hand: GameStateProto.WinningHand): OrganizedWinningHand {
  const winningTileId = hand.winningTileId;
  let winningTile: CommonProto.Tile | null = null;
  const rest: CommonProto.Tile[] = [];

  for (const tile of hand.handTiles) {
    if (winningTile === null && winningTileId >= 0 && tile.tileId === winningTileId) {
      winningTile = tile;
    } else {
      rest.push(tile);
    }
  }

  if (winningTile === null && hand.winningTile && hand.winningTile.tileId >= 0) {
    winningTile = hand.winningTile;
  }

  return {
    standingTiles: sortHandTiles(rest),
    winningTile,
    melds: hand.melds.map((meld) => ({
      meld,
      tiles: sortHandTiles(meld.tiles),
    })),
  };
}

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto } from '@mahjong-web/shared';
import { calcDiscardGridCoord, calcRiverScale, layoutDiscardRiver } from './riverLayout.js';

function makeDummyTiles(n: number): CommonProto.Tile[] {
  return Array.from({ length: n }, (_, i) =>
    CommonProto.Tile.create({
      suit: CommonProto.Suit.SUIT_WAN,
      rank: (i % 9) + 1,
      tileId: i,
    }),
  );
}

describe('Discard River Layout (KPL TilePlacer parity & elimination overflow)', () => {
  it('places rows 0..1 at 6 columns and expands row 2+ to 12 columns sharing left edge', () => {
    assert.deepEqual(calcDiscardGridCoord(0), { row: 0, col: 0, maxCols: 6 });
    assert.deepEqual(calcDiscardGridCoord(5), { row: 0, col: 5, maxCols: 6 });
    assert.deepEqual(calcDiscardGridCoord(6), { row: 1, col: 0, maxCols: 6 });
    assert.deepEqual(calcDiscardGridCoord(11), { row: 1, col: 5, maxCols: 6 });
    // 13th discard -> row 2 col 0 (12-col row)
    assert.deepEqual(calcDiscardGridCoord(12), { row: 2, col: 0, maxCols: 12 });
    assert.deepEqual(calcDiscardGridCoord(23), { row: 2, col: 11, maxCols: 12 });
    // 25th discard -> row 3 col 0 (12-col row)
    assert.deepEqual(calcDiscardGridCoord(24), { row: 3, col: 0, maxCols: 12 });
  });

  it('handles 36 discards in a 2-player endgame cleanly in 4 rows with compact scale', () => {
    const rows = layoutDiscardRiver(makeDummyTiles(36));
    assert.equal(rows.length, 4);
    assert.equal(rows[0]!.tiles.length, 6);
    assert.equal(rows[1]!.tiles.length, 6);
    assert.equal(rows[2]!.tiles.length, 12);
    assert.equal(rows[3]!.tiles.length, 12);
    assert.equal(calcRiverScale(12), 1);
    assert.equal(calcRiverScale(22), 0.94);
    assert.equal(calcRiverScale(36), 0.85);
    assert.equal(calcRiverScale(42), 0.76);
  });
});

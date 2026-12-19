import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto } from '@mahjong-web/shared';
import {
  calcMeldStripLayout,
  MAX_RAIL_SPAN_PX,
  orderMeldTiles,
  type MeldRailSide,
} from './meldLayout.js';

function makeTile(tileId: number): CommonProto.Tile {
  const kind = Math.floor(tileId / 4);
  const suit =
    kind < 9
      ? CommonProto.Suit.SUIT_WAN
      : kind < 18
        ? CommonProto.Suit.SUIT_TONG
        : kind < 27
          ? CommonProto.Suit.SUIT_TIAO
          : CommonProto.Suit.SUIT_HONOR;
  const rank = kind < 27 ? (kind % 9) + 1 : kind - 27 + 1;
  return CommonProto.Tile.create({ tileId, suit, rank });
}

describe('Real-Table Meld Area Layout & Anti-Overflow', () => {
  it('places the claimed tile sideways according to relative fromSeat (上家左 / 对家中 / 下家右)', () => {
    // 碰牌来自上家 (relFrom=3) -> 最左 (index 0)
    const ponLeft = CommonProto.Meld.create({
      type: CommonProto.MeldType.MELD_PON,
      fromSeat: 3,
      claimedTileId: 109,
      tiles: [makeTile(108), makeTile(109), makeTile(110)],
    });
    const leftOrdered = orderMeldTiles(ponLeft, 0);
    assert.equal(leftOrdered[0]!.tile.tileId, 109);
    assert.equal(leftOrdered[0]!.sideways, true);
    assert.equal(leftOrdered[1]!.sideways, false);
    assert.equal(leftOrdered[2]!.sideways, false);

    // 碰牌来自对家 (relFrom=2) -> 中间 (index 1)
    const ponAcross = CommonProto.Meld.create({
      type: CommonProto.MeldType.MELD_PON,
      fromSeat: 2,
      claimedTileId: 109,
      tiles: [makeTile(108), makeTile(109), makeTile(110)],
    });
    const acrossOrdered = orderMeldTiles(ponAcross, 0);
    assert.equal(acrossOrdered[1]!.tile.tileId, 109);
    assert.equal(acrossOrdered[1]!.sideways, true);

    // 碰牌来自下家 (relFrom=1) -> 最右 (index 2)
    const ponRight = CommonProto.Meld.create({
      type: CommonProto.MeldType.MELD_PON,
      fromSeat: 1,
      claimedTileId: 109,
      tiles: [makeTile(108), makeTile(109), makeTile(110)],
    });
    const rightOrdered = orderMeldTiles(ponRight, 0);
    assert.equal(rightOrdered[2]!.tile.tileId, 109);
    assert.equal(rightOrdered[2]!.sideways, true);

    // 吃牌恒横置最左 (index 0)
    const chi = CommonProto.Meld.create({
      type: CommonProto.MeldType.MELD_CHI,
      fromSeat: 3,
      claimedTileId: 8,
      tiles: [makeTile(0), makeTile(4), makeTile(8)],
    });
    const chiOrdered = orderMeldTiles(chi, 0);
    assert.equal(chiOrdered[0]!.tile.tileId, 8);
    assert.equal(chiOrdered[0]!.sideways, true);
  });

  it('renders closed kan with outer tiles faceDown and zero sideways tiles', () => {
    const closedKan = CommonProto.Meld.create({
      type: CommonProto.MeldType.MELD_KAN_CLOSED,
      fromSeat: 0,
      claimedTileId: -1,
      tiles: [makeTile(124), makeTile(125), makeTile(126), makeTile(127)],
    });
    const ordered = orderMeldTiles(closedKan, 0);
    assert.equal(ordered.length, 4);
    assert.equal(ordered[0]!.faceDown, true);
    assert.equal(ordered[1]!.faceDown, false);
    assert.equal(ordered[2]!.faceDown, false);
    assert.equal(ordered[3]!.faceDown, true);
    assert.ok(ordered.every((t) => !t.sideways));
  });

  it('clamps scale so 4 open kans never overflow the green felt rail on any side', () => {
    const fourKans = [0, 1, 2, 3].map((i) =>
      CommonProto.Meld.create({
        type: CommonProto.MeldType.MELD_KAN_OPEN,
        fromSeat: 1,
        claimedTileId: i * 16 + 3,
        tiles: [makeTile(i * 16), makeTile(i * 16 + 1), makeTile(i * 16 + 2), makeTile(i * 16 + 3)],
      }),
    );

    const sides: MeldRailSide[] = ['bottom', 'top', 'left', 'right'];
    for (const side of sides) {
      const layout = calcMeldStripLayout(fourKans, 0, side);
      const renderedSpan = layout.totalSpanPx * layout.scale;
      assert.ok(
        renderedSpan <= MAX_RAIL_SPAN_PX[side] + 0.01,
        `Side ${side} overflowed: ${renderedSpan} > ${MAX_RAIL_SPAN_PX[side]}`,
      );
      assert.ok(layout.scale < 1, `Expected 4 open kans to scale down on side ${side}`);
    }
  });
});

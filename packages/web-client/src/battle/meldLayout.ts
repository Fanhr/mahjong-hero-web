import { CommonProto } from '@mahjong-web/shared';

export type MeldRailSide = 'bottom' | 'right' | 'top' | 'left';

export interface LaidOutMeldTile {
  tile: CommonProto.Tile;
  faceDown: boolean;
  sideways: boolean;
}

export interface LaidOutMeld {
  type: CommonProto.MeldType;
  fromSeat: number;
  tiles: LaidOutMeldTile[];
  /** 在当前轨道主轴上的精确像素长度（不含副露间距） */
  spanPx: number;
}

export interface MeldStripLayout {
  melds: LaidOutMeld[];
  totalSpanPx: number;
  maxRailSpanPx: number;
  scale: number;
}

/**
 * 副露桌面上每张牌的外框占用尺寸（以 Bottom 自家 0° 视角为基准）：
 * - 正放（立/竖）：24×33px
 * - 横置（被鸣张）：33×24px
 * 侧边座位（left/right）旋转 ±90° 后宽高自动互换，保证轨道主轴严格贴合绿呢桌面边缘不越界。
 */
export const MELD_UPRIGHT_W = 24;
export const MELD_UPRIGHT_H = 33;
export const MELD_SIDEWAYS_W = 33;
export const MELD_SIDEWAYS_H = 24;
export const MELD_GAP_PX = 6;

export const MAX_RAIL_SPAN_PX: Record<MeldRailSide, number> = {
  bottom: 300,
  top: 290,
  left: 248,
  right: 248,
};

/**
 * 依真实日麻/国标成熟牌桌规则，按「被鸣来源相对座位」决定横置牌位置：
 * - 暗杠（MELD_KAN_CLOSED）：无横置牌，首尾（0 与 3）朝下盖牌
 * - 吃牌（MELD_CHI）：被吃牌恒横置在最左（index 0）
 * - 碰/明杠/加杠：
 *   - 来自上家 (relFrom === 3)：最左（index 0）
 *   - 来自对家 (relFrom === 2)：中间（index 1）
 *   - 来自下家 (relFrom === 1)：最右（last）
 */
export function orderMeldTiles(
  meld: CommonProto.Meld,
  ownerSeat: number,
): LaidOutMeldTile[] {
  const tiles = meld.tiles ?? [];
  if (tiles.length === 0) return [];

  if (meld.type === CommonProto.MeldType.MELD_KAN_CLOSED) {
    return tiles.map((tile, idx) => ({
      tile,
      faceDown: idx === 0 || idx === tiles.length - 1,
      sideways: false,
    }));
  }

  let claimedIdx = tiles.findIndex(
    (t) => meld.claimedTileId >= 0 && t.tileId === meld.claimedTileId,
  );
  if (claimedIdx < 0) {
    claimedIdx = 0;
  }
  const claimedTile = tiles[claimedIdx]!;
  const others = tiles.filter((_, i) => i !== claimedIdx);

  const relFrom = ((meld.fromSeat - ownerSeat) % 4 + 4) % 4;
  let targetSlot = 0;
  if (meld.type === CommonProto.MeldType.MELD_CHI || relFrom === 3) {
    targetSlot = 0;
  } else if (relFrom === 2) {
    targetSlot = Math.min(1, others.length);
  } else if (relFrom === 1) {
    targetSlot = others.length;
  } else {
    targetSlot = 0;
  }

  const ordered: LaidOutMeldTile[] = [];
  for (let i = 0; i < others.length; i++) {
    if (i === targetSlot) {
      ordered.push({ tile: claimedTile, faceDown: false, sideways: true });
    }
    ordered.push({ tile: others[i]!, faceDown: false, sideways: false });
  }
  if (targetSlot >= others.length) {
    ordered.push({ tile: claimedTile, faceDown: false, sideways: true });
  }
  return ordered;
}

/**
 * 计算整条副露区在轨道主轴上的总宽度及防越界等比缩放因子（最多支持 4 杠 = 16 张副露牌）。
 */
export function calcMeldStripLayout(
  melds: readonly CommonProto.Meld[],
  ownerSeat: number,
  side: MeldRailSide,
): MeldStripLayout {
  const maxRailSpanPx = MAX_RAIL_SPAN_PX[side];
  const laidOut: LaidOutMeld[] = melds.map((meld) => {
    const tiles = orderMeldTiles(meld, ownerSeat);
    const spanPx = tiles.reduce(
      (sum, t) => sum + (t.sideways ? MELD_SIDEWAYS_W : MELD_UPRIGHT_W),
      0,
    );
    return {
      type: meld.type,
      fromSeat: meld.fromSeat,
      tiles,
      spanPx,
    };
  });

  const gaps = Math.max(0, laidOut.length - 1) * MELD_GAP_PX;
  const totalSpanPx = laidOut.reduce((sum, m) => sum + m.spanPx, 0) + gaps;
  const scale = totalSpanPx > 0 ? Math.min(1, maxRailSpanPx / totalSpanPx) : 1;

  return {
    melds: laidOut,
    totalSpanPx,
    maxRailSpanPx,
    scale,
  };
}

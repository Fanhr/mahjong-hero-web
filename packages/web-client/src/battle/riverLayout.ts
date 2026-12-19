import type { CommonProto } from '@mahjong-web/shared';

export interface DiscardRowSpec {
  rowIndex: number; // 0-based
  maxCols: number; // row 0..1 => 6, row 2+ => 12 (aligned with KPL TableLayoutConfig)
  tiles: Array<{ tile: CommonProto.Tile; flatIndex: number }>;
}

/**
 * 1:1 复刻原 KPL 客户端 TilePlacer.CalcDiscardPosition + TableLayoutConfig 弃牌排布约束：
 * - 第 1、2 行（row 0..1）：每行 6 张（共 12 张），与中宫风盘对齐，绝不侵入邻家河道
 * - 第 3 行起（row >= 2）：每行扩展为 12 张，并与第 1–2 行共用左边界向右延伸
 *   → 即使 2 名玩家被淘汰进入残局，单个存活者打出 36–48 张弃牌也能稳妥容纳在 4–5 行内不越界！
 */
export const RIVER_BASE_COLS = 6;
export const RIVER_EXTENDED_START_ROW = 2; // 0-based (对应原代码 discardColumnsChangeStartRow = 3)
export const RIVER_EXTENDED_COLS = 12; // 对应原代码 discardColumnsAfterChange = 12

export function calcDiscardGridCoord(index: number): { row: number; col: number; maxCols: number } {
  const initialCount = RIVER_EXTENDED_START_ROW * RIVER_BASE_COLS; // 12
  if (index < initialCount) {
    return {
      row: Math.floor(index / RIVER_BASE_COLS),
      col: index % RIVER_BASE_COLS,
      maxCols: RIVER_BASE_COLS,
    };
  }
  const rem = index - initialCount;
  return {
    row: RIVER_EXTENDED_START_ROW + Math.floor(rem / RIVER_EXTENDED_COLS),
    col: rem % RIVER_EXTENDED_COLS,
    maxCols: RIVER_EXTENDED_COLS,
  };
}

export function layoutDiscardRiver(tiles: readonly CommonProto.Tile[]): DiscardRowSpec[] {
  const rows: DiscardRowSpec[] = [];
  for (let i = 0; i < tiles.length; i++) {
    const { row, maxCols } = calcDiscardGridCoord(i);
    while (rows.length <= row) {
      const rIdx = rows.length;
      rows.push({
        rowIndex: rIdx,
        maxCols: rIdx < RIVER_EXTENDED_START_ROW ? RIVER_BASE_COLS : RIVER_EXTENDED_COLS,
        tiles: [],
      });
    }
    rows[row]!.tiles.push({ tile: tiles[i]!, flatIndex: i });
    rows[row]!.maxCols = maxCols;
  }
  return rows;
}

/**
 * 超长弃牌堆自适应缩放因子：
 * - <= 18 张（正常 4 人局）：1.0 原尺寸
 * - 19..24 张（1 人淘汰后）：0.94 微缩防顶边
 * - 25..36 张（2 人淘汰残局）：0.85 紧凑容纳 4 行
 * - > 36 张（极端加摸切/残局）：0.76 确保不越出木框
 */
export function calcRiverScale(tileCount: number): number {
  if (tileCount <= 18) return 1;
  if (tileCount <= 24) return 0.94;
  if (tileCount <= 36) return 0.85;
  return 0.76;
}

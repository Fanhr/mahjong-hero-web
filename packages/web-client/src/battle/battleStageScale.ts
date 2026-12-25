import { BATTLE_STAGE_PROFILE, calcStageLayout } from '../layout/stageLayout.js';

export const BATTLE_STAGE_WIDTH = BATTLE_STAGE_PROFILE.minWidth;
export const BATTLE_STAGE_HEIGHT = BATTLE_STAGE_PROFILE.designHeight;
export const BATTLE_STAGE_MAX_WIDTH = BATTLE_STAGE_PROFILE.maxWidth;

export const BATTLE_FOOTER_PADDING_X = 12;
export const BATTLE_FOOTER_GAP = 8;
export const BATTLE_SELF_CARD_WIDTH = 300;
export const BATTLE_RESERVE_AREA_WIDTH = 252;
export const BATTLE_HAND_TILE_WIDTH = 71;
export const BATTLE_HAND_TILE_OVERLAP = 2;
export const BATTLE_HAND_DRAWN_GAP = 16;

/**
 * 计算底栏三段式总宽度（左自家名牌 + 中央手牌 + 右侧 3 张备用卡槽），
 * 确保在 16:9（1600px）下摸入第 14 张牌时也绝不会把右侧技能卡区挤出屏幕。
 */
export function calcBattleFooterRowWidth(handTileCount: number, hasSeparatedDrawn: boolean): number {
  const safeCount = Math.max(0, Math.floor(handTileCount));
  const handWidth =
    safeCount === 0
      ? 0
      : safeCount * (BATTLE_HAND_TILE_WIDTH - BATTLE_HAND_TILE_OVERLAP) +
        (hasSeparatedDrawn && safeCount >= 2 ? BATTLE_HAND_DRAWN_GAP + 1 : 0);
  return (
    BATTLE_SELF_CARD_WIDTH +
    BATTLE_FOOTER_GAP +
    handWidth +
    BATTLE_FOOTER_GAP +
    BATTLE_RESERVE_AREA_WIDTH
  );
}

/**
 * 弹性宽度 1600~1800 下左右侧名牌 / 战报抽屉的边距，使宽屏不会让名牌离牌桌过远。
 */
export function calcBattleEdgeInset(stageWidth: number): number {
  return 10 + Math.round(Math.max(0, stageWidth - BATTLE_STAGE_WIDTH) * 0.25);
}

/**
 * 对局舞台缩放系数（高度固定 900，宽度在 1600~1800 之间随设备比例弹性变化）。
 * 始终完整容纳整个牌桌、四角名牌、副露区与底部手牌；超出 16:9~18:9 区间的部分保留黑边。
 */
export function calcBattleStageScale(viewportWidth: number, viewportHeight: number): number {
  return calcStageLayout(viewportWidth, viewportHeight, BATTLE_STAGE_PROFILE).scale;
}

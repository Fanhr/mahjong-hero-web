import { BATTLE_STAGE_PROFILE, calcStageLayout } from '../layout/stageLayout.js';

export const BATTLE_STAGE_WIDTH = BATTLE_STAGE_PROFILE.minWidth;
export const BATTLE_STAGE_HEIGHT = BATTLE_STAGE_PROFILE.designHeight;
export const BATTLE_STAGE_MAX_WIDTH = BATTLE_STAGE_PROFILE.maxWidth;

/**
 * 弹性宽度 1600~1800 下左右侧名牌 / 战报抽屉的边距，使宽屏不会让名牌离牌桌过远。
 */
export function calcBattleEdgeInset(stageWidth: number): number {
  return 16 + Math.round(Math.max(0, stageWidth - BATTLE_STAGE_WIDTH) * 0.25);
}

/**
 * 对局舞台缩放系数（高度固定 900，宽度在 1600~1800 之间随设备比例弹性变化）。
 * 始终完整容纳整个牌桌、四角名牌、副露区与底部手牌；超出 16:9~18:9 区间的部分保留黑边。
 */
export function calcBattleStageScale(viewportWidth: number, viewportHeight: number): number {
  return calcStageLayout(viewportWidth, viewportHeight, BATTLE_STAGE_PROFILE).scale;
}

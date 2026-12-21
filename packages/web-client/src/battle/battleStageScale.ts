export const BATTLE_STAGE_WIDTH = 1600;
export const BATTLE_STAGE_HEIGHT = 900;

/**
 * 计算固定 16:9（1600×900）对局舞台在任意视口下的等比缩放系数：
 * - 始终完整容纳整个牌桌、四角名牌、副露区与底部手牌，绝不因窗口窄/扁引发弃牌重叠或副露遮挡
 * - 多余区域保留纯黑影院信箱黑边（letterbox / pillarbox）
 */
export function calcBattleStageScale(viewportWidth: number, viewportHeight: number): number {
  if (
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return 1;
  }
  const raw = Math.min(viewportWidth / BATTLE_STAGE_WIDTH, viewportHeight / BATTLE_STAGE_HEIGHT);
  return Math.max(0.25, raw);
}

/**
 * 弹性舞台布局：固定设计高度，宽度随设备长宽比在 [minWidth, maxWidth] 之间弹性伸缩。
 *
 * - 对局舞台：高度 900，宽度 1600（16:9）~ 1800（18:9）
 * - 菜单舞台（登录 / 大厅 / 房间）：高度 720，宽度 1280（16:9）~ 1440（18:9）
 *
 * 设备长宽比落在区间内时，舞台恰好铺满屏幕；超出区间时保留黑边（信箱 / 柱状），
 * 所有元素始终在固定高度 + 受限宽度内排版，不会因屏幕比例变化而错位或重叠。
 */
export interface StageProfile {
  designHeight: number;
  minWidth: number;
  maxWidth: number;
}

export interface StageLayout {
  /** 舞台逻辑宽度（px，未缩放） */
  width: number;
  /** 舞台逻辑高度（px，未缩放） */
  height: number;
  /** 舞台整体缩放系数 */
  scale: number;
}

export const BATTLE_STAGE_PROFILE: StageProfile = {
  designHeight: 900,
  minWidth: 1600,
  maxWidth: 1800,
};

export const MENU_STAGE_PROFILE: StageProfile = {
  designHeight: 720,
  minWidth: 1280,
  maxWidth: 1440,
};

export const MIN_STAGE_SCALE = 0.25;

export function calcStageLayout(
  viewportWidth: number,
  viewportHeight: number,
  profile: StageProfile,
): StageLayout {
  const { designHeight, minWidth, maxWidth } = profile;
  if (
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return { width: minWidth, height: designHeight, scale: 1 };
  }
  const aspect = viewportWidth / viewportHeight;
  const width = Math.min(maxWidth, Math.max(minWidth, Math.round(designHeight * aspect)));
  const rawScale = Math.min(viewportWidth / width, viewportHeight / designHeight);
  return { width, height: designHeight, scale: Math.max(MIN_STAGE_SCALE, rawScale) };
}

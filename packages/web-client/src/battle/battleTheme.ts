/**
 * 方案 A（学院竹影·立体实木奢华雀桌）统一 3 级视觉规范令牌
 *
 * 所有 Tailwind 透明度后缀严格使用 5 的倍数（以通过 tailwindClasses.test.ts 校验）。
 * - Tier 1: Persona 锋锐斜切角色名牌（SVG 完整描边 + 硬 comic 投影）
 * - Tier 2: 实木漆器 + 复古黄铜桌面常驻 HUD（顶栏胶囊、底栏手牌沿、空槽托盘、常驻商店徽章）
 * - Tier 3: 温润黑曜漆器 + 鎏金边框交互面板（商店展开层、战报抽屉、结算与响应弹窗、悬停提示）
 */

/** Tier 1：左右斜切角色名牌裁剪轮廓（与 SVG polygon 严格对齐） */
export const NAMEPLATE_VIEWBOX_W = 340;
export const NAMEPLATE_VIEWBOX_H = 104;
export const NAMEPLATE_CLIP_PATH = 'polygon(0 0, 100% 0, 96.5% 100%, 0 100%)';
export const NAMEPLATE_BORDER_POINTS = '1.5,1.5 338.5,1.5 327,102.5 1.5,102.5';
export const NAMEPLATE_INNER_TRIM_POINTS = '6,6 333,6 322,98 6,98';
export const NAMEPLATE_SHADOW_FILTER = 'drop-shadow(5px 5px 0 rgba(10,6,3,0.9))';

export type NameplateVisualState =
  | 'idle'
  | 'activeTurn'
  | 'targeting'
  | 'damage'
  | 'heal'
  | 'eliminated';

export interface NameplateStyleToken {
  fill: string;
  stroke: string;
  innerStroke: string;
  accentBar: string;
  shadow: string;
}

export const NAMEPLATE_STATE_STYLES: Record<NameplateVisualState, NameplateStyleToken> = {
  idle: {
    fill: 'rgba(20, 13, 9, 0.90)',
    stroke: '#c99b56',
    innerStroke: 'rgba(255, 224, 158, 0.25)',
    accentBar: '#b91c1c',
    shadow: NAMEPLATE_SHADOW_FILTER,
  },
  activeTurn: {
    fill: 'rgba(26, 18, 10, 0.94)',
    stroke: '#fbbf24',
    innerStroke: 'rgba(254, 240, 138, 0.55)',
    accentBar: '#f59e0b',
    shadow: 'drop-shadow(0 0 18px rgba(251,191,36,0.55)) drop-shadow(5px 5px 0 rgba(10,6,3,0.92))',
  },
  targeting: {
    fill: 'rgba(54, 29, 7, 0.94)',
    stroke: '#fde68a',
    innerStroke: 'rgba(253, 224, 71, 0.70)',
    accentBar: '#f59e0b',
    shadow: 'drop-shadow(0 0 24px rgba(251,191,36,0.85)) drop-shadow(5px 5px 0 rgba(10,6,3,0.95))',
  },
  damage: {
    fill: 'rgba(56, 12, 16, 0.94)',
    stroke: '#fb7185',
    innerStroke: 'rgba(253, 164, 175, 0.60)',
    accentBar: '#e11d48',
    shadow: 'drop-shadow(0 0 22px rgba(244,63,94,0.75)) drop-shadow(5px 5px 0 rgba(10,6,3,0.92))',
  },
  heal: {
    fill: 'rgba(10, 42, 28, 0.94)',
    stroke: '#6ee7b7',
    innerStroke: 'rgba(167, 243, 208, 0.55)',
    accentBar: '#10b981',
    shadow: 'drop-shadow(0 0 20px rgba(52,211,153,0.65)) drop-shadow(5px 5px 0 rgba(10,6,3,0.92))',
  },
  eliminated: {
    fill: 'rgba(18, 16, 15, 0.84)',
    stroke: '#57534e',
    innerStroke: 'rgba(120, 113, 108, 0.20)',
    accentBar: '#44403c',
    shadow: NAMEPLATE_SHADOW_FILTER,
  },
};

/** Tier 2：桌面实木漆器 + 复古黄铜常驻 HUD 令牌 */
export const BATTLE_TIER2_PILL =
  'border border-[#c99b56]/50 bg-[#16100c]/85 text-[#f6e7cb] shadow-[0_4px_14px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,226,166,0.2)] backdrop-blur-md';

export const BATTLE_TIER2_PILL_ACTIVE =
  'border border-[#e6be78]/85 bg-[#2a1d11]/90 text-[#fff3d6] shadow-[0_0_14px_rgba(212,165,90,0.35),inset_0_1px_0_rgba(255,235,186,0.3)] backdrop-blur-md';

export const BATTLE_FOOTER_RAIL =
  'border-t-2 border-[#c99b56]/50 bg-gradient-to-t from-[#120b07] via-[#1c120c]/95 to-[#1c120c]/75 shadow-[0_-14px_32px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,226,166,0.22)] backdrop-blur-md';

export const BATTLE_RESERVE_EMPTY_SLOT =
  'border border-dashed border-[#c99b56]/40 bg-[#140e0a]/75 text-[#b39567] shadow-inner';

/** Tier 3：温润黑曜漆器 + 鎏金边框交互层令牌 */
export const BATTLE_TIER3_PANEL =
  'border-2 border-[#d4a55a]/65 bg-[#140e0b]/95 shadow-[0_22px_60px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,226,166,0.25)] backdrop-blur-xl';

export const BATTLE_TIER3_SUBTLE_CARD =
  'border border-[#c99b56]/35 bg-[#1f1610]/90 shadow-inner';

export const BATTLE_TIER3_SECONDARY_CIRCLE =
  'border-2 border-[#c99b56]/60 bg-[#16100c]/90 text-[#f3e3c3] shadow-[0_10px_24px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,226,166,0.2)] backdrop-blur-md hover:border-[#e6be78] hover:bg-[#2a1d11] hover:text-white';

/** 战局遮罩层级语义令牌（Tailwind v3 透明度后缀严格使用 5 的倍数） */
export const BATTLE_SCRIM_HAND_VISIBLE =
  'absolute inset-x-0 top-0 bottom-[152px] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[1px]';

export const BATTLE_SCRIM_TABLE_FOCUS =
  'absolute inset-0 bg-black/45 backdrop-blur-[1px]';

export const BATTLE_SCRIM_MODAL =
  'absolute inset-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm';

/**
 * 统一操作区圆章/胶囊按钮视觉令牌（主动技、反应技、吃碰杠、荣和/自摸、过/结束技能共用）
 * 所有 Tailwind 透明度后缀严格使用 5 的倍数。
 */
export type BattleActionTone =
  | 'win'
  | 'skill'
  | 'kan'
  | 'pon'
  | 'chi'
  | 'pass'
  | 'endSkill';

export const BATTLE_ACTION_BUTTON_TONES: Record<BattleActionTone, string> = {
  win: 'border-amber-200 bg-gradient-to-br from-rose-600 via-red-600 to-amber-500 text-white shadow-[0_10px_28px_rgba(244,63,94,0.55),0_4px_0_rgba(12,7,4,0.9),inset_0_1px_0_rgba(255,245,214,0.45)] hover:border-amber-100 hover:brightness-110',
  skill: 'border-[#e6be78] bg-gradient-to-br from-[#2b1f14] via-[#1c324a] to-[#122033] text-[#fff3d6] shadow-[0_10px_24px_rgba(14,165,233,0.35),0_4px_0_rgba(10,6,3,0.92),inset_0_1px_0_rgba(255,232,180,0.35)] hover:border-amber-200 hover:brightness-115',
  kan: 'border-[#d4a55a] bg-gradient-to-br from-indigo-600 via-violet-700 to-[#24163b] text-[#fff4de] shadow-[0_10px_22px_rgba(129,140,248,0.4),0_4px_0_rgba(10,6,3,0.92),inset_0_1px_0_rgba(255,232,180,0.3)] hover:border-amber-200 hover:brightness-115',
  pon: 'border-[#d4a55a] bg-gradient-to-br from-emerald-600 via-teal-700 to-[#0d2e26] text-[#fff4de] shadow-[0_10px_22px_rgba(16,185,129,0.4),0_4px_0_rgba(10,6,3,0.92),inset_0_1px_0_rgba(255,232,180,0.3)] hover:border-amber-200 hover:brightness-115',
  chi: 'border-[#d4a55a] bg-gradient-to-br from-teal-500 via-cyan-700 to-[#0c2a33] text-[#fff4de] shadow-[0_10px_22px_rgba(20,184,166,0.4),0_4px_0_rgba(10,6,3,0.92),inset_0_1px_0_rgba(255,232,180,0.3)] hover:border-amber-200 hover:brightness-115',
  pass: 'border-[#c99b56]/70 bg-gradient-to-b from-[#231912]/95 to-[#120c08]/95 text-[#f3e3c3] shadow-[0_8px_18px_rgba(0,0,0,0.65),0_4px_0_rgba(10,6,3,0.92),inset_0_1px_0_rgba(255,226,166,0.2)] hover:border-[#e6be78] hover:text-white',
  endSkill: 'border-emerald-300/80 bg-gradient-to-br from-emerald-600 via-teal-600 to-[#11332c] text-white shadow-[0_10px_24px_rgba(16,185,129,0.45),0_4px_0_rgba(10,6,3,0.92),inset_0_1px_0_rgba(255,255,255,0.3)] hover:border-amber-200 hover:brightness-110',
};

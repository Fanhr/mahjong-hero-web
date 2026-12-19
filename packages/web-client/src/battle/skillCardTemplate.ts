import type { ServerCardRow } from '@mahjong-web/shared';
import { getSkillCardIllustrationArt, type SkillCardSchoolKey } from '../assets/assetMap.js';

export interface SchoolCardTheme {
  key: SkillCardSchoolKey;
  label: string;
  /** 外框主色 */
  frameOuter: string;
  /** 高光金属边 */
  frameHighlight: string;
  /** 暗底色 */
  frameBg: string;
  /** 流派强调色 */
  accentColor: string;
  /** 辉光阴影 */
  glowShadow: string;
  /** 文字描边深色 */
  strokeColor: string;
  /** Tailwind 文本高亮类 */
  accentTextClass: string;
  /** 筛选标签/徽章高亮类 */
  chipActiveClass: string;
  /** 内部渐变背景 */
  bodyGradient: string;
}

export const SCHOOL_CARD_THEMES: Record<SkillCardSchoolKey, SchoolCardTheme> = {
  mou: {
    key: 'mou',
    label: '谋',
    frameOuter: '#9333ea',
    frameHighlight: '#e9d5ff',
    frameBg: '#120820',
    accentColor: '#c084fc',
    glowShadow: 'rgba(147, 51, 234, 0.55)',
    strokeColor: '#2e1065',
    accentTextClass: 'text-purple-300',
    chipActiveClass: 'border-purple-400 bg-purple-500/25 text-purple-100',
    bodyGradient: 'linear-gradient(160deg, #24103c 0%, #11071e 58%, #1d0d30 100%)',
  },
  zhan: {
    key: 'zhan',
    label: '战',
    frameOuter: '#dc2626',
    frameHighlight: '#fecdd3',
    frameBg: '#1b070a',
    accentColor: '#fb7185',
    glowShadow: 'rgba(220, 38, 38, 0.55)',
    strokeColor: '#450a0a',
    accentTextClass: 'text-rose-300',
    chipActiveClass: 'border-rose-400 bg-rose-500/25 text-rose-100',
    bodyGradient: 'linear-gradient(160deg, #3a0d12 0%, #180608 58%, #2e0a10 100%)',
  },
  yu: {
    key: 'yu',
    label: '御',
    frameOuter: '#2563eb',
    frameHighlight: '#bfdbfe',
    frameBg: '#071228',
    accentColor: '#60a5fa',
    glowShadow: 'rgba(37, 99, 235, 0.55)',
    strokeColor: '#172554',
    accentTextClass: 'text-sky-300',
    chipActiveClass: 'border-sky-400 bg-sky-500/25 text-sky-100',
    bodyGradient: 'linear-gradient(160deg, #0d2452 0%, #060f22 58%, #0a1b3d 100%)',
  },
  yun: {
    key: 'yun',
    label: '运',
    frameOuter: '#d97706',
    frameHighlight: '#fef3c7',
    frameBg: '#1d1204',
    accentColor: '#fbbf24',
    glowShadow: 'rgba(217, 119, 6, 0.55)',
    strokeColor: '#451a03',
    accentTextClass: 'text-amber-300',
    chipActiveClass: 'border-amber-400 bg-amber-500/25 text-amber-100',
    bodyGradient: 'linear-gradient(160deg, #3b2406 0%, #180e03 58%, #2d1b05 100%)',
  },
  sheng: {
    key: 'sheng',
    label: '生',
    frameOuter: '#059669',
    frameHighlight: '#a7f3d0',
    frameBg: '#051a12',
    accentColor: '#34d399',
    glowShadow: 'rgba(5, 150, 105, 0.55)',
    strokeColor: '#022c22',
    accentTextClass: 'text-emerald-300',
    chipActiveClass: 'border-emerald-400 bg-emerald-500/25 text-emerald-100',
    bodyGradient: 'linear-gradient(160deg, #093524 0%, #04150e 58%, #07281b 100%)',
  },
};

export const SCHOOL_ORDER: SkillCardSchoolKey[] = ['mou', 'zhan', 'yu', 'yun', 'sheng'];

export function resolveSchoolKey(category?: string, cardId?: number): SkillCardSchoolKey {
  if (category === '谋') return 'mou';
  if (category === '战') return 'zhan';
  if (category === '御') return 'yu';
  if (category === '运') return 'yun';
  if (category === '生') return 'sheng';
  if (typeof cardId === 'number' && cardId >= 1 && cardId <= 20) {
    if (cardId <= 4) return 'mou';
    if (cardId <= 8) return 'zhan';
    if (cardId <= 12) return 'yu';
    if (cardId <= 16) return 'yun';
    return 'sheng';
  }
  return 'mou';
}

export interface ResolvedSkillCardDisplay {
  id: number;
  name: string;
  schoolKey: SkillCardSchoolKey;
  categoryLabel: string;
  illustrationUrl: string;
  apCost: number;
  /** 持续时间图标语义：instant = 钟表 + 闪电；turns = 钟表 + 回合数 */
  durationKind: 'instant' | 'turns';
  durationTurns: number;
  durationTooltip: string;
  /** 正文效果描述（已剔除持续时间措辞，与 UI 钟表徽章解耦） */
  effectText: string;
  /** 精简条件胶囊（例如「牌山 ≥ 5」） */
  conditionTag: string | null;
  /** 失败返还胶囊（例如「返还 2 AP」） */
  refundTag: string | null;
  theme: SchoolCardTheme;
}

/**
 * 将服务端/配置表的卡牌数据结构解析为统一规范卡面渲染模型：
 * - 5 大流派共享同一套像素级对齐的 4 区栅格结构，不再存在各系框体偏移
 * - 持续时间统一抽象为 durationKind ('instant' | 'turns') + durationTurns，交由钟表 UI 徽章呈现
 */
export function resolveSkillCardDisplay(
  card: ServerCardRow | undefined,
  fallbackId = 0,
): ResolvedSkillCardDisplay {
  const id = card?.id ?? fallbackId;
  const schoolKey = resolveSchoolKey(card?.category, id);
  const theme = SCHOOL_CARD_THEMES[schoolKey];
  const rawDesc = (card?.fullEffectDesc ?? card?.effectDesc ?? '').trim();
  const effectText = rawDesc ? (/[。！!]$/.test(rawDesc) ? rawDesc : `${rawDesc}。`) : '暂无卡牌效果说明。';

  // trigger === 5（不对不对）为下次摸牌触发，计 1 回合有效窗口；duration > 0 则取精确回合数
  const durationTurns = card ? (card.duration > 0 ? card.duration : card.trigger === 5 ? 1 : 0) : 0;
  const durationKind: 'instant' | 'turns' = durationTurns > 0 ? 'turns' : 'instant';

  const durationTooltip = (() => {
    if (!card || durationTurns === 0) return '即时生效';
    if (card.trigger === 5) return '生效 1 回合（下次摸牌触发）';
    if ((card.trigger === 1 || card.trigger === 2) && durationTurns === 1) {
      return '生效 1 回合（下回合开始前累计）';
    }
    return `持续 ${durationTurns} 回合`;
  })();

  const conditionTag = card && card.minWall > 0 ? `牌山 ≥ ${card.minWall}` : null;
  const refundTag = card && card.refundApOnFailure > 0 ? `返还 ${card.refundApOnFailure} AP` : null;

  return {
    id,
    name: card?.name ?? `雀卡 #${id}`,
    schoolKey,
    categoryLabel: theme.label,
    illustrationUrl: getSkillCardIllustrationArt(id),
    apCost: card?.apCost ?? 0,
    durationKind,
    durationTurns,
    durationTooltip,
    effectText,
    conditionTag,
    refundTag,
    theme,
  };
}

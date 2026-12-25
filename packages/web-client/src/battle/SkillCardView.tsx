import { Clock, Crosshair, Layers, Zap } from 'lucide-react';
import type { ServerCardRow } from '@mahjong-web/shared';
import { GlossaryTerm, GlossaryText } from '../components/GlossaryText.js';
import { resolveSkillCardDisplay } from './skillCardTemplate.js';

export type SkillCardSize = 'xs' | 'sm' | 'md' | 'lg';

export interface SkillCardViewProps {
  card?: ServerCardRow;
  cardId?: number;
  size?: SkillCardSize;
  /** 选中高亮 */
  selected?: boolean;
  /** 额外角标（例如「待替换」「已选新卡」「推荐」） */
  badgeText?: string;
  badgeTone?: 'amber' | 'emerald' | 'rose' | 'sky';
  className?: string;
}

const SIZE_WIDTH_CLASS: Record<SkillCardSize, string> = {
  xs: 'w-[76px]',
  sm: 'w-[128px]',
  md: 'w-[224px]',
  lg: 'w-[268px]',
};

const BADGE_TONE_CLASS: Record<NonNullable<SkillCardViewProps['badgeTone']>, string> = {
  amber: 'bg-amber-400 text-slate-950 ring-amber-200',
  emerald: 'bg-emerald-400 text-slate-950 ring-emerald-200',
  rose: 'bg-rose-500 text-white ring-rose-200',
  sky: 'bg-sky-400 text-slate-950 ring-sky-200',
};

/** 12 齿 Persona 漫画星爆印章 SVG（五系共用完全一致的像素几何，仅替换流派色与文字） */
function SchoolStarburstBadge({
  label,
  borderColor,
  fillColor,
  accentColor,
  strokeColor,
  glowShadow,
  size,
}: {
  label: string;
  borderColor: string;
  fillColor: string;
  accentColor: string;
  strokeColor: string;
  glowShadow: string;
  size: 'sm' | 'md' | 'lg';
}) {
  const dim = size === 'sm' ? 28 : size === 'md' ? 40 : 46;
  const fontSize = size === 'sm' ? 12 : size === 'md' ? 18 : 21;
  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: `${dim}px`, height: `${dim}px` }}
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
        <polygon
          points="32,2 38,14 52,7 48,21 62,22 51,32 62,42 48,43 52,57 38,50 32,62 26,50 12,57 16,43 2,42 13,32 2,22 16,21 12,7 26,14"
          fill={fillColor}
          stroke={borderColor}
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <polygon
          points="32,8 37,17 48,12 45,23 56,24 47,32 56,40 45,41 48,52 37,47 32,56 27,47 16,52 19,41 8,40 17,32 8,24 19,23 16,12 27,17"
          fill="none"
          stroke={accentColor}
          strokeOpacity="0.7"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="relative z-10 font-black italic leading-none text-white"
        style={{
          fontSize: `${fontSize}px`,
          textShadow: `0 2px 0 ${strokeColor}, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 8px ${glowShadow}`,
        }}
      >
        {label}
      </span>
    </div>
  );
}

/**
 * 旗舰 TCG 统一规范技能卡面组件（aspect 5:7）：
 * - Zone 1 顶部标题栏（11.5%）
 * - Zone 2 放大插画视窗（49%），底部叠层渐变暗角上统一锚定：
 *   - 左下：AP 消耗胶囊 + 钟表持续时间胶囊（⚡即时 / N回合）
 *   - 右下：12 齿星爆流派印章（谋/战/御/运/生）
 * - Zone 3 宽敞效果文本面板（弹性占满 ~37%），全卡严格统一固定字号（绝不随文案长度忽大忽小！）
 */
export function SkillCardView({
  card,
  cardId,
  size = 'md',
  selected = false,
  badgeText,
  badgeTone = 'amber',
  className = '',
}: SkillCardViewProps) {
  const display = resolveSkillCardDisplay(card, cardId);
  const { theme } = display;
  const isXs = size === 'xs';
  const isSm = size === 'sm';
  const isLg = size === 'lg';

  // 严格统一固定字号（不随文字长度动态缩放，确保整套牌面排版整齐如印刷品）
  const fixedEffectFontPx = isSm ? 9 : isLg ? 13.2 : 11.5;
  const fixedEffectLineHeight = isSm ? 1.3 : isLg ? 1.46 : 1.44;

  // xs：备用槽紧凑缩略卡
  if (isXs) {
    return (
      <div
        className={`relative flex aspect-[5/7] shrink-0 select-none flex-col overflow-hidden rounded-[9px] p-[3px] ${SIZE_WIDTH_CLASS.xs} ${
          selected ? 'ring-2 ring-amber-300' : ''
        } ${className}`}
        style={{
          background: theme.bodyGradient,
          border: `1.5px solid ${theme.frameOuter}`,
          boxShadow: selected
            ? '0 0 18px rgba(251,191,36,0.75), 0 6px 14px rgba(0,0,0,0.8)'
            : `0 4px 12px rgba(0,0,0,0.68), inset 0 0 0 1px ${theme.frameHighlight}44`,
        }}
      >
        <div
          className="flex h-[17%] items-center justify-center rounded-[4px] bg-[#06090f]/92 px-0.5"
          style={{ border: `1px solid ${theme.frameOuter}cc` }}
        >
          <span
            className="truncate text-[10px] font-black italic text-white"
            style={{ textShadow: `0 1px 0 ${theme.strokeColor}` }}
          >
            {display.name}
          </span>
        </div>

        <div
          className="relative my-[2px] flex-1 overflow-hidden rounded-[4px] bg-[#06090f]"
          style={{ border: `1px solid ${theme.frameOuter}aa` }}
        >
          <img
            src={display.illustrationUrl}
            alt={display.name}
            draggable={false}
            className="h-full w-full object-cover"
          />
          <span
            className="absolute bottom-[2px] right-[2px] flex h-3.5 w-3.5 items-center justify-center rounded-full border text-[8px] font-black text-white shadow"
            style={{
              backgroundColor: 'rgba(6,9,15,0.9)',
              borderColor: theme.accentColor,
            }}
          >
            {display.categoryLabel}
          </span>
        </div>

        <div
          className="flex h-[17%] items-center justify-between gap-0.5 rounded-[4px] bg-[#06090f]/92 px-1"
          style={{ border: `1px solid ${theme.frameOuter}aa` }}
        >
          <span className="inline-flex items-center gap-[1px] font-mono text-[10px] font-black text-white">
            <Crosshair className="h-3 w-3" style={{ color: theme.accentColor }} />
            {display.apCost}
          </span>
          <span
            title={display.durationTooltip}
            className="inline-flex items-center gap-[1px] font-mono text-[10px] font-black text-amber-200"
          >
            <Clock className="h-3 w-3" style={{ color: theme.accentColor }} />
            {display.durationKind === 'instant' ? (
              <Zap className="h-3 w-3 fill-amber-300 text-amber-300" />
            ) : (
              display.durationTurns
            )}
          </span>
        </div>
      </div>
    );
  }

  // sm / md / lg：统一叠层属性栏 + 宽敞固定字号效果区
  return (
    <div
      className={`relative flex aspect-[5/7] shrink-0 select-none flex-col rounded-[12px] ${
        isSm ? 'p-[5px]' : isLg ? 'p-[8px]' : 'p-[7px]'
      } ${SIZE_WIDTH_CLASS[size]} ${selected ? 'ring-2 ring-amber-300' : ''} ${className}`}
      style={{
        background: theme.bodyGradient,
        border: `2px solid ${theme.frameOuter}`,
        boxShadow: selected
          ? '0 0 24px rgba(251,191,36,0.75), 0 12px 28px rgba(0,0,0,0.88)'
          : isSm
            ? `0 6px 16px rgba(0,0,0,0.72), inset 0 0 0 1px ${theme.frameHighlight}55`
            : `0 12px 28px rgba(0,0,0,0.85), 0 0 16px ${theme.glowShadow}, inset 0 0 0 1px ${theme.frameHighlight}66`,
      }}
    >
      {/* 角落金属高光细框 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-[2px] rounded-[9px]"
        style={{
          border: `1px solid ${theme.frameHighlight}38`,
          background:
            'radial-gradient(circle at 18% 12%, rgba(255,255,255,0.08) 0%, transparent 45%)',
        }}
      />

      {/* Zone 1: 顶部标题槽位（11.5%） */}
      <div
        className="relative z-10 flex h-[11.5%] shrink-0 items-center justify-center rounded-[6px] bg-[#06090f]/94 px-2 shadow-inner"
        style={{
          border: `1.5px solid ${theme.frameOuter}`,
          boxShadow: `inset 0 0 0 1px ${theme.frameHighlight}28`,
        }}
      >
        <span
          className={`truncate font-black italic text-white ${
            isSm
              ? 'text-[13px] tracking-wide'
              : isLg
                ? 'text-[23px] tracking-[0.06em]'
                : 'text-[19px] tracking-[0.05em]'
          }`}
          style={{
            textShadow: `0 2px 0 ${theme.strokeColor}, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 10px ${theme.glowShadow}`,
          }}
        >
          {display.name}
        </span>
      </div>

      {/* Zone 2: 放大主视觉插画视窗（49%），底部渐变暗角叠放 AP / 钟表限时 / 流派印章 */}
      <div
        className={`relative z-10 h-[49%] shrink-0 overflow-hidden rounded-[7px] bg-[#06090f] ${
          isSm ? 'mt-[4px]' : 'mt-[5px]'
        }`}
        style={{
          border: `1.5px solid ${theme.frameOuter}`,
          boxShadow: `inset 0 0 12px rgba(0,0,0,0.65), 0 0 0 1px ${theme.frameHighlight}2e`,
        }}
      >
        <img
          src={display.illustrationUrl}
          alt={display.name}
          draggable={false}
          className="h-full w-full object-cover"
        />

        {/* 底部暗角渐变托底，保证叠放的 AP/限时徽章在任何亮色插画上都清晰锐利 */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, rgba(4,6,12,0.84) 0%, rgba(4,6,12,0.32) 32%, transparent 56%)',
            boxShadow: 'inset 0 8px 14px rgba(255,255,255,0.06)',
          }}
        />

        {/* 叠层属性栏：左下 AP + 钟表限时，右下星爆流派印章 */}
        <div
          className={`absolute inset-x-0 bottom-0 z-20 flex items-end justify-between ${
            isSm ? 'px-[4px] pb-[3px]' : 'px-[6px] pb-[5px]'
          }`}
        >
          <div className={`flex items-center ${isSm ? 'gap-1' : 'gap-1.5'}`}>
            {/* AP 消耗胶囊 */}
            <div
              title={isSm ? `消耗 ${display.apCost} 点行动点 (AP)` : undefined}
              className={`flex items-center justify-center rounded-[5px] font-mono font-black text-white ${
                isSm
                  ? 'h-[20px] gap-0.5 px-1.5 text-[9.5px]'
                  : isLg
                    ? 'h-[26px] gap-1 px-2 text-[12.5px]'
                    : 'h-[23px] gap-1 px-1.5 text-[11px]'
              }`}
              style={{
                backgroundColor: 'rgba(6, 9, 15, 0.92)',
                border: `1.5px solid ${theme.frameOuter}`,
                boxShadow: `0 2px 8px rgba(0,0,0,0.85), inset 0 0 0 1px ${theme.frameHighlight}2e`,
              }}
            >
              <Crosshair
                className={isSm ? 'h-2.5 w-2.5 shrink-0' : isLg ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'}
                style={{ color: theme.accentColor }}
              />
              {!isSm && (
                <span className="text-[0.78em] tracking-tight" style={{ color: theme.accentColor }}>
                  <GlossaryTerm term="AP">AP</GlossaryTerm>
                </span>
              )}
              <span className="leading-none text-white">{display.apCost}</span>
            </div>

            {/* 钟表持续时间胶囊（即时 = 钟表 + 闪电；多回合 = 钟表 + 回合数） */}
            <div
              title={display.durationTooltip}
              aria-label={display.durationTooltip}
              className={`flex items-center justify-center rounded-[5px] font-mono font-black ${
                isSm
                  ? 'h-[20px] gap-0.5 px-1.5 text-[9.5px]'
                  : isLg
                    ? 'h-[26px] gap-1 px-2 text-[12.5px]'
                    : 'h-[23px] gap-1 px-1.5 text-[11px]'
              }`}
              style={{
                backgroundColor: 'rgba(6, 9, 15, 0.92)',
                border: `1.5px solid ${theme.frameOuter}`,
                boxShadow: `0 2px 8px rgba(0,0,0,0.85), inset 0 0 0 1px ${theme.frameHighlight}2e`,
              }}
            >
              <Clock
                className={isSm ? 'h-2.5 w-2.5 shrink-0' : isLg ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'}
                style={{ color: theme.accentColor }}
              />
              {display.durationKind === 'instant' ? (
                <Zap
                  className={
                    isSm
                      ? 'h-2.5 w-2.5 shrink-0 fill-amber-300 text-amber-300'
                      : isLg
                        ? 'h-3.5 w-3.5 shrink-0 fill-amber-300 text-amber-300 drop-shadow-[0_0_5px_rgba(252,211,77,0.85)]'
                        : 'h-3 w-3 shrink-0 fill-amber-300 text-amber-300 drop-shadow-[0_0_4px_rgba(252,211,77,0.85)]'
                  }
                />
              ) : (
                <span className="leading-none text-amber-100">{display.durationTurns}</span>
              )}
            </div>
          </div>

          {/* 右下 12 齿星爆流派印章 */}
          <SchoolStarburstBadge
            label={display.categoryLabel}
            borderColor={theme.frameOuter}
            fillColor="#080b12"
            accentColor={theme.accentColor}
            strokeColor={theme.strokeColor}
            glowShadow={theme.glowShadow}
            size={isSm ? 'sm' : isLg ? 'lg' : 'md'}
          />
        </div>
      </div>

      {/* Zone 3: 宽敞固定字号效果面板（绝不随字数忽大忽小；失败返还直接写在正文内） */}
      <div
        className={`relative z-10 flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-[7px] bg-[#06090f]/95 ${
          isSm ? 'mt-[4px] px-1.5 py-1' : isLg ? 'mt-[5px] px-2.5 py-2' : 'mt-[5px] px-2 py-1.5'
        }`}
        style={{
          border: `1.5px solid ${theme.frameOuter}`,
          boxShadow: `inset 0 0 0 1px ${theme.frameHighlight}26`,
        }}
      >
        <p
          className={`text-left font-medium text-slate-100 ${isSm ? 'line-clamp-3' : ''}`}
          style={{ fontSize: `${fixedEffectFontPx}px`, lineHeight: fixedEffectLineHeight }}
        >
          <GlossaryText text={display.effectText} />
        </p>

        {!isSm && display.conditionTag && (
          <div className="mt-1 flex items-center justify-start pt-0.5">
            <span
              className="inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-[1px] text-[9.5px] font-bold text-slate-200"
              style={{
                borderColor: `${theme.frameOuter}aa`,
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
              }}
            >
              <Layers className="h-2.5 w-2.5 shrink-0" style={{ color: theme.accentColor }} />
              <GlossaryText text={display.conditionTag} />
            </span>
          </div>
        )}
      </div>

      {/* 可选状态角标（顶边外侧避免压字） */}
      {badgeText && (
        <span
          className={`pointer-events-none absolute -top-2 right-1.5 z-30 rounded-full px-2 py-[1px] text-[9.5px] font-black shadow-lg ring-1 ${BADGE_TONE_CLASS[badgeTone]}`}
        >
          {badgeText}
        </span>
      )}
    </div>
  );
}

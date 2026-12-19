import { Clock, Crosshair, Layers, RotateCcw, Zap } from 'lucide-react';
import type { ServerCardRow } from '@mahjong-web/shared';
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
  xs: 'w-[70px]',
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
  const dim = size === 'sm' ? 28 : size === 'md' ? 42 : 48;
  const fontSize = size === 'sm' ? 12 : size === 'md' ? 19 : 22;
  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: `${dim}px`, height: `${dim}px` }}
    >
      <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
        <polygon
          points="32,2 38,14 52,7 48,21 62,22 51,32 62,42 48,43 52,57 38,50 32,62 26,50 12,57 16,43 2,42 13,32 2,22 16,21 12,7 26,14"
          fill={fillColor}
          stroke={borderColor}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <polygon
          points="32,8 37,17 48,12 45,23 56,24 47,32 56,40 45,41 48,52 37,47 32,56 27,47 16,52 19,41 8,40 17,32 8,24 19,23 16,12 27,17"
          fill="none"
          stroke={accentColor}
          strokeOpacity="0.65"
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
 * 统一规范技能卡面组件（aspect 5:7）：
 * - 5 大流派（谋/战/御/运/生）共享 100% 像素级对齐的 4 区栅格结构：
 *   1. 顶部标题槽（13%）
 *   2. 专属无字插画视窗（42%，绝不被标签/文字遮挡）
 *   3. 统一属性轨道（11%：左侧 AP 胶囊 + 钟表持续时间胶囊 [⚡即时 / N回合]，右侧星爆流派印章）
 *   4. 底部简洁效果框（弹性填满：无冗余持续时间文本，条件/返还使用独立精简小胶囊）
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

  const effectLen = display.effectText.length;
  const effectFontPx = isLg
    ? effectLen > 38
      ? 11.2
      : effectLen > 26
        ? 12.2
        : 13.2
    : effectLen > 38
      ? 9.8
      : effectLen > 26
        ? 10.6
        : 11.4;

  // xs：备用槽紧凑缩略卡（一眼辨识卡名、专属插画、流派色、AP、即时/回合数）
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
            className="truncate text-[9px] font-black italic text-white"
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
          <span className="inline-flex items-center gap-[1px] font-mono text-[8.5px] font-black text-white">
            <Crosshair className="h-2.5 w-2.5" style={{ color: theme.accentColor }} />
            {display.apCost}
          </span>
          <span
            title={display.durationTooltip}
            className="inline-flex items-center gap-[1px] font-mono text-[8.5px] font-black text-amber-200"
          >
            <Clock className="h-2.5 w-2.5" style={{ color: theme.accentColor }} />
            {display.durationKind === 'instant' ? (
              <Zap className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
            ) : (
              display.durationTurns
            )}
          </span>
        </div>
      </div>
    );
  }

  // sm / md / lg：统一像素级对齐的标准 4 区结构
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
      {/* 角落金属高光装饰线（五系一致） */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-[2px] rounded-[9px]"
        style={{
          border: `1px solid ${theme.frameHighlight}38`,
          background:
            'radial-gradient(circle at 18% 12%, rgba(255,255,255,0.08) 0%, transparent 45%)',
        }}
      />

      {/* Zone 1: 顶部标题槽位（严格统一高度 12.5%） */}
      <div
        className="relative z-10 flex h-[12.5%] shrink-0 items-center justify-center rounded-[6px] bg-[#06090f]/94 px-2 shadow-inner"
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
                ? 'text-[24px] tracking-[0.06em]'
                : 'text-[20px] tracking-[0.05em]'
          }`}
          style={{
            textShadow: `0 2px 0 ${theme.strokeColor}, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 10px ${theme.glowShadow}`,
          }}
        >
          {display.name}
        </span>
      </div>

      {/* Zone 2: 专属无字插画视窗（严格统一高度 42.5%，零遮挡） */}
      <div
        className={`relative z-10 h-[42.5%] shrink-0 overflow-hidden rounded-[7px] bg-[#06090f] ${
          isSm ? 'mt-[4px]' : 'mt-[6px]'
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
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: 'inset 0 -10px 18px rgba(0,0,0,0.35), inset 0 8px 14px rgba(255,255,255,0.06)',
          }}
        />
      </div>

      {/* Zone 3: 统一属性轨道（AP 胶囊 + 钟表持续时间胶囊 + 右侧星爆流派印章，五系像素级对齐） */}
      <div
        className={`relative z-20 flex h-[11.5%] shrink-0 items-center justify-between px-0.5 ${
          isSm ? 'my-[2px]' : 'my-[3px]'
        }`}
      >
        <div className={`flex items-center ${isSm ? 'gap-1' : 'gap-1.5'}`}>
          {/* AP 行动点胶囊 */}
          <div
            title={`消耗 ${display.apCost} 点行动点 (AP)`}
            className={`flex items-center justify-center rounded-[5px] bg-[#06090f]/95 font-mono font-black text-white shadow ${
              isSm ? 'h-[22px] gap-0.5 px-1.5 text-[10px]' : isLg ? 'h-[30px] gap-1 px-2 text-[13.5px]' : 'h-[26px] gap-1 px-1.5 text-[12px]'
            }`}
            style={{
              border: `1.5px solid ${theme.frameOuter}`,
              boxShadow: `inset 0 0 0 1px ${theme.frameHighlight}25, 0 2px 6px rgba(0,0,0,0.75)`,
            }}
          >
            <Crosshair
              className={isSm ? 'h-2.5 w-2.5 shrink-0' : isLg ? 'h-3.5 w-3.5 shrink-0' : 'h-3 w-3 shrink-0'}
              style={{ color: theme.accentColor }}
            />
            {!isSm && (
              <span className="text-[0.78em] tracking-tight" style={{ color: theme.accentColor }}>
                AP
              </span>
            )}
            <span className="leading-none text-white">{display.apCost}</span>
          </div>

          {/* 钟表持续时间胶囊（即时 = 钟表 + 闪电；多回合 = 钟表 + 回合数） */}
          <div
            title={display.durationTooltip}
            aria-label={display.durationTooltip}
            className={`flex items-center justify-center rounded-[5px] bg-[#06090f]/95 font-mono font-black shadow ${
              isSm ? 'h-[22px] gap-0.5 px-1.5 text-[10px]' : isLg ? 'h-[30px] gap-1 px-2 text-[13.5px]' : 'h-[26px] gap-1 px-1.5 text-[12px]'
            }`}
            style={{
              border: `1.5px solid ${theme.frameOuter}`,
              boxShadow: `inset 0 0 0 1px ${theme.frameHighlight}25, 0 2px 6px rgba(0,0,0,0.75)`,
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
                      ? 'h-3.5 w-3.5 shrink-0 fill-amber-300 text-amber-300 drop-shadow-[0_0_5px_rgba(252,211,77,0.8)]'
                      : 'h-3 w-3 shrink-0 fill-amber-300 text-amber-300 drop-shadow-[0_0_4px_rgba(252,211,77,0.8)]'
                }
              />
            ) : (
              <span className="leading-none text-amber-100">{display.durationTurns}</span>
            )}
          </div>
        </div>

        {/* 右侧 12 齿星爆流派印章 */}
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

      {/* Zone 4: 底部简洁效果面板（无持续时间重复文字，条件/返还独立精简胶囊） */}
      <div
        className={`relative z-10 flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-[7px] bg-[#06090f]/95 ${
          isSm ? 'px-1.5 py-1' : isLg ? 'px-2.5 py-2' : 'px-2 py-1.5'
        }`}
        style={{
          border: `1.5px solid ${theme.frameOuter}`,
          boxShadow: `inset 0 0 0 1px ${theme.frameHighlight}26`,
        }}
      >
        {isSm ? (
          <p className="line-clamp-3 text-left text-[8.5px] font-semibold leading-[1.28] text-slate-100">
            {display.effectText}
          </p>
        ) : (
          <>
            <p
              className="text-left font-semibold text-slate-100"
              style={{ fontSize: `${effectFontPx}px`, lineHeight: 1.38 }}
            >
              {display.effectText}
            </p>
            {(display.conditionTag || display.refundTag) && (
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1 pt-0.5">
                {display.conditionTag ? (
                  <span
                    className="inline-flex items-center gap-0.5 rounded-[4px] border px-1.5 py-[1px] text-[9px] font-bold text-slate-200"
                    style={{
                      borderColor: `${theme.frameOuter}aa`,
                      backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    }}
                  >
                    <Layers className="h-2.5 w-2.5 shrink-0" style={{ color: theme.accentColor }} />
                    {display.conditionTag}
                  </span>
                ) : (
                  <span />
                )}
                {display.refundTag && (
                  <span className="inline-flex items-center gap-0.5 rounded-[4px] border border-amber-400/55 bg-amber-950/70 px-1.5 py-[1px] text-[9px] font-bold text-amber-200">
                    <RotateCcw className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                    {display.refundTag}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* 可选状态角标（置于顶边外侧避免遮盖标题文字） */}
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

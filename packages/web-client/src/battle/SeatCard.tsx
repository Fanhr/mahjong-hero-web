import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Crosshair, Smile, Sparkles } from 'lucide-react';
import {
  CommonProto,
  formatX10,
  GameStateProto,
  LoginProto,
  statusTypeName,
  tileNameFromKind,
} from '@mahjong-web/shared';
import {
  BATTLE_UI,
  getEmoteArt,
  getHeroArt,
  getHeroSkillIcon,
  getStatusIcon,
  getTileArtByKind,
} from '../assets/assetMap.js';
import { GlossaryTerm, GlossaryText } from '../components/GlossaryText.js';
import {
  BATTLE_TIER3_PANEL,
  NAMEPLATE_BORDER_POINTS,
  NAMEPLATE_CLIP_PATH,
  NAMEPLATE_INNER_TRIM_POINTS,
  NAMEPLATE_STATE_STYLES,
  NAMEPLATE_VIEWBOX_H,
  NAMEPLATE_VIEWBOX_W,
  type NameplateVisualState,
} from './battleTheme.js';
import type { SeatHpPulse } from './WinDamageOverlay.js';

export interface SeatCardProps {
  seat: number;
  nickname: string;
  heroId: number;
  heroConfig?: LoginProto.HeroConfig;
  hpX10: number;
  hpMaxX10: number;
  ap?: number;
  apMax?: number;
  seatWind: CommonProto.Wind;
  eliminated: boolean;
  connected?: boolean;
  isCurrentTurn: boolean;
  isDealer: boolean;
  isSelf?: boolean;
  handCount?: number;
  holdCardCount?: number;
  statuses: GameStateProto.ActiveStatus[];
  specialMarks: CommonProto.SpecialTileMark[];
  winRecords?: GameStateProto.WinRecordArea;
  emoteId?: number | null;
  hpPulse?: SeatHpPulse | null;
  compact?: boolean;
  /** 悬浮英雄技能卡片弹出方位（依座次自动防出屏） */
  tooltipPlacement?: 'top' | 'bottom' | 'left' | 'right' | 'top-right';
  /** 自家点击头像弹出的快捷表情面板 */
  emotePickerOpen?: boolean;
  /** 技能直选目标态：selectable/guided 高亮可点击，locked 不可选并置灰 */
  targetingState?: 'none' | 'selectable' | 'locked' | 'guided';
  onTargetSelect?: () => void;
  onAvatarClick?: () => void;
  onSelectEmote?: (emoteId: number) => void;
  onCloseEmotePicker?: () => void;
}

const TOOLTIP_POS_CLASS: Record<NonNullable<SeatCardProps['tooltipPlacement']>, string> = {
  top: 'bottom-full left-0 mb-2.5',
  bottom: 'top-full left-0 mt-2.5',
  right: 'left-full top-1/2 ml-3 -translate-y-1/2',
  left: 'right-full top-1/2 mr-3 -translate-y-1/2',
  'top-right': 'left-full top-0 ml-3',
};

const EMOTE_BUBBLE_POS_CLASS: Record<NonNullable<SeatCardProps['tooltipPlacement']>, string> = {
  top: '-top-44 left-24',
  bottom: 'top-full left-16 mt-2',
  'top-right': 'left-full -top-4 ml-2',
  right: '-top-28 left-28',
  left: '-top-28 right-28',
};

function describeStatus(st: GameStateProto.ActiveStatus): string {
  switch (st.type) {
    case CommonProto.StatusType.STATUS_JINGU:
      return '禁锢：跳过下一次正常摸牌与切牌阶段（仍可使用技能与雀卡）';
    case CommonProto.StatusType.STATUS_KANGFEN:
      return '亢奋：暗置增益，鸣牌与和牌相关伤害 +30%';
    case CommonProto.StatusType.STATUS_HUDUN:
      return '护盾：暗置增益，点炮所受和牌伤害 -50%';
    case CommonProto.StatusType.STATUS_JINSHEN:
      return '金身：暗置免伤，豁免即将到来的伤害并使其归 0';
    case CommonProto.StatusType.STATUS_YUSHENG:
      return '愈生：暗置续航，满足弃牌、副露或吸血条件时回复生命值';
    case CommonProto.StatusType.STATUS_YISHANG:
      return '移伤：将经防御与金身判定后剩余伤害的 30% 转嫁给绑定目标';
    case CommonProto.StatusType.STATUS_CHENGSHANG:
      return '承伤：分担绑定目标转嫁的 30% 剩余伤害';
    case CommonProto.StatusType.STATUS_SAFEBOX:
      return '私人保镖：暗置保护至多 3 张非安全手牌免遭换牌与验牌';
    case CommonProto.StatusType.STATUS_BUDUI:
      return '不对不对：暗置控牌，下次摸牌若非指定花色自动与牌山交换';
    case CommonProto.StatusType.STATUS_DUIDE:
      return '对的对的：暗置节奏，下回合前场上每切 1 张指定花色兑现 1 次效果摸切';
    case CommonProto.StatusType.STATUS_RIICHI:
    case CommonProto.StatusType.STATUS_HAND_LOCK:
      return '立直锁定：手牌锁定，仅可摸切或和牌';
    case CommonProto.StatusType.STATUS_QUE_SUIT:
      return '定缺：持有指定缺门花色期间不可和牌';
    default:
      return statusTypeName(st.type);
  }
}

/**
 * 融合原 KPL 客户端 Persona 潮酷漫画边框与《雀魂》清晰信息架构的角色名牌：
 * - 放大头像（64~72px）并套用原版手绘描边头像框（avatar-frame.webp），充实牌桌四周留白
 * - 淘汰时按原 PlayerNameCard.cs 口径在头像上斜盖 -12° OUT 印章（out.webp）
 * - 接入原版漫画笔触血条（hp-blood.webp）、烈焰 AP 珠（ap-flame.webp）、漫画表情气泡（biaoqingbaoqipao.webp）与放大版状态图标
 * - 悬浮任意头像弹出英雄技能详情；点击自家头像弹出 3×3 表情栏，发送后自家头像框同步弹出回显气泡
 */
export function SeatCard({
  seat,
  nickname,
  heroId,
  heroConfig,
  hpX10,
  hpMaxX10,
  ap,
  apMax,
  eliminated,
  connected = true,
  isCurrentTurn,
  isDealer,
  isSelf = false,
  handCount,
  holdCardCount,
  statuses,
  specialMarks,
  winRecords,
  emoteId,
  hpPulse = null,
  compact = false,
  tooltipPlacement = isSelf ? 'top' : 'bottom',
  emotePickerOpen = false,
  targetingState = 'none',
  onTargetSelect,
  onAvatarClick,
  onSelectEmote,
  onCloseEmotePicker,
}: SeatCardProps) {
  const art = getHeroArt(heroId);
  const safeMax = Math.max(1, hpMaxX10);
  const hpPct = Math.max(0, Math.min(100, (hpX10 / safeMax) * 100));

  const [avatarHovered, setAvatarHovered] = useState(false);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const openAvatarHover = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setAvatarHovered(true);
  };

  const scheduleCloseAvatarHover = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      hoverCloseTimerRef.current = null;
      setAvatarHovered(false);
    }, 160);
  };

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
        hoverCloseTimerRef.current = null;
      }
    };
  }, []);

  // 延迟跟随血条（掉血瞬间先留白金拖尾 350ms，再平滑缩退，强化受击辨识度）
  const [trailPct, setTrailPct] = useState(hpPct);
  const prevHpPctRef = useRef(hpPct);
  useEffect(() => {
    const prev = prevHpPctRef.current;
    prevHpPctRef.current = hpPct;
    if (hpPct < prev) {
      const id = window.setTimeout(() => setTrailPct(hpPct), 360);
      return () => window.clearTimeout(id);
    }
    setTrailPct(hpPct);
  }, [hpPct]);

  useEffect(() => {
    if (!emotePickerOpen || !onCloseEmotePicker) return;
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        onCloseEmotePicker();
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [emotePickerOpen, onCloseEmotePicker]);

  const isTargetSelectable = targetingState === 'selectable' || targetingState === 'guided';
  const isTargetGuided = targetingState === 'guided';
  const isTargetLocked = targetingState === 'locked';
  const showSkillTooltip =
    targetingState === 'none' && avatarHovered && !emotePickerOpen && Boolean(heroConfig);
  const avatarBoxSize = isSelf
    ? 'h-[116px] w-[116px] -mt-6 -mb-2 -ml-2'
    : 'h-[132px] w-[132px] -my-3 -ml-2';

  const isDamagePulse = hpPulse !== null && hpPulse.deltaX10 < 0;
  const isHealPulse = hpPulse !== null && hpPulse.deltaX10 > 0;
  const pulseShakeX = isDamagePulse
    ? hpPulse.isKo || Math.abs(hpPulse.deltaX10) >= 100
      ? [0, -10, 10, -8, 6, -3, 0]
      : [0, -6, 6, -4, 2, 0]
    : 0;

  const nameplateVisualState: NameplateVisualState = isTargetSelectable
    ? 'targeting'
    : isDamagePulse
      ? 'damage'
      : isHealPulse
        ? 'heal'
        : eliminated
          ? 'eliminated'
          : isCurrentTurn
            ? 'activeTurn'
            : 'idle';
  const plateStyle = NAMEPLATE_STATE_STYLES[nameplateVisualState];

  return (
    <motion.div
      ref={pickerRef}
      key={hpPulse ? `pulse-${hpPulse.id}` : 'seat-idle'}
      animate={isDamagePulse ? { x: pulseShakeX } : { x: 0 }}
      transition={{ duration: isDamagePulse ? 0.38 : 0.15, ease: 'easeOut' }}
      role={isTargetSelectable ? 'button' : undefined}
      tabIndex={isTargetSelectable ? 0 : undefined}
      onClick={isTargetSelectable ? () => onTargetSelect?.() : undefined}
      onKeyDown={
        isTargetSelectable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onTargetSelect?.();
              }
            }
          : undefined
      }
      className={`relative ${isSelf ? 'px-3 py-2.5' : 'px-3.5 py-2.5'} transition-all duration-200 ${
        isTargetSelectable
          ? 'cursor-pointer hover:scale-[1.04]'
          : isTargetLocked
            ? 'pointer-events-none opacity-35 grayscale'
            : eliminated
              ? 'opacity-80'
              : ''
      } ${compact ? 'w-[336px]' : 'w-[300px]'}`}
    >
      {/* Tier 1 方案 A：Persona 锋锐斜切漆器黄铜背景层（独立裁剪，绝不裁切头像与浮窗） */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{ filter: plateStyle.shadow }}
      >
        <div
          className="h-full w-full backdrop-blur-md"
          style={{
            clipPath: NAMEPLATE_CLIP_PATH,
            background: plateStyle.fill,
          }}
        />
        <span
          className="absolute inset-y-0 left-0 w-[5px]"
          style={{ background: plateStyle.accentBar }}
        />
        <svg
          viewBox={`0 0 ${NAMEPLATE_VIEWBOX_W} ${NAMEPLATE_VIEWBOX_H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          <polygon
            points={NAMEPLATE_BORDER_POINTS}
            fill="none"
            stroke={plateStyle.stroke}
            strokeWidth="2.6"
            vectorEffect="non-scaling-stroke"
          />
          <polygon
            points={NAMEPLATE_INNER_TRIM_POINTS}
            fill="none"
            stroke={plateStyle.innerStroke}
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      {/* 技能目标直选高亮准星提示胶囊 */}
      {isTargetSelectable && (
        <div className="pointer-events-none absolute -top-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1 text-xs font-black text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.9)] animate-pulse">
          <Crosshair className="h-3.5 w-3.5" />
          {isTargetGuided ? '引导目标' : '点击选定目标'}
        </div>
      )}
      {isTargetGuided && (
        <img
          src={BATTLE_UI.tutorialHand}
          alt="点击目标对手"
          draggable={false}
          className="pointer-events-none absolute -right-4 -top-7 z-50 h-9 w-9 animate-bounce object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)]"
        />
      )}
      {/* 受击/回血瞬时闪光遮罩 */}
      <AnimatePresence>
        {hpPulse && (
          <motion.div
            key={`flash-${hpPulse.id}`}
            initial={{ opacity: isDamagePulse ? 0.65 : 0.45 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
            className={`pointer-events-none absolute inset-0 z-30 rounded-2xl ${
              isDamagePulse ? 'bg-rose-500/55' : 'bg-emerald-400/40'
            }`}
          />
        )}
      </AnimatePresence>

      {/* 血条旁实时跳字徽章（受击 / 回血） */}
      <AnimatePresence>
        {hpPulse && (
          <motion.div
            key={`badge-${hpPulse.id}`}
            initial={{ opacity: 0, y: 8, scale: 0.65 }}
            animate={{ opacity: [0, 1, 1, 0], y: [8, -14, -22, -30], scale: [0.65, 1.15, 1, 0.9] }}
            transition={{ duration: 1.35, times: [0, 0.16, 0.72, 1], ease: 'easeOut' }}
            className={`pointer-events-none absolute -top-3 right-3 z-40 rounded-full border px-2 py-0.5 font-mono text-xs font-black shadow-lg ${
              isDamagePulse
                ? 'border-amber-200 bg-rose-600 text-white shadow-[0_0_14px_rgba(244,63,94,0.85)]'
                : 'border-emerald-200 bg-emerald-600 text-white shadow-[0_0_14px_rgba(16,185,129,0.85)]'
            }`}
          >
            {isDamagePulse ? `-${formatX10(Math.abs(hpPulse.deltaX10))}` : `+${formatX10(hpPulse.deltaX10)}`}
          </motion.div>
        )}
      </AnimatePresence>
      {/* 漫画气泡表情回显（放大 176×176px，确保移动端清晰醒目） */}
      <AnimatePresence>
        {emoteId != null && (
          <motion.div
            key={`${seat}-${emoteId}`}
            initial={{ scale: 0.4, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.7, opacity: 0, y: -10 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className={`pointer-events-none absolute z-50 flex h-[176px] w-[176px] items-center justify-center ${EMOTE_BUBBLE_POS_CLASS[tooltipPlacement]}`}
          >
            <img
              src={BATTLE_UI.emoteBubble}
              alt=""
              draggable={false}
              className="absolute inset-0 h-full w-full object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.8)]"
            />
            <img
              src={getEmoteArt(heroId, emoteId)}
              alt="表情"
              draggable={false}
              className="relative z-10 -mt-2.5 h-[124px] w-[124px] object-contain drop-shadow"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* 鼠标悬浮头像：英雄技能详情浮窗 */}
      {showSkillTooltip && heroConfig && (
        <div
          onMouseEnter={openAvatarHover}
          onMouseLeave={scheduleCloseAvatarHover}
          className={`pointer-events-auto absolute z-[70] w-[380px] rounded-2xl p-4 text-left ${BATTLE_TIER3_PANEL} ${TOOLTIP_POS_CLASS[tooltipPlacement]}`}
        >
          <div className="mb-2.5 flex items-center gap-3 border-b border-[#c99b56]/25 pb-2.5">
            <img
              src={art.avatar}
              alt={heroConfig.name}
              className="h-14 w-14 shrink-0 rounded-full border border-amber-300/70 object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-base font-black text-white">{heroConfig.name}</span>
                <span className="truncate rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">
                  {art.academyTag}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-xs text-amber-300/90">
                <GlossaryTerm term="生命值">生命值</GlossaryTerm> {formatX10(heroConfig.hpMaxX10)} ·{' '}
                <GlossaryTerm term="雀灵">雀灵</GlossaryTerm> {heroConfig.apInit}/{heroConfig.apMax}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {heroConfig.skills.map((sk) => {
              const iconUrl = getHeroSkillIcon(sk.skillId, true);
              return (
                <div
                  key={sk.skillId}
                  className="rounded-xl border border-slate-700/80 bg-slate-900/95 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt={sk.name}
                        className="h-9 w-9 shrink-0 rounded-lg border border-[#d4a55a]/45 bg-[#120d10] object-contain p-0.5 shadow"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
                        <Sparkles className="h-4 w-4" />
                      </span>
                    )}
                    <span className="text-sm font-extrabold text-white">{sk.name}</span>
                    <span
                      className={`ml-auto shrink-0 rounded px-2 py-0.5 text-xs font-bold ${
                        sk.passive
                          ? 'bg-slate-800 text-slate-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {sk.passive ? '被动' : sk.apCost > 0 ? `主动 · ${sk.apCost}AP` : '主动'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-100">
                    <GlossaryText text={sk.desc} excludeTerms={[sk.name]} />
                  </p>
                </div>
              );
            })}
          </div>

          {isSelf && (
            <div className="mt-2.5 flex items-center justify-end gap-1.5 text-xs text-amber-300/85">
              <Smile className="h-3.5 w-3.5" />
              点击头像可发送角色表情
            </div>
          )}
        </div>
      )}

      {/* 点击自家头像弹出的放大版 3×3 快捷表情面板 */}
      {isSelf && emotePickerOpen && onSelectEmote && (
        <div className={`absolute bottom-[calc(100%+28px)] left-0 z-[70] w-[410px] rounded-2xl p-4 ${BATTLE_TIER3_PANEL}`}>
          <div className="mb-3 flex items-center justify-between px-0.5 text-base font-black text-amber-200">
            <span className="flex items-center gap-2">
              <Smile className="h-5 w-5 text-amber-300" />
              角色表情
            </span>
            <button
              type="button"
              onClick={onCloseEmotePicker}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              关闭
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((eid) => (
              <button
                key={eid}
                type="button"
                onClick={() => onSelectEmote(eid)}
                className="flex h-[104px] w-[104px] items-center justify-center rounded-2xl border border-slate-700/90 bg-slate-900/90 p-2 transition hover:scale-105 hover:border-amber-400 hover:bg-slate-800"
              >
                <img
                  src={getEmoteArt(heroId, eid)}
                  alt={`表情${eid}`}
                  className="h-[88px] w-[88px] object-contain"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="relative z-10 flex items-center gap-3">
        {/* 放大版 Persona 漫画描边角色头像（悬浮看技能；自家点击弹出表情面板） */}
        <div
          className={`relative shrink-0 ${avatarBoxSize}`}
          onMouseEnter={openAvatarHover}
          onMouseLeave={scheduleCloseAvatarHover}
        >
          {isSelf && onAvatarClick ? (
            <button
              type="button"
              onClick={onAvatarClick}
              aria-label="点击头像发送表情"
              className={`group relative block h-full w-full p-0 transition focus:outline-none ${
                emotePickerOpen ? 'scale-105' : 'hover:scale-105 cursor-pointer'
              }`}
            >
              <img
                src={eliminated ? art.avatarDead : art.avatar}
                alt={nickname}
                className={`absolute left-[10%] top-[6.5%] h-[74%] w-[80%] rounded-[3px] object-cover object-top transition group-hover:brightness-110 ${
                  eliminated ? 'grayscale' : ''
                }`}
              />
              <img
                src={BATTLE_UI.avatarFrame}
                alt=""
                draggable={false}
                className="pointer-events-none relative z-10 h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)]"
              />
              <span className="pointer-events-none absolute bottom-[5%] left-[12%] right-[14%] z-20 -rotate-[2deg] truncate text-center text-xs font-black italic tracking-wider text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {heroConfig?.name ?? ''}
              </span>
              {/* 轻提示表情角标 */}
              <span className="pointer-events-none absolute -right-1 -top-1 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow ring-2 ring-slate-950">
                <Smile className="h-4 w-4" />
              </span>
            </button>
          ) : (
            <div className="relative h-full w-full">
              <img
                src={eliminated ? art.avatarDead : art.avatar}
                alt={nickname}
                className={`absolute left-[10%] top-[6.5%] h-[74%] w-[80%] rounded-[3px] object-cover object-top ${
                  eliminated ? 'grayscale opacity-80' : ''
                }`}
              />
              <img
                src={BATTLE_UI.avatarFrame}
                alt=""
                draggable={false}
                className="pointer-events-none relative z-10 h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)]"
              />
              <span className="pointer-events-none absolute bottom-[5%] left-[12%] right-[14%] z-20 -rotate-[2deg] truncate text-center text-xs font-black italic tracking-wider text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {heroConfig?.name ?? ''}
              </span>
            </div>
          )}

          {/* 技能直选目标准星覆盖角标 */}
          {isTargetSelectable && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-amber-400/15 ring-2 ring-amber-300/90">
              <Crosshair className="h-9 w-9 text-amber-200 drop-shadow-[0_0_10px_rgba(251,191,36,0.95)]" />
            </div>
          )}

          {/* 淘汰 OUT 印章（还原原 PlayerNameCard.cs -12° 斜盖印章） */}
          {eliminated && (
            <img
              src={BATTLE_UI.outStamp}
              alt="OUT"
              draggable={false}
              className="pointer-events-none absolute -inset-1 z-30 h-[112%] w-[112%] -rotate-12 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
            />
          )}

          {isDealer && (
            <span className="pointer-events-none absolute -left-1 -top-1 z-20 rounded bg-gradient-to-r from-rose-600 to-red-500 px-2 py-0.5 text-xs font-black text-white shadow ring-1 ring-white/70">
              庄
            </span>
          )}
        </div>

        {/* 名字 + 原版笔触血条 + 烈焰 AP 珠 / 对手概况 */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-lg font-black tracking-wide text-white">
              {nickname}
              {isSelf && <span className="ml-1 text-sm font-bold text-emerald-400">(你)</span>}
            </span>
            {winRecords && winRecords.tsumoCount + winRecords.ronTiles.length > 0 && (
              <span className="shrink-0 rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 font-mono text-xs font-black text-amber-300">
                和 {winRecords.tsumoCount + winRecords.ronTiles.length}
              </span>
            )}
          </div>

          {/* 金属凹槽 HP 条（方案 A 暖黄铜细边 + 白金掉血拖尾） */}
          <div className="relative h-7 w-full overflow-hidden rounded-[4px] border border-[#c99b56]/45 bg-[#0e0a08] shadow-inner">
            {trailPct > hpPct + 0.1 && (
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-200 via-yellow-100 to-white/95 transition-all duration-500 ease-out"
                style={{ width: `${trailPct}%` }}
              />
            )}
            <div
              className={`relative z-10 h-full transition-all duration-200 ${
                hpPct > 55
                  ? 'bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                  : hpPct > 25
                    ? 'bg-gradient-to-b from-amber-300 via-amber-500 to-orange-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                    : 'bg-gradient-to-b from-rose-400 via-rose-600 to-red-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
              }`}
              style={{ width: `${hpPct}%` }}
            />
            <span className="absolute inset-0 z-20 flex items-center justify-between px-2.5 font-mono text-[15px] font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
              <span className="text-xs tracking-wider text-amber-200/90">HP</span>
              <span>
                {formatX10(hpX10)} / {formatX10(hpMaxX10)}
              </span>
            </span>
          </div>

          {/* 烈焰 AP 珠（原版 AP.png） / 对手手牌与备卡 */}
          <div className="flex items-center justify-between text-sm">
            {ap !== undefined && apMax !== undefined ? (
              <div className="flex items-center gap-1">
                <span className="font-mono text-sm font-black text-amber-300">AP</span>
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: apMax }).map((_, i) => (
                    <img
                      key={i}
                      src={BATTLE_UI.apFlame}
                      alt="AP"
                      draggable={false}
                      className={`h-5 w-5 object-contain transition duration-200 ${
                        i < ap
                          ? 'scale-105 drop-shadow-[0_0_6px_rgba(251,146,60,0.95)]'
                          : 'scale-90 opacity-25 grayscale'
                      }`}
                    />
                  ))}
                </div>
                <span className="ml-0.5 font-mono text-sm font-black text-amber-200">
                  {ap}/{apMax}
                </span>
              </div>
            ) : (
              <span className="font-mono text-[15px] font-bold text-slate-300">
                手牌 <b className="text-white">{handCount ?? 0}</b> · 备卡{' '}
                <b className="text-amber-300">{holdCardCount ?? 0}</b>
                {!connected && <span className="ml-1.5 font-bold text-rose-400">离线</span>}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 放大版状态 UI 栏：自家状态栏浮于名牌上方（抬高避免遮挡外扩头像），绝不撑高底栏导致手牌下移 */}
      {(statuses.length > 0 || specialMarks.length > 0) && (
        <div
          className={
            isSelf
              ? 'pointer-events-auto absolute bottom-[calc(100%+28px)] left-0 z-30 flex w-[420px] flex-wrap items-center gap-1.5'
              : 'relative z-10 mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#c99b56]/25 pt-2'
          }
        >
          {statuses.map((st, idx) => {
            const isJingu = st.type === CommonProto.StatusType.STATUS_JINGU;
            return (
            <span
              key={`${st.type}-${idx}`}
              title={`${describeStatus(st)}${st.remainTurns > 0 ? `（余 ${st.remainTurns} 回合）` : ''}`}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold shadow-sm ${
                isJingu
                  ? 'animate-pulse border-2 border-rose-400 bg-rose-950/95 text-rose-50 ring-2 ring-rose-400/55 shadow-[0_0_16px_rgba(244,63,94,0.65)]'
                  : st.isNegative
                    ? isSelf
                      ? 'border border-rose-400/60 bg-slate-950/90 text-rose-100 backdrop-blur-md'
                      : 'border border-rose-400/60 bg-rose-500/20 text-rose-100'
                    : isSelf
                      ? 'border border-emerald-400/50 bg-slate-950/90 text-emerald-100 backdrop-blur-md'
                      : 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
              }`}
            >
              <img
                src={getStatusIcon(st.type, st.targetSuit)}
                alt={statusTypeName(st.type)}
                className="h-6 w-6 object-contain drop-shadow"
              />
              <span>{statusTypeName(st.type)}</span>
              {st.remainTurns > 0 && (
                <span className="rounded bg-black/40 px-1 font-mono text-[11px] text-amber-200">
                  {st.remainTurns}T
                </span>
              )}
            </span>
            );
          })}

          {specialMarks.map((mk, idx) => (
            <span
              key={`${mk.markType}-${mk.kindIndex}-${idx}`}
              title={mk.effectDesc}
              className={`inline-flex items-center gap-1.5 rounded-lg border border-amber-400/65 px-2.5 py-1 text-xs font-black text-amber-200 shadow-sm ${
                isSelf ? 'bg-slate-950/90 backdrop-blur-md' : 'bg-amber-500/20'
              }`}
            >
              <img
                src={getTileArtByKind(mk.kindIndex)}
                alt={tileNameFromKind(mk.kindIndex)}
                className="h-6 w-5 object-contain"
              />
              <span>
                {mk.markType === CommonProto.SpecialMarkType.MARK_GOLD
                  ? '金'
                  : mk.markType === CommonProto.SpecialMarkType.MARK_JI
                    ? '鸡'
                    : '宝'}
              </span>
            </span>
          ))}
        </div>
      )}
    </motion.div>
  );
}

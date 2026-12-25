import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw, RotateCcw, Sparkles, Undo2 } from 'lucide-react';
import { CommonProto, type ServerCardRow } from '@mahjong-web/shared';
import { BACKGROUNDS, BATTLE_UI, getHitCutInArt } from '../assets/assetMap.js';
import { BattleActionButton } from '../battle/BattleActionDock.js';
import {
  BATTLE_FOOTER_RAIL,
  BATTLE_RESERVE_EMPTY_SLOT,
  BATTLE_TIER2_PILL_ACTIVE,
  BATTLE_TIER3_PANEL,
} from '../battle/battleTheme.js';
import { SeatCard } from '../battle/SeatCard.js';
import { SkillCardView } from '../battle/SkillCardView.js';
import { TileSprite } from '../battle/TileSprite.js';
import type { OnboardingVisualSceneId } from '../data/onboardingStory.js';
import { useGameStore } from '../store/gameStore.js';
import { makeDemoTile } from './onboardingDemoTile.js';
import { OnboardingVisualBoards, type BoardSceneId } from './OnboardingVisualBoards.js';

export type TabletopDemoSceneId =
  | 'turn_order'
  | 'draw_tile'
  | 'discard_tile'
  | 'draw_discard_cycle'
  | 'meld_pon'
  | 'meld_chi'
  | 'meld_kan'
  | 'open_melds'
  | 'ap_system'
  | 'card_shop'
  | 'card_reserve';

const S = CommonProto.Suit;
const W = CommonProto.Wind;

function useStepLoop(totalSteps: number, intervalMs: number): [number, () => void] {
  const [step, setStep] = useState(0);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    setStep(0);
    const id = window.setInterval(() => {
      setStep((s) => (s + 1) % totalSteps);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [totalSteps, intervalMs, nonce]);

  return [step, () => setNonce((n) => n + 1)];
}

function useCardMap(): Map<number, ServerCardRow> {
  const serverCards = useGameStore((s) => s.serverCards);
  return useMemo(() => {
    const map = new Map<number, ServerCardRow>();
    for (const row of serverCards) map.set(row.id, row);
    return map;
  }, [serverCards]);
}

function DemoFrame({
  title,
  step,
  totalSteps,
  onReplay,
  caption,
  children,
}: {
  title: string;
  step: number;
  totalSteps: number;
  onReplay: () => void;
  caption?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex h-[385px] w-full max-w-[840px] flex-col overflow-hidden border-[3px] border-white bg-[#1a0f0a] shadow-[10px_10px_0_rgba(225,29,72,0.9)]">
      {/* 内层实木边框 + 现版 Web 翡翠竹纹桌面 */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden border-[5px] border-[#3d2011] bg-[#0b1f1b] ring-1 ring-inset ring-[#c99b56]/55">
        <img
          src={BACKGROUNDS.tabletopConceptA}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-95"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/55"
        />

        {/* 顶部演示标牌 + 步骤点 + 重播 */}
        <div className="relative z-30 flex shrink-0 items-center justify-between px-3 pt-2">
          <div className="flex items-center gap-2">
            <span className="-skew-x-12 border-2 border-white bg-[#dc2626] px-2.5 py-0.5 shadow-[3px_3px_0_rgba(0,0,0,0.85)]">
              <span className="inline-block skew-x-12 text-xs font-black tracking-wider text-amber-200">
                牌桌实景 · {title}
              </span>
            </span>
            <div className="flex items-center gap-1.5 rounded-full border border-[#c99b56]/40 bg-[#140e0a]/75 px-2.5 py-1 backdrop-blur-sm">
              {Array.from({ length: totalSteps }).map((_, i) => (
                <span
                  key={i}
                  className={`h-2 rounded-full transition-all ${
                    i === step ? 'w-5 bg-amber-300' : 'w-2 bg-white/35'
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onReplay}
            className="inline-flex items-center gap-1 rounded-full border border-[#c99b56]/60 bg-[#140e0a]/80 px-2.5 py-1 text-xs font-bold text-[#f6e7cb] backdrop-blur-sm transition hover:border-amber-300 hover:text-amber-200"
          >
            <RotateCcw className="h-3 w-3" />
            重播
          </button>
        </div>

        {/* 主演示舞台 */}
        <div className="relative z-10 min-h-0 flex-1">{children}</div>

        {/* 底部一步一解字幕条 */}
        {caption && (
          <div className="relative z-30 flex shrink-0 justify-center bg-gradient-to-t from-black/65 to-transparent pb-2 pt-1">
            <div className="rounded-full border border-[#d4a55a]/70 bg-[#140e0a]/90 px-4 py-0.5 text-xs font-black text-amber-100 shadow-lg backdrop-blur-sm">
              {caption}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** 复用正式对局真实 SeatCard（Persona 斜切漆器黄铜名牌 + 原版头像框 + 血条 + 烈焰 AP） */
function DemoSeatCard({
  seat,
  name,
  roleTag,
  heroId,
  seatWind,
  active = false,
  isDealer = false,
  isSelf = false,
  hp = 75,
  ap,
  apMax,
  handCount = 13,
  holdCardCount = 1,
  scale = 0.6,
  className = '',
}: {
  seat: number;
  name: string;
  roleTag?: string;
  heroId: number;
  seatWind: CommonProto.Wind;
  active?: boolean;
  isDealer?: boolean;
  isSelf?: boolean;
  hp?: number;
  ap?: number;
  apMax?: number;
  handCount?: number;
  holdCardCount?: number;
  scale?: number;
  className?: string;
}) {
  const naturalW = isSelf ? 336 : 300;
  const naturalH = 104;
  const boxW = Math.round(naturalW * scale);
  const boxH = Math.round(naturalH * scale);
  const hasExplicitPosition = /\b(absolute|fixed|sticky)\b/.test(className);

  return (
    <div
      className={`pointer-events-none ${hasExplicitPosition ? '' : 'relative'} shrink-0 ${className}`}
      style={{ width: `${boxW}px`, height: `${boxH}px` }}
    >
      <div
        className="absolute left-1/2 top-1/2 origin-center"
        style={{
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        <SeatCard
          seat={seat}
          nickname={name}
          heroId={heroId}
          hpX10={hp * 10}
          hpMaxX10={750}
          ap={ap}
          apMax={apMax}
          seatWind={seatWind}
          eliminated={false}
          connected
          isCurrentTurn={active}
          isDealer={isDealer}
          isSelf={isSelf}
          handCount={handCount}
          holdCardCount={holdCardCount}
          statuses={[]}
          specialMarks={[]}
          compact={isSelf}
        />
      </div>
      {roleTag && (
        <span
          className={`absolute -right-1 -top-2 z-30 rounded-full border px-2 py-0.5 text-[10px] font-black leading-none shadow-md ${
            active
              ? 'border-amber-200 bg-amber-400 text-[#120c08]'
              : 'border-[#c99b56]/80 bg-[#1a110b]/95 text-[#f6e7cb]'
          }`}
        >
          {roleTag}
        </span>
      )}
    </div>
  );
}

/** 复用正式对局古铜黑曜石电子风盘（BATTLE_UI.compassBezel） */
function DemoCenterCompass({
  activeStep,
  roundText = '东 1 局',
  remainText = '余 79',
  subtitle,
  size = 'md',
}: {
  /** 0=底部(东) 1=右侧(南) 2=顶部(西) 3=左侧(北) */
  activeStep: number | null;
  roundText?: string;
  remainText?: string;
  subtitle?: string;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 'h-[82px] w-[102px]' : 'h-[98px] w-[124px]';
  const dirActive = (idx: number) =>
    activeStep === idx
      ? 'border-amber-300 text-amber-200 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]'
      : 'border-[#c99b56]/25 text-[#9a8462]';

  return (
    <div className={`pointer-events-none relative flex shrink-0 flex-col items-center justify-center ${dim}`}>
      <img
        src={BATTLE_UI.compassBezel}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)]"
      />
      <div className="relative z-10 flex h-[70%] w-[70%] flex-col items-center justify-center">
        {/* 顶：对家 */}
        <div className={`absolute -top-0.5 left-1 right-1 flex items-center justify-center gap-1 border-b pb-0.5 text-[10px] font-black leading-none transition ${dirActive(2)}`}>
          <span>西</span>
          <span className="font-mono text-[9px] opacity-90">75</span>
        </div>
        {/* 底：自家 */}
        <div className={`absolute -bottom-0.5 left-1 right-1 flex items-center justify-center gap-1 border-t pt-0.5 text-[10px] font-black leading-none transition ${dirActive(0)}`}>
          <span>东</span>
          <span className="font-mono text-[9px] opacity-90">75</span>
        </div>
        {/* 左：上家 */}
        <div className={`absolute -left-0.5 bottom-4 top-4 flex items-center justify-center border-r pr-0.5 text-[10px] font-black leading-none transition ${dirActive(3)}`}>
          <span>北</span>
        </div>
        {/* 右：下家 */}
        <div className={`absolute -right-0.5 bottom-4 top-4 flex items-center justify-center border-l pl-0.5 text-[10px] font-black leading-none transition ${dirActive(1)}`}>
          <span>南</span>
        </div>

        <div className="flex flex-col items-center justify-center text-center leading-tight">
          <div className="text-[11px] font-black tracking-wider text-[#f6d388]">
            {roundText}
          </div>
          <div className="mt-0.5 font-mono text-[10px] font-bold text-emerald-300">
            {subtitle ?? remainText}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 实景翡翠牌墙装饰条 */
function DemoWallStack({ count = 5, label }: { count?: number; label?: string }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-[#c99b56]/40 bg-[#0d1c17]/75 px-2.5 py-1.5 shadow-lg">
      <div className="flex items-center -space-x-0.5">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="flex flex-col">
            <div className="h-[18px] w-[14px] rounded-[2px] border border-[#34d399]/35 bg-gradient-to-b from-[#237a5e] to-[#0f4534] shadow-inner" />
            <div className="-mt-[15px] h-[18px] w-[14px] rounded-[2px] border border-[#c99b56]/30 bg-gradient-to-b from-[#1e6a51] to-[#0d382a]" />
          </div>
        ))}
      </div>
      {label && <span className="text-[11px] font-black text-amber-200">{label}</span>}
    </div>
  );
}

/** Page 14: 座位方位与逆时针行动顺序（居中 SVG 逆时针弧形箭头 + 真实 SeatCard + 真实电子风盘） */
function TurnOrderDemo() {
  const [step, replay] = useStepLoop(4, 1300);
  const labels = [
    '1. 轮到你（咯哒 · 东）摸牌出牌',
    '2. 逆时针下一位：右手边「下家 · 南」',
    '3. 接着轮到：正对面「对家 · 西」',
    '4. 最后轮到：左手边「上家 · 北」',
  ];

  // 4 段严格居中的逆时针弧形箭头（SVG y 轴向下，sweep=0 为逆时针）
  const arcs = [
    { d: 'M 258 178 A 122 60 0 0 0 326 146', label: '0' }, // 底 -> 右
    { d: 'M 326 94 A 122 60 0 0 0 258 62', label: '1' },   // 右 -> 顶
    { d: 'M 162 62 A 122 60 0 0 0 94 94', label: '2' },    // 顶 -> 左
    { d: 'M 94 146 A 122 60 0 0 0 162 178', label: '3' },  // 左 -> 底
  ];

  return (
    <DemoFrame title="座位与顺序" step={step} totalSteps={4} onReplay={replay} caption={labels[step]}>
      <div className="relative h-full w-full">
        {/* 静态居中容器，彻底避免 Framer rotate 覆盖 Tailwind translate */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <svg
            viewBox="0 0 420 240"
            className="h-[240px] w-[420px] overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <marker
                id="ccwArrowDim"
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="4"
                orient="auto"
              >
                <path d="M 0 1 L 7 4 L 0 7 Z" fill="#fde68a" fillOpacity="0.45" />
              </marker>
              <marker
                id="ccwArrowActive"
                markerWidth="10"
                markerHeight="10"
                refX="7"
                refY="5"
                orient="auto"
              >
                <path d="M 0 1 L 9 5 L 0 9 Z" fill="#fbbf24" />
              </marker>
            </defs>
            {arcs.map((arc, idx) => {
              const isActive = step === idx;
              return (
                <path
                  key={arc.label}
                  d={arc.d}
                  fill="none"
                  stroke={isActive ? '#fbbf24' : '#fde68a'}
                  strokeOpacity={isActive ? 1 : 0.35}
                  strokeWidth={isActive ? 4 : 2.5}
                  strokeDasharray={isActive ? 'none' : '6 5'}
                  strokeLinecap="round"
                  markerEnd={isActive ? 'url(#ccwArrowActive)' : 'url(#ccwArrowDim)'}
                  style={
                    isActive
                      ? { filter: 'drop-shadow(0 0 8px rgba(251,191,36,0.9))' }
                      : undefined
                  }
                />
              );
            })}
          </svg>
        </div>

        {/* 正中央真实古铜电子风盘 */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <DemoCenterCompass activeStep={step} subtitle="逆时针" />
        </div>

        {/* 四方真实 SeatCard 名牌 */}
        <DemoSeatCard
          seat={2}
          name="爱麻鹅"
          roleTag="对家"
          heroId={5}
          seatWind={W.WIND_WEST}
          active={step === 2}
          scale={0.58}
          className="absolute left-1/2 top-2 -translate-x-1/2"
        />
        <DemoSeatCard
          seat={3}
          name="爱麻鹅"
          roleTag="上家"
          heroId={5}
          seatWind={W.WIND_NORTH}
          active={step === 3}
          scale={0.58}
          className="absolute left-4 top-1/2 -translate-y-1/2"
        />
        <DemoSeatCard
          seat={1}
          name="爱麻鹅"
          roleTag="下家"
          heroId={5}
          seatWind={W.WIND_SOUTH}
          active={step === 1}
          scale={0.58}
          className="absolute right-4 top-1/2 -translate-y-1/2"
        />
        <DemoSeatCard
          seat={0}
          name="咯哒"
          roleTag="你"
          heroId={3}
          seatWind={W.WIND_EAST}
          isDealer
          isSelf
          ap={1}
          apMax={5}
          active={step === 0}
          scale={0.58}
          className="absolute bottom-2 left-1/2 -translate-x-1/2"
        />
      </div>
    </DemoFrame>
  );
}

/** Page 15: 摸牌进入第 14 张分离槽（真实底栏 + 牌墙） */
function DrawTileDemo() {
  const [step, replay] = useStepLoop(3, 1300);
  const baseHand = [
    makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 3, 0),
    makeDemoTile(S.SUIT_WAN, 7, 0), makeDemoTile(S.SUIT_WAN, 8, 0), makeDemoTile(S.SUIT_TIAO, 2, 0),
    makeDemoTile(S.SUIT_TIAO, 3, 0), makeDemoTile(S.SUIT_TIAO, 4, 0), makeDemoTile(S.SUIT_TIAO, 7, 0),
    makeDemoTile(S.SUIT_TIAO, 7, 1), makeDemoTile(S.SUIT_TONG, 3, 0), makeDemoTile(S.SUIT_TONG, 3, 1),
    makeDemoTile(S.SUIT_HONOR, 3, 0),
  ];
  const drawnTile = makeDemoTile(S.SUIT_WAN, 4, 0);
  const captions = [
    '回合开始时，手牌共有 13 张',
    '从牌山自动摸入 1 张新牌【四万】',
    '新摸入的第 14 张会单独隔开，方便辨认！',
  ];

  return (
    <DemoFrame title="摸牌" step={step} totalSteps={3} onReplay={replay} caption={captions[step]}>
      <div className="relative flex h-full flex-col justify-between">
        {/* 中央桌面：风盘 + 牌山 */}
        <div className="relative flex flex-1 items-center justify-center">
          <DemoCenterCompass activeStep={0} size="sm" />
          <motion.div
            animate={step === 1 ? { scale: 1.06 } : { scale: 1 }}
            className={`absolute right-10 top-6 rounded-xl p-1 transition ${
              step === 1 ? 'ring-2 ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.5)]' : ''
            }`}
          >
            <DemoWallStack count={6} label="牌山" />
          </motion.div>
        </div>

        {/* 真实底部漆器手牌沿 */}
        <div className={`flex items-center justify-center gap-4 px-5 py-2.5 ${BATTLE_FOOTER_RAIL}`}>
          <DemoSeatCard
            seat={0}
            name="咯哒"
            heroId={3}
            seatWind={W.WIND_EAST}
            isDealer
            isSelf
            ap={2}
            apMax={5}
            active
            scale={0.54}
          />
          <div className="flex items-end">
            {baseHand.map((t, idx) => (
              <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="hand" compact />
            ))}
            <div className="ml-4 flex w-[38px] flex-col items-center">
              <AnimatePresence>
                {step >= 1 && (
                  <motion.div
                    key="drawn"
                    initial={{ x: 90, y: -120, opacity: 0, scale: 0.9 }}
                    animate={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                    className="relative"
                  >
                    <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow">
                      第 14 张
                    </span>
                    <TileSprite tile={drawnTile} size="sm" variant="hand" isLatest={step === 2} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </DemoFrame>
  );
}

/** Page 16: 选中并切牌入河（真实风盘 + 弃牌河 + 真实底栏） */
function DiscardTileDemo() {
  const [step, replay] = useStepLoop(3, 1350);
  const handWithoutWest = [
    makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 3, 0),
    makeDemoTile(S.SUIT_WAN, 4, 0), makeDemoTile(S.SUIT_WAN, 7, 0), makeDemoTile(S.SUIT_WAN, 8, 0),
    makeDemoTile(S.SUIT_TIAO, 2, 0), makeDemoTile(S.SUIT_TIAO, 3, 0), makeDemoTile(S.SUIT_TIAO, 4, 0),
    makeDemoTile(S.SUIT_TIAO, 7, 0), makeDemoTile(S.SUIT_TIAO, 7, 1), makeDemoTile(S.SUIT_TONG, 3, 0),
    makeDemoTile(S.SUIT_TONG, 3, 1),
  ];
  const west = makeDemoTile(S.SUIT_HONOR, 3, 0);
  const riverPrev1 = makeDemoTile(S.SUIT_HONOR, 4, 0);
  const riverPrev2 = makeDemoTile(S.SUIT_HONOR, 7, 0);
  const captions = [
    '当前有 14 张牌，需要挑选 1 张不需要的牌打出',
    '点击抬起孤张【西】，双击或点按钮确认切出',
    '【西】落入你的弃牌河，手牌回到 13 张等待听牌！',
  ];

  return (
    <DemoFrame title="切牌" step={step} totalSteps={3} onReplay={replay} caption={captions[step]}>
      <div className="relative flex h-full flex-col justify-between">
        {/* 中央桌面：风盘 + 正前方弃牌河 */}
        <div className="relative flex flex-1 flex-col items-center justify-center gap-2.5 pt-1">
          <DemoCenterCompass activeStep={0} size="sm" />
          <div className="flex flex-col items-center gap-1 rounded-xl border border-[#c99b56]/35 bg-black/30 px-4 py-1.5 backdrop-blur-sm">
            <span className="text-[10px] font-bold text-[#f6e7cb]/80">你的弃牌河</span>
            <div className="flex h-[46px] min-w-[120px] items-center justify-center gap-1">
              <TileSprite tile={riverPrev1} size="river" variant="flat" compact={false} />
              <TileSprite tile={riverPrev2} size="river" variant="flat" compact={false} />
              {step === 2 && (
                <motion.div
                  initial={{ y: 72, scale: 1.15, opacity: 0.4 }}
                  animate={{ y: 0, scale: 1, opacity: 1 }}
                  transition={{ duration: 0.32 }}
                >
                  <TileSprite tile={west} size="river" variant="flat" compact={false} isLatest />
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* 真实底栏手牌 */}
        <div className={`flex items-center justify-center gap-4 px-5 py-2.5 ${BATTLE_FOOTER_RAIL}`}>
          <DemoSeatCard
            seat={0}
            name="咯哒"
            heroId={3}
            seatWind={W.WIND_EAST}
            isDealer
            isSelf
            ap={2}
            apMax={5}
            active
            scale={0.54}
          />
          <div className="relative flex items-end">
            {handWithoutWest.map((t, idx) => (
              <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="hand" compact />
            ))}
            <div className="ml-3 w-[36px]">
              {step < 2 && (
                <div className="relative">
                  {step === 1 && (
                    <span className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow">
                      切出【西】
                    </span>
                  )}
                  <TileSprite tile={west} size="sm" variant="hand" selected={step === 1} />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DemoFrame>
  );
}

/** Page 17: 四家逆时针摸切循环（真实 SeatCard + 真实电子风盘 + 四方迷你弃牌格） */
function DrawDiscardCycleDemo() {
  const [step, replay] = useStepLoop(4, 1100);
  const items = [
    {
      seat: 0, name: '咯哒', wind: W.WIND_EAST, isSelf: true, isDealer: true, heroId: 3,
      tile: makeDemoTile(S.SUIT_HONOR, 3, 0),
      seatPos: 'bottom-2 left-1/2 -translate-x-1/2',
      riverPos: 'bottom-[68px] left-1/2 -translate-x-1/2',
    },
    {
      seat: 1, name: '爱麻鹅', wind: W.WIND_SOUTH, isSelf: false, isDealer: false, heroId: 5,
      tile: makeDemoTile(S.SUIT_TONG, 1, 0),
      seatPos: 'right-4 top-1/2 -translate-y-1/2',
      riverPos: 'right-[296px] top-1/2 -translate-y-1/2',
    },
    {
      seat: 2, name: '爱麻鹅', wind: W.WIND_WEST, isSelf: false, isDealer: false, heroId: 5,
      tile: makeDemoTile(S.SUIT_WAN, 9, 0),
      seatPos: 'left-1/2 top-2 -translate-x-1/2',
      riverPos: 'top-[68px] left-1/2 -translate-x-1/2',
    },
    {
      seat: 3, name: '爱麻鹅', wind: W.WIND_NORTH, isSelf: false, isDealer: false, heroId: 5,
      tile: makeDemoTile(S.SUIT_TIAO, 9, 0),
      seatPos: 'left-4 top-1/2 -translate-y-1/2',
      riverPos: 'left-[296px] top-1/2 -translate-y-1/2',
    },
  ];

  return (
    <DemoFrame
      title="摸切循环"
      step={step}
      totalSteps={4}
      onReplay={replay}
      caption="四位牌手按逆时针不断「摸一张、打一张」，直到有人达成和牌！"
    >
      <div className="relative h-full w-full">
        {/* 正中真实古铜风盘 */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <DemoCenterCompass activeStep={step} size="sm" subtitle="摸 → 打" />
        </div>

        {/* 四方各自落牌格 */}
        {items.map((it, idx) => (
          <motion.div
            key={`rv-${it.seat}`}
            animate={{
              opacity: step >= idx ? 1 : 0.2,
              scale: step === idx ? 1.12 : 0.92,
            }}
            transition={{ duration: 0.22 }}
            className={`absolute ${it.riverPos} flex items-center justify-center rounded-md border border-[#c99b56]/35 bg-black/35 p-0.5`}
          >
            <TileSprite tile={it.tile} size="xs" variant="flat" compact={false} isLatest={step === idx} />
          </motion.div>
        ))}

        {/* 四方真实 SeatCard */}
        {items.map((it, idx) => (
          <DemoSeatCard
            key={it.seat}
            seat={it.seat}
            name={it.name}
            roleTag={idx === step ? '行动中' : '等待'}
            heroId={it.heroId}
            seatWind={it.wind}
            isSelf={it.isSelf}
            isDealer={it.isDealer}
            ap={it.isSelf ? 2 : undefined}
            apMax={it.isSelf ? 5 : undefined}
            active={idx === step}
            scale={0.56}
            className={`absolute ${it.seatPos}`}
          />
        ))}
      </div>
    </DemoFrame>
  );
}

/** Pages 23/24/25: 碰 / 吃 / 杠（真实 SeatCard + 真实 BattleActionButton 圆章 + 真实 Cut-In + 真实底栏） */
function MeldActionDemo({ kind }: { kind: 'pon' | 'chi' | 'kan' }) {
  const [step, replay] = useStepLoop(4, 1300);
  const cutInUrl = getHitCutInArt(3, kind);

  const cfg =
    kind === 'pon'
      ? {
          title: '碰牌',
          btnLabel: '碰',
          sourceSeat: 2,
          sourceWind: W.WIND_WEST,
          sourcePos: 'left-1/2 top-2 -translate-x-1/2',
          sourceRole: '对家',
          discardTile: makeDemoTile(S.SUIT_HONOR, 6, 3),
          handTiles: [
            makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 3, 0), makeDemoTile(S.SUIT_WAN, 4, 0),
            makeDemoTile(S.SUIT_TIAO, 6, 0), makeDemoTile(S.SUIT_TIAO, 7, 0), makeDemoTile(S.SUIT_TIAO, 8, 0),
            makeDemoTile(S.SUIT_HONOR, 6, 0), makeDemoTile(S.SUIT_HONOR, 6, 1),
          ],
          highlightIndices: new Set([6, 7]),
          meldTiles: [
            makeDemoTile(S.SUIT_HONOR, 6, 0),
            makeDemoTile(S.SUIT_HONOR, 6, 3),
            makeDemoTile(S.SUIT_HONOR, 6, 1),
          ],
          meldLabel: '副露 · 明刻',
          captions: [
            '任意对手（如对家）打出【发】，而你手中有两张【发】',
            '右下角亮起【碰】操作圆章，点击即可响应！',
            '咯哒发动【碰】！',
            '三张【发】亮出并落位右侧副露区，完成一组明刻',
          ],
        }
      : kind === 'chi'
        ? {
            title: '吃牌',
            btnLabel: '吃',
            sourceSeat: 3,
            sourceWind: W.WIND_NORTH,
            sourcePos: 'left-4 top-12',
            sourceRole: '仅限上家',
            discardTile: makeDemoTile(S.SUIT_WAN, 4, 0),
            handTiles: [
              makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 3, 0),
              makeDemoTile(S.SUIT_TIAO, 5, 0), makeDemoTile(S.SUIT_TIAO, 5, 1), makeDemoTile(S.SUIT_TIAO, 5, 2),
              makeDemoTile(S.SUIT_TONG, 6, 0), makeDemoTile(S.SUIT_TONG, 7, 0), makeDemoTile(S.SUIT_TONG, 8, 0),
            ],
            highlightIndices: new Set([0, 1]),
            meldTiles: [
              makeDemoTile(S.SUIT_WAN, 4, 0),
              makeDemoTile(S.SUIT_WAN, 2, 0),
              makeDemoTile(S.SUIT_WAN, 3, 0),
            ],
            meldLabel: '副露 · 顺子',
            captions: [
              '只有左手边的「上家」打出【四万】，才能用【二万、三万】吃牌',
              '右下角亮起【吃】操作圆章，点击即可响应！',
              '咯哒发动【吃】！',
              '【二三四万】组成顺子并亮出到副露区',
            ],
          }
        : {
            title: '杠牌',
            btnLabel: '杠',
            sourceSeat: 1,
            sourceWind: W.WIND_SOUTH,
            sourcePos: 'right-4 top-12',
            sourceRole: '下家',
            discardTile: makeDemoTile(S.SUIT_TONG, 8, 3),
            handTiles: [
              makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 3, 0),
              makeDemoTile(S.SUIT_TONG, 8, 0), makeDemoTile(S.SUIT_TONG, 8, 1), makeDemoTile(S.SUIT_TONG, 8, 2),
              makeDemoTile(S.SUIT_HONOR, 5, 0), makeDemoTile(S.SUIT_HONOR, 5, 1),
            ],
            highlightIndices: new Set([3, 4, 5]),
            meldTiles: [
              makeDemoTile(S.SUIT_TONG, 8, 0),
              makeDemoTile(S.SUIT_TONG, 8, 1),
              makeDemoTile(S.SUIT_TONG, 8, 2),
              makeDemoTile(S.SUIT_TONG, 8, 3),
            ],
            meldLabel: '副露 · 大明杠 (+补摸 1 张)',
            captions: [
              '手中有三张【八筒】，对手打出第 4 张【八筒】',
              '右下角亮起【杠】操作圆章，点击即可开杠！',
              '咯哒发动【杠】！',
              '四张【八筒】落位副露区，并从牌山补摸 1 张新牌！',
            ],
          };

  const remainingHand =
    step === 3
      ? cfg.handTiles.filter((_, idx) => !cfg.highlightIndices.has(idx))
      : cfg.handTiles;

  return (
    <DemoFrame title={cfg.title} step={step} totalSteps={4} onReplay={replay} caption={cfg.captions[step]}>
      <div className="relative flex h-full flex-col justify-between">
        {/* 上半桌面：触发来源真实 SeatCard + 对手弃牌 + 真实 BattleActionButton */}
        <div className="relative flex-1">
          <DemoSeatCard
            seat={cfg.sourceSeat}
            name="爱麻鹅"
            roleTag={cfg.sourceRole}
            heroId={5}
            seatWind={cfg.sourceWind}
            active={step === 0}
            scale={0.58}
            className={`absolute ${cfg.sourcePos}`}
          />

          {step < 3 && (
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 pt-6"
            >
              <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950 shadow">
                对手刚打出
              </span>
              <TileSprite tile={cfg.discardTile} size="md" variant="flat" compact={false} isLatest />
            </motion.div>
          )}

          {/* 真实 BattleActionButton 鎏金漆器圆章 */}
          {step === 1 && (
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="absolute bottom-3 right-6 z-20 flex origin-bottom-right scale-[0.82] items-center gap-3"
            >
              <BattleActionButton
                tone={kind}
                label={cfg.btnLabel}
                size="compact"
                highlighted
                onClick={() => {}}
              />
              <BattleActionButton
                tone="pass"
                label="过"
                size="compact"
                onClick={() => {}}
              />
            </motion.div>
          )}

          {/* 现版 Web 咯哒 Cut-In 立绘切入 */}
          <AnimatePresence>
            {step === 2 && cutInUrl && (
              <motion.div
                key="cutin"
                initial={{ x: -160, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 160, opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-r from-transparent via-black/65 to-transparent"
              >
                <img
                  src={cutInUrl}
                  alt={cfg.btnLabel}
                  className="h-[200px] w-auto object-contain drop-shadow-[0_10px_28px_rgba(0,0,0,0.95)]"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 真实底部漆器手牌沿 + 副露区 */}
        <div className={`flex items-center justify-between gap-3 px-4 py-2 ${BATTLE_FOOTER_RAIL}`}>
          <div className="flex items-end">
            {remainingHand.map((t, idx) => (
              <TileSprite
                key={`${t.tileId}-${idx}`}
                tile={t}
                size="sm"
                variant="hand"
                compact
                selected={step === 1 && cfg.highlightIndices.has(idx)}
              />
            ))}
            {step === 3 && kind === 'kan' && (
              <motion.div
                initial={{ y: -40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="relative ml-4"
              >
                <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-sky-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                  补摸
                </span>
                <TileSprite
                  tile={makeDemoTile(S.SUIT_TIAO, 7, 0)}
                  size="sm"
                  variant="hand"
                  isLatest
                />
              </motion.div>
            )}
          </div>

          {step === 3 && (
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="flex flex-col items-end gap-1 rounded-xl border border-emerald-400/80 bg-[#0d1e19]/90 px-2.5 py-1.5"
            >
              <span className="text-[10px] font-black leading-none text-emerald-300">
                {cfg.meldLabel}
              </span>
              <div className="flex items-end gap-0.5">
                {cfg.meldTiles.map((t, idx) => (
                  <TileSprite
                    key={`${t.tileId}-${idx}`}
                    tile={t}
                    size="xs"
                    variant="flat"
                    compact={false}
                  />
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </DemoFrame>
  );
}

/** Page 26: 副露全场可见（真实 SeatCard + 真实底栏） */
function OpenMeldsDemo() {
  const [step, replay] = useStepLoop(2, 2000);
  const myPon = [0, 1, 2].map((c) => makeDemoTile(S.SUIT_HONOR, 6, c));
  const myChi = [2, 3, 4].map((r) => makeDemoTile(S.SUIT_WAN, r, 0));
  const oppMeld = [0, 1, 2].map((c) => makeDemoTile(S.SUIT_TONG, 5, c));

  return (
    <DemoFrame
      title="副露公开"
      step={step}
      totalSteps={2}
      onReplay={replay}
      caption="吃、碰、杠形成的副露区会向全场四名玩家公开展示，方便判断对手听牌方向！"
    >
      <div className="relative flex h-full flex-col justify-between">
        <div className="relative flex flex-1 items-center justify-between px-8">
          <DemoSeatCard
            seat={2}
            name="爱麻鹅"
            roleTag="对家"
            heroId={5}
            seatWind={W.WIND_WEST}
            scale={0.6}
          />
          <DemoCenterCompass activeStep={null} size="sm" />
          <motion.div
            animate={{ scale: step === 1 ? 1.05 : 1 }}
            className={`rounded-xl border-2 border-dashed bg-black/55 px-3 py-2 transition ${
              step === 1
                ? 'border-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.45)]'
                : 'border-amber-300/50'
            }`}
          >
            <div className="mb-1 text-[10px] font-black text-amber-200">对手副露 · 全场可见</div>
            <div className="flex items-end gap-0.5">
              {oppMeld.map((t, idx) => (
                <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" compact={false} />
              ))}
            </div>
          </motion.div>
        </div>

        <div className={`flex items-center justify-between gap-4 px-5 py-2.5 ${BATTLE_FOOTER_RAIL}`}>
          <div className="flex items-end">
            {[1, 2, 3, 4, 5, 6, 7].map((rank) => (
              <TileSprite
                key={rank}
                tile={makeDemoTile(S.SUIT_TIAO, rank, 0)}
                size="sm"
                variant="hand"
                compact
              />
            ))}
          </div>

          <motion.div
            animate={{ scale: step === 0 ? 1.04 : 1 }}
            className={`rounded-xl border-2 border-dashed bg-[#0c1c17]/90 px-3 py-1.5 transition ${
              step === 0
                ? 'border-emerald-300 shadow-[0_0_18px_rgba(52,211,153,0.45)]'
                : 'border-emerald-300/50'
            }`}
          >
            <div className="mb-1 text-[10px] font-black leading-none text-emerald-200">
              你的副露 · 全场可见
            </div>
            <div className="flex items-end gap-3">
              <div className="flex items-end gap-0.5">
                {myPon.map((t, idx) => (
                  <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="xs" variant="flat" compact={false} />
                ))}
              </div>
              <div className="flex items-end gap-0.5">
                {myChi.map((t, idx) => (
                  <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="xs" variant="flat" compact={false} />
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </DemoFrame>
  );
}

/** Page 34: 复用真实自家 SeatCard 展示 75 HP 与烈焰雀灵（AP） */
function ApSystemDemo() {
  const [step, replay] = useStepLoop(5, 1000);
  const apCount = step + 1;

  return (
    <DemoFrame
      title="雀灵（AP）"
      step={step}
      totalSteps={5}
      onReplay={replay}
      caption={`第 ${apCount} 回合开始：自动获得 +1 雀灵（当前 ${apCount}/5 点）`}
    >
      <div className="relative flex h-full flex-col items-center justify-center gap-6 px-6">
        <div className="relative flex items-center justify-center pt-5">
          <div className="scale-110">
            <SeatCard
              seat={0}
              nickname="咯哒"
              heroId={3}
              hpX10={750}
              hpMaxX10={750}
              ap={apCount}
              apMax={5}
              seatWind={W.WIND_EAST}
              eliminated={false}
              connected
              isCurrentTurn
              isDealer
              isSelf
              statuses={[]}
              specialMarks={[]}
              compact
            />
          </div>

          <motion.span
            key={apCount}
            initial={{ y: 8, opacity: 0, scale: 0.85 }}
            animate={{ y: -18, opacity: 1, scale: 1 }}
            className="pointer-events-none absolute -top-2 right-0 rounded-full border border-amber-200 bg-amber-400 px-3 py-0.5 text-xs font-black text-slate-950 shadow-lg"
          >
            +1 AP
          </motion.span>
        </div>

        <p className="rounded-full border border-[#c99b56]/35 bg-[#140e0a]/75 px-4 py-1 text-center text-sm font-bold text-[#f6e7cb]">
          施放雀卡、发动英雄主动技、刷新雀卡商店都会消耗雀灵（AP）。
        </p>
      </div>
    </DemoFrame>
  );
}

/** Page 35: 复用正式对局 Tier 3 黑曜漆器面板 + Tier 2 常驻商店徽章 */
function CardShopDemo() {
  const cardMap = useCardMap();
  const [step, replay] = useStepLoop(2, 2300);
  const pool = step === 0 ? [3, 16, 20] : [1, 7, 12];

  return (
    <DemoFrame
      title="雀卡商店"
      step={step}
      totalSteps={2}
      onReplay={replay}
      caption={
        step === 0
          ? '常驻右下角的「雀卡商店」每次呈现 3 张候选卡，可自由挑选 1 张'
          : '若都不合适，消耗 1 AP 即可刷新为 3 张新候选雀卡！'
      }
    >
      <div className="relative flex h-full flex-col items-center justify-center px-6">
        <div className={`flex w-full max-w-[540px] flex-col gap-2 rounded-2xl px-5 py-3 ${BATTLE_TIER3_PANEL}`}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-black text-[#fff3d6]">雀卡商店 · 任选 1 张</span>
            <motion.span
              animate={{ scale: step === 1 ? [1, 1.1, 1] : 1 }}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-0.5 text-xs font-black ${
                step === 1
                  ? 'border-amber-200 bg-amber-400 text-[#120c08]'
                  : 'border-[#c99b56]/60 bg-[#2a1d11]/90 text-amber-200'
              }`}
            >
              <RefreshCw className={`h-3 w-3 ${step === 1 ? 'animate-spin' : ''}`} />
              刷新 (1 AP)
            </motion.span>
          </div>
          <div className="flex items-center justify-center gap-5">
            {pool.map((cardId) => (
              <motion.div
                key={`${step}-${cardId}`}
                initial={{ opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.25 }}
                className="flex h-[156px] w-[112px] items-center justify-center"
              >
                <div className="origin-center scale-[0.84]">
                  <SkillCardView cardId={cardId} card={cardMap.get(cardId)} size="sm" />
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* 右下角正式对局同款常驻入口徽章 */}
        <div
          className={`absolute bottom-2.5 right-4 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-black ${BATTLE_TIER2_PILL_ACTIVE}`}
        >
          <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-300" />
          <span>雀卡商店 · 可选购</span>
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-300" />
        </div>
      </div>
    </DemoFrame>
  );
}

/** Page 36: 现版 Web 备用卡槽（上限 3 张 + 拖拽替换 + 5s 撤回，紧凑防裁切） */
function CardReserveDemo() {
  const cardMap = useCardMap();
  const [step, replay] = useStepLoop(3, 1600);
  const reserveSlots = step === 2 ? [1, 7, 16] : [1, 7, 12];

  return (
    <DemoFrame
      title="备用卡区与替换"
      step={step}
      totalSteps={3}
      onReplay={replay}
      caption={
        step === 0
          ? '备用区最多存放 3 张雀卡'
          : step === 1
            ? '把上方新选的雀卡直接拖拽到下方任意槽位...'
            : '即可完成替换，并可在 5 秒内点击撤回或拖回反悔！'
      }
    >
      <div className="relative flex h-full flex-col justify-between pt-2">
        {/* 上方待拖入候选（紧凑 xs 卡尺寸，彻底防裁切） */}
        <div className="flex flex-1 items-center justify-center gap-4">
          <motion.div
            animate={
              step === 1
                ? { x: 112, y: 118, scale: 0.96, opacity: 0.95 }
                : step === 2
                  ? { opacity: 0.4, scale: 0.92, y: 0, x: 0 }
                  : { opacity: 1, scale: 1, y: 0, x: 0 }
            }
            transition={{ duration: 0.55, ease: 'easeInOut' }}
            className="z-20"
          >
            <SkillCardView
              cardId={16}
              card={cardMap.get(16)}
              size="xs"
              badgeText={step === 2 ? '已换下' : '拖入替换'}
              badgeTone="amber"
            />
          </motion.div>
          <div className="flex flex-col items-start gap-2">
            <span className="rounded-full border border-[#c99b56]/50 bg-[#140e0a]/80 px-3 py-1 text-xs font-bold text-[#f6e7cb]">
              ↓ 直接拖入下方任意槽位
            </span>
            {step === 2 && (
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-400/20 px-3 py-1 text-xs font-black text-amber-200"
              >
                <Undo2 className="h-3.5 w-3.5" />
                撤回（5s）
              </motion.span>
            )}
          </div>
        </div>

        {/* 下方真实漆器底栏 3 格备用卡槽 */}
        <div className={`flex items-center justify-center gap-5 px-6 py-2 ${BATTLE_FOOTER_RAIL}`}>
          <div className="text-right text-xs font-black leading-tight text-amber-300">
            备用卡
            <div className="font-mono text-[11px] text-[#f6e7cb]">3 / 3</div>
          </div>
          <div className="flex items-center gap-3">
            {reserveSlots.map((cardId, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-0.5 transition ${
                  idx === 2 && step >= 1
                    ? 'ring-2 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.65)]'
                    : BATTLE_RESERVE_EMPTY_SLOT
                }`}
              >
                <SkillCardView
                  cardId={cardId}
                  card={cardMap.get(cardId)}
                  size="xs"
                  badgeText={idx === 2 && step === 2 ? '已换入' : undefined}
                  badgeTone="emerald"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </DemoFrame>
  );
}

const BOARD_SCENES = new Set<string>([
  'tiles_overview',
  'tiles_suits_honors',
  'hand_melds_anatomy',
  'win_formula',
  'yaku_showcase',
  'tenpai_explain',
  'ron_vs_tsumo',
  'queka_intro',
  'queka_schools',
  'hero_obtained',
]);

export function OnboardingTableDemo({ scene }: { scene: TabletopDemoSceneId }) {
  switch (scene) {
    case 'turn_order':
      return <TurnOrderDemo />;
    case 'draw_tile':
      return <DrawTileDemo />;
    case 'discard_tile':
      return <DiscardTileDemo />;
    case 'draw_discard_cycle':
      return <DrawDiscardCycleDemo />;
    case 'meld_pon':
      return <MeldActionDemo kind="pon" />;
    case 'meld_chi':
      return <MeldActionDemo kind="chi" />;
    case 'meld_kan':
      return <MeldActionDemo kind="kan" />;
    case 'open_melds':
      return <OpenMeldsDemo />;
    case 'ap_system':
      return <ApSystemDemo />;
    case 'card_shop':
      return <CardShopDemo />;
    case 'card_reserve':
      return <CardReserveDemo />;
  }
}

export function OnboardingVisualStage({ scene }: { scene: OnboardingVisualSceneId }) {
  if (BOARD_SCENES.has(scene)) {
    return <OnboardingVisualBoards scene={scene as BoardSceneId} />;
  }
  return <OnboardingTableDemo scene={scene as TabletopDemoSceneId} />;
}

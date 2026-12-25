import { AnimatePresence, motion } from 'framer-motion';
import { CommonProto, formatX10 } from '@mahjong-web/shared';
import { useStageLayout } from '../layout/StageViewport.js';
import { calcBattleEdgeInset } from './battleStageScale.js';

export interface WinDamageTarget {
  seat: number;
  damageX10: number;
  hpAfterX10: number;
  isKo: boolean;
}

export interface WinDamageAnimEvent {
  id: number;
  winnerSeat: number;
  winnerHeroId: number;
  winType: CommonProto.WinType;
  targets: WinDamageTarget[];
  coinReward: bigint;
  createdAt: number;
}

export interface SeatHpPulse {
  id: number;
  seat: number;
  deltaX10: number;
  isKo: boolean;
  createdAt: number;
}

interface WinDamageOverlayProps {
  event: WinDamageAnimEvent | null;
  selfSeat: number;
  seatNicknames: Record<number, string>;
}

/**
 * 按当前弹性舞台宽度（1600~1800）动态计算 4 家 SeatCard 的归一化锚点（0..100 SVG viewBox）
 * 适配 56px header + 692px main + 152px footer 一体化底栏布局与放大名牌（336px / 324px）：
 * - 0: 自家（左下，跟随 footer max-w-[1720px] 居中容器）
 * - 1: 下家（右中，跟随 edgeInset）
 * - 2: 对家（左上，跟随 edgeInset）
 * - 3: 上家（左中，跟随 edgeInset）
 */
export function calcSeatAnchors(stageWidth: number): Record<0 | 1 | 2 | 3, { x: number; y: number }> {
  const safeW = Math.max(1, stageWidth);
  const edgeInset = calcBattleEdgeInset(safeW);
  const sideX = ((edgeInset + 168) / safeW) * 100;
  const footerInnerLeft = Math.max(12, (safeW - 1720) / 2);
  const selfX = ((footerInnerLeft + 150) / safeW) * 100;
  return {
    0: { x: selfX, y: 91.5 },
    1: { x: 100 - sideX, y: 44.7 },
    2: { x: sideX, y: 14.5 },
    3: { x: sideX, y: 44.7 },
  };
}

export const HERO_ELEMENT_PALETTE: Record<
  number,
  { core: string; glow: string; label: string; badgeGrad: string }
> = {
  1: {
    core: '#fef08a',
    glow: '#ef4444',
    label: '烈焰冲击',
    badgeGrad: 'from-red-600 via-orange-500 to-amber-400',
  },
  2: {
    core: '#e0f2fe',
    glow: '#0ea5e9',
    label: '观澜激流',
    badgeGrad: 'from-sky-600 via-cyan-500 to-blue-400',
  },
  3: {
    core: '#fef3c7',
    glow: '#f59e0b',
    label: '山鸣重炮',
    badgeGrad: 'from-amber-600 via-yellow-500 to-orange-400',
  },
  4: {
    core: '#ecfdf5',
    glow: '#10b981',
    label: '静水雷斩',
    badgeGrad: 'from-emerald-500 via-teal-400 to-cyan-300',
  },
  5: {
    core: '#f3e8ff',
    glow: '#a855f7',
    label: '学院剑光',
    badgeGrad: 'from-violet-600 via-purple-500 to-fuchsia-400',
  },
};

function makeArcPath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  // 适度向外拱起，让光束飞过牌桌中央时更具动感弧线
  const curveOffset = Math.min(12, Math.max(5, dist * 0.14));
  const cx = mx + (-dy / dist) * curveOffset;
  const cy = my + (dx / dist) * curveOffset - 4;
  return `M ${from.x} ${from.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x} ${to.y}`;
}

/**
 * 全屏和牌伤害演出层：
 * - t=0.28s~0.76s：胜者 SeatCard 发射元素能量光束/光弹飞向每名受害者
 * - t=0.72s~1.48s：命中瞬间触发双层冲击波、放射状火花与轻微暗红屏边闪光
 * - t=0.74s~2.30s：受害者名牌位置爆出高描边大号跳字伤害与 KO 印章
 * - 顶部轻盈横幅实时汇总本次和牌总伤与雀币奖励
 */
export function WinDamageOverlay({ event, selfSeat, seatNicknames }: WinDamageOverlayProps) {
  const { width: stageWidth } = useStageLayout();
  const seatAnchors = calcSeatAnchors(stageWidth);
  const palette = HERO_ELEMENT_PALETTE[event?.winnerHeroId ?? 5] ?? HERO_ELEMENT_PALETTE[5]!;
  const relSeatOf = (seat: number): 0 | 1 | 2 | 3 => (((seat - selfSeat) % 4 + 4) % 4) as 0 | 1 | 2 | 3;

  const totalDamageX10 = event ? event.targets.reduce((sum, t) => sum + t.damageX10, 0) : 0;
  const isTsumo = event?.winType === CommonProto.WinType.WIN_TSUMO;
  const hasSelfHit = event ? event.targets.some((t) => t.seat === selfSeat && t.damageX10 > 0) : false;

  return (
    <AnimatePresence>
      {event && (
        <motion.div
          key={event.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="pointer-events-none absolute inset-0 z-[48] overflow-hidden"
        >
          {/* 1. 命中瞬间的全屏边缘微红/主题色脉冲暗角 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0, hasSelfHit ? 0.55 : 0.3, 0] }}
            transition={{ duration: 1.5, times: [0, 0.45, 0.55, 1], ease: 'easeOut' }}
            className="absolute inset-0"
            style={{
              background: hasSelfHit
                ? 'radial-gradient(circle at 50% 50%, transparent 45%, rgba(220,38,38,0.68) 100%)'
                : `radial-gradient(circle at 50% 50%, transparent 50%, ${palette.glow}55 100%)`,
            }}
          />

          {/* 2. 元素能量光束 SVG 层 */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <defs>
              <filter id={`win-beam-glow-${event.id}`} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="0.9" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {event.targets.map((target, idx) => {
              const from = seatAnchors[relSeatOf(event.winnerSeat)];
              const to = seatAnchors[relSeatOf(target.seat)];
              const d = makeArcPath(from, to);
              const delay = 0.26 + idx * 0.1;

              return (
                <g key={`${target.seat}-${idx}`} filter={`url(#win-beam-glow-${event.id})`}>
                  {/* 外层元素光晕轨 */}
                  <motion.path
                    d={d}
                    pathLength={1}
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                    stroke={palette.glow}
                    strokeWidth={target.damageX10 >= 100 || target.isKo ? 14 : 10}
                    strokeLinecap="round"
                    strokeDasharray="1"
                    initial={{ strokeDashoffset: 1, opacity: 0 }}
                    animate={{
                      strokeDashoffset: [1, 0, 0],
                      opacity: [0, 0.92, 0],
                    }}
                    transition={{
                      duration: 0.72,
                      delay,
                      times: [0, 0.62, 1],
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                  {/* 内层炽白核心束 */}
                  <motion.path
                    d={d}
                    pathLength={1}
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                    stroke={palette.core}
                    strokeWidth={4.5}
                    strokeLinecap="round"
                    strokeDasharray="1"
                    initial={{ strokeDashoffset: 1, opacity: 0 }}
                    animate={{
                      strokeDashoffset: [1, 0, 0],
                      opacity: [0, 1, 0],
                    }}
                    transition={{
                      duration: 0.68,
                      delay,
                      times: [0, 0.6, 1],
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </g>
              );
            })}
          </svg>

          {/* 3. 每名受害者处的冲击波 + 火花 + 浮动大号伤害数字 + KO 印章 */}
          {event.targets.map((target, idx) => {
            const anchor = seatAnchors[relSeatOf(target.seat)];
            const impactDelay = 0.72 + idx * 0.11;
            const heavy = target.damageX10 >= 100 || target.isKo;

            return (
              <div
                key={`impact-${target.seat}-${idx}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
              >
                {/* 双层冲击波圆环 */}
                <motion.div
                  initial={{ scale: 0.2, opacity: 0 }}
                  animate={{ scale: [0.2, heavy ? 2.4 : 1.85], opacity: [0, 0.95, 0] }}
                  transition={{ duration: 0.62, delay: impactDelay, ease: 'easeOut' }}
                  className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-4"
                  style={{
                    borderColor: palette.core,
                    boxShadow: `0 0 32px ${palette.glow}, inset 0 0 22px ${palette.glow}`,
                  }}
                />
                <motion.div
                  initial={{ scale: 0.15, opacity: 0 }}
                  animate={{ scale: [0.15, heavy ? 1.8 : 1.35], opacity: [0, 0.85, 0] }}
                  transition={{ duration: 0.45, delay: impactDelay + 0.04, ease: 'easeOut' }}
                  className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full"
                  style={{
                    background: `radial-gradient(circle, ${palette.core}dd 0%, ${palette.glow}aa 48%, transparent 72%)`,
                  }}
                />

                {/* 8 向爆裂火花碎片 */}
                {Array.from({ length: 8 }).map((_, si) => {
                  const deg = si * 45 + (si % 2 === 0 ? 12 : -8);
                  const rad = (deg * Math.PI) / 180;
                  const dist = heavy ? 86 : 64;
                  const tx = Math.cos(rad) * dist;
                  const ty = Math.sin(rad) * dist;
                  return (
                    <motion.span
                      key={si}
                      initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
                      animate={{ x: tx, y: ty, scale: [0.4, 1.2, 0.2], opacity: [0, 1, 0] }}
                      transition={{ duration: 0.56, delay: impactDelay + 0.02, ease: 'easeOut' }}
                      className="absolute left-1/2 top-1/2 h-2 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                      style={{
                        backgroundColor: si % 2 === 0 ? palette.core : palette.glow,
                        boxShadow: `0 0 10px ${palette.glow}`,
                        rotate: `${deg}deg`,
                      }}
                    />
                  );
                })}

                {/* 动漫风高描边大号跳字伤害 */}
                <motion.div
                  initial={{ y: 12, scale: 0.4, opacity: 0 }}
                  animate={{
                    y: [12, -26, -42, -56],
                    scale: [0.4, heavy ? 1.32 : 1.15, 1.0, 0.94],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{
                    duration: 1.55,
                    delay: impactDelay,
                    times: [0, 0.18, 0.72, 1],
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="relative flex flex-col items-center whitespace-nowrap"
                >
                  <span
                    className={`font-mono font-black italic tracking-tight ${
                      heavy ? 'text-5xl' : 'text-4xl'
                    }`}
                    style={{
                      color: target.isKo ? '#fecdd3' : '#fff7ed',
                      WebkitTextStroke: '2.5px #450a0a',
                      textShadow: `0 4px 0 #000, 0 0 24px ${target.isKo ? '#e11d48' : palette.glow}`,
                    }}
                  >
                    -{formatX10(target.damageX10)}
                  </span>
                  {target.isKo && (
                    <span className="mt-0.5 rounded-full border-2 border-amber-200 bg-gradient-to-r from-rose-600 to-red-700 px-3 py-0.5 text-xs font-black tracking-widest text-white shadow-[0_0_20px_rgba(244,63,94,0.9)]">
                      KO · 击破！
                    </span>
                  )}
                </motion.div>
              </div>
            );
          })}

          {/* 4. 中上轻量和牌伤害结算摘要条 */}
          <motion.div
            initial={{ y: -28, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: [0, 1, 1, 0], scale: [0.9, 1, 1, 0.96] }}
            transition={{ duration: 2.35, times: [0, 0.12, 0.82, 1], ease: 'easeOut' }}
            className="absolute left-1/2 top-[64px] flex -translate-x-1/2 items-center gap-3 rounded-full border-2 border-amber-300/85 bg-slate-950/95 px-6 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.9)] backdrop-blur-md"
          >
            <span
              className={`rounded-full bg-gradient-to-r px-3 py-0.5 text-sm font-black text-white shadow ${palette.badgeGrad}`}
            >
              {isTsumo ? '自摸' : '荣和'} · {palette.label}
            </span>
            <span className="text-sm font-bold text-white">
              {seatNicknames[event.winnerSeat] || `座位${event.winnerSeat}`}
            </span>
            <span className="font-mono text-base font-black text-rose-300">
              总伤 {formatX10(totalDamageX10)}
            </span>
            {event.coinReward > 0n && (
              <span className="font-mono text-sm font-black text-amber-300">
                +{event.coinReward.toString()} 雀币
              </span>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

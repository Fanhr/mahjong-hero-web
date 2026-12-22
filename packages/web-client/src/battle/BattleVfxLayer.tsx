import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { BATTLE_UI, getHeroArt } from '../assets/assetMap.js';
import { useStageLayout } from '../layout/StageViewport.js';
import { calcSeatAnchors, HERO_ELEMENT_PALETTE } from './WinDamageOverlay.js';

export interface CoinBurstVfxEvent {
  id: number;
  seat: number;
  amount: bigint;
  createdAt: number;
}

export interface SkillImpactVfxEvent {
  id: number;
  actorSeat: number;
  actorHeroId: number;
  targetSeats: number[];
  createdAt: number;
}

export interface MeldBurstVfxEvent {
  id: number;
  seat: number;
  heroId: number;
  meldLabel: string;
  createdAt: number;
}

export interface SkillNoticePopupEvent {
  id: number;
  actorSeat: number;
  actorHeroId: number;
  message: string;
  tone: 'targeted' | 'observer';
  createdAt: number;
}

export interface SeatBubbleEvent {
  id: number;
  seat: number;
  text: string;
  expiresAt: number;
}

interface BattleVfxLayerProps {
  selfSeat: number;
  coinBursts: CoinBurstVfxEvent[];
  skillImpacts: SkillImpactVfxEvent[];
  meldBursts: MeldBurstVfxEvent[];
  skillNotice: SkillNoticePopupEvent | null;
  seatBubbles: SeatBubbleEvent[];
}

function makeLinearCurve(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const lift = Math.min(8, Math.max(3, dist * 0.1));
  const cx = mx + (-dy / dist) * lift;
  const cy = my + (dx / dist) * lift;
  return `M ${from.x} ${from.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x} ${to.y}`;
}

/**
 * KPL 战斗特效综合演出层（位于牌桌/名牌之上，WinDamageOverlay 之下）：
 * 1. baojingbi + AddGoldRoot：雀币爆裂粒子与浮动 +N 跳字
 * 2. skill_xiongbian / skill_aiping / skill_chongfengji / 瑞雪：技能定向元素冲击波与火花
 * 3. hongse02 / lanse02 / huangse02 / lvse02：鸣牌双层元素扩散环
 * 4. SkillNoticeUI + PlayerNameCard.ShowBubble：顶部毛玻璃技能播报与名牌短气泡
 */
export function BattleVfxLayer({
  selfSeat,
  coinBursts,
  skillImpacts,
  meldBursts,
  skillNotice,
  seatBubbles,
}: BattleVfxLayerProps) {
  const { width: stageWidth } = useStageLayout();
  const seatAnchors = calcSeatAnchors(stageWidth);
  const relSeatOf = (seat: number): 0 | 1 | 2 | 3 => (((seat - selfSeat) % 4 + 4) % 4) as 0 | 1 | 2 | 3;

  return (
    <div className="pointer-events-none absolute inset-0 z-[46] overflow-hidden">
      {/* 1. 雀币爆裂特效（10 枚放射旋转雀币 + 暖金光晕 + 上浮 +N） */}
      <AnimatePresence>
        {coinBursts.map((cb) => {
          const anchor = seatAnchors[relSeatOf(cb.seat)];
          return (
            <motion.div
              key={`coin-${cb.id}`}
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
            >
              {/* 金色脉冲光晕 */}
              <motion.div
                initial={{ scale: 0.25, opacity: 0 }}
                animate={{ scale: [0.25, 1.9], opacity: [0, 0.85, 0] }}
                transition={{ duration: 0.65, ease: 'easeOut' }}
                className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(253,224,71,0.85) 0%, rgba(245,158,11,0.45) 45%, transparent 72%)',
                }}
              />
              {/* 10 枚放射旋转雀币 */}
              {Array.from({ length: 10 }).map((_, idx) => {
                const angle = (idx * 36 - 90) * (Math.PI / 180);
                const radius = 64 + (idx % 3) * 22;
                const tx = Math.cos(angle) * radius;
                const ty = Math.sin(angle) * radius - 14;
                return (
                  <motion.img
                    key={idx}
                    src={BATTLE_UI.quebi}
                    alt=""
                    draggable={false}
                    initial={{ x: 0, y: 0, scale: 0.4, opacity: 0, rotate: 0 }}
                    animate={{
                      x: [0, tx * 0.85, tx],
                      y: [0, ty - 16, ty + 18],
                      scale: [0.4, 1.05, 0.65],
                      opacity: [0, 1, 0],
                      rotate: idx % 2 === 0 ? 320 : -320,
                    }}
                    transition={{
                      duration: 1.05,
                      delay: idx * 0.03,
                      ease: 'easeOut',
                    }}
                    className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]"
                  />
                );
              })}
              {/* +N 描边浮动金额 */}
              <motion.div
                initial={{ y: 8, scale: 0.6, opacity: 0 }}
                animate={{ y: [8, -32, -56], scale: [0.6, 1.25, 1], opacity: [0, 1, 0] }}
                transition={{ duration: 1.55, times: [0, 0.25, 1], ease: 'easeOut' }}
                className="relative flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200/80 bg-slate-950/90 px-3.5 py-1 shadow-[0_0_20px_rgba(251,191,36,0.75)] backdrop-blur-md"
              >
                <img src={BATTLE_UI.quebi} alt="" className="h-5 w-5 object-contain" />
                <span className="font-mono text-2xl font-black text-amber-300">
                  +{cb.amount.toString()}
                </span>
              </motion.div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* 2. 英雄技能 / 进攻雀卡定向元素冲击波 */}
      <AnimatePresence>
        {skillImpacts.map((imp) => {
          const palette = HERO_ELEMENT_PALETTE[imp.actorHeroId] ?? HERO_ELEMENT_PALETTE[5]!;
          const from = seatAnchors[relSeatOf(imp.actorSeat)];
          return (
            <motion.div
              key={`skill-imp-${imp.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0"
            >
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full"
              >
                {imp.targetSeats.map((tSeat, idx) => {
                  if (tSeat === imp.actorSeat) return null;
                  const to = seatAnchors[relSeatOf(tSeat)];
                  const d = makeLinearCurve(from, to);
                  return (
                    <g key={`${tSeat}-${idx}`}>
                      <motion.path
                        d={d}
                        pathLength={1}
                        vectorEffect="non-scaling-stroke"
                        fill="none"
                        stroke={palette.glow}
                        strokeWidth={9}
                        strokeLinecap="round"
                        strokeDasharray="1"
                        initial={{ strokeDashoffset: 1, opacity: 0 }}
                        animate={{ strokeDashoffset: [1, 0, 0], opacity: [0, 0.9, 0] }}
                        transition={{ duration: 0.62, delay: idx * 0.06, times: [0, 0.6, 1], ease: 'easeOut' }}
                      />
                      <motion.path
                        d={d}
                        pathLength={1}
                        vectorEffect="non-scaling-stroke"
                        fill="none"
                        stroke={palette.core}
                        strokeWidth={3.5}
                        strokeLinecap="round"
                        strokeDasharray="1"
                        initial={{ strokeDashoffset: 1, opacity: 0 }}
                        animate={{ strokeDashoffset: [1, 0, 0], opacity: [0, 1, 0] }}
                        transition={{ duration: 0.58, delay: idx * 0.06, times: [0, 0.6, 1], ease: 'easeOut' }}
                      />
                    </g>
                  );
                })}
              </svg>

              {imp.targetSeats.map((tSeat, idx) => {
                const targetAnchor = seatAnchors[relSeatOf(tSeat)];
                const isSelfHit = tSeat === imp.actorSeat;
                const delay = isSelfHit ? 0.08 : 0.34 + idx * 0.06;
                return (
                  <div
                    key={`ring-${tSeat}-${idx}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${targetAnchor.x}%`, top: `${targetAnchor.y}%` }}
                  >
                    <motion.div
                      initial={{ scale: 0.2, opacity: 0 }}
                      animate={{ scale: [0.2, 2.0], opacity: [0, 0.95, 0] }}
                      transition={{ duration: 0.55, delay, ease: 'easeOut' }}
                      className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-4"
                      style={{
                        borderColor: palette.core,
                        boxShadow: `0 0 26px ${palette.glow}`,
                      }}
                    />
                    {Array.from({ length: 6 }).map((_, si) => {
                      const deg = si * 60 + 18;
                      const rad = (deg * Math.PI) / 180;
                      return (
                        <motion.span
                          key={si}
                          initial={{ x: 0, y: 0, scale: 0.3, opacity: 0 }}
                          animate={{
                            x: Math.cos(rad) * 58,
                            y: Math.sin(rad) * 58,
                            scale: [0.3, 1.1, 0.2],
                            opacity: [0, 1, 0],
                          }}
                          transition={{ duration: 0.48, delay, ease: 'easeOut' }}
                          className="absolute left-1/2 top-1/2 h-2 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full"
                          style={{
                            backgroundColor: si % 2 === 0 ? palette.core : palette.glow,
                            rotate: `${deg}deg`,
                          }}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* 3. 鸣牌（吃/碰/杠）元素扩散冲击环 */}
      <AnimatePresence>
        {meldBursts.map((mb) => {
          const anchor = seatAnchors[relSeatOf(mb.seat)];
          const palette = HERO_ELEMENT_PALETTE[mb.heroId] ?? HERO_ELEMENT_PALETTE[5]!;
          return (
            <motion.div
              key={`meld-${mb.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
            >
              <motion.div
                initial={{ scale: 0.3, opacity: 0 }}
                animate={{ scale: [0.3, 2.15], opacity: [0, 0.9, 0] }}
                transition={{ duration: 0.72, ease: 'easeOut' }}
                className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-4"
                style={{
                  borderColor: palette.core,
                  boxShadow: `0 0 28px ${palette.glow}, inset 0 0 18px ${palette.glow}`,
                }}
              />
              <motion.div
                initial={{ scale: 0.25, opacity: 0 }}
                animate={{ scale: [0.25, 1.55], opacity: [0, 0.75, 0] }}
                transition={{ duration: 0.56, delay: 0.08, ease: 'easeOut' }}
                className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                style={{ borderColor: palette.glow }}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* 4. 施法者名牌旁轻量漫画短气泡（对齐 PlayerNameCard.ShowBubble） */}
      <AnimatePresence>
        {seatBubbles.map((b) => {
          const rel = relSeatOf(b.seat);
          const anchor = seatAnchors[rel];
          const bubbleOffsetClass =
            rel === 0
              ? '-translate-x-1/2 -translate-y-[128px]'
              : rel === 1
                ? '-translate-x-[110%] -translate-y-[84px]'
                : '-translate-x-1/2 translate-y-[66px]';
          return (
            <motion.div
              key={`bubble-${b.id}`}
              initial={{ scale: 0.7, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.85, opacity: 0, y: -6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              className={`absolute max-w-[260px] rounded-xl border border-amber-300/75 bg-slate-950/95 px-3.5 py-1.5 text-sm font-black text-amber-100 shadow-[0_10px_28px_rgba(0,0,0,0.88)] backdrop-blur-md ${bubbleOffsetClass}`}
              style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
            >
              <span className="line-clamp-2">{b.text}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* 5. 顶部技能播报弹窗（对齐 KPL SkillNoticeUI.cs，深色毛玻璃） */}
      <AnimatePresence>
        {skillNotice && (
          <motion.div
            key={`notice-${skillNotice.id}`}
            initial={{ y: -24, opacity: 0, scale: 0.92 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -20, opacity: 0, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className={`absolute left-1/2 top-[66px] flex max-w-[680px] -translate-x-1/2 items-center gap-3.5 rounded-2xl border-2 px-5 py-2.5 shadow-[0_16px_42px_rgba(0,0,0,0.9)] backdrop-blur-xl ${
              skillNotice.tone === 'targeted'
                ? 'border-rose-400/85 bg-rose-950/90 text-rose-50'
                : 'border-amber-400/75 bg-slate-950/95 text-amber-50'
            }`}
          >
            <img
              src={getHeroArt(skillNotice.actorHeroId).avatar}
              alt=""
              className="h-11 w-11 shrink-0 rounded-full border-2 border-amber-300/80 object-cover"
            />
            <div className="flex items-center gap-2 text-base font-black leading-snug">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
              <span>{skillNotice.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

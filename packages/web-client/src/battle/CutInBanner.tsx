import { AnimatePresence, motion } from 'framer-motion';
import { getHeroArt, getHitCutInArt, type CutInEventKind } from '../assets/assetMap.js';

export interface ActiveCutIn {
  id: number;
  seat: number;
  heroId: number;
  isSelf: boolean;
  kind: CutInEventKind;
  heroSkillId?: number;
  label: string;
  actorName: string;
}

export type CutInDirection = 'self' | 'right' | 'top' | 'left';

export function resolveCutInDirection(seat: number, selfSeat: number): CutInDirection {
  const rel = (((seat - selfSeat) % 4) + 4) % 4;
  if (rel === 0) return 'self';
  if (rel === 1) return 'right';
  if (rel === 2) return 'top';
  return 'left';
}

interface CutInEntry {
  item: ActiveCutIn;
  imgUrl: string;
  accent: string;
  direction: CutInDirection;
}

/**
 * 轻量斜切动态速度带（无灰色透明方框 / 无 backdrop-blur / 刻意窄于人物身高，让角色透明立绘破框跃出！）
 */
function KineticSlashRibbon({
  accent,
  heightClass,
  flip = false,
}: {
  accent: string;
  heightClass: string;
  flip?: boolean;
}) {
  const gradient = flip
    ? `linear-gradient(90deg, ${accent}f0 0%, ${accent}b8 42%, #0a070b90 76%, transparent 100%)`
    : `linear-gradient(270deg, ${accent}f0 0%, ${accent}b8 42%, #0a070b90 76%, transparent 100%)`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 ${heightClass}`}
      style={{
        background: gradient,
        clipPath: flip
          ? 'polygon(0 6%, 98% 0, 92% 94%, 0 100%)'
          : 'polygon(2% 0, 100% 6%, 100% 100%, 8% 94%)',
      }}
    >
      {/* 细锐白色速度线 */}
      <div
        className="absolute inset-x-0 top-[14%] h-[2px] bg-white/85"
        style={{
          maskImage: flip
            ? 'linear-gradient(90deg, black 0%, transparent 92%)'
            : 'linear-gradient(270deg, black 0%, transparent 92%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-[16%] h-[2px] bg-amber-200/80"
        style={{
          maskImage: flip
            ? 'linear-gradient(90deg, black 0%, transparent 88%)'
            : 'linear-gradient(270deg, black 0%, transparent 88%)',
        }}
      />
      <div className="p5-halftone-dark absolute inset-0 opacity-75" />
    </div>
  );
}

/** 锋锐 P5R 斜切角色动作标签（紧凑无大框） */
function SkewedActionTag({
  prefix,
  actorName,
  label,
  accent,
  align = 'left',
}: {
  prefix?: string;
  actorName: string;
  label: string;
  accent: string;
  align?: 'left' | 'right';
}) {
  return (
    <div className={`relative z-20 flex flex-col ${align === 'right' ? 'items-end' : 'items-start'}`}>
      <div
        className="border border-white/90 bg-[#0b070b] px-3 py-0.5 text-[11px] font-black italic tracking-widest shadow-[3px_3px_0_rgba(0,0,0,0.95)]"
        style={{ color: accent, transform: 'skewX(-12deg)' }}
      >
        <span style={{ transform: 'skewX(12deg)', display: 'inline-block' }}>
          {prefix ? `${prefix} · ${actorName}` : actorName}
        </span>
      </div>
      <div
        className="mt-1 border-2 border-white px-4 py-1 text-2xl font-black italic tracking-wider text-white shadow-[5px_5px_0_#000]"
        style={{
          background: `linear-gradient(120deg, #0d080c 0%, ${accent} 100%)`,
          transform: 'skewX(-10deg)',
        }}
      >
        <span style={{ transform: 'skewX(10deg)', display: 'inline-block' }}>{label}</span>
      </div>
    </div>
  );
}

/**
 * 无边框沉浸式 P5R 动漫破框切入层：
 * - 彻底移除旧版灰底透明方框与 backdrop-blur 卡片容器
 * - 极窄斜切能量速度带 + 透明底英雄 Hit 立绘自由破框跃出 + 紧凑 P5R 斜切名签
 * - 自家动作居中横扫；对手动作严格从对应座次方位滑入（下家右/对家顶/上家左），完整支持一炮多响
 */
export function CutInBanner({ cutIns, selfSeat }: { cutIns: ActiveCutIn[]; selfSeat: number }) {
  const validEntries: CutInEntry[] = cutIns
    .map((item) => {
      const imgUrl = getHitCutInArt(item.heroId, item.kind, item.heroSkillId);
      if (!imgUrl) return null;
      return {
        item,
        imgUrl,
        accent: getHeroArt(item.heroId).accentColor,
        direction: resolveCutInDirection(item.seat, selfSeat),
      };
    })
    .filter((entry): entry is CutInEntry => entry !== null);

  const isMultiRon =
    validEntries.length >= 2 &&
    validEntries.every((e) => e.item.kind === 'ron' || e.item.kind === 'tsumo');

  const selfEntries = validEntries.filter((e) => e.direction === 'self');
  const sideEntries = validEntries.filter((e) => e.direction !== 'self');
  const primarySelfAccent = selfEntries[0]?.accent ?? '#f59e0b';

  return (
    <>
      {/* 一炮双响 / 一炮三响 独立顶部徽章 */}
      <AnimatePresence>
        {isMultiRon && (
          <motion.div
            key="multi-ron-badge"
            initial={{ y: -24, opacity: 0, scale: 0.82 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -18, opacity: 0, scale: 0.9 }}
            className="pointer-events-none absolute left-1/2 top-[48px] z-50 -translate-x-1/2 border-2 border-white bg-gradient-to-r from-[#dc2626] via-[#f59e0b] to-[#dc2626] px-6 py-1 text-sm font-black italic tracking-[0.2em] text-white shadow-[5px_5px_0_#000]"
            style={{ transform: 'translateX(-50%) skewX(-10deg)' }}
          >
            <span style={{ transform: 'skewX(10deg)', display: 'inline-block' }}>
              {validEntries.length === 2 ? '一炮双响！' : '一炮三响！'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 自家动作：全屏居中极窄斜切能量带 + 角色破框横扫 */}
      <AnimatePresence>
        {selfEntries.length > 0 && (
          <motion.div
            key={`self-sweep-${selfEntries.map((e) => e.item.id).join('-')}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-none absolute inset-x-0 top-1/2 z-40 flex -translate-y-1/2 items-center justify-center overflow-visible"
          >
            <motion.div
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              exit={{ scaleY: 0 }}
              transition={{ duration: 0.18 }}
              className="absolute inset-x-0 h-[108px]"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${primarySelfAccent}d9 22%, #0a070be0 50%, ${primarySelfAccent}d9 78%, transparent 100%)`,
                clipPath: 'polygon(0 12%, 100% 0, 100% 88%, 0 100%)',
              }}
            >
              <div className="absolute inset-x-0 top-[10%] h-[2px] bg-white/90" />
              <div className="absolute inset-x-0 bottom-[10%] h-[2px] bg-amber-200/90" />
              <div className="p5-halftone-dark absolute inset-0 opacity-65" />
            </motion.div>

            <div className="relative z-10 flex items-center justify-center gap-6 px-6">
              {selfEntries.map(({ item, imgUrl, accent }) => (
                <motion.div
                  key={item.id}
                  initial={{ x: -180, opacity: 0, scale: 0.9 }}
                  animate={{ x: 0, opacity: 1, scale: 1 }}
                  exit={{ x: 160, opacity: 0, scale: 1.04 }}
                  transition={{ type: 'spring', stiffness: 270, damping: 24 }}
                  className="flex items-center gap-4"
                >
                  <img
                    src={imgUrl}
                    alt={`${item.actorName} ${item.label}`}
                    draggable={false}
                    className="h-[256px] w-auto object-contain"
                    style={{
                      filter: `drop-shadow(0 12px 24px rgba(0,0,0,0.92)) drop-shadow(0 0 18px ${accent}99)`,
                    }}
                  />
                  <SkewedActionTag
                    actorName={item.actorName}
                    label={item.label}
                    accent={accent}
                    align="left"
                  />
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 对手动作：无灰框，仅极窄动能斜带 + 破框立绘从对应方位飞入 */}
      <AnimatePresence>
        {sideEntries.map(({ item, imgUrl, accent, direction }) => {
          if (direction === 'right') {
            return (
              <motion.div
                key={item.id}
                initial={{ x: 300, opacity: 0, scale: 0.92 }}
                animate={{ x: 0, opacity: 1, scale: 1 }}
                exit={{ x: 260, opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 270, damping: 24 }}
                className="pointer-events-none absolute right-0 top-[44%] z-40 -translate-y-1/2"
              >
                <div className="relative flex items-center gap-3 pl-16 pr-5">
                  <KineticSlashRibbon accent={accent} heightClass="h-[88px]" flip={false} />
                  <SkewedActionTag
                    prefix="下家"
                    actorName={item.actorName}
                    label={item.label}
                    accent={accent}
                    align="right"
                  />
                  <img
                    src={imgUrl}
                    alt={`${item.actorName} ${item.label}`}
                    draggable={false}
                    className="relative z-10 h-[218px] w-auto object-contain"
                    style={{
                      filter: `drop-shadow(0 10px 22px rgba(0,0,0,0.92)) drop-shadow(0 0 16px ${accent}88)`,
                    }}
                  />
                </div>
              </motion.div>
            );
          }

          if (direction === 'left') {
            return (
              <motion.div
                key={item.id}
                initial={{ x: -300, opacity: 0, scale: 0.92 }}
                animate={{ x: 0, opacity: 1, scale: 1 }}
                exit={{ x: -260, opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 270, damping: 24 }}
                className="pointer-events-none absolute left-0 top-[44%] z-40 -translate-y-1/2"
              >
                <div className="relative flex items-center gap-3 pl-5 pr-16">
                  <KineticSlashRibbon accent={accent} heightClass="h-[88px]" flip={true} />
                  <img
                    src={imgUrl}
                    alt={`${item.actorName} ${item.label}`}
                    draggable={false}
                    className="relative z-10 h-[218px] w-auto object-contain"
                    style={{
                      filter: `drop-shadow(0 10px 22px rgba(0,0,0,0.92)) drop-shadow(0 0 16px ${accent}88)`,
                    }}
                  />
                  <SkewedActionTag
                    prefix="上家"
                    actorName={item.actorName}
                    label={item.label}
                    accent={accent}
                    align="left"
                  />
                </div>
              </motion.div>
            );
          }

          return (
            <motion.div
              key={item.id}
              initial={{ y: -220, opacity: 0, scale: 0.92 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -200, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 270, damping: 24 }}
              className={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 ${
                isMultiRon ? 'top-[94px]' : 'top-[42px]'
              }`}
            >
              <div className="relative flex items-center gap-4 px-12">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-1/2 h-[78px] -translate-y-1/2"
                  style={{
                    background: `linear-gradient(90deg, transparent 0%, ${accent}e0 22%, #0a070bc8 52%, ${accent}e0 78%, transparent 100%)`,
                    clipPath: 'polygon(4% 0, 96% 10%, 92% 100%, 0 90%)',
                  }}
                >
                  <div className="absolute inset-x-0 top-[14%] h-[2px] bg-white/85" />
                  <div className="absolute inset-x-0 bottom-[14%] h-[2px] bg-amber-200/80" />
                </div>
                <img
                  src={imgUrl}
                  alt={`${item.actorName} ${item.label}`}
                  draggable={false}
                  className="relative z-10 h-[196px] w-auto object-contain"
                  style={{
                    filter: `drop-shadow(0 10px 22px rgba(0,0,0,0.92)) drop-shadow(0 0 16px ${accent}88)`,
                  }}
                />
                <SkewedActionTag
                  prefix="对家"
                  actorName={item.actorName}
                  label={item.label}
                  accent={accent}
                  align="left"
                />
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </>
  );
}

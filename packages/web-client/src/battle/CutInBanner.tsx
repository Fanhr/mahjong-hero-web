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
 * 《雀魂》级动漫大招 / 鸣牌 / 和牌立绘定向切入层：
 * - 复用 KPL 全部 40 张英雄专属透明底 Hit 贴图（5 英雄 × 吃/碰/杠/胡/自摸/3技能）
 * - 自家动作（self）居中全屏横扫；对手动作严格从对应方位滑入（下家右侧 / 对家顶部 / 上家左侧）
 * - 支持「一炮多响」并发独立方位动画，零互相遮挡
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
    validEntries.length >= 2 && validEntries.every((e) => e.item.kind === 'ron' || e.item.kind === 'tsumo');

  const selfEntries = validEntries.filter((e) => e.direction === 'self');
  const sideEntries = validEntries.filter((e) => e.direction !== 'self');
  const primarySelfAccent = selfEntries[0]?.accent ?? '#f59e0b';

  return (
    <>
      {/* 一炮双响 / 一炮三响 独立顶部居中徽章 */}
      <AnimatePresence>
        {isMultiRon && (
          <motion.div
            key="multi-ron-badge"
            initial={{ y: -22, opacity: 0, scale: 0.85 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -18, opacity: 0, scale: 0.9 }}
            className="pointer-events-none absolute left-1/2 top-[46px] z-50 -translate-x-1/2 rounded-full border border-amber-300/90 bg-gradient-to-r from-rose-600 via-amber-500 to-rose-600 px-5 py-1 text-xs font-black tracking-widest text-white shadow-[0_0_24px_rgba(251,191,36,0.9)]"
          >
            {validEntries.length === 2 ? '一炮双响！' : '一炮三响！'}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 自家动作：全屏居中速度线横扫 */}
      <AnimatePresence>
        {selfEntries.length > 0 && (
          <motion.div
            key={`self-sweep-${selfEntries.map((e) => e.item.id).join('-')}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-none absolute inset-x-0 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center justify-center overflow-hidden"
          >
            <motion.div
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              exit={{ scaleY: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-x-0 h-48 bg-gradient-to-r from-transparent via-slate-950/90 to-transparent"
              style={{
                borderTop: `2px solid ${primarySelfAccent}cc`,
                borderBottom: `2px solid ${primarySelfAccent}cc`,
                boxShadow: `0 0 48px ${primarySelfAccent}55`,
              }}
            />
            <div className="relative z-10 flex items-center justify-center gap-6 px-6">
              {selfEntries.map(({ item, imgUrl, accent }) => (
                <motion.div
                  key={item.id}
                  initial={{ x: -160, opacity: 0, scale: 0.9 }}
                  animate={{ x: 0, opacity: 1, scale: 1 }}
                  exit={{ x: 140, opacity: 0, scale: 1.04 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  className="flex items-center gap-3"
                >
                  <img
                    src={imgUrl}
                    alt={`${item.actorName} ${item.label}`}
                    className="h-60 w-auto object-contain"
                    style={{
                      filter: `drop-shadow(0 12px 26px rgba(0,0,0,0.88)) drop-shadow(0 0 18px ${accent}55)`,
                    }}
                  />
                  <div className="block text-left">
                    <div className="text-xs font-extrabold tracking-widest" style={{ color: accent }}>
                      {item.actorName}
                    </div>
                    <div
                      className="mt-0.5 text-2xl font-black tracking-wider text-white"
                      style={{ textShadow: `0 2px 12px ${accent}bb` }}
                    >
                      {item.label}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 对手动作：按相对座位独立从右/上/左边缘滑入 */}
      <AnimatePresence>
        {sideEntries.map(({ item, imgUrl, accent, direction }) => {
          if (direction === 'right') {
            return (
              <motion.div
                key={item.id}
                initial={{ x: 280, opacity: 0, scale: 0.92 }}
                animate={{ x: 0, opacity: 1, scale: 1 }}
                exit={{ x: 240, opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                className="pointer-events-none absolute right-0 top-[44%] z-40 -translate-y-1/2"
              >
                <div
                  className="flex items-center gap-3 rounded-l-2xl bg-gradient-to-l from-slate-950/95 via-slate-950/90 to-transparent py-2 pl-10 pr-6 backdrop-blur-[2px]"
                  style={{
                    borderTop: `2px solid ${accent}cc`,
                    borderBottom: `2px solid ${accent}cc`,
                    borderLeft: `2px solid ${accent}cc`,
                    boxShadow: `0 0 36px ${accent}44`,
                  }}
                >
                  <div className="text-right">
                    <div className="text-xs font-extrabold tracking-widest" style={{ color: accent }}>
                      下家 · {item.actorName}
                    </div>
                    <div
                      className="mt-0.5 text-2xl font-black tracking-wider text-white"
                      style={{ textShadow: `0 2px 12px ${accent}bb` }}
                    >
                      {item.label}
                    </div>
                  </div>
                  <img
                    src={imgUrl}
                    alt={`${item.actorName} ${item.label}`}
                    className="h-52 w-auto object-contain"
                    style={{
                      filter: `drop-shadow(0 10px 22px rgba(0,0,0,0.9)) drop-shadow(0 0 16px ${accent}55)`,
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
                initial={{ x: -280, opacity: 0, scale: 0.92 }}
                animate={{ x: 0, opacity: 1, scale: 1 }}
                exit={{ x: -240, opacity: 0, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                className="pointer-events-none absolute left-0 top-[44%] z-40 -translate-y-1/2"
              >
                <div
                  className="flex items-center gap-3 rounded-r-2xl bg-gradient-to-r from-slate-950/95 via-slate-950/90 to-transparent py-2 pl-6 pr-10 backdrop-blur-[2px]"
                  style={{
                    borderTop: `2px solid ${accent}cc`,
                    borderBottom: `2px solid ${accent}cc`,
                    borderRight: `2px solid ${accent}cc`,
                    boxShadow: `0 0 36px ${accent}44`,
                  }}
                >
                  <img
                    src={imgUrl}
                    alt={`${item.actorName} ${item.label}`}
                    className="h-52 w-auto object-contain"
                    style={{
                      filter: `drop-shadow(0 10px 22px rgba(0,0,0,0.9)) drop-shadow(0 0 16px ${accent}55)`,
                    }}
                  />
                  <div className="text-left">
                    <div className="text-xs font-extrabold tracking-widest" style={{ color: accent }}>
                      上家 · {item.actorName}
                    </div>
                    <div
                      className="mt-0.5 text-2xl font-black tracking-wider text-white"
                      style={{ textShadow: `0 2px 12px ${accent}bb` }}
                    >
                      {item.label}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          }

          return (
            <motion.div
              key={item.id}
              initial={{ y: -200, opacity: 0, scale: 0.92 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -180, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              className={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 ${
                isMultiRon ? 'top-[88px]' : 'top-[44px]'
              }`}
            >
              <div
                className="flex items-center gap-3 rounded-b-2xl bg-gradient-to-b from-slate-950/95 via-slate-950/90 to-slate-950/75 px-8 py-2 backdrop-blur-[2px]"
                style={{
                  borderBottom: `2px solid ${accent}cc`,
                  borderLeft: `2px solid ${accent}cc`,
                  borderRight: `2px solid ${accent}cc`,
                  boxShadow: `0 0 36px ${accent}44`,
                }}
              >
                <img
                  src={imgUrl}
                  alt={`${item.actorName} ${item.label}`}
                  className="h-44 w-auto object-contain"
                  style={{
                    filter: `drop-shadow(0 10px 22px rgba(0,0,0,0.9)) drop-shadow(0 0 16px ${accent}55)`,
                  }}
                />
                <div className="text-left">
                  <div className="text-xs font-extrabold tracking-widest" style={{ color: accent }}>
                    对家 · {item.actorName}
                  </div>
                  <div
                    className="mt-0.5 text-2xl font-black tracking-wider text-white"
                    style={{ textShadow: `0 2px 12px ${accent}bb` }}
                  >
                    {item.label}
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </>
  );
}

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

/**
 * 《雀魂》级动漫大招 / 鸣牌 / 和牌立绘横扫切入层：
 * - 复用 KPL 全部 40 张英雄专属透明底 Hit 贴图（5 英雄 × 吃/碰/杠/胡/自摸/3技能）
 * - 支持「一炮多响」并发同屏展示（自家永远居主位，绝不被对手贴图覆盖）
 * - 按角色专属学院主题色渲染速度线与光晕（小幺烈焰红/汐金观澜蓝/咯哒琥珀金/澪静水绿/爱麻鹅学院紫）
 */
export function CutInBanner({ cutIns }: { cutIns: ActiveCutIn[] }) {
  const validItems = cutIns
    .map((item) => ({
      item,
      imgUrl: getHitCutInArt(item.heroId, item.kind, item.heroSkillId),
      accent: getHeroArt(item.heroId).accentColor,
    }))
    .filter((entry): entry is { item: ActiveCutIn; imgUrl: string; accent: string } => Boolean(entry.imgUrl));

  // 自家始终排在最左侧视觉主位，确保一炮多响时自己的英雄贴图最醒目
  const ordered = [...validItems].sort((a, b) => Number(b.item.isSelf) - Number(a.item.isSelf));
  const primaryAccent = ordered[0]?.accent ?? '#f59e0b';
  const isMultiRon =
    ordered.length >= 2 && ordered.every((e) => e.item.kind === 'ron' || e.item.kind === 'tsumo');

  return (
    <AnimatePresence>
      {ordered.length > 0 && (
        <motion.div
          key={ordered.map((e) => e.item.id).join('-')}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="pointer-events-none fixed inset-x-0 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center justify-center overflow-hidden"
        >
          {/* 速度线角色主题色条带 */}
          <motion.div
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            exit={{ scaleY: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-x-0 h-48 bg-gradient-to-r from-transparent via-slate-950/92 to-transparent"
            style={{
              borderTop: `2px solid ${primaryAccent}cc`,
              borderBottom: `2px solid ${primaryAccent}cc`,
              boxShadow: `0 0 48px ${primaryAccent}55`,
            }}
          />

          {/* 一炮双响 / 一炮三响 顶部徽章 */}
          {isMultiRon && (
            <motion.div
              initial={{ y: -18, opacity: 0, scale: 0.85 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              className="relative z-20 mb-1 rounded-full border border-amber-300/90 bg-gradient-to-r from-rose-600 via-amber-500 to-rose-600 px-4 py-0.5 text-xs font-black tracking-widest text-white shadow-[0_0_20px_rgba(251,191,36,0.85)]"
            >
              {ordered.length === 2 ? '一炮双响！' : '一炮三响！'}
            </motion.div>
          )}

          {/* 单个或并发多个角色立绘横扫 */}
          <div className="relative z-10 flex items-center justify-center gap-6 px-6">
            {ordered.map(({ item, imgUrl, accent }, idx) => (
              <motion.div
                key={item.id}
                initial={{ x: idx === 0 ? -160 : 160, opacity: 0, scale: 0.9 }}
                animate={{ x: 0, opacity: 1, scale: 1 }}
                exit={{ x: idx === 0 ? 140 : -140, opacity: 0, scale: 1.04 }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                className="flex items-center gap-3"
              >
                <img
                  src={imgUrl}
                  alt={`${item.actorName} ${item.label}`}
                  className={`${
                    ordered.length > 1 ? 'h-48 sm:h-52' : 'h-56 sm:h-60'
                  } w-auto object-contain`}
                  style={{
                    filter: `drop-shadow(0 12px 26px rgba(0,0,0,0.88)) drop-shadow(0 0 18px ${accent}55)`,
                  }}
                />
                <div className="hidden sm:block text-left">
                  <div
                    className="text-xs font-extrabold tracking-widest"
                    style={{ color: accent }}
                  >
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
  );
}

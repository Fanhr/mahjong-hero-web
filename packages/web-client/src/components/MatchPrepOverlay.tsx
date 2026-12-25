import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Star, Swords } from 'lucide-react';
import { formatX10, type LoginProto } from '@mahjong-web/shared';
import { getHeroArt, getHeroSkillIcon, P5_UI } from '../assets/assetMap.js';
import { sfx } from '../audio/sfxManager.js';
import { getHeroLore } from '../data/heroLore.js';
import {
  P5_HEADER_STRIP,
  P5_PANEL_FRAME,
  P5_PRIMARY_CTA,
  P5_SECONDARY_CTA,
} from '../styles/p5Theme.js';
import { GlossaryText } from './GlossaryText.js';

interface MatchPrepOverlayProps {
  heroes: LoginProto.HeroConfig[];
  initialHeroId: number;
  disabled?: boolean;
  onConfirmMatch: (heroId: number) => void;
  onClose: () => void;
}

function formatSkillBadge(sk: LoginProto.HeroConfig['skills'][number]): string {
  if (sk.passive) return '被动';
  if (sk.skillId === 1303) return '主动 · 6 HP';
  return sk.apCost > 0 ? `主动 · ${sk.apCost} AP` : '主动';
}

/**
 * 段位赛「出战角色预选」全屏界面（主流 PVP 选人范式 × P5R 红黑白斜切视觉规范）
 * - 左栏：4 名角色竖向斜切选人卡（上次出战提示 + 定位与星级）
 * - 中栏：大立绘聚焦舞台 + 超大暗纹 + 角色语录名牌
 * - 右栏：战备面板（基础属性 / 一句话定位 / 3 项专属技能）+ 锁定出战主按钮
 */
export function MatchPrepOverlay({
  heroes,
  initialHeroId,
  disabled = false,
  onConfirmMatch,
  onClose,
}: MatchPrepOverlayProps) {
  const playableHeroes = heroes.filter((h) => h.heroId >= 1 && h.heroId <= 4);
  const safeInitialId = playableHeroes.some((h) => h.heroId === initialHeroId)
    ? initialHeroId
    : playableHeroes[0]?.heroId ?? 3;

  const [draftHeroId, setDraftHeroId] = useState<number>(safeInitialId);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disabled) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, onClose]);

  const draftHero =
    playableHeroes.find((h) => h.heroId === draftHeroId) ?? playableHeroes[0] ?? heroes[0];
  const activeHeroId = draftHero?.heroId ?? 3;
  const art = getHeroArt(activeHeroId);
  const lore = getHeroLore(activeHeroId);

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-between overflow-hidden bg-[#090609] px-9 py-5 text-white select-none">
      {/* P5R 原版加载背景 + 猩红半调网点 + 横贯斜切动感暗带 */}
      <img
        src={P5_UI.loadingBg}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
      />
      <div
        aria-hidden="true"
        className="p5-halftone-crimson pointer-events-none absolute inset-0 opacity-65"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[12%] top-[36%] h-[230px] w-[124%] -rotate-[5deg] border-y-4 border-white/80 bg-[#0d0a0d]/80"
      />

      {/* ============ 顶部标题带 ============ */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="border-2 border-white bg-[#dc2626] px-6 py-2 shadow-[6px_6px_0_rgba(0,0,0,0.95)]"
            style={{ transform: 'skewX(-8deg)' }}
          >
            <div className="flex items-center gap-2.5" style={{ transform: 'skewX(8deg)' }}>
              <Swords className="h-6 w-6 text-amber-200" />
              <div>
                <div className="text-[11px] font-black italic tracking-[0.22em] text-amber-200">
                  MATCH PREP
                </div>
                <h2 className="text-2xl font-black italic leading-none tracking-wide text-white">
                  段位赛 · 出战角色预选
                </h2>
              </div>
            </div>
          </div>
          <span
            className="hidden border-2 border-white bg-white px-4 py-1 text-sm font-black italic text-[#0d0a0d] shadow-[4px_4px_0_#e11d48] sm:inline-block"
            style={{ transform: 'skewX(-8deg)' }}
          >
            <span className="inline-block" style={{ transform: 'skewX(8deg)' }}>
              4人血战 · 75 HP · 雀卡商店
            </span>
          </span>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            sfx.play('click', 0.65);
            onClose();
          }}
          className={`inline-flex h-[48px] items-center gap-2 px-6 text-sm italic disabled:opacity-45 ${P5_SECONDARY_CTA}`}
          style={{ transform: 'skewX(-8deg)' }}
        >
          <span className="inline-flex items-center gap-1.5" style={{ transform: 'skewX(8deg)' }}>
            <ArrowLeft className="h-4 w-4" />
            返回大厅
          </span>
        </button>
      </header>

      {/* ============ 主体 3 栏主流 PVP 选人布局 ============ */}
      <main className="relative z-20 flex min-h-0 flex-1 items-center gap-5 py-4">
        {/* 左栏：4 名角色竖向斜切选人卡 */}
        <aside className="flex w-[320px] shrink-0 flex-col gap-3">
          {playableHeroes.map((h) => {
            const hArt = getHeroArt(h.heroId);
            const hLore = getHeroLore(h.heroId);
            const selected = h.heroId === activeHeroId;
            const isLastUsed = h.heroId === safeInitialId;
            return (
              <button
                key={h.heroId}
                type="button"
                disabled={disabled}
                onClick={() => {
                  sfx.play('click', 0.78);
                  setDraftHeroId(h.heroId);
                }}
                className={`group relative flex h-[106px] w-full items-center gap-3.5 overflow-hidden border-2 px-3.5 text-left transition-all duration-150 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
                  selected
                    ? 'translate-x-2.5 border-white bg-[#170f15]/95 shadow-[8px_8px_0_rgba(225,29,72,0.95),0_0_24px_rgba(251,191,36,0.3)]'
                    : 'border-white/35 bg-[#0e0a0e]/85 hover:translate-x-1 hover:border-white/80 hover:bg-[#1a1118]/90'
                }`}
                style={{
                  transform: selected ? 'skewX(-6deg) translateX(10px)' : 'skewX(-6deg)',
                }}
              >
                {/* 左侧英雄主题色斜条 */}
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-2"
                  style={{ backgroundColor: hArt.accentColor }}
                />

                <div
                  className="relative ml-1 h-[74px] w-[74px] shrink-0 overflow-hidden rounded-lg border-2 bg-zinc-950"
                  style={{
                    borderColor: selected ? '#fbbf24' : 'rgba(255,255,255,0.45)',
                    transform: 'skewX(6deg)',
                  }}
                >
                  <img
                    src={hArt.avatar}
                    alt={h.name}
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1 pr-2" style={{ transform: 'skewX(6deg)' }}>
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-black italic text-white">{h.name}</span>
                    {selected && (
                      <span className="bg-amber-400 px-1.5 py-0.5 text-[10px] font-black italic tracking-wider text-[#0d0a0d]">
                        SELECTED
                      </span>
                    )}
                    {!selected && isLastUsed && (
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 ring-1 ring-amber-400/45">
                        上次出战
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs font-bold text-rose-200">
                    <span>{hLore.academyName}</span>
                    <span className="text-white/40">·</span>
                    <span className="text-amber-300">{hLore.archetype}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-0.5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${
                          i < hLore.difficulty
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </aside>

        {/* 中栏：大立绘聚焦舞台 + 超大暗纹 + 角色语录斜切名牌 */}
        <section className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end overflow-hidden">
          {/* 英雄主题色径向舞台光晕 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-6 rounded-full opacity-45 blur-3xl transition-colors duration-300"
            style={{
              background: `radial-gradient(circle, ${art.accentColor} 0%, transparent 70%)`,
            }}
          />

          {/* 巨大门派大字暗纹 */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[58%] font-serif text-[320px] font-black leading-none text-white/10 select-none"
          >
            {lore.watermarkChar}
          </span>

          {/* 斜切底板装饰 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 h-[420px] w-[390px] border-2 border-white/25 bg-[#120b12]/60"
            style={{ transform: 'skewX(-6deg)' }}
          />

          {/* 动态半身大立绘 */}
          <div className="relative z-10 flex h-[540px] w-full max-w-[520px] items-end justify-center pb-14">
            <AnimatePresence mode="wait">
              <motion.img
                key={activeHeroId}
                src={art.portraitHalf}
                alt={draftHero?.name ?? lore.name}
                draggable={false}
                initial={{ opacity: 0, x: 28, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.97 }}
                transition={{ duration: 0.2 }}
                className="h-full w-full object-contain object-bottom drop-shadow-[0_20px_40px_rgba(0,0,0,0.9)]"
              />
            </AnimatePresence>
          </div>

          {/* 底部悬浮名牌与语录带 */}
          <div
            className="absolute bottom-2 z-20 w-[92%] max-w-[500px] border-2 border-white bg-[#0d0a0d]/95 px-5 py-3 shadow-[8px_8px_0_rgba(0,0,0,0.95)]"
            style={{ transform: 'skewX(-6deg)' }}
          >
            <div style={{ transform: 'skewX(6deg)' }}>
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl font-black italic text-white">{draftHero?.name ?? lore.name}</span>
                  <span
                    className="px-2 py-0.5 text-xs font-black italic text-[#0d0a0d]"
                    style={{ backgroundColor: art.accentColor }}
                  >
                    {lore.title}
                  </span>
                </div>
                <span className="text-xs font-black text-amber-200">{lore.academyName} · {lore.archetype}</span>
              </div>
              <p className="mt-1.5 text-sm font-medium italic text-slate-200">
                {lore.quote}
              </p>
            </div>
          </div>
        </section>

        {/* 右栏：战术档案面板 + 锁定出战主按钮 */}
        <section className="flex h-full w-[500px] shrink-0 flex-col gap-3.5">
          <div className={`flex min-h-0 flex-1 flex-col overflow-hidden ${P5_PANEL_FRAME}`}>
            <div className={`flex shrink-0 items-center justify-between px-5 py-3 ${P5_HEADER_STRIP}`}>
              <span className="text-base font-black italic tracking-wide text-white">
                战术档案 · 专属能力
              </span>
              {draftHero && (
                <div className="flex items-center gap-2 font-mono text-xs font-black text-amber-200">
                  <span>HP {formatX10(draftHero.hpMaxX10)}</span>
                  <span className="text-white/40">|</span>
                  <span>
                    AP {draftHero.apInit}/{draftHero.apMax}
                  </span>
                </div>
              )}
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
              {/* 一句话战术定位摘要 */}
              <div className="shrink-0 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5">
                <div className="flex items-center justify-between text-xs font-black text-amber-300">
                  <span>战斗定位 · {lore.archetype}</span>
                  <span className="inline-flex items-center gap-1">
                    操作难度
                    <span className="inline-flex items-center gap-0.5">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3 w-3 ${
                            i < lore.difficulty
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-zinc-700'
                          }`}
                        />
                      ))}
                    </span>
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium leading-relaxed text-amber-50/95">
                  <GlossaryText text={lore.combatSummary} />
                </p>
              </div>

              {/* 3 项专属技能列表 */}
              <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
                {draftHero?.skills.map((sk) => {
                  const iconUrl = getHeroSkillIcon(sk.skillId, true);
                  return (
                    <div
                      key={sk.skillId}
                      className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-900/90 p-3"
                    >
                      {iconUrl && (
                        <img
                          src={iconUrl}
                          alt={sk.name}
                          className="h-12 w-12 shrink-0 rounded-lg border-2 border-[#d4a55a]/55 bg-[#0f0b0e] object-contain p-1 shadow-[3px_3px_0_rgba(0,0,0,0.85)]"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-white">{sk.name}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                              sk.passive
                                ? 'bg-zinc-800 text-slate-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {formatSkillBadge(sk)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-200">
                          <GlossaryText text={sk.desc} excludeTerms={[sk.name]} />
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 醒目锁定出战并开始匹配主按钮 */}
          <button
            type="button"
            disabled={disabled || !draftHero}
            onClick={() => {
              if (!draftHero) return;
              sfx.play('button', 0.95);
              onConfirmMatch(draftHero.heroId);
            }}
            className={`flex h-[68px] w-full shrink-0 items-center justify-center gap-3 text-2xl italic ${P5_PRIMARY_CTA}`}
            style={{ transform: 'skewX(-8deg)' }}
          >
            <span className="inline-flex items-center gap-2.5" style={{ transform: 'skewX(8deg)' }}>
              <Swords className="h-6 w-6 text-amber-200" />
              锁定【{draftHero?.name ?? lore.name}】· 开始匹配
            </span>
          </button>
        </section>
      </main>
    </div>
  );
}

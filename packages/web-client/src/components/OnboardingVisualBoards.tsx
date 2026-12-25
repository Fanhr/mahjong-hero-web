import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowRight, Sparkles, Star } from 'lucide-react';
import { CommonProto, type ServerCardRow } from '@mahjong-web/shared';
import { getHeroArt } from '../assets/assetMap.js';
import { SkillCardView } from '../battle/SkillCardView.js';
import { TileSprite } from '../battle/TileSprite.js';
import { useGameStore } from '../store/gameStore.js';
import { GlossaryTerm } from './GlossaryText.js';
import { makeDemoSuitRange, makeDemoTile } from './onboardingDemoTile.js';

export type BoardSceneId =
  | 'tiles_overview'
  | 'tiles_suits_honors'
  | 'hand_melds_anatomy'
  | 'win_formula'
  | 'yaku_showcase'
  | 'tenpai_explain'
  | 'ron_vs_tsumo'
  | 'queka_intro'
  | 'queka_schools'
  | 'hero_obtained';

const S = CommonProto.Suit;

function useCardMap(): Map<number, ServerCardRow> {
  const serverCards = useGameStore((s) => s.serverCards);
  return useMemo(() => {
    const map = new Map<number, ServerCardRow>();
    for (const row of serverCards) {
      map.set(row.id, row);
    }
    return map;
  }, [serverCards]);
}

function BoardFrame({
  badge,
  children,
}: {
  badge: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex h-[385px] w-full max-w-[840px] flex-col overflow-hidden border-[3px] border-white bg-[#0d0a0d]/95 px-5 py-4 shadow-[10px_10px_0_rgba(225,29,72,0.9)]">
      <div className="p5-halftone-crimson pointer-events-none absolute inset-0 opacity-20" />
      <div className="relative z-10 mb-2 flex shrink-0 items-center justify-between">
        <div className="-skew-x-12 border-2 border-white bg-[#dc2626] px-4 py-1 shadow-[3px_3px_0_rgba(0,0,0,0.9)]">
          <span className="inline-block skew-x-12 text-xs font-black tracking-widest text-amber-200">
            {badge}
          </span>
        </div>
        <span className="text-[11px] font-bold tracking-wider text-white/60">
          学院图解
        </span>
      </div>
      <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-center">
        {children}
      </div>
    </div>
  );
}

/** Page 12: 5 类牌总览（2 行语义排版：上排数牌 3 类，下排字牌 2 类，无裁切无幻化标） */
function TilesOverviewBoard() {
  const suitGroups = [
    { label: '万子', tiles: [makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 3, 0)] },
    { label: '条子', tiles: [makeDemoTile(S.SUIT_TIAO, 1, 0), makeDemoTile(S.SUIT_TIAO, 2, 0), makeDemoTile(S.SUIT_TIAO, 3, 0)] },
    { label: '筒子', tiles: [makeDemoTile(S.SUIT_TONG, 1, 0), makeDemoTile(S.SUIT_TONG, 2, 0), makeDemoTile(S.SUIT_TONG, 3, 0)] },
  ];
  const honorGroups = [
    { label: '风牌', tiles: [1, 2, 3, 4].map((r) => makeDemoTile(S.SUIT_HONOR, r, 0)) },
    { label: '箭牌', tiles: [5, 6, 7].map((r) => makeDemoTile(S.SUIT_HONOR, r, 0)) },
  ];

  const renderGroupCard = (
    g: { label: string; tiles: CommonProto.Tile[] },
    delayIdx: number,
  ) => (
    <motion.div
      key={g.label}
      initial={{ opacity: 1, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: delayIdx * 0.03, duration: 0.18 }}
      className="flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-zinc-950/75 px-3.5 py-2.5 shadow-lg"
    >
      <div className="flex items-end gap-1">
        {g.tiles.map((t, idx) => (
          <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" compact={false} />
        ))}
      </div>
      <div className="w-full border-t-2 border-amber-400/70 pt-1.5 text-center text-sm font-black tracking-wider text-amber-200">
        {g.label}
      </div>
    </motion.div>
  );

  return (
    <BoardFrame badge="认识麻将牌 · 五大种类">
      <div className="flex flex-col items-center gap-3">
        <div className="flex items-center justify-center gap-4">
          {suitGroups.map((g, gi) => renderGroupCard(g, gi))}
        </div>
        <div className="flex items-center justify-center gap-4">
          {honorGroups.map((g, gi) => renderGroupCard(g, gi + 3))}
        </div>
      </div>
      <p className="mt-3 text-center text-sm font-bold text-slate-200">
        每一种牌共有 4 张相同牌面，全副牌共 136 张。
      </p>
    </BoardFrame>
  );
}

/** Page 13: 数牌（1~9 万/条/筒）与字牌（风牌/箭牌）精准图解 */
function TilesSuitsHonorsBoard() {
  const wan = makeDemoSuitRange(S.SUIT_WAN);
  const tiao = makeDemoSuitRange(S.SUIT_TIAO);
  const tong = makeDemoSuitRange(S.SUIT_TONG);
  const winds = [1, 2, 3, 4].map((r) => makeDemoTile(S.SUIT_HONOR, r, 0));
  const dragons = [5, 6, 7].map((r) => makeDemoTile(S.SUIT_HONOR, r, 0));

  return (
    <BoardFrame badge="牌种分类 · 数牌与字牌">
      <div className="grid grid-cols-12 gap-5 px-1">
        {/* 左侧：数牌（1~9） */}
        <div className="col-span-8 space-y-2.5 border-r-2 border-white/20 pr-5">
          <div className="text-center text-base font-black italic tracking-wide text-amber-300">
            <GlossaryTerm term="数牌" />（1~9）
          </div>
          {[
            { label: '万子', tiles: wan },
            { label: '条子', tiles: tiao },
            { label: '筒子', tiles: tong },
          ].map((row) => (
            <div key={row.label} className="flex items-center gap-3">
              <span className="w-12 shrink-0 rounded bg-rose-600/80 py-1 text-center text-xs font-black text-white">
                {row.label}
              </span>
              <div className="flex items-end gap-0.5">
                {row.tiles.map((t, idx) => (
                  <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* 右侧：字牌 */}
        <div className="col-span-4 flex flex-col justify-center gap-4">
          <div className="text-center text-base font-black italic tracking-wide text-sky-300">
            <GlossaryTerm term="字牌" />（各 4 张）
          </div>
          <div className="space-y-2 rounded-xl border border-white/15 bg-zinc-950/75 p-3">
            <div className="text-xs font-black text-sky-200">
              <GlossaryTerm term="风牌" />
            </div>
            <div className="flex items-end gap-1">
              {winds.map((t, idx) => (
                <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />
              ))}
            </div>
          </div>
          <div className="space-y-2 rounded-xl border border-white/15 bg-zinc-950/75 p-3">
            <div className="text-xs font-black text-emerald-200">
              <GlossaryTerm term="箭牌" />
            </div>
            <div className="flex items-end gap-1">
              {dragons.map((t, idx) => (
                <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </BoardFrame>
  );
}

/** Page 19: 对子 / 刻子 / 顺子 / 杠子 → 面子 */
function HandMeldsAnatomyBoard() {
  const pair1 = [makeDemoTile(S.SUIT_HONOR, 3, 0), makeDemoTile(S.SUIT_HONOR, 3, 1)];
  const pair2 = [makeDemoTile(S.SUIT_WAN, 3, 0), makeDemoTile(S.SUIT_WAN, 3, 1)];
  const pon1 = [0, 1, 2].map((c) => makeDemoTile(S.SUIT_TONG, 5, c));
  const pon2 = [0, 1, 2].map((c) => makeDemoTile(S.SUIT_HONOR, 6, c));
  const chi1 = [6, 7, 8].map((r) => makeDemoTile(S.SUIT_WAN, r, 0));
  const chi2 = [2, 3, 4].map((r) => makeDemoTile(S.SUIT_TIAO, r, 0));
  const kan1 = [0, 1, 2, 3].map((c) => makeDemoTile(S.SUIT_TIAO, 6, c));

  return (
    <BoardFrame badge="牌型结构 · 对子与面子">
      <div className="space-y-2 px-2">
        {/* 对子 */}
        <div className="flex items-center gap-6 rounded-xl border border-amber-400/35 bg-amber-950/20 px-4 py-2">
          <div className="w-16 shrink-0 text-base font-black text-amber-300">
            <GlossaryTerm term="对子" />
          </div>
          <div className="flex items-end gap-5">
            <div className="flex items-end gap-0.5">
              {pair1.map((t, idx) => <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />)}
            </div>
            <div className="flex items-end gap-0.5">
              {pair2.map((t, idx) => <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />)}
            </div>
          </div>
          <span className="ml-auto text-sm font-bold text-slate-200">两张完全相同的牌</span>
        </div>

        {/* 面子三类 */}
        <div className="flex items-center gap-4 rounded-xl border border-emerald-400/35 bg-zinc-950/75 px-4 py-2.5">
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-5">
              <div className="w-16 shrink-0 text-base font-black text-emerald-300">
                <GlossaryTerm term="刻子" />
              </div>
              <div className="flex items-end gap-4">
                <div className="flex items-end gap-0.5">
                  {pon1.map((t, idx) => <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />)}
                </div>
                <div className="flex items-end gap-0.5">
                  {pon2.map((t, idx) => <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />)}
                </div>
              </div>
              <span className="ml-auto text-xs font-bold text-slate-300">三张相同</span>
            </div>

            <div className="flex items-center gap-5">
              <div className="w-16 shrink-0 text-base font-black text-emerald-300">
                <GlossaryTerm term="顺子" />
              </div>
              <div className="flex items-end gap-4">
                <div className="flex items-end gap-0.5">
                  {chi1.map((t, idx) => <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />)}
                </div>
                <div className="flex items-end gap-0.5">
                  {chi2.map((t, idx) => <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />)}
                </div>
              </div>
              <span className="ml-auto text-xs font-bold text-slate-300">同花色连续三张</span>
            </div>

            <div className="flex items-center gap-5">
              <div className="w-16 shrink-0 text-base font-black text-sky-300">
                <GlossaryTerm term="杠子" />
              </div>
              <div className="flex items-end gap-0.5">
                {kan1.map((t, idx) => <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />)}
              </div>
              <span className="ml-auto text-xs font-bold text-slate-300">四张相同</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 border-l-2 border-emerald-400/70 pl-4">
            <ArrowRight className="h-5 w-5 text-emerald-400" />
            <div className="rounded-lg border-2 border-emerald-300 bg-emerald-600/30 px-3.5 py-2 text-center">
              <div className="text-lg font-black text-white">
                <GlossaryTerm term="面子" />
              </div>
              <div className="text-[11px] font-bold text-emerald-200">统称</div>
            </div>
          </div>
        </div>
      </div>
    </BoardFrame>
  );
}

/** Page 20: 和牌 = 面子 × 4 + 对子 × 1 */
function WinFormulaBoard() {
  const groups = [
    { label: '顺子', tone: 'emerald', tiles: [1, 2, 3].map((r) => makeDemoTile(S.SUIT_WAN, r, 0)) },
    { label: '顺子', tone: 'emerald', tiles: [7, 8, 9].map((r) => makeDemoTile(S.SUIT_WAN, r, 0)) },
    { label: '刻子', tone: 'emerald', tiles: [0, 1, 2].map((c) => makeDemoTile(S.SUIT_TIAO, 2, c)) },
    { label: '刻子', tone: 'emerald', tiles: [0, 1, 2].map((c) => makeDemoTile(S.SUIT_HONOR, 2, c)) },
    { label: '对子', tone: 'amber', tiles: [0, 1].map((c) => makeDemoTile(S.SUIT_HONOR, 5, c)) },
  ] as const;

  const kanExample = [0, 1, 2, 3].map((c) => makeDemoTile(S.SUIT_TONG, 6, c));

  return (
    <BoardFrame badge="和牌标准形状">
      <div className="space-y-4">
        <div className="text-center text-2xl font-black italic tracking-wide text-white">
          和牌 = <span className="text-emerald-300">4 个面子</span> +{' '}
          <span className="text-amber-300">1 个对子</span>
        </div>

        <div className="flex flex-wrap items-start justify-center gap-3">
          {groups.map((g, gi) => (
            <motion.div
              key={gi}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: gi * 0.08 }}
              className="flex flex-col items-center gap-1.5"
            >
              <div className="flex items-end gap-0.5">
                {g.tiles.map((t, idx) => (
                  <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="sm" variant="flat" />
                ))}
              </div>
              <div
                className={`w-full border-t-2 pt-1 text-center text-xs font-black ${
                  g.tone === 'amber'
                    ? 'border-amber-400 text-amber-300'
                    : 'border-emerald-400 text-emerald-300'
                }`}
              >
                {g.label}
              </div>
            </motion.div>
          ))}
        </div>

        <div className="mx-auto flex w-fit items-center gap-3 rounded-xl border border-sky-400/40 bg-sky-950/30 px-4 py-2">
          <div className="flex items-end gap-0.5">
            {kanExample.map((t, idx) => (
              <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="xs" variant="flat" />
            ))}
          </div>
          <span className="text-sm font-bold text-sky-200">
            小提示：<GlossaryTerm term="杠子" />也算作 1 个<GlossaryTerm term="面子" />。
          </span>
        </div>
      </div>
    </BoardFrame>
  );
}

/** Page 21: 6 大常见经典番型展示（使用现版 3D 瓷牌，零幻化标） */
function YakuShowcaseBoard() {
  const examples: Array<{ name: string; fan: string; isYakuman?: boolean; tiles: CommonProto.Tile[] }> = [
    {
      name: '断幺',
      fan: '1 番',
      tiles: [
        makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 2, 1),
        makeDemoTile(S.SUIT_WAN, 6, 0), makeDemoTile(S.SUIT_WAN, 7, 0), makeDemoTile(S.SUIT_WAN, 8, 0),
        makeDemoTile(S.SUIT_TIAO, 2, 0), makeDemoTile(S.SUIT_TIAO, 3, 0), makeDemoTile(S.SUIT_TIAO, 4, 0),
        makeDemoTile(S.SUIT_TIAO, 5, 0), makeDemoTile(S.SUIT_TIAO, 5, 1), makeDemoTile(S.SUIT_TIAO, 5, 2),
        makeDemoTile(S.SUIT_TONG, 4, 0), makeDemoTile(S.SUIT_TONG, 4, 1), makeDemoTile(S.SUIT_TONG, 4, 2),
      ],
    },
    {
      name: '对对和',
      fan: '2 番',
      tiles: [
        makeDemoTile(S.SUIT_WAN, 5, 0), makeDemoTile(S.SUIT_WAN, 5, 1),
        makeDemoTile(S.SUIT_WAN, 6, 0), makeDemoTile(S.SUIT_WAN, 6, 1), makeDemoTile(S.SUIT_WAN, 6, 2),
        makeDemoTile(S.SUIT_TIAO, 3, 0), makeDemoTile(S.SUIT_TIAO, 3, 1), makeDemoTile(S.SUIT_TIAO, 3, 2),
        makeDemoTile(S.SUIT_TIAO, 8, 0), makeDemoTile(S.SUIT_TIAO, 8, 1), makeDemoTile(S.SUIT_TIAO, 8, 2),
        makeDemoTile(S.SUIT_TONG, 7, 0), makeDemoTile(S.SUIT_TONG, 7, 1), makeDemoTile(S.SUIT_TONG, 7, 2),
      ],
    },
    {
      name: '七对子',
      fan: '2 番',
      tiles: [
        makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 1, 1),
        makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 2, 1),
        makeDemoTile(S.SUIT_TIAO, 2, 0), makeDemoTile(S.SUIT_TIAO, 2, 1),
        makeDemoTile(S.SUIT_TONG, 3, 0), makeDemoTile(S.SUIT_TONG, 3, 1),
        makeDemoTile(S.SUIT_HONOR, 1, 0), makeDemoTile(S.SUIT_HONOR, 1, 1),
        makeDemoTile(S.SUIT_HONOR, 2, 0), makeDemoTile(S.SUIT_HONOR, 2, 1),
        makeDemoTile(S.SUIT_HONOR, 3, 0), makeDemoTile(S.SUIT_HONOR, 3, 1),
      ],
    },
    {
      name: '混一色',
      fan: '3 番',
      tiles: [
        makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 3, 0),
        makeDemoTile(S.SUIT_WAN, 3, 1), makeDemoTile(S.SUIT_WAN, 4, 0), makeDemoTile(S.SUIT_WAN, 4, 1),
        makeDemoTile(S.SUIT_WAN, 5, 0), makeDemoTile(S.SUIT_WAN, 5, 1), makeDemoTile(S.SUIT_WAN, 6, 0),
        makeDemoTile(S.SUIT_WAN, 7, 0), makeDemoTile(S.SUIT_WAN, 8, 0), makeDemoTile(S.SUIT_WAN, 9, 0),
        makeDemoTile(S.SUIT_HONOR, 6, 0), makeDemoTile(S.SUIT_HONOR, 6, 1),
      ],
    },
    {
      name: '清一色',
      fan: '6 番',
      tiles: [
        makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 2, 0), makeDemoTile(S.SUIT_WAN, 3, 0),
        makeDemoTile(S.SUIT_WAN, 4, 0), makeDemoTile(S.SUIT_WAN, 5, 0), makeDemoTile(S.SUIT_WAN, 6, 0),
        makeDemoTile(S.SUIT_WAN, 6, 1), makeDemoTile(S.SUIT_WAN, 7, 0), makeDemoTile(S.SUIT_WAN, 7, 1),
        makeDemoTile(S.SUIT_WAN, 8, 0), makeDemoTile(S.SUIT_WAN, 8, 1), makeDemoTile(S.SUIT_WAN, 9, 0),
        makeDemoTile(S.SUIT_WAN, 9, 1), makeDemoTile(S.SUIT_WAN, 9, 2),
      ],
    },
    {
      name: '大三元',
      fan: '役满',
      isYakuman: true,
      tiles: [
        makeDemoTile(S.SUIT_TONG, 1, 0), makeDemoTile(S.SUIT_TONG, 2, 0), makeDemoTile(S.SUIT_TONG, 3, 0),
        makeDemoTile(S.SUIT_TONG, 6, 0), makeDemoTile(S.SUIT_TONG, 6, 1),
        makeDemoTile(S.SUIT_HONOR, 5, 0), makeDemoTile(S.SUIT_HONOR, 5, 1), makeDemoTile(S.SUIT_HONOR, 5, 2),
        makeDemoTile(S.SUIT_HONOR, 6, 0), makeDemoTile(S.SUIT_HONOR, 6, 1), makeDemoTile(S.SUIT_HONOR, 6, 2),
        makeDemoTile(S.SUIT_HONOR, 7, 0), makeDemoTile(S.SUIT_HONOR, 7, 1), makeDemoTile(S.SUIT_HONOR, 7, 2),
      ],
    },
  ];

  return (
    <BoardFrame badge="常见番型 · 番数越高伤害越强">
      <div className="grid grid-cols-2 gap-2">
        {examples.map((ex) => (
          <div
            key={ex.name}
            className={`rounded-xl border p-2 ${
              ex.isYakuman
                ? 'border-amber-300/75 bg-amber-950/35'
                : 'border-white/15 bg-zinc-950/80'
            }`}
          >
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-black text-white">
                <GlossaryTerm term={ex.name} />
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-black ${
                  ex.isYakuman
                    ? 'bg-gradient-to-r from-amber-400 to-rose-500 text-[#0d0a0d]'
                    : 'bg-rose-600/80 text-white'
                }`}
              >
                {ex.fan}
              </span>
            </div>
            <div className="flex items-end overflow-hidden">
              {ex.tiles.map((t, idx) => (
                <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="xs" variant="flat" compact />
              ))}
            </div>
          </div>
        ))}
      </div>
    </BoardFrame>
  );
}

/** Page 27: 听牌与现版 Web 听牌提示浮窗 */
function TenpaiExplainBoard() {
  const hand = [
    makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 1, 1), makeDemoTile(S.SUIT_WAN, 1, 2),
    makeDemoTile(S.SUIT_WAN, 7, 0), makeDemoTile(S.SUIT_WAN, 8, 0), makeDemoTile(S.SUIT_WAN, 9, 0),
    makeDemoTile(S.SUIT_TIAO, 1, 0), makeDemoTile(S.SUIT_TIAO, 1, 1), makeDemoTile(S.SUIT_TIAO, 1, 2),
    makeDemoTile(S.SUIT_TIAO, 2, 0), makeDemoTile(S.SUIT_TIAO, 2, 1),
    makeDemoTile(S.SUIT_TONG, 2, 0), makeDemoTile(S.SUIT_TONG, 3, 0),
  ];
  const waitTiles = [
    { tile: makeDemoTile(S.SUIT_TONG, 1, 0), rem: 4 },
    { tile: makeDemoTile(S.SUIT_TONG, 4, 0), rem: 4 },
  ];

  return (
    <BoardFrame badge="听牌 · 只差最后一张">
      <div className="flex flex-col items-center gap-5">
        {/* 复刻 Web 版听牌提示浮窗（使用实景瓷牌组件） */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-5 rounded-2xl border-2 border-amber-400/80 bg-slate-950/95 px-6 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.85)]"
        >
          <div>
            <div className="text-base font-black text-amber-300">
              <GlossaryTerm term="听牌" />提示
            </div>
            <div className="font-mono text-xs font-bold text-emerald-300">等 2 种牌 · 余 8 张</div>
          </div>
          <div className="flex items-center gap-3">
            {waitTiles.map((w) => (
              <div key={w.tile.tileId} className="flex flex-col items-center">
                <TileSprite tile={w.tile} size="sm" variant="flat" compact={false} />
                <span className="mt-1 font-mono text-xs font-black text-amber-200">
                  余{w.rem}
                </span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* 13 张手牌 + 二筒/三筒箭头高亮 */}
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-end">
            {hand.map((t, idx) => (
              <TileSprite
                key={`${t.tileId}-${idx}`}
                tile={t}
                size="sm"
                variant="hand"
                compact
                separated={false}
                isLatest={idx >= 11}
              />
            ))}
          </div>
          <div className="flex w-full items-center justify-end gap-3 pr-1">
            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{ repeat: Infinity, duration: 1.2 }}
              className="flex items-center gap-1 rounded-full border border-amber-400/70 bg-amber-500/20 px-3 py-0.5 text-xs font-black text-amber-200"
            >
              <ArrowDown className="h-3.5 w-3.5 rotate-180" />
              二筒、三筒组成搭子：再来一筒或四筒就和牌！
            </motion.div>
          </div>
        </div>
      </div>
    </BoardFrame>
  );
}

/** Page 28: 荣和 vs 自摸对比演示 */
function RonVsTsumoBoard() {
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setPulse((p) => (p + 1) % 2), 1800);
    return () => window.clearInterval(id);
  }, []);

  const waitTile = makeDemoTile(S.SUIT_TONG, 1, 0);
  const sample = [
    makeDemoTile(S.SUIT_WAN, 1, 0), makeDemoTile(S.SUIT_WAN, 1, 1), makeDemoTile(S.SUIT_WAN, 1, 2),
    makeDemoTile(S.SUIT_WAN, 7, 0), makeDemoTile(S.SUIT_WAN, 8, 0), makeDemoTile(S.SUIT_WAN, 9, 0),
    makeDemoTile(S.SUIT_TIAO, 1, 0), makeDemoTile(S.SUIT_TIAO, 1, 1), makeDemoTile(S.SUIT_TIAO, 1, 2),
    makeDemoTile(S.SUIT_TIAO, 2, 0), makeDemoTile(S.SUIT_TIAO, 2, 1),
    makeDemoTile(S.SUIT_TONG, 2, 0), makeDemoTile(S.SUIT_TONG, 3, 0),
  ];

  return (
    <BoardFrame badge="和牌方式 · 荣和与自摸">
      <div className="space-y-4">
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-end">
            {sample.map((t, idx) => (
              <TileSprite key={`${t.tileId}-${idx}`} tile={t} size="xs" variant="flat" compact />
            ))}
          </div>
          <span className="text-xs font-bold text-slate-300">听牌状态：等待【一筒】或【四筒】</span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div
            className={`rounded-xl border-2 p-4 transition ${
              pulse === 0 ? 'border-rose-400 bg-rose-950/35' : 'border-white/20 bg-zinc-950/75'
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-lg font-black text-rose-300">
                <GlossaryTerm term="荣和" />
              </span>
              <span className="rounded bg-rose-600/80 px-2 py-0.5 text-[11px] font-bold text-white">
                点炮者受全伤
              </span>
            </div>
            <div className="flex items-center justify-center gap-3 py-2">
              <span className="text-sm font-bold text-slate-200">对手打出</span>
              <motion.div animate={{ x: pulse === 0 ? [0, 6, 0] : 0 }} transition={{ duration: 0.6 }}>
                <TileSprite tile={waitTile} size="md" variant="flat" compact={false} isLatest={pulse === 0} />
              </motion.div>
              <ArrowRight className="h-5 w-5 text-rose-400" />
              <span className="text-sm font-black text-amber-200">你荣和！</span>
            </div>
          </div>

          <div
            className={`rounded-xl border-2 p-4 transition ${
              pulse === 1 ? 'border-emerald-400 bg-emerald-950/35' : 'border-white/20 bg-zinc-950/75'
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-lg font-black text-emerald-300">
                <GlossaryTerm term="自摸" />
              </span>
              <span className="rounded bg-emerald-600/80 px-2 py-0.5 text-[11px] font-bold text-white">
                三家分摊总伤
              </span>
            </div>
            <div className="flex items-center justify-center gap-3 py-2">
              <span className="text-sm font-bold text-slate-200">自己摸到</span>
              <motion.div animate={{ y: pulse === 1 ? [-6, 0] : 0 }} transition={{ duration: 0.5 }}>
                <TileSprite tile={waitTile} size="md" variant="flat" compact={false} isLatest={pulse === 1} />
              </motion.div>
              <ArrowRight className="h-5 w-5 text-emerald-400" />
              <span className="text-sm font-black text-amber-200">你自摸！</span>
            </div>
          </div>
        </div>
      </div>
    </BoardFrame>
  );
}

/** Page 32: 现版 Web 标准化雀卡扇形亮相 */
function QuekaIntroBoard() {
  const cardMap = useCardMap();
  const showcaseIds = [3, 6, 9, 16, 20];
  const rotations = [-10, -5, 0, 5, 10];
  const yOffsets = [10, 4, 0, 4, 10];

  return (
    <BoardFrame badge="学院道具 · 雀卡登场">
      <div className="flex items-center justify-center py-1">
        <div className="flex items-center -space-x-3">
          {showcaseIds.map((cardId, idx) => (
            <motion.div
              key={cardId}
              initial={{ opacity: 0, y: 20, rotate: 0 }}
              animate={{ opacity: 1, y: yOffsets[idx], rotate: rotations[idx] }}
              transition={{ delay: idx * 0.08, duration: 0.35 }}
              className="relative transition-transform hover:z-30 hover:-translate-y-2"
              style={{ zIndex: idx === 2 ? 20 : 10 - Math.abs(idx - 2) }}
            >
              <SkillCardView cardId={cardId} card={cardMap.get(cardId)} size="sm" />
            </motion.div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-center text-sm font-bold text-amber-200">
        每位牌手拥有独立 20 张雀卡私池，合理搭配改变战局！
      </p>
    </BoardFrame>
  );
}

/** Page 33: 谋·战·御·运·生 五大流派现版 Web 雀卡展示 */
function QuekaSchoolsBoard() {
  const cardMap = useCardMap();
  const schools = [
    { cardId: 3, label: '谋', desc: '换牌调度', tone: 'text-purple-300 border-purple-400/70 bg-purple-950/50' },
    { cardId: 6, label: '战', desc: '进攻干扰', tone: 'text-rose-300 border-rose-400/70 bg-rose-950/50' },
    { cardId: 9, label: '御', desc: '护盾防御', tone: 'text-sky-300 border-sky-400/70 bg-sky-950/50' },
    { cardId: 16, label: '运', desc: '运势爆发', tone: 'text-amber-300 border-amber-400/70 bg-amber-950/50' },
    { cardId: 20, label: '生', desc: '续航回血', tone: 'text-emerald-300 border-emerald-400/70 bg-emerald-950/50' },
  ];

  return (
    <BoardFrame badge="五大类别 · 谋 战 御 运 生">
      <div className="grid grid-cols-5 gap-2">
        {schools.map((sc, idx) => (
          <motion.div
            key={sc.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.06 }}
            className="flex flex-col items-center gap-1.5"
          >
            <div className="flex h-[176px] items-start justify-center overflow-visible">
              <div className="origin-top scale-[0.92]">
                <SkillCardView cardId={sc.cardId} card={cardMap.get(sc.cardId)} size="sm" />
              </div>
            </div>
            <div className={`w-full rounded-lg border px-2 py-1 text-center ${sc.tone}`}>
              <div className="text-sm font-black leading-tight">{sc.label}系</div>
              <div className="text-[11px] font-bold leading-tight text-slate-200">{sc.desc}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </BoardFrame>
  );
}

/** Page 44: 咯哒搭档解锁（现版 Web 立绘 + P5R 庆祝舞台） */
function HeroObtainedBoard() {
  const geda = getHeroArt(3);

  return (
    <div className="relative flex h-[400px] w-full max-w-[920px] items-center justify-center overflow-hidden border-[3px] border-amber-300 bg-gradient-to-br from-[#3b0a18] via-[#120b12] to-[#2e1d06] shadow-[12px_12px_0_rgba(0,0,0,0.92)]">
      <div className="p5-halftone-crimson pointer-events-none absolute inset-0 opacity-40" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(251,191,36,0.35) 0%, rgba(225,29,72,0.18) 40%, transparent 72%)',
        }}
      />
      <motion.img
        src={geda.portraitHalf}
        alt="咯哒"
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="relative z-10 h-[390px] w-auto object-contain object-bottom drop-shadow-[0_18px_40px_rgba(0,0,0,0.92)]"
        draggable={false}
      />

      <motion.div
        initial={{ opacity: 0, x: -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.15, duration: 0.35 }}
        className="relative z-20 -ml-6 flex flex-col items-start gap-3"
      >
        <div className="-skew-x-12 border-2 border-white bg-gradient-to-r from-[#dc2626] via-[#e11d48] to-[#f59e0b] px-5 py-1.5 shadow-[5px_5px_0_rgba(0,0,0,0.95)]">
          <span className="inline-flex skew-x-12 items-center gap-1.5 text-sm font-black tracking-widest text-white">
            <Sparkles className="h-4 w-4 text-amber-200" />
            搭档加入
          </span>
        </div>
        <div className="text-5xl font-black italic tracking-tight text-white drop-shadow-[4px_4px_0_#000]">
          咯哒
        </div>
        <div className="rounded-lg border border-amber-300/75 bg-black/75 px-3.5 py-1.5 text-sm font-bold text-amber-200">
          山鸣学院 · 冲锋鸡 / 生蛋 / 翻鸡
        </div>
        <div className="flex items-center gap-1 text-amber-300">
          <Star className="h-4 w-4 fill-amber-300" />
          <Star className="h-4 w-4 fill-amber-300" />
        </div>
      </motion.div>
    </div>
  );
}

export function OnboardingVisualBoards({ scene }: { scene: BoardSceneId }) {
  switch (scene) {
    case 'tiles_overview':
      return <TilesOverviewBoard />;
    case 'tiles_suits_honors':
      return <TilesSuitsHonorsBoard />;
    case 'hand_melds_anatomy':
      return <HandMeldsAnatomyBoard />;
    case 'win_formula':
      return <WinFormulaBoard />;
    case 'yaku_showcase':
      return <YakuShowcaseBoard />;
    case 'tenpai_explain':
      return <TenpaiExplainBoard />;
    case 'ron_vs_tsumo':
      return <RonVsTsumoBoard />;
    case 'queka_intro':
      return <QuekaIntroBoard />;
    case 'queka_schools':
      return <QuekaSchoolsBoard />;
    case 'hero_obtained':
      return <HeroObtainedBoard />;
  }
}

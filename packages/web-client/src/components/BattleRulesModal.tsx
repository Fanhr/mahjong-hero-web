import { useState } from 'react';
import { BookOpen, Flame, Shield, Swords, Trophy, X } from 'lucide-react';
import { CommonProto } from '@mahjong-web/shared';
import { TileSprite } from '../battle/TileSprite.js';

type RuleTab = 'basics' | 'turn' | 'skills' | 'yaku';

interface BattleRulesModalProps {
  onClose: () => void;
}

function makeDemoTile(suit: CommonProto.Suit, rank: number, idx: number): CommonProto.Tile {
  const base =
    suit === CommonProto.Suit.SUIT_WAN
      ? 0
      : suit === CommonProto.Suit.SUIT_TONG
        ? 9
        : suit === CommonProto.Suit.SUIT_TIAO
          ? 18
          : 27;
  const kind = base + (rank - 1);
  return CommonProto.Tile.create({ tileId: kind * 4 + (idx % 4), suit, rank });
}

interface YakuExample {
  name: string;
  fan: string;
  desc: string;
  tiles: Array<[CommonProto.Suit, number]>;
}

const S = CommonProto.Suit;
const H = CommonProto.HonorRank;

const YAKU_EXAMPLES: YakuExample[] = [
  {
    name: '断幺九',
    fan: '1 番',
    desc: '手牌全部由 2~8 的数牌组成，不含 1、9 与字牌。',
    tiles: [
      [S.SUIT_WAN, 2], [S.SUIT_WAN, 3], [S.SUIT_WAN, 4],
      [S.SUIT_TONG, 4], [S.SUIT_TONG, 5], [S.SUIT_TONG, 6],
      [S.SUIT_TIAO, 3], [S.SUIT_TIAO, 4], [S.SUIT_TIAO, 5],
      [S.SUIT_TIAO, 6], [S.SUIT_TIAO, 7], [S.SUIT_TIAO, 8],
      [S.SUIT_WAN, 5], [S.SUIT_WAN, 5],
    ],
  },
  {
    name: '碰碰胡',
    fan: '2 番',
    desc: '由 4 组刻子（或杠子）与 1 对将牌组成，可吃碰杠副露。',
    tiles: [
      [S.SUIT_WAN, 2], [S.SUIT_WAN, 2], [S.SUIT_WAN, 2],
      [S.SUIT_TONG, 5], [S.SUIT_TONG, 5], [S.SUIT_TONG, 5],
      [S.SUIT_TIAO, 8], [S.SUIT_TIAO, 8], [S.SUIT_TIAO, 8],
      [S.SUIT_HONOR, H.HONOR_ZHONG], [S.SUIT_HONOR, H.HONOR_ZHONG], [S.SUIT_HONOR, H.HONOR_ZHONG],
      [S.SUIT_WAN, 9], [S.SUIT_WAN, 9],
    ],
  },
  {
    name: '七对子',
    fan: '2 番',
    desc: '门前清状态下集齐 7 组不同的对子即可和牌。',
    tiles: [
      [S.SUIT_WAN, 1], [S.SUIT_WAN, 1], [S.SUIT_WAN, 6], [S.SUIT_WAN, 6],
      [S.SUIT_TONG, 3], [S.SUIT_TONG, 3], [S.SUIT_TONG, 7], [S.SUIT_TONG, 7],
      [S.SUIT_TIAO, 2], [S.SUIT_TIAO, 2], [S.SUIT_TIAO, 9], [S.SUIT_TIAO, 9],
      [S.SUIT_HONOR, H.HONOR_FA], [S.SUIT_HONOR, H.HONOR_FA],
    ],
  },
  {
    name: '混一色',
    fan: '3 番',
    desc: '手牌仅由同一种数牌（万/筒/条）与字牌构成（副露减 1 番）。',
    tiles: [
      [S.SUIT_TONG, 1], [S.SUIT_TONG, 2], [S.SUIT_TONG, 3],
      [S.SUIT_TONG, 4], [S.SUIT_TONG, 5], [S.SUIT_TONG, 6],
      [S.SUIT_TONG, 7], [S.SUIT_TONG, 8], [S.SUIT_TONG, 9],
      [S.SUIT_HONOR, H.HONOR_EAST], [S.SUIT_HONOR, H.HONOR_EAST], [S.SUIT_HONOR, H.HONOR_EAST],
      [S.SUIT_HONOR, H.HONOR_BAI], [S.SUIT_HONOR, H.HONOR_BAI],
    ],
  },
  {
    name: '清一色',
    fan: '6 番',
    desc: '全部 14 张手牌均为同一种数牌，高爆发大牌（副露减 1 番）。',
    tiles: [
      [S.SUIT_TIAO, 1], [S.SUIT_TIAO, 2], [S.SUIT_TIAO, 3],
      [S.SUIT_TIAO, 3], [S.SUIT_TIAO, 4], [S.SUIT_TIAO, 5],
      [S.SUIT_TIAO, 5], [S.SUIT_TIAO, 6], [S.SUIT_TIAO, 7],
      [S.SUIT_TIAO, 7], [S.SUIT_TIAO, 8], [S.SUIT_TIAO, 9],
      [S.SUIT_TIAO, 2], [S.SUIT_TIAO, 2],
    ],
  },
  {
    name: '大三元',
    fan: '役满',
    desc: '集齐「中、发、白」三组刻子，触发超高额终结伤害。',
    tiles: [
      [S.SUIT_HONOR, H.HONOR_ZHONG], [S.SUIT_HONOR, H.HONOR_ZHONG], [S.SUIT_HONOR, H.HONOR_ZHONG],
      [S.SUIT_HONOR, H.HONOR_FA], [S.SUIT_HONOR, H.HONOR_FA], [S.SUIT_HONOR, H.HONOR_FA],
      [S.SUIT_HONOR, H.HONOR_BAI], [S.SUIT_HONOR, H.HONOR_BAI], [S.SUIT_HONOR, H.HONOR_BAI],
      [S.SUIT_WAN, 4], [S.SUIT_WAN, 5], [S.SUIT_WAN, 6],
      [S.SUIT_TONG, 8], [S.SUIT_TONG, 8],
    ],
  },
  {
    name: '国士无双',
    fan: '役满',
    desc: '集齐全部 13 种幺九牌（1/9 万筒条 + 东南西北中发白）外加其中任意一张作对子。',
    tiles: [
      [S.SUIT_WAN, 1], [S.SUIT_WAN, 9], [S.SUIT_TONG, 1], [S.SUIT_TONG, 9],
      [S.SUIT_TIAO, 1], [S.SUIT_TIAO, 9], [S.SUIT_HONOR, H.HONOR_EAST],
      [S.SUIT_HONOR, H.HONOR_SOUTH], [S.SUIT_HONOR, H.HONOR_WEST], [S.SUIT_HONOR, H.HONOR_NORTH],
      [S.SUIT_HONOR, H.HONOR_ZHONG], [S.SUIT_HONOR, H.HONOR_FA], [S.SUIT_HONOR, H.HONOR_BAI],
      [S.SUIT_HONOR, H.HONOR_ZHONG],
    ],
  },
];

/**
 * 玩家视角的《战斗规则》标准固定尺寸手册（620×880px，无任何开发设计内部稿/公式杂项）：
 * 分为「血战与胜负」「回合与安全牌」「AP 与技能」「常见番种」4 个标签页。
 */
export function BattleRulesModal({ onClose }: BattleRulesModalProps) {
  const [tab, setTab] = useState<RuleTab>('basics');

  const tabs: Array<{ id: RuleTab; label: string; icon: typeof BookOpen }> = [
    { id: 'basics', label: '血战与胜负', icon: Trophy },
    { id: 'turn', label: '回合与安全牌', icon: Shield },
    { id: 'skills', label: 'AP 与技能卡', icon: Flame },
    { id: 'yaku', label: '常见番种一览', icon: BookOpen },
  ];

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="flex h-[640px] w-[1120px] flex-col overflow-hidden rounded-3xl border-2 border-rose-500 bg-zinc-950/95 shadow-[0_0_50px_rgba(244,63,94,0.35)] backdrop-blur-xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-gradient-to-r from-rose-950/70 via-zinc-950 to-zinc-950 px-6 py-4">
          <div className="flex items-center gap-3">
            <Swords className="h-6 w-6 text-rose-400" />
            <h3 className="text-xl font-black tracking-wide text-white">战斗规则手册</h3>
            <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-300">
              学院实战指南
            </span>
          </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
        </div>

        {/* Tab Bar */}
        <div className="flex shrink-0 gap-2 border-b border-zinc-800 bg-zinc-900/80 px-5 py-2.5 backdrop-blur-md">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-base font-bold transition ${
                tab === id
                  ? 'border-rose-400 bg-rose-600/25 text-white shadow-[0_0_14px_rgba(244,63,94,0.35)]'
                  : 'border-zinc-800 bg-zinc-900 text-slate-400 hover:border-zinc-700 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Fixed-Height Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'basics' && (
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2.5 backdrop-blur-md">
                <h4 className="text-base font-black text-amber-300">1. 血战到底 · 扣血淘汰制</h4>
                <p className="text-sm leading-relaxed text-slate-100">
                  4 名学院雀士同台竞技，每人初始拥有 <b className="text-amber-300">75 点血量（HP）</b>。每次和牌会对对手造成伤害——
                  <b className="text-white">荣和</b>精准打击点炮者，<b className="text-white">自摸</b>则向所有仍在场的对手造成伤害。
                </p>
                <p className="text-sm leading-relaxed text-slate-100">
                  血量降至 0 以下即刻出局淘汰，其余存活者继续血战，直至场上仅剩最后 1 名胜者！
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2.5 backdrop-blur-md">
                <h4 className="text-base font-black text-emerald-300">2. 和牌连战与上贡机制</h4>
                <p className="text-sm leading-relaxed text-slate-100">
                  单次和牌不会立刻结束本局！和牌后对手可向和牌者上贡 1 张手牌供其选择是否交换，随后继续留在牌桌上作战，直到淘汰分出胜负或牌山摸空。
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2.5 backdrop-blur-md">
                <h4 className="text-base font-black text-sky-300">3. 番数越高 · 伤害越炸裂</h4>
                <p className="text-sm leading-relaxed text-slate-100">
                  基础和牌即可造成保底伤害；凑出断幺九、碰碰胡、七对子、清一色或役满等高番牌型，再配合英雄专属技与增伤雀卡，能一举打出扭转战局的爆发伤害。
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2.5 backdrop-blur-md">
                <h4 className="text-base font-black text-rose-300">4. 牌山摸空与荒牌流局</h4>
                <p className="text-sm leading-relaxed text-slate-100">
                  若牌山余牌全部摸完仍有多名雀士存活，则本局荒牌，自动洗牌进入下一局并轮转庄家与门风，所有人的当前 HP 会延续到下一局继续决战。
                </p>
              </div>
            </div>
          )}

          {tab === 'turn' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 backdrop-blur-md">
                <h4 className="mb-3 text-sm font-black text-amber-300">标准回合流程（5 步走）</h4>
                <div className="grid grid-cols-5 gap-2.5">
                  {[
                    { step: '01', title: '雀卡商店（异步）', desc: '开局及每次自己回合结束后刷新 3 张候选，点击右下角「雀卡商店」随时 3 选 1 或 1 AP 重抽，不打断出牌' },
                    { step: '02', title: '回合回复', desc: '轮到自己自动回复 1 点 AP（上限 5 点），结算持续效果' },
                    { step: '03', title: '技能阶段', desc: '先用备用雀卡或英雄主动技加速听牌，完毕后进入摸牌' },
                    { step: '04', title: '摸牌 / 标安全牌', desc: '摸入第 14 张新牌；可标记最多 4 张安全牌保护核心手牌' },
                    { step: '05', title: '切牌与响应', desc: '双击或点「切出」打牌；他家可触发吃/碰/杠/荣和' },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="rounded-xl border border-zinc-700/80 bg-zinc-950/90 p-3 space-y-1"
                    >
                      <span className="text-sm font-black text-rose-400">第 {Number(item.step)} 步</span>
                      <div className="text-sm font-black text-white">{item.title}</div>
                      <p className="text-xs leading-relaxed text-slate-200">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-950/75 via-zinc-900/90 to-zinc-950/95 p-5 space-y-2 backdrop-blur-md">
                  <h4 className="text-base font-black text-amber-200">什么是「安全牌」？</h4>
                  <p className="text-sm leading-relaxed text-slate-100">
                    切牌前点击「安全牌」按钮或直接<b>右键手牌</b>，最多可将 4 张关键手牌加上金盾保护。带有金盾的安全牌免疫对手的换牌与验牌技能，助你稳稳守住听牌张！
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-400/45 bg-gradient-to-br from-emerald-950/75 via-zinc-900/90 to-zinc-950/95 p-5 space-y-2 backdrop-blur-md">
                  <h4 className="text-base font-black text-emerald-200">快捷操作小贴士</h4>
                  <ul className="space-y-1.5 text-sm text-slate-100 list-disc pl-4">
                    <li><b>单击抬牌 / 双击切牌</b>：鼠标悬停在带「听」金标的牌上可查看听牌种类与剩余枚数。</li>
                    <li><b>点击左下自身头像</b>：随时弹出角色专属表情包互动。</li>
                    <li><b>鼠标悬浮任意头像</b>：随时查看自己或对手的英雄技能说明。</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {tab === 'skills' && (
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2 backdrop-blur-md">
                <h4 className="text-base font-black text-amber-300">AP 能量机制</h4>
                <p className="text-sm leading-relaxed text-slate-100">
                  每次轮到你的回合开始时，自动获得 1 点 AP（上限 5 点）。发动雀卡、英雄主动技或在「雀卡商店」刷新候选卡均需消耗对应 AP，合理规划节奏是取胜关键。
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2 backdrop-blur-md">
                <h4 className="text-base font-black text-rose-300">英雄专属流派</h4>
                <ul className="space-y-1.5 text-sm leading-relaxed text-slate-100">
                  <li><b className="text-rose-300">小幺（川麻定缺）</b>：换三张定缺、高攻强压，主打快节奏猛攻。</li>
                  <li><b className="text-sky-300">汐金（闽麻炼金）</b>：操控「金」牌百搭与三金倒，擅长反制抢牌。</li>
                  <li><b className="text-amber-300">咯哒（贵州捉鸡）</b>：冲锋鸡全场爆伤、翻鸡与生蛋回 AP。</li>
                  <li><b className="text-emerald-300">澪（日麻立直）</b>：立直锁定与防守减伤，后手爆发极强。</li>
                </ul>
              </div>

              <div className="col-span-2 rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2.5 backdrop-blur-md">
                <h4 className="text-base font-black text-sky-300">五大系别技能雀卡（备用区上限 3 张）</h4>
                <div className="grid grid-cols-5 gap-3 text-sm">
                  {[
                    { name: '谋系', color: 'text-violet-300', desc: '换牌、重开、控牌山，主动重塑手牌结构' },
                    { name: '战系', color: 'text-rose-300', desc: '增伤、易伤、破防，让和牌一击必杀' },
                    { name: '御系', color: 'text-sky-300', desc: '护盾、保镖、锁血，化解对手致命攻势' },
                    { name: '运系', color: 'text-amber-300', desc: '回 AP、亢奋、摸宝，抢占先手资源优势' },
                    { name: '生系', color: 'text-emerald-300', desc: '回血、愈生、续航，稳住血线反打' },
                  ].map((cat) => (
                    <div key={cat.name} className="rounded-xl border border-zinc-700/80 bg-zinc-950/90 p-2.5">
                      <div className={`font-black ${cat.color}`}>{cat.name}</div>
                      <p className="mt-1 leading-relaxed text-slate-200">{cat.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'yaku' && (
            <div className="space-y-3">
              {YAKU_EXAMPLES.map((yk) => (
                <div
                  key={yk.name}
                  className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-3.5 space-y-2 backdrop-blur-md"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-white">{yk.name}</span>
                      <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono text-xs font-black text-amber-300">
                        {yk.fan}
                      </span>
                    </div>
                    <span className="text-sm text-slate-300">{yk.desc}</span>
                  </div>
                  <div className="flex flex-wrap items-center pt-1">
                    {yk.tiles.map(([suit, rank], idx) => (
                      <TileSprite
                        key={idx}
                        tile={makeDemoTile(suit, rank, idx)}
                        size="md"
                        variant="flat"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

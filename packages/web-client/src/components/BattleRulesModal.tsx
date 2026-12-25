import { useMemo, useState } from 'react';
import { BookOpen, Flame, Shield, Sparkles, Swords, Trophy, X } from 'lucide-react';
import { CommonProto } from '@mahjong-web/shared';
import { getStatusIcon } from '../assets/assetMap.js';
import { TileSprite } from '../battle/TileSprite.js';
import {
  COMPLETE_YAKU_LIST,
  DAMAGE_TIER_TABLE,
  STATUS_CODEX_LIST,
  type YakuTier,
} from '../data/rulesCodex.js';
import { MENU_SCRIM_MODAL, P5_HEADER_STRIP, P5_PANEL_FRAME } from '../styles/p5Theme.js';
import { GlossaryTerm, GlossaryText } from './GlossaryText.js';

type RuleTab = 'basics' | 'turn' | 'skills' | 'statuses' | 'yaku';
type YakuFilter = 'all' | '1han' | '2han' | '3to6han' | 'yakuman' | 'double_special';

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

const YAKU_FILTER_OPTIONS: ReadonlyArray<{ id: YakuFilter; label: string }> = [
  { id: 'all', label: '全部番种' },
  { id: '1han', label: '1 番' },
  { id: '2han', label: '2 番' },
  { id: '3to6han', label: '3~6 番' },
  { id: 'yakuman', label: '役满' },
  { id: 'double_special', label: '双倍役满 & 彩蛋' },
];

function matchYakuFilter(tier: YakuTier, filter: YakuFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'double_special') return tier === 'double_yakuman' || tier === 'special';
  return tier === filter;
}

const HERO_GUIDE_LIST: ReadonlyArray<{
  name: string;
  academy: string;
  colorClass: string;
  skills: ReadonlyArray<{ label: string; type: string; desc: string }>;
}> = [
  {
    name: '小幺',
    academy: '烈焰学院',
    colorClass: 'text-rose-300',
    skills: [
      { label: '挑食', type: '被动', desc: '无法「吃」；对手吃自己的弃牌时，己方立刻 +1 AP。' },
      { label: '定缺', type: '被动 · 开局', desc: '开局指定 1 名对手各选 3 张同花色互换，随后自选 1 门缺门花色；持有缺门期间不可和牌。' },
      { label: '雄辩', type: '主动 · 1 AP', desc: '己方开杠（任意类型）时，对所有对手造成 6 点直接伤害。' },
    ],
  },
  {
    name: '汐金',
    academy: '观澜学院',
    colorClass: 'text-sky-300',
    skills: [
      { label: '爱拼才会赢', type: '被动', desc: '每局随机指定 1 种牌为己方「金」；持有金期间只能自摸，持满 3 张金可触发换牌与全场 6 点直伤。' },
      { label: '夺金', type: '主动 · 2 AP', desc: '他家打出己方「金」时，用 1 张手牌换回弃牌区的金，并重新触发响应窗口。' },
      { label: '炼金', type: '主动 · 1~2 AP', desc: '技能阶段每花 1 AP 可将手中 1 张「金」（最多 2 张）幻化为任意牌种，本局有效。' },
    ],
  },
  {
    name: '咯哒',
    academy: '山鸣学院',
    colorClass: 'text-amber-300',
    skills: [
      { label: '冲锋鸡', type: '被动', desc: '每局首张被切出的「一条」若由自己切出且未被鸣走，对全体对手造成 6 点直伤；否则自己受 6 点直伤。' },
      { label: '翻鸡', type: '主动 · 1 AP', desc: '造成或受到和牌伤害后，随机指定 1 种牌为己方「鸡」（每局最多 5 个）。' },
      { label: '生蛋', type: '被动', desc: '摸到「鸡」或「一条」时 +1 AP；和牌伤害结算时来源每持 1 张鸡牌，伤害 +6。' },
    ],
  },
  {
    name: '澪',
    academy: '静水学院',
    colorClass: 'text-emerald-300',
    skills: [
      { label: '无悔', type: '被动', desc: '对手荣和自己的弃牌时，若对手自身弃牌区已有同种牌，则本次伤害直接归 0。' },
      { label: '清白', type: '被动', desc: '副露状态下和牌时，和牌伤害 -6。' },
      { label: '立直', type: '主动 · 6 HP', desc: '门清听牌且血量 > 6 时支付 6 HP 锁定手牌（仅可摸切），期间和牌伤害 +50%、受和牌伤害 -50%。' },
    ],
  },
];

/**
 * 玩家视角的完整《战斗规则手册》：
 * 涵盖「血战与胜负」「回合与响应」「雀灵与英雄」「状态词条」「完整番种表」5 个标签页。
 */
export function BattleRulesModal({ onClose }: BattleRulesModalProps) {
  const [tab, setTab] = useState<RuleTab>('basics');
  const [yakuFilter, setYakuFilter] = useState<YakuFilter>('all');

  const tabs: Array<{ id: RuleTab; label: string; icon: typeof BookOpen }> = [
    { id: 'basics', label: '血战与胜负', icon: Trophy },
    { id: 'turn', label: '回合与响应', icon: Shield },
    { id: 'skills', label: '雀灵与英雄', icon: Flame },
    { id: 'statuses', label: '状态词条', icon: Sparkles },
    { id: 'yaku', label: '完整番种表', icon: BookOpen },
  ];

  const filteredYakus = useMemo(
    () => COMPLETE_YAKU_LIST.filter((yk) => matchYakuFilter(yk.tier, yakuFilter)),
    [yakuFilter],
  );

  const negativeStatuses = STATUS_CODEX_LIST.filter((s) => s.isPurifiableNegative);
  const normalStatuses = STATUS_CODEX_LIST.filter((s) => !s.isPurifiableNegative);

  return (
    <div className={`${MENU_SCRIM_MODAL} z-50`}>
      <div className={`flex h-[650px] w-[1140px] max-w-[96%] flex-col overflow-hidden ${P5_PANEL_FRAME}`}>
        {/* Header */}
        <div className={`flex shrink-0 items-center justify-between px-6 py-4 ${P5_HEADER_STRIP}`}>
          <div className="flex items-center gap-3">
            <Swords className="h-6 w-6 text-amber-200" />
            <h3 className="text-xl font-black italic tracking-wide text-white">战斗规则手册</h3>
            <span className="border border-white/80 bg-[#0d0a0d] px-2.5 py-0.5 text-xs font-black italic text-amber-200">
              学院实战指南
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-black/40 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-zinc-800 bg-zinc-900/80 px-5 py-2.5 backdrop-blur-md">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${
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

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'basics' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2 backdrop-blur-md">
                  <h4 className="text-base font-black text-amber-300">1. 血战到底 · 扣血淘汰制</h4>
                  <p className="text-sm leading-relaxed text-slate-100">
                    4 名雀士同台竞技，正式局与友人赛每人初始拥有 <b className="text-amber-300">75 点生命值（HP）</b>。每次和牌都会转化为伤害打击对手——
                    <b className="text-white"><GlossaryTerm term="荣和">荣和</GlossaryTerm></b>精准打击<GlossaryTerm term="点炮">点炮</GlossaryTerm>者，<b className="text-white"><GlossaryTerm term="自摸">自摸</GlossaryTerm></b>则将总伤放大为 <b className="text-amber-200">1.5 倍</b>后均摊给所有存活对手。
                  </p>
                  <p className="text-sm leading-relaxed text-slate-100">
                    血量降至 0 或以下即淘汰出局，不可复活；场上仅剩最后 1 名存活雀士时立刻决出胜者。
                  </p>
                </div>

                <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2 backdrop-blur-md">
                  <h4 className="text-base font-black text-emerald-300">2. 伤害计算顺序</h4>
                  <p className="text-sm leading-relaxed text-slate-100">
                    <b className="text-amber-200">最终伤害 = max(0, (基础伤害 + 固定加成) × 攻方倍率 × 守方倍率 - 固定减伤)</b>
                  </p>
                  <ul className="space-y-1 text-xs leading-relaxed text-slate-200 list-disc pl-4">
                    <li><b>固定加成</b>：<GlossaryText text="咯哒「鸡」每张 +6、稳重 +6、清白 -6 等。" /></li>
                    <li><b>攻方倍率</b>：<GlossaryText text="亢奋 +30%、立直 +50%（同区相加，如 1.8 倍）。" /></li>
                    <li><b>守方倍率</b>：<GlossaryText text="放炮护盾 -50%、立直减伤 -50%（最低降至 0）。" /></li>
                    <li><b>豁免短路</b>：<GlossaryText text="金身或澪「无悔」触发时，伤害直接归 0。" /></li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2 backdrop-blur-md">
                  <h4 className="text-base font-black text-sky-300">3. 和牌上贡机制</h4>
                  <p className="text-sm leading-relaxed text-slate-100">
                    <GlossaryText text="每次和牌（含 0 番，终局清场除外）均触发上贡：" /><b><GlossaryTerm term="荣和">荣和</GlossaryTerm></b>时由<GlossaryTerm term="点炮">点炮</GlossaryTerm>者交出 1 张手牌供和牌者私密查看并选择是否互换；<b><GlossaryTerm term="自摸">自摸</GlossaryTerm></b>时所有对手各交 1 张，和牌者可挑最多 1 张与手牌交换。
                  </p>
                  <p className="text-xs leading-relaxed text-slate-300">
                    <GlossaryText text="因本次伤害被淘汰的对手，仍会在手牌清理前由系统自动代选上贡 1 张。" />
                  </p>
                </div>

                <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-5 space-y-2 backdrop-blur-md">
                  <h4 className="text-base font-black text-rose-300">4. 荒牌续局与雀币结算</h4>
                  <p className="text-sm leading-relaxed text-slate-100">
                    <GlossaryText text="136 张牌山摸空仍有多人存活则荒牌进入下一局，庄家与门风轮转（保留各自" /> <b>HP / AP / 备用卡 / 冷却 / 淘汰席位</b>，<GlossaryText text="重置安全牌与牌山）。" />
                  </p>
                  <p className="text-xs leading-relaxed text-slate-300">
                    正式局和牌即时获得等量雀币，终局按名次比例（0% / 10% / 20% / 30%）额外发放结算雀币；段位分按累计伤害 10% 向上取整只增不减；<b>友人赛不计雀币与段位分</b>。
                  </p>
                </div>
              </div>

              {/* 基础伤害速查表 */}
              <div className="rounded-2xl border border-amber-400/40 bg-zinc-900/90 p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h4 className="text-sm font-black text-amber-300">番级基础伤害速查表（无起和番限制）</h4>
                  <span className="text-xs text-slate-400">保留 1 位小数精度</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {DAMAGE_TIER_TABLE.map((row) => (
                    <div
                      key={row.label}
                      className="flex flex-col justify-between rounded-xl border border-zinc-700/80 bg-zinc-950/90 px-3 py-2"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-slate-200">{row.label}</span>
                        <span className="font-mono text-base font-black text-amber-300">
                          {row.baseDmg}
                        </span>
                      </div>
                      <span className="mt-0.5 text-[11px] text-slate-400">
                        <GlossaryText text={row.note} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'turn' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 backdrop-blur-md">
                <h4 className="mb-3 text-sm font-black text-amber-300">标准回合流程（5 步走）</h4>
                <div className="grid grid-cols-5 gap-2.5">
                  {[
                    { step: '1', title: '雀卡商店', desc: '开局及每次自己回合结束后上架 3 张雀卡，随时点击右下角商店选购或花 1 AP 重抽，不打断出牌' },
                    { step: '2', title: '回合回复', desc: '轮到自己自动回复 1 点 AP（上限 5 点），结算持续效果与倒计时' },
                    { step: '3', title: '技能阶段', desc: '可自由施放备用雀卡或英雄主动技；AP 不足时自动跳过进入摸牌' },
                    { step: '4', title: '摸牌 / 标安全牌', desc: '摸入第 14 张牌；可标记最多 4 张安全牌保护核心听牌结构' },
                    { step: '5', title: '切牌与响应', desc: '双击或点「切出」打牌；他家可触发吃 / 碰 / 杠 / 荣和' },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="rounded-xl border border-zinc-700/80 bg-zinc-950/90 p-3 space-y-1"
                    >
                      <span className="text-sm font-black text-rose-400">第 {item.step} 步</span>
                      <div className="text-sm font-black text-white">{item.title}</div>
                      <p className="text-xs leading-relaxed text-slate-200">
                        <GlossaryText text={item.desc} />
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-sky-400/40 bg-zinc-900/90 p-5 space-y-2 backdrop-blur-md">
                  <h4 className="text-base font-black text-sky-300">鸣牌响应优先级与开杠规则</h4>
                  <p className="text-sm font-bold text-amber-200">
                    <GlossaryText text="荣和（可一炮多响） > 改向技（如夺金） > 碰 = 明杠 > 吃（仅上家）" />
                  </p>
                  <ul className="space-y-1 text-xs leading-relaxed text-slate-200 list-disc pl-4">
                    <li>同级优先级冲突时，按座位顺序「下家 &gt; 对家 &gt; 上家」裁决。</li>
                    <li><GlossaryText text="本局共 136 张牌全部可摸取，开杠从牌山尾部补牌。" /></li>
                    <li><b><GlossaryTerm term="暗杠">暗杠</GlossaryTerm></b><GlossaryText text="不破坏门前清，也不会触发「他人副露」类技能。" /></li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-950/75 via-zinc-900/90 to-zinc-950/95 p-5 space-y-2 backdrop-blur-md">
                  <h4 className="text-base font-black text-amber-200">安全牌与保密视野</h4>
                  <p className="text-sm leading-relaxed text-slate-100">
                    <GlossaryText text="正常摸切阶段点击「安全牌」或直接" /><b>右键手牌</b>，<GlossaryText text="最多标记 4 张手牌为金盾安全牌，免疫对手的换牌与验牌干扰（副露插入的切牌不可标记，荒牌后自动清空）。" />
                  </p>
                  <p className="text-xs leading-relaxed text-slate-300">
                    <GlossaryText text="对局过程中只公开和牌伤害总值，隐藏具体牌型、番种明细与暗置状态；完整战绩会在淘汰或终局结算时揭晓。" />
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-emerald-950/60 via-zinc-900/90 to-zinc-950/95 px-5 py-3.5">
                <span className="text-sm font-black text-emerald-200">快捷操作：</span>
                <span className="ml-2 text-xs text-slate-200">
                  <GlossaryText text="单击抬牌 / 双击切牌 · 悬停带「听」金标手牌查看听牌种类与剩余张数 · 指向型技能直接点击对手头像释放 · 点击左下自身头像发表情" />
                </span>
              </div>
            </div>
          )}

          {tab === 'skills' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 space-y-1.5 backdrop-blur-md">
                  <h4 className="text-sm font-black text-amber-300">雀灵（AP）能量规则</h4>
                  <p className="text-xs leading-relaxed text-slate-200">
                    <GlossaryText text="英雄主动技与雀卡共用同一个私有 AP 池。默认开局" /> <b>1 AP</b>，上限 <b>5 AP</b>；每次自己正常回合开始时自动 <b>+1 AP</b><GlossaryText text="（副露插入与额外摸切不回复 AP）。商店重抽每次消耗 1 AP。" />
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 space-y-1.5 backdrop-blur-md">
                  <h4 className="text-sm font-black text-sky-300">五大雀卡流派（备用上限 3 · 冷却 3 轮）</h4>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-200">
                    <span><b className="text-violet-300">谋</b> 重塑手牌与控山</span>
                    <span><b className="text-rose-300">战</b> <GlossaryText text="禁锢、验牌与增伤" /></span>
                    <span><b className="text-sky-300">御</b> <GlossaryText text="护盾、保镖与移伤" /></span>
                    <span><b className="text-amber-300">运</b> <GlossaryText text="金身、换弃与摸切" /></span>
                    <span><b className="text-emerald-300">生</b> <GlossaryText text="回血、愈生与翻盘" /></span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {HERO_GUIDE_LIST.map((hero) => (
                  <div
                    key={hero.name}
                    className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 space-y-2 backdrop-blur-md"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`text-base font-black ${hero.colorClass}`}>{hero.name}</span>
                      <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                        {hero.academy}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {hero.skills.map((sk) => (
                        <div key={sk.label} className="rounded-lg bg-zinc-950/90 px-3 py-1.5 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-white">{sk.label}</span>
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                              {sk.type}
                            </span>
                          </div>
                          <p className="mt-0.5 leading-relaxed text-slate-300">
                            <GlossaryText text={sk.desc} excludeTerms={[sk.label]} />
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'statuses' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-rose-400/50 bg-rose-950/25 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-black text-rose-200">负面状态</h4>
                  <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-200">
                    共 {negativeStatuses.length} 项
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {negativeStatuses.map((st) => (
                    <div
                      key={st.name}
                      className="flex items-start gap-3 rounded-xl border border-rose-400/40 bg-zinc-950/90 p-3"
                    >
                      <img
                        src={getStatusIcon(st.statusType, st.sampleSuit)}
                        alt={st.name}
                        className="h-10 w-10 shrink-0 rounded-lg border border-rose-400/40 bg-zinc-900 object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-white">
                            <GlossaryTerm term={st.name}>{st.name}</GlossaryTerm>
                          </span>
                          <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                            {st.visibilityNote}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          <GlossaryText text={st.desc} excludeTerms={[st.name]} />
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-black text-emerald-300">增益与专属机制状态</h4>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                    暗置状态在首次触发前对对手不可见
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {normalStatuses.map((st) => (
                    <div
                      key={st.name}
                      className="flex items-start gap-3 rounded-xl border border-zinc-700/80 bg-zinc-950/90 p-3"
                    >
                      <img
                        src={getStatusIcon(st.statusType, st.sampleSuit)}
                        alt={st.name}
                        className="h-10 w-10 shrink-0 rounded-lg border border-zinc-700 bg-zinc-900 object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-white">
                            <GlossaryTerm term={st.name}>{st.name}</GlossaryTerm>
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              st.visibilityNote === '暗置'
                                ? 'bg-amber-500/20 text-amber-200'
                                : 'bg-sky-500/20 text-sky-200'
                            }`}
                          >
                            {st.visibilityNote}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          <GlossaryText text={st.desc} excludeTerms={[st.name]} />
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'yaku' && (
            <div className="space-y-3">
              {/* 分档筛选 + 基础伤害提示 */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-700/80 bg-zinc-950/90 px-4 py-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {YAKU_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setYakuFilter(opt.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-black transition ${
                        yakuFilter === opt.id
                          ? 'border-amber-300 bg-amber-500/20 text-amber-100'
                          : 'border-zinc-700 bg-zinc-900 text-slate-400 hover:border-zinc-500 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-bold text-slate-300">
                  基础伤害 = 6 × (1 + 番数) · 役满 78×倍 · 当前 {filteredYakus.length} 条
                </span>
              </div>

              {filteredYakus.map((yk) => (
                <div
                  key={yk.key}
                  className="rounded-2xl border border-zinc-700/80 bg-zinc-900/90 p-3.5 space-y-2 backdrop-blur-md"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-black text-white">{yk.name}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-black ${
                          yk.tier === 'double_yakuman'
                            ? 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/50'
                            : yk.tier === 'yakuman'
                              ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
                              : yk.tier === 'special'
                                ? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/50'
                                : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {yk.hanLabel}
                      </span>
                      {yk.menzenOnly && (
                        <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[11px] font-bold text-sky-200">
                          <GlossaryTerm term="门清">门清限定</GlossaryTerm>
                        </span>
                      )}
                      {yk.openPenaltyNote && (
                        <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                          <GlossaryText text={yk.openPenaltyNote} />
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-300">
                    <GlossaryText text={yk.desc} excludeTerms={[yk.name]} />
                  </p>
                  {yk.exampleTiles && (
                    <div className="flex flex-wrap items-center pt-1">
                      {yk.exampleTiles.map(([suit, rank], idx) => (
                        <TileSprite
                          key={idx}
                          tile={makeDemoTile(suit, rank, idx)}
                          size="sm"
                          variant="flat"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { ChevronDown, RefreshCw, Sparkles } from 'lucide-react';
import { CommonProto, GameStateProto, type ServerCardRow } from '@mahjong-web/shared';
import { useGameStore } from '../store/gameStore.js';
import { SkillCardView } from './SkillCardView.js';

const BLOCKING_ASYNC_SHOP_KINDS = new Set<GameStateProto.PendingAction_Kind>([
  GameStateProto.PendingAction_Kind.PENDING_DRAW_CARD,
  GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD,
  GameStateProto.PendingAction_Kind.PENDING_HERO_SKILL_WINDOW,
  GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_OFFER,
  GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_DECIDE,
  GameStateProto.PendingAction_Kind.PENDING_SWAP_THREE,
  GameStateProto.PendingAction_Kind.PENDING_CHOOSE_QUE,
  GameStateProto.PendingAction_Kind.PENDING_CHOOSE_SWAP_TARGET,
  GameStateProto.PendingAction_Kind.PENDING_FORCED_DISCARD,
  GameStateProto.PendingAction_Kind.PENDING_SKILL_TARGET_RESPONSE,
]);

export interface ShouldShowAsyncCardShopArgs {
  isTutorialMatch: boolean;
  eliminated: boolean;
  candidates: readonly CommonProto.CardId[];
  pendingKind: GameStateProto.PendingAction_Kind;
  hasInspectResult: boolean;
  hasActiveWinVideo: boolean;
  drawGameTransitionActive: boolean;
  hasActiveSkillModal: boolean;
  hasTargetingCast: boolean;
}

/**
 * 判断非阻塞「雀卡商店」（异步 3 选 1）是否应当展示。
 * - 新手教程局、淘汰后、无候选时恒不展示；
 * - 正在响应鸣牌/上贡/定缺/验牌/大招视频/流局过渡/选目标/同步兜底抽卡时自动避让隐藏。
 */
export function shouldShowAsyncCardShop(args: ShouldShowAsyncCardShopArgs): boolean {
  if (args.isTutorialMatch) return false;
  if (args.eliminated) return false;
  if (args.candidates.length === 0) return false;
  if (args.hasInspectResult) return false;
  if (args.hasActiveWinVideo) return false;
  if (args.drawGameTransitionActive) return false;
  if (args.hasActiveSkillModal) return false;
  if (args.hasTargetingCast) return false;
  if (BLOCKING_ASYNC_SHOP_KINDS.has(args.pendingKind)) return false;
  return true;
}

interface AsyncCardShopProps {
  stateSync: GameStateProto.StateSync;
  cardMap: Map<number, ServerCardRow>;
  isTutorialMatch: boolean;
  edgeInset: number;
  hasInspectResult: boolean;
  hasActiveWinVideo: boolean;
  drawGameTransitionActive: boolean;
  hasActiveSkillModal: boolean;
  hasTargetingCast: boolean;
}

/**
 * 正式局异步抽卡商店（对标自走棋商店，非阻塞浮层）：
 * - 在对手回合与开局准备期间即可提前完成下轮 3 选 1 / 1 AP 重抽 / 跳过；
 * - 无全屏暗幕，玩家可随时观察桌面弃牌与对手血量变化，也可一键收起为右下角胶囊。
 */
export function AsyncCardShop({
  stateSync,
  cardMap,
  isTutorialMatch,
  edgeInset,
  hasInspectResult,
  hasActiveWinVideo,
  drawGameTransitionActive,
  hasActiveSkillModal,
  hasTargetingCast,
}: AsyncCardShopProps) {
  const { chooseDrawCard, redrawCard } = useGameStore();
  const self = stateSync.self;
  const candidates = self?.asyncDrawCandidates ?? [];
  const holdCards = self?.holdCards ?? [];
  const pendingKind = stateSync.pending?.kind ?? GameStateProto.PendingAction_Kind.PENDING_NONE;

  const [collapsed, setCollapsed] = useState(false);
  const [pickedCandidate, setPickedCandidate] = useState<CommonProto.CardId | null>(null);
  const [selectedReplaceTarget, setSelectedReplaceTarget] = useState<CommonProto.CardId | null>(null);
  const [hoveredReserveIdx, setHoveredReserveIdx] = useState<number | null>(null);

  const candidatesKey = candidates.join(',');
  useEffect(() => {
    setPickedCandidate(null);
    setSelectedReplaceTarget(null);
    setHoveredReserveIdx(null);
    if (candidates.length > 0) {
      setCollapsed(false);
    }
  }, [candidatesKey, candidates.length]);

  const visible = shouldShowAsyncCardShop({
    isTutorialMatch,
    eliminated: Boolean(self?.eliminated),
    candidates,
    pendingKind,
    hasInspectResult,
    hasActiveWinVideo,
    drawGameTransitionActive,
    hasActiveSkillModal,
    hasTargetingCast,
  });

  if (!visible || !self) return null;

  const reserveFull = holdCards.length >= 3;
  const hoveredOldCid = hoveredReserveIdx !== null ? holdCards[hoveredReserveIdx] ?? null : null;

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        style={{ right: `${edgeInset}px` }}
        className="pointer-events-auto absolute bottom-2 z-[34] inline-flex h-[50px] items-center gap-2 rounded-full border-2 border-amber-400/85 bg-slate-950/90 px-5 text-sm font-black text-amber-200 shadow-[0_10px_28px_rgba(0,0,0,0.8),0_0_20px_rgba(251,191,36,0.35)] backdrop-blur-md transition hover:scale-105 hover:border-amber-300"
      >
        <Sparkles className="h-4 w-4 text-amber-300" />
        <span>雀卡商店 · 3 选 1 待选</span>
      </button>
    );
  }

  return (
    <div className="pointer-events-auto absolute bottom-[68px] left-1/2 z-[34] w-[820px] max-w-[92%] -translate-x-1/2 rounded-3xl border-2 border-amber-400/70 bg-slate-950/90 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.88),0_0_28px_rgba(251,191,36,0.2)] backdrop-blur-xl">
      {/* 顶部标题与操作栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-black text-amber-300 ring-1 ring-amber-400/50">
              <Sparkles className="h-3.5 w-3.5" />
              雀卡商店
            </span>
            <h3 className="text-base font-black text-white">
              异步 3 选 1（备用 {holdCards.length}/3）
            </h3>
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-300">
            {reserveFull
              ? '备用区已满：先点选上方新卡，再选下方待替换卡并确认'
              : '对手回合随时选卡，轮到你直进技能阶段；未选则回合初短时兜底'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={self.ap < 1}
            onClick={() => {
              setPickedCandidate(null);
              setSelectedReplaceTarget(null);
              redrawCard();
            }}
            className="inline-flex h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-500/15 px-3.5 text-xs font-black text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重抽 (1 AP)
          </button>
          <button
            type="button"
            onClick={() => {
              setPickedCandidate(null);
              setSelectedReplaceTarget(null);
              chooseDrawCard(CommonProto.CardId.CARD_NONE);
            }}
            className="inline-flex h-[40px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 text-xs font-black text-slate-200 transition hover:border-slate-500 hover:text-white"
          >
            跳过
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="inline-flex h-[40px] items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/90 px-3 text-xs font-black text-slate-300 transition hover:border-amber-400/60 hover:text-amber-200"
          >
            <ChevronDown className="h-4 w-4" />
            收起
          </button>
        </div>
      </div>

      {/* 3 张候选卡 */}
      <div className="mt-3 flex items-center justify-center gap-5">
        {candidates.map((cid, idx) => {
          const info = cardMap.get(cid);
          const isPicked = pickedCandidate === cid;
          return (
            <button
              key={`${cid}-${idx}`}
              type="button"
              onClick={() => {
                if (!reserveFull) {
                  chooseDrawCard(cid);
                } else {
                  setPickedCandidate(cid);
                }
              }}
              className={`group relative rounded-[12px] p-0.5 transition-all duration-150 focus:outline-none ${
                isPicked
                  ? '-translate-y-1.5 scale-[1.03]'
                  : 'hover:-translate-y-1.5 hover:scale-[1.03]'
              }`}
            >
              <SkillCardView
                card={info}
                cardId={cid}
                size="md"
                selected={isPicked}
                badgeText={isPicked ? '已选新卡' : undefined}
                badgeTone="emerald"
              />
            </button>
          );
        })}
      </div>

      {/* 备用区已满时的内联替换条 */}
      {reserveFull && (
        <div className="relative mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/45 bg-slate-900/90 px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            {holdCards.map((oldCid, idx) => {
              const isTarget = selectedReplaceTarget === oldCid;
              return (
                <div
                  key={`${oldCid}-${idx}`}
                  className="relative"
                  onMouseEnter={() => setHoveredReserveIdx(idx)}
                  onMouseLeave={() => setHoveredReserveIdx((cur) => (cur === idx ? null : cur))}
                >
                  <button
                    type="button"
                    disabled={pickedCandidate === null}
                    onClick={() => setSelectedReplaceTarget(oldCid)}
                    className={`rounded-[10px] p-0.5 transition ${
                      pickedCandidate === null
                        ? 'cursor-default opacity-80'
                        : isTarget
                          ? 'ring-2 ring-rose-400 scale-105'
                          : 'hover:-translate-y-1 hover:ring-1 hover:ring-amber-300/70'
                    }`}
                  >
                    <SkillCardView
                      card={cardMap.get(oldCid)}
                      cardId={oldCid}
                      size="xs"
                      selected={isTarget}
                      badgeText={isTarget ? '替换' : undefined}
                      badgeTone="rose"
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex flex-1 flex-col items-end justify-center gap-1.5">
            <span className="text-right text-xs font-bold text-amber-200">
              {pickedCandidate === null
                ? '先在上方选择 1 张新卡'
                : selectedReplaceTarget === null
                  ? `已选【${cardMap.get(pickedCandidate)?.name ?? '新卡'}】，请点选左侧待替换卡`
                  : `将用【${cardMap.get(pickedCandidate)?.name ?? '新卡'}】替换【${cardMap.get(selectedReplaceTarget)?.name ?? '旧卡'}】`}
            </span>
            <button
              type="button"
              disabled={pickedCandidate === null || selectedReplaceTarget === null}
              onClick={() => {
                if (pickedCandidate === null || selectedReplaceTarget === null) return;
                chooseDrawCard(pickedCandidate, selectedReplaceTarget);
                setPickedCandidate(null);
                setSelectedReplaceTarget(null);
              }}
              className="inline-flex h-[38px] items-center justify-center rounded-xl bg-amber-400 px-5 text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-35"
            >
              确认替换
            </button>
          </div>

          {hoveredOldCid !== null && (
            <div className="pointer-events-none absolute bottom-full left-4 z-40 mb-2 rounded-2xl border-2 border-amber-300/75 bg-slate-950/95 p-1.5 shadow-2xl backdrop-blur-xl">
              <SkillCardView card={cardMap.get(hoveredOldCid)} cardId={hoveredOldCid} size="sm" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

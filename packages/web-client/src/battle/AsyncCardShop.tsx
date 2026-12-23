import { useEffect, useState } from 'react';
import { ChevronDown, RefreshCw, Sparkles, X } from 'lucide-react';
import { CommonProto, GameStateProto, type ServerCardRow } from '@mahjong-web/shared';
import { useGameStore } from '../store/gameStore.js';
import { SkillCardView } from './SkillCardView.js';

const BLOCKING_ASYNC_SHOP_KINDS = new Set<GameStateProto.PendingAction_Kind>([
  GameStateProto.PendingAction_Kind.PENDING_DRAW_CARD,
  GameStateProto.PendingAction_Kind.PENDING_DRAW_TILE,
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
 * 当前是否处于“有可抽候选卡”的待选状态。
 */
export function hasAsyncCardOffer(candidates: readonly CommonProto.CardId[]): boolean {
  return candidates.length > 0;
}

/**
 * 判断右下角常驻「雀卡商店」标志是否应当显示。
 * - 新手教程局、淘汰后恒不展示；
 * - 即使当前没有可抽候选，在正式/好友局也保持常驻（展示已选卡/待刷新态）；
 * - 正在响应鸣牌/自摸/上贡/定缺/验牌/大招视频/流局过渡/选目标/同步兜底抽卡时自动避让隐藏。
 */
export function shouldShowAsyncCardShop(args: ShouldShowAsyncCardShopArgs): boolean {
  if (args.isTutorialMatch) return false;
  if (args.eliminated) return false;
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
 * 正式局异步抽卡商店（右下角常驻入口 + 手动展开非阻塞面板）：
 * - 永不强制弹出打断出牌或思考；
 * - 有可抽候选时，右下角图标以金色呼吸闪烁与角标圆点提醒玩家；
 * - 商店候选仅在开局与自己回合结束（kDone）时刷新。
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
  const hasOffer = hasAsyncCardOffer(candidates);

  const [open, setOpen] = useState(false);
  const [pickedCandidate, setPickedCandidate] = useState<CommonProto.CardId | null>(null);
  const [selectedReplaceTarget, setSelectedReplaceTarget] = useState<CommonProto.CardId | null>(null);
  const [hoveredReserveIdx, setHoveredReserveIdx] = useState<number | null>(null);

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

  const candidatesKey = candidates.join(',');
  useEffect(() => {
    setPickedCandidate(null);
    setSelectedReplaceTarget(null);
    setHoveredReserveIdx(null);
    if (candidates.length === 0) {
      setOpen(false);
    }
  }, [candidatesKey, candidates.length]);

  useEffect(() => {
    if (!visible) {
      setOpen(false);
    }
  }, [visible]);

  if (!visible || !self) return null;

  const reserveFull = holdCards.length >= 3;
  const hoveredOldCid = hoveredReserveIdx !== null ? holdCards[hoveredReserveIdx] ?? null : null;
  const statusTag = hasOffer ? (open ? '收起' : '可抽卡') : self.asyncDrawDone ? '已选卡' : '待刷新';

  return (
    <>
      {/* 右下角常驻「雀卡商店」入口标志 */}
      <button
        type="button"
        onClick={() => setOpen((cur) => !cur)}
        style={{ right: `${edgeInset}px` }}
        title={hasOffer ? '点击展开雀卡商店选卡' : self.asyncDrawDone ? '本轮已选卡，回合结束后刷新' : '当前暂无可抽雀卡'}
        className={`pointer-events-auto absolute bottom-2 z-[34] inline-flex h-[46px] items-center gap-2 rounded-full border-2 px-4 text-sm font-black backdrop-blur-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          hasOffer
            ? 'mh-shop-ready border-amber-400/80 bg-slate-950/90 text-amber-200 hover:scale-105 hover:border-amber-300'
            : 'border-slate-700/80 bg-slate-950/85 text-slate-300 hover:border-slate-500 hover:text-white'
        }`}
      >
        {hasOffer && !open && (
          <span className="pointer-events-none absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-75" />
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-amber-400 ring-2 ring-slate-950" />
          </span>
        )}
        <Sparkles className={`h-4 w-4 shrink-0 ${hasOffer ? 'text-amber-300' : 'text-slate-400'}`} />
        <span>雀卡商店</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-black leading-none ${
            hasOffer
              ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/50'
              : self.asyncDrawDone
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                : 'bg-slate-800 text-slate-400 ring-1 ring-slate-700'
          }`}
        >
          {statusTag}
        </span>
      </button>

      {/* 无候选时的轻量状态说明气泡 */}
      {open && !hasOffer && (
        <div
          style={{ right: `${edgeInset}px` }}
          className="pointer-events-auto absolute bottom-[60px] z-[35] flex max-w-[300px] items-start gap-2.5 rounded-2xl border border-slate-700/80 bg-slate-950/95 px-4 py-3 text-xs font-medium leading-relaxed text-slate-200 shadow-2xl backdrop-blur-xl"
        >
          <span className="flex-1">
            {self.asyncDrawDone
              ? '本轮已选卡，你的本回合结束后将自动刷新 3 张新雀卡'
              : '当前卡池暂无可抽雀卡，等待冷却回池后随回合刷新'}
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="shrink-0 rounded-md p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="关闭提示"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 展开的非阻塞商店选卡面板 */}
      {open && hasOffer && (
        <div className="pointer-events-auto absolute bottom-[68px] left-1/2 z-[35] w-[820px] max-w-[92%] -translate-x-1/2 rounded-3xl border-2 border-amber-400/70 bg-slate-950/90 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.88),0_0_28px_rgba(251,191,36,0.2)] backdrop-blur-xl">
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
                  : '随时点选 1 张加入备用区；你的本回合结束后自动刷新商店'}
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
                  setOpen(false);
                }}
                className="inline-flex h-[40px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 text-xs font-black text-slate-200 transition hover:border-slate-500 hover:text-white"
              >
                跳过
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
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
                      setOpen(false);
                    } else {
                      setPickedCandidate(cid);
                    }
                  }}
                  className={`group relative rounded-[12px] p-0.5 transition-all duration-150 focus:outline-none ${
                    isPicked
                      ? '-translate-y-1.5 scale-[1.05]'
                      : 'hover:-translate-y-1.5 hover:scale-[1.05]'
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
                              ? 'scale-105 ring-2 ring-rose-400'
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
                    setOpen(false);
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
      )}
    </>
  );
}

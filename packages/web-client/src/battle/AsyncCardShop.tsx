import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';
import { CommonProto, GameStateProto, type ServerCardRow } from '@mahjong-web/shared';
import { BATTLE_UI } from '../assets/assetMap.js';
import { sfx } from '../audio/sfxManager.js';
import { useGameStore } from '../store/gameStore.js';
import {
  computeShopDisplaySlots,
  createStagedSwap,
  isReverseUndoDrag,
  SHOP_UNDO_WINDOW_MS,
  type ShopDragZone,
  type StagedShopSwap,
} from './asyncShopModel.js';
import {
  BATTLE_TIER2_PILL,
  BATTLE_TIER3_PANEL,
  BATTLE_TIER3_SUBTLE_CARD,
} from './battleTheme.js';
import { SkillCardView } from './SkillCardView.js';
import type { TutorialStepGuide } from './tutorialGuide.js';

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
  onOpenChange?: (open: boolean) => void;
}

/**
 * 当前是否处于“有可购雀卡”的状态。
 */
export function hasAsyncCardOffer(candidates: readonly CommonProto.CardId[]): boolean {
  return candidates.length > 0;
}

/**
 * 判断右下角常驻「雀卡商店」标志是否应当显示。
 * - 淘汰后恒不展示；
 * - 正式局、好友局与新手教程局均保持常驻（教程局同步教学对手回合选卡节奏）；
 * - 正在响应鸣牌/自摸/上贡/定缺/验牌/大招视频/流局过渡/选目标/同步抽卡时自动避让隐藏。
 */
export function shouldShowAsyncCardShop(args: ShouldShowAsyncCardShopArgs): boolean {
  if (args.eliminated) return false;
  if (args.hasInspectResult) return false;
  if (args.hasActiveWinVideo) return false;
  if (args.drawGameTransitionActive) return false;
  if (args.hasActiveSkillModal) return false;
  if (args.hasTargetingCast) return false;
  if (BLOCKING_ASYNC_SHOP_KINDS.has(args.pendingKind)) return false;
  return true;
}

interface DragState {
  zone: ShopDragZone;
  index: number;
  cardId: CommonProto.CardId;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  moved: boolean;
  hoverZone: ShopDragZone | null;
  hoverIndex: number | null;
}

interface AsyncCardShopProps {
  stateSync: GameStateProto.StateSync;
  cardMap: Map<number, ServerCardRow>;
  isTutorialMatch: boolean;
  tutorialGuide?: TutorialStepGuide | null;
  edgeInset: number;
  hasInspectResult: boolean;
  hasActiveWinVideo: boolean;
  drawGameTransitionActive: boolean;
  hasActiveSkillModal: boolean;
  hasTargetingCast: boolean;
  onOpenChange?: (open: boolean) => void;
}

function hitTestSlot(
  refs: Array<HTMLDivElement | null>,
  clientX: number,
  clientY: number,
): number | null {
  for (let i = 0; i < refs.length; i++) {
    const el = refs[i];
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return i;
    }
  }
  return null;
}

/**
 * 正式局「雀卡商店」（右下角常驻入口 + 拖拽即换 + 限时撤回）：
 * - 永不强制弹出打断出牌；随时可打开或收起，无“跳过”锁死状态；
 * - 上方商店卡直接拖到下方槽位（空槽收入 / 已有卡直接替换，也支持点选）；
 * - 交换后上方 3 张变灰锁定、下方刚换入的卡高亮；
 * - 5 秒内可点击「撤回」或直接将两张牌拖回原位解除锁定；超时/收起/中断自动生效。
 */
export function AsyncCardShop({
  stateSync,
  cardMap,
  isTutorialMatch,
  tutorialGuide = null,
  edgeInset,
  hasInspectResult,
  hasActiveWinVideo,
  drawGameTransitionActive,
  hasActiveSkillModal,
  hasTargetingCast,
  onOpenChange,
}: AsyncCardShopProps) {
  const { chooseDrawCard, redrawCard } = useGameStore();
  const self = stateSync.self;
  const candidates = self?.asyncDrawCandidates ?? [];
  const holdCards = self?.holdCards ?? [];
  const pendingKind = stateSync.pending?.kind ?? GameStateProto.PendingAction_Kind.PENDING_NONE;
  const hasOffer = hasAsyncCardOffer(candidates);
  const guidePickCard =
    isTutorialMatch && tutorialGuide?.actionKind === 'shop_pick_card'
      ? tutorialGuide.targetCardId
      : undefined;
  const guidePickAvailable =
    guidePickCard !== undefined && candidates.includes(guidePickCard);

  const [open, setOpen] = useState(false);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);
  const [staged, setStaged] = useState<StagedShopSwap | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);
  const [selectedTopIndex, setSelectedTopIndex] = useState<number | null>(null);
  const [hoveredPreview, setHoveredPreview] = useState<{
    zone: ShopDragZone;
    index: number;
    cardId: CommonProto.CardId;
  } | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const topSlotRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const bottomSlotRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const stagedRef = useRef<StagedShopSwap | null>(null);
  const committedStagedAtRef = useRef<number | null>(null);
  const tutorialSubmittingVersionRef = useRef<bigint | null>(null);
  const chooseDrawCardRef = useRef(chooseDrawCard);
  const candidatesRef = useRef(candidates);
  const holdCardsRef = useRef(holdCards);
  const selectedTopRef = useRef(selectedTopIndex);

  stagedRef.current = staged;
  chooseDrawCardRef.current = chooseDrawCard;
  candidatesRef.current = candidates;
  holdCardsRef.current = holdCards;
  selectedTopRef.current = selectedTopIndex;

  const commitStaged = useCallback((target: StagedShopSwap | null) => {
    if (!target) return;
    if (committedStagedAtRef.current === target.stagedAtMs) return;
    committedStagedAtRef.current = target.stagedAtMs;
    chooseDrawCardRef.current(
      target.pickedCardId,
      target.replacedCardId ?? CommonProto.CardId.CARD_NONE,
    );
  }, []);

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

  // 商店商品列表变更（回合末刷新 / 重抽 / 确认提交后清空）：重置暂存与交互状态
  const candidatesKey = candidates.join(',');
  useEffect(() => {
    setStaged(null);
    setSelectedTopIndex(null);
    setHoveredPreview(null);
    setDragState(null);
    setRemainingMs(0);
    if (candidates.length === 0) {
      setOpen(false);
    }
  }, [candidatesKey, candidates.length]);

  // 出现紧急弹窗或收起避让时，立即提交当前暂存交换
  useEffect(() => {
    if (!visible) {
      if (stagedRef.current) {
        commitStaged(stagedRef.current);
        stagedRef.current = null;
        setStaged(null);
      }
      setDragState(null);
      setOpen(false);
    }
  }, [visible, commitStaged]);

  // 组件卸载时确保已交换的卡不会丢失
  useEffect(() => {
    return () => {
      if (stagedRef.current) {
        commitStaged(stagedRef.current);
        stagedRef.current = null;
      }
    };
  }, [commitStaged]);

  // 限时撤回倒计时：归零后自动确认提交并收起商店
  useEffect(() => {
    if (!staged) {
      setRemainingMs(0);
      return;
    }
    const tick = () => {
      const rem = staged.expiresAtMs - Date.now();
      if (rem <= 0) {
        setRemainingMs(0);
        commitStaged(staged);
        stagedRef.current = null;
        setStaged(null);
        setOpen(false);
      } else {
        setRemainingMs(rem);
      }
    };
    tick();
    const id = window.setInterval(tick, 50);
    return () => window.clearInterval(id);
  }, [staged, commitStaged]);

  const stageSwap = useCallback((topIndex: number, slotIndex: number) => {
    if (isTutorialMatch) {
      if (guidePickCard === undefined) return;
      const pickedId = candidatesRef.current[topIndex];
      if (pickedId !== guidePickCard) return;
      if (tutorialSubmittingVersionRef.current === stateSync.stateVersion) return;
      tutorialSubmittingVersionRef.current = stateSync.stateVersion;
      sfx.play('click', 0.72);
      setSelectedTopIndex(null);
      setHoveredPreview(null);
      setOpen(false);
      chooseDrawCardRef.current(pickedId, CommonProto.CardId.CARD_NONE);
      return;
    }
    const next = createStagedSwap(
      candidatesRef.current,
      holdCardsRef.current,
      topIndex,
      slotIndex,
      Date.now(),
    );
    if (!next) return;
    sfx.play('click', 0.72);
    setSelectedTopIndex(null);
    setHoveredPreview(null);
    setStaged(next);
  }, [isTutorialMatch, guidePickCard, stateSync.stateVersion]);

  const undoStaged = useCallback(() => {
    if (!stagedRef.current) return;
    sfx.play('click', 0.6);
    stagedRef.current = null;
    setStaged(null);
    setRemainingMs(0);
    setSelectedTopIndex(null);
  }, []);

  const closeAndCommit = useCallback(() => {
    if (stagedRef.current) {
      commitStaged(stagedRef.current);
      stagedRef.current = null;
      setStaged(null);
    }
    setSelectedTopIndex(null);
    setHoveredPreview(null);
    setDragState(null);
    setOpen(false);
  }, [commitStaged]);

  // 统一 Pointer 拖拽监听（同时兼容鼠标与移动端触控）
  const isDragging = dragState !== null;
  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      setDragState((cur) => {
        if (!cur) return null;
        const dx = e.clientX - cur.startX;
        const dy = e.clientY - cur.startY;
        const moved = cur.moved || Math.hypot(dx, dy) > 8;
        let hoverZone: ShopDragZone | null = null;
        let hoverIndex: number | null = null;
        if (moved) {
          const hitBottom = hitTestSlot(bottomSlotRefs.current, e.clientX, e.clientY);
          const hitTop = hitTestSlot(topSlotRefs.current, e.clientX, e.clientY);
          if (cur.zone === 'top' && hitBottom !== null) {
            hoverZone = 'bottom';
            hoverIndex = hitBottom;
          } else if (cur.zone === 'bottom' && hitTop !== null) {
            hoverZone = 'top';
            hoverIndex = hitTop;
          }
        }
        return { ...cur, curX: e.clientX, curY: e.clientY, moved, hoverZone, hoverIndex };
      });
    };

    const onUp = (e: PointerEvent) => {
      setDragState((cur) => {
        if (!cur) return null;
        const activeStaged = stagedRef.current;
        if (cur.moved) {
          const hitBottom = hitTestSlot(bottomSlotRefs.current, e.clientX, e.clientY);
          const hitTop = hitTestSlot(topSlotRefs.current, e.clientX, e.clientY);
          if (!activeStaged && cur.zone === 'top' && hitBottom !== null) {
            stageSwap(cur.index, hitBottom);
          } else if (activeStaged) {
            if (
              cur.zone === 'bottom' &&
              hitTop !== null &&
              isReverseUndoDrag(activeStaged, 'bottom', cur.index, 'top', hitTop)
            ) {
              undoStaged();
            } else if (
              cur.zone === 'top' &&
              hitBottom !== null &&
              isReverseUndoDrag(activeStaged, 'top', cur.index, 'bottom', hitBottom)
            ) {
              undoStaged();
            }
          }
        } else {
          // 轻触 / 单击兜底交互
          if (!activeStaged && cur.zone === 'top') {
            if (holdCardsRef.current.length < 3) {
              stageSwap(cur.index, holdCardsRef.current.length);
            } else {
              setSelectedTopIndex((prev) => (prev === cur.index ? null : cur.index));
            }
          } else if (!activeStaged && cur.zone === 'bottom' && selectedTopRef.current !== null) {
            stageSwap(selectedTopRef.current, cur.index);
          }
        }
        return null;
      });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isDragging, stageSwap, undoStaged]);

  if (!visible || !self) return null;

  const { topSlots, bottomSlots } = computeShopDisplaySlots(candidates, holdCards, staged);
  const displayHoldCount = staged && staged.replacedCardId === null ? holdCards.length + 1 : holdCards.length;
  const statusTag = hasOffer ? (open ? '收起' : '可选购') : self.asyncDrawDone ? '已选购' : '回合后刷新';
  const undoPct = staged ? Math.max(0, Math.min(100, (remainingMs / SHOP_UNDO_WINDOW_MS) * 100)) : 0;

  const startDrag = (
    e: React.PointerEvent,
    zone: ShopDragZone,
    index: number,
    cardId: CommonProto.CardId | null,
    draggable: boolean,
    allowClickOnly = false,
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!draggable && !allowClickOnly) return;
    if (cardId === null) return;
    e.preventDefault();
    setHoveredPreview(null);
    setDragState({
      zone,
      index,
      cardId,
      startX: e.clientX,
      startY: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      moved: false,
      hoverZone: null,
      hoverIndex: null,
    });
  };

  return (
    <>
      {/* 右下角常驻「雀卡商店」入口标志 */}
      <button
        type="button"
        onClick={() => {
          if (open) closeAndCommit();
          else setOpen(true);
        }}
        style={{ right: `${edgeInset}px` }}
        title={hasOffer ? '点击打开雀卡商店' : self.asyncDrawDone ? '本轮已选购雀卡，回合结束后上架新卡' : '暂无可上架的新雀卡'}
        className={`pointer-events-auto absolute bottom-2 z-[34] inline-flex h-[46px] items-center gap-2 rounded-full border-2 px-4 text-sm font-black backdrop-blur-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          hasOffer
            ? 'mh-shop-ready border-amber-400/80 bg-[#1a120a]/90 text-amber-200 hover:scale-105 hover:border-amber-300'
            : `${BATTLE_TIER2_PILL} hover:border-[#e6be78] hover:text-white`
        } ${guidePickAvailable && !open ? 'ring-4 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.85)]' : ''}`}
      >
        {guidePickAvailable && !open && (
          <img
            src={BATTLE_UI.tutorialHand}
            alt="打开雀卡商店"
            draggable={false}
            className="pointer-events-none absolute -top-10 left-1/2 z-40 h-9 w-9 -translate-x-1/2 animate-bounce object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)]"
          />
        )}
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

      {/* 暂无新卡时的轻量状态提示 */}
      {open && !hasOffer && (
        <div
          style={{ right: `${edgeInset}px` }}
          className={`pointer-events-auto absolute bottom-[60px] z-[35] flex max-w-[300px] items-start gap-2.5 rounded-2xl px-4 py-3 text-xs font-medium leading-relaxed text-[#f6e7cb] ${BATTLE_TIER3_PANEL}`}
        >
          <span className="flex-1">
            {self.asyncDrawDone
              ? '本轮已选购雀卡，你的回合结束后将自动上架 3 张新卡'
              : '暂无可上架的新雀卡，待使用过的雀卡冷却完毕后自动补货'}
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

      {/* 展开的商店面板（随时开关、拖拽即换、无“跳过”锁死；顶部预留教官紧凑提示条净空） */}
      {open && hasOffer && (
        <div
          className={`pointer-events-auto absolute bottom-[58px] left-1/2 z-[35] w-[820px] max-w-[92%] -translate-x-1/2 select-none rounded-3xl p-3 ${BATTLE_TIER3_PANEL}`}
        >
          {/* 顶部标题与操作栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c99b56]/25 pb-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-black text-amber-300 ring-1 ring-amber-400/50">
                  <Sparkles className="h-3.5 w-3.5" />
                  雀卡商店
                </span>
                <h3 className="text-base font-black text-white">备用 {displayHoldCount}/3</h3>
              </div>
              <p className="mt-0.5 text-xs font-medium text-slate-300">
                {isTutorialMatch
                  ? guidePickAvailable
                    ? '请点击或拖动高亮的推荐雀卡收入备用区'
                    : '本轮无需选购，可先浏览上架雀卡，等待回合推进'
                  : staged
                    ? '已选定本轮雀卡 · 点击「撤回」或将两张牌拖回原位可反悔'
                    : '拖动上方雀卡至下方槽位即可收入或替换（也支持点选）'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {staged && (
                <button
                  type="button"
                  onClick={undoStaged}
                  className="relative inline-flex h-[40px] items-center gap-1.5 overflow-hidden rounded-xl border-2 border-amber-300/90 bg-amber-500/20 px-4 text-xs font-black text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.35)] transition hover:bg-amber-500/30"
                >
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 bg-amber-400/25 transition-all duration-75"
                    style={{ width: `${undoPct}%` }}
                  />
                  <RotateCcw className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">撤回 {(remainingMs / 1000).toFixed(1)}s</span>
                </button>
              )}

              <button
                type="button"
                disabled={self.ap < 1 || staged !== null || isTutorialMatch}
                onClick={() => {
                  setSelectedTopIndex(null);
                  setHoveredPreview(null);
                  redrawCard();
                }}
                className="inline-flex h-[40px] items-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-500/15 px-3.5 text-xs font-black text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重抽 (1 AP)
              </button>

              <button
                type="button"
                onClick={closeAndCommit}
                className="inline-flex h-[40px] items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/90 px-3 text-xs font-black text-slate-300 transition hover:border-amber-400/60 hover:text-amber-200"
              >
                <ChevronDown className="h-4 w-4" />
                收起
              </button>
            </div>
          </div>

          {/* 上排：3 张商店雀卡 */}
          <div className="mt-2 flex items-center justify-center gap-6">
            {topSlots.map((slot) => {
              const isTutorialTarget =
                guidePickAvailable && slot.cardId === guidePickCard;
              const isLockedByTutorial =
                isTutorialMatch && !isTutorialTarget;
              const slotDraggable = slot.draggable && !isLockedByTutorial;
              const isSelected = !staged && selectedTopIndex === slot.index;
              const isBeingDragged =
                Boolean(dragState?.moved) && dragState?.zone === 'top' && dragState?.index === slot.index;
              const isReverseDropTarget =
                Boolean(dragState?.moved) &&
                dragState?.zone === 'bottom' &&
                staged !== null &&
                isReverseUndoDrag(staged, 'bottom', dragState!.index, 'top', slot.index) &&
                dragState?.hoverZone === 'top' &&
                dragState?.hoverIndex === slot.index;
              const showEmptyUndoSlot = slot.isSwappedOut && slot.cardId === null;

              return (
                <div
                  key={`top-${slot.index}`}
                  ref={(el) => {
                    topSlotRefs.current[slot.index] = el;
                  }}
                  onDragStart={(e) => e.preventDefault()}
                  onPointerDown={(e) =>
                    startDrag(e, 'top', slot.index, slot.cardId, slotDraggable)
                  }
                  onMouseEnter={() => {
                    if (!dragState?.moved && slot.cardId !== null) {
                      setHoveredPreview({ zone: 'top', index: slot.index, cardId: slot.cardId });
                    }
                  }}
                  onMouseLeave={() =>
                    setHoveredPreview((cur) =>
                      cur?.zone === 'top' && cur.index === slot.index ? null : cur,
                    )
                  }
                  className={`relative touch-none rounded-[14px] p-1 transition-all duration-150 ${
                    isReverseDropTarget
                      ? 'scale-105 ring-2 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.75)]'
                      : isBeingDragged
                        ? 'opacity-30'
                        : isLockedByTutorial
                          ? 'cursor-not-allowed opacity-40 grayscale'
                          : slot.dimmed
                            ? slotDraggable
                              ? 'cursor-grab opacity-50 grayscale hover:opacity-75'
                              : 'cursor-default opacity-40 grayscale'
                            : isTutorialTarget
                              ? '-translate-y-1.5 scale-[1.05] cursor-pointer ring-4 ring-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.9)]'
                              : isSelected
                                ? '-translate-y-1.5 scale-[1.05] cursor-grab ring-2 ring-emerald-400 shadow-[0_0_22px_rgba(52,211,153,0.65)]'
                                : 'cursor-grab hover:-translate-y-1.5 hover:scale-[1.05]'
                  }`}
                >
                  {isTutorialTarget && (
                    <img
                      src={BATTLE_UI.tutorialHand}
                      alt="点击收入"
                      draggable={false}
                      className="pointer-events-none absolute bottom-3 right-3 z-40 h-9 w-9 animate-bounce object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.95)]"
                    />
                  )}
                  {showEmptyUndoSlot ? (
                    <div
                      className={`flex aspect-[5/7] w-[224px] flex-col items-center justify-center rounded-[12px] border-2 border-dashed px-3 text-center ${
                        isReverseDropTarget
                          ? 'border-amber-300 bg-amber-500/20 text-amber-100'
                          : 'border-slate-600/80 bg-slate-900/70 text-slate-400'
                      }`}
                    >
                      <RotateCcw className="mb-2 h-6 w-6" />
                      <span className="text-sm font-black">
                        {isReverseDropTarget ? '松开撤回' : '已收入备用'}
                      </span>
                      <span className="mt-1 text-xs font-medium opacity-80">
                        将下方高亮牌拖回此处可撤回
                      </span>
                    </div>
                  ) : (
                    <div className="origin-center scale-[0.90]">
                      <SkillCardView
                        card={slot.cardId !== null ? cardMap.get(slot.cardId) : undefined}
                        cardId={slot.cardId!}
                        size="md"
                        selected={isSelected || isTutorialTarget}
                        badgeText={
                          isTutorialTarget
                            ? '点击收入'
                            : slot.isSwappedOut
                              ? isReverseDropTarget
                                ? '松开撤回'
                                : '拖回撤回'
                              : isSelected
                                ? '点下方槽位'
                                : undefined
                        }
                        badgeTone={isSelected ? 'emerald' : 'amber'}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 下排：3 个备用槽（拖至此收入或直接替换；刚换入的牌高亮可拖回） */}
          <div className={`mt-2.5 rounded-2xl px-4 py-2.5 ${BATTLE_TIER3_SUBTLE_CARD}`}>
            <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-300">我的备用雀卡</span>
              <span className={staged ? 'text-amber-200' : 'text-slate-400'}>
                {staged
                  ? '高亮雀卡可拖回上方原槽位撤回'
                  : selectedTopIndex !== null
                    ? '请点击或拖向下方任意槽位完成放入 / 替换'
                    : '将上方雀卡拖入空槽或覆盖已有雀卡（悬停可放大预览）'}
              </span>
            </div>

            <div className="flex items-center justify-center gap-8">
              {bottomSlots.map((slot) => {
                const isBeingDragged =
                  Boolean(dragState?.moved) &&
                  dragState?.zone === 'bottom' &&
                  dragState?.index === slot.index;
                const isDropTarget =
                  Boolean(dragState?.moved) &&
                  dragState?.zone === 'top' &&
                  !staged &&
                  dragState?.hoverZone === 'bottom' &&
                  dragState?.hoverIndex === slot.index;
                const isReverseDropTarget =
                  Boolean(dragState?.moved) &&
                  dragState?.zone === 'top' &&
                  staged !== null &&
                  isReverseUndoDrag(staged, 'top', dragState!.index, 'bottom', slot.index) &&
                  dragState?.hoverZone === 'bottom' &&
                  dragState?.hoverIndex === slot.index;
                const clickableForTapSwap = !staged && selectedTopIndex !== null;

                return (
                  <div
                    key={`bottom-${slot.index}`}
                    onMouseEnter={() => {
                      if (!dragState?.moved && slot.cardId !== null) {
                        setHoveredPreview({
                          zone: 'bottom',
                          index: slot.index,
                          cardId: slot.cardId,
                        });
                      }
                    }}
                    onMouseLeave={() =>
                      setHoveredPreview((cur) =>
                        cur?.zone === 'bottom' && cur.index === slot.index ? null : cur,
                      )
                    }
                    className="relative"
                  >
                    <div
                      ref={(el) => {
                        bottomSlotRefs.current[slot.index] = el;
                      }}
                      onDragStart={(e) => e.preventDefault()}
                      onClick={() => {
                        if (!isDragging && clickableForTapSwap) {
                          stageSwap(selectedTopIndex!, slot.index);
                        }
                      }}
                      onPointerDown={(e) => {
                        if (slot.draggable) {
                          startDrag(e, 'bottom', slot.index, slot.cardId, true);
                        } else if (clickableForTapSwap && slot.cardId !== null) {
                          startDrag(e, 'bottom', slot.index, slot.cardId, false, true);
                        }
                      }}
                      className={`relative touch-none rounded-[12px] p-0.5 transition-all duration-150 ${
                        isBeingDragged
                          ? 'opacity-30'
                          : isDropTarget || isReverseDropTarget
                            ? '-translate-y-1 scale-105 ring-2 ring-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.75)]'
                            : slot.highlighted
                              ? '-translate-y-1 scale-105 cursor-grab ring-2 ring-amber-300 shadow-[0_0_26px_rgba(251,191,36,0.85)]'
                              : clickableForTapSwap
                                ? 'cursor-pointer ring-1 ring-emerald-400/60 hover:-translate-y-1 hover:ring-2 hover:ring-emerald-300'
                                : 'cursor-default'
                      }`}
                    >
                      {slot.cardId === null ? (
                        <div
                          className={`flex aspect-[5/7] w-[76px] flex-col items-center justify-center rounded-[10px] border-2 border-dashed text-xs font-black ${
                            isDropTarget
                              ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100'
                              : clickableForTapSwap
                                ? 'border-emerald-400/70 bg-emerald-500/10 text-emerald-200'
                                : 'border-slate-700/80 bg-slate-950/60 text-slate-500'
                          }`}
                        >
                          <span>{isDropTarget ? '松开收入' : '空槽'}</span>
                        </div>
                      ) : (
                        <SkillCardView
                          card={cardMap.get(slot.cardId)}
                          cardId={slot.cardId}
                          size="xs"
                          selected={slot.highlighted || isDropTarget}
                          badgeText={
                            isDropTarget
                              ? '松开替换'
                              : isReverseDropTarget
                                ? '松开撤回'
                                : slot.highlighted
                                  ? '刚换入'
                                  : undefined
                          }
                          badgeTone={isDropTarget ? 'emerald' : 'amber'}
                        />
                      )}
                    </div>

                    {/* 悬停预览完整卡面（紧贴对应槽位上方，支持移入卡片查看术语词典） */}
                    {!dragState?.moved &&
                      hoveredPreview?.zone === 'bottom' &&
                      hoveredPreview.index === slot.index &&
                      slot.cardId !== null && (
                        <div className="pointer-events-auto absolute bottom-full left-1/2 z-50 -translate-x-1/2 pb-3">
                          <div className="rounded-2xl border-2 border-amber-300/80 bg-slate-950/95 p-2 shadow-2xl backdrop-blur-xl">
                            <SkillCardView
                              card={cardMap.get(slot.cardId)}
                              cardId={slot.cardId}
                              size="md"
                            />
                          </div>
                        </div>
                      )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 跟手拖拽浮层 */}
      {dragState?.moved && (
        <div
          style={{ left: `${dragState.curX}px`, top: `${dragState.curY}px` }}
          className="pointer-events-none fixed z-[90] -translate-x-1/2 -translate-y-1/2 rotate-2 scale-105 opacity-95 drop-shadow-[0_24px_40px_rgba(0,0,0,0.85)]"
        >
          <SkillCardView card={cardMap.get(dragState.cardId)} cardId={dragState.cardId} size="sm" />
        </div>
      )}
    </>
  );
}

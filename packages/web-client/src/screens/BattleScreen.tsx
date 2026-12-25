import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  LogOut,
  MessageSquare,
  ScrollText,
  Shield,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  CommonProto,
  GameStateProto,
  isNoDeadline,
  LoginProto,
  phaseName,
  sortHandTiles,
  tileKindFromId,
  tileName,
  tileNameFromKind,
  windName,
  type ServerCardRow,
} from '@mahjong-web/shared';
import {
  BACKGROUNDS,
  BATTLE_UI,
  getHeroArt,
  getTileArtByKind,
} from '../assets/assetMap.js';
import { sfx } from '../audio/sfxManager.js';
import { calcBattleEdgeInset } from '../battle/battleStageScale.js';
import { AsyncCardShop } from '../battle/AsyncCardShop.js';
import { BattleActionDock } from '../battle/BattleActionDock.js';
import {
  BATTLE_FOOTER_RAIL,
  BATTLE_RESERVE_EMPTY_SLOT,
  BATTLE_SCRIM_MODAL,
  BATTLE_SCRIM_TABLE_FOCUS,
  BATTLE_TIER2_PILL,
  BATTLE_TIER2_PILL_ACTIVE,
  BATTLE_TIER3_PANEL,
} from '../battle/battleTheme.js';
import { BattleVfxLayer } from '../battle/BattleVfxLayer.js';
import { CutInBanner } from '../battle/CutInBanner.js';
import { DrawGameTransition } from '../battle/DrawGameTransition.js';
import { FullScreenWinVideo } from '../battle/FullScreenWinVideo.js';
import {
  InputCollectorModal,
  isInstantCast,
  isPureOpponentTargetCast,
  needsOpponentTarget,
  type SkillCastRequest,
} from '../battle/InputCollectorModal.js';
import { MahjongTable25D } from '../battle/MahjongTable25D.js';
import { PendingOverlays } from '../battle/PendingOverlays.js';
import { SeatCard } from '../battle/SeatCard.js';
import { SettleModal } from '../battle/SettleModal.js';
import { SkillCardView } from '../battle/SkillCardView.js';
import {
  evaluateSkillPhaseAutoSkip,
  SKILL_PHASE_AUTO_SKIP_DELAY_MS,
  SKILL_PHASE_AUTO_SKIP_TOAST_MS,
} from '../battle/skillPhaseAutoSkip.js';
import { computeDiscardWaitMap } from '../battle/tenpaiHint.js';
import { TileSprite } from '../battle/TileSprite.js';
import { isTargetTile, resolveTutorialGuide, TUTORIAL_INTRO_SLIDES } from '../battle/tutorialGuide.js';
import { WinDamageOverlay } from '../battle/WinDamageOverlay.js';
import { AudioControlButton } from '../components/AudioControlButton.js';
import { GlossaryText } from '../components/GlossaryText.js';
import { PreloadOverlay } from '../components/PreloadOverlay.js';
import { IS_DEV_TOOLS_ENABLED } from '../config/env.js';
import { BATTLE_STAGE_PROFILE } from '../layout/stageLayout.js';
import { StageViewport, useStageLayout } from '../layout/StageViewport.js';
import { friendlyErrorCode, useGameStore } from '../store/gameStore.js';

/**
 * 对标《雀魂》基础体验的全屏 2.5D 麻将战局界面：
 * - 外层由 StageViewport 管理 16:9（1600×900）~ 18:9（1800×900）弹性宽度缩放
 * - 满屏透视实木翡翠麻将桌（MahjongTable25D）占据视觉主舞台
 * - 四角不重叠名牌 + 非遮挡左下角可折叠战报抽屉
 * - 悬停/选中手牌自动弹出《雀魂》听牌提示浮窗（含每张剩余枚数）
 * - 动漫角色技能/和牌横扫切入（CutInBanner）+ 真实音效开关
 */
export function BattleScreen() {
  return (
    <StageViewport
      profile={BATTLE_STAGE_PROFILE}
      stageClassName="bg-[#0a1311] text-slate-100 select-none shadow-[0_0_80px_rgba(0,0,0,0.95)]"
    >
      <BattleStageContent />
    </StageViewport>
  );
}

function BattleStageContent() {
  const { width: stageWidth } = useStageLayout();
  const edgeInset = calcBattleEdgeInset(stageWidth);
  const {
    stateSync,
    settleDetail,
    gameOver,
    matchMode,
    inOnboardingFlow,
    onboardingMode,
    account,
    authProfile,
    heroes,
    serverCards,
    seatNicknames,
    battlePreload,
    inspectResult,
    bannerText,
    statusNotice,
    activeCutIns,
    activeDiscardAnim,
    activeWinDamage,
    activeWinVideo,
    activeCoinBursts,
    activeSkillImpacts,
    activeMeldBursts,
    activeSkillNotice,
    activeSeatBubbles,
    drawGameTransitionActive,
    drawGameVideoIndex,
    seatHpPulses,
    lastDrawnTileId,
    battleLogs,
    emoteBubbles,
    lastActionAck,
    remainingMs,
    completeWinVideo,
    setDevDrawerOpen,
    returnToLobby,
    abandonTutorialToLobby,
    playSkillCard,
    playHeroSkill,
    endSkillPhase,
    setSafeTiles,
    discardTile,
    tributeOffer,
    skillTargetResponse,
    sendEmote,
  } = useGameStore();

  const [selectedHandTileId, setSelectedHandTileId] = useState<number | null>(null);
  const [hoveredHandTileId, setHoveredHandTileId] = useState<number | null>(null);
  const [safeMode, setSafeMode] = useState(false);
  const [activeSkillModal, setActiveSkillModal] = useState<SkillCastRequest | null>(null);
  const [targetingCast, setTargetingCast] = useState<SkillCastRequest | null>(null);
  const [preselectedTargetSeat, setPreselectedTargetSeat] = useState<number | null>(null);
  const [showLogDrawer, setShowLogDrawer] = useState(false);
  const [showEmoteBar, setShowEmoteBar] = useState(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [introSlideIdx, setIntroSlideIdx] = useState<number | null>(null);
  const [coachCollapsed, setCoachCollapsed] = useState(false);
  const introShownRoomRef = useRef<string | null>(null);
  const lastCoachStepKeyRef = useRef<string | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [hoveredHoldCardIdx, setHoveredHoldCardIdx] = useState<number | null>(null);
  const [screenShake, setScreenShake] = useState<{ id: number; intensity: number } | null>(null);
  const [isAsyncShopOpen, setIsAsyncShopOpen] = useState(false);
  const [tutorialLockedVersion, setTutorialLockedVersion] = useState<bigint | null>(null);
  const [autoSkipPending, setAutoSkipPending] = useState(false);
  const [autoSkipToast, setAutoSkipToast] = useState<{ id: number; text: string } | null>(null);
  const reserveAreaRef = useRef<HTMLDivElement>(null);
  const lastAutoSkippedVersionRef = useRef<bigint | null>(null);
  const autoSkipToastSeqRef = useRef(1);
  const autoSkipToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (autoSkipToastTimerRef.current !== null) {
        window.clearTimeout(autoSkipToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (hoveredHoldCardIdx === null) return;
    const onPointerDown = (e: PointerEvent) => {
      if (reserveAreaRef.current && !reserveAreaRef.current.contains(e.target as Node)) {
        setHoveredHoldCardIdx(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [hoveredHoldCardIdx]);

  useEffect(() => {
    if (!targetingCast) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTargetingCast(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [targetingCast]);

  // 和牌伤害光束命中瞬间（t=740ms）触发轻微整屏震动反馈
  useEffect(() => {
    if (!activeWinDamage || activeWinDamage.targets.length === 0) return;
    const maxDmg = Math.max(...activeWinDamage.targets.map((t) => t.damageX10));
    const hasKo = activeWinDamage.targets.some((t) => t.isKo);
    const intensity = hasKo ? 11 : maxDmg >= 100 ? 8 : 5;
    const startId = window.setTimeout(() => {
      setScreenShake({ id: activeWinDamage.id, intensity });
    }, 730);
    const clearId = window.setTimeout(() => {
      setScreenShake((cur) => (cur?.id === activeWinDamage.id ? null : cur));
    }, 1150);
    return () => {
      window.clearTimeout(startId);
      window.clearTimeout(clearId);
    };
  }, [activeWinDamage]);

  const isTutorialMatch = matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL;
  const isMandatoryTutorial = isTutorialMatch && inOnboardingFlow && onboardingMode === 'mandatory';
  const tutorialGuide = useMemo(
    () => (isTutorialMatch ? resolveTutorialGuide(stateSync, matchMode) : null),
    [isTutorialMatch, stateSync, matchMode],
  );

  // 新手局首次开场时弹出原版配音开场引导（若已在完整漫画剧情中看过开场，则跳过重复弹窗）
  const activeRoomId = stateSync?.roomId || 'tutorial';
  const shouldInitIntro = Boolean(
    isTutorialMatch &&
      !inOnboardingFlow &&
      battlePreload.ready &&
      introShownRoomRef.current !== activeRoomId &&
      stateSync?.self &&
      stateSync.turnIndex <= 1 &&
      stateSync.self.discardTiles.length === 0,
  );
  useEffect(() => {
    if (!isTutorialMatch) {
      introShownRoomRef.current = null;
      setIntroSlideIdx(null);
      return;
    }
    if (!shouldInitIntro) return;
    introShownRoomRef.current = activeRoomId;
    setIntroSlideIdx(0);
  }, [isTutorialMatch, shouldInitIntro, activeRoomId]);

  // 新手局进入新引导步骤时自动展开纯文字教官提示（本场已统一去除对局语音）
  const currentStepKey = tutorialGuide?.stepKey ?? null;
  useEffect(() => {
    if (!isTutorialMatch || !currentStepKey) {
      if (!isTutorialMatch) {
        lastCoachStepKeyRef.current = null;
      }
      return;
    }
    if (lastCoachStepKeyRef.current !== currentStepKey) {
      lastCoachStepKeyRef.current = currentStepKey;
      setCoachCollapsed(false);
    }
  }, [isTutorialMatch, currentStepKey]);

  useEffect(() => {
    return () => {
      sfx.stopTutorialVoice();
    };
  }, []);

  useEffect(() => {
    setTutorialLockedVersion(null);
  }, [stateSync?.stateVersion, lastActionAck?.seq]);

  const cardMap = useMemo(() => {
    const m = new Map<number, ServerCardRow>();
    for (const c of serverCards) m.set(c.id, c);
    return m;
  }, [serverCards]);

  const heroMap = useMemo(() => {
    const m = new Map<number, LoginProto.HeroConfig>();
    for (const h of heroes) m.set(h.heroId, h);
    return m;
  }, [heroes]);

  // 实时倒计时（接入 ClockSync 单调时钟，自动识别新手局 BigInt 无超时哨兵）
  const pendingDeadline = stateSync?.pending?.deadlineMs ?? 0n;
  useEffect(() => {
    if (!stateSync?.pending || stateSync.pending.kind === GameStateProto.PendingAction_Kind.PENDING_NONE) {
      setCountdownSec(null);
      return;
    }
    if (isNoDeadline(pendingDeadline)) {
      setCountdownSec(null);
      return;
    }
    const update = () => {
      const rem = remainingMs(pendingDeadline);
      setCountdownSec(rem === null ? null : Math.ceil(rem / 1000));
    };
    update();
    const id = window.setInterval(update, 200);
    return () => window.clearInterval(id);
  }, [pendingDeadline, remainingMs, stateSync?.pending]);

  const pendingKind = stateSync?.pending?.kind ?? GameStateProto.PendingAction_Kind.PENDING_NONE;
  const tutorialSafeGateActive =
    matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL &&
    pendingKind === GameStateProto.PendingAction_Kind.PENDING_DISCARD &&
    Boolean(stateSync?.pending?.canSetSafeTiles) &&
    (stateSync?.self?.discardTiles.length ?? 0) === 2 &&
    (stateSync?.self?.safeTileIds.length ?? 0) < 4;

  useEffect(() => {
    setSelectedHandTileId(null);
    setHoveredHandTileId(null);
    setTargetingCast(null);
    setPreselectedTargetSeat(null);
    if (pendingKind !== GameStateProto.PendingAction_Kind.PENDING_DISCARD) {
      setSafeMode(false);
    } else if (tutorialSafeGateActive) {
      // 教程局 R3 安全牌闸门：自动切入安全牌标记模式，彻底消除“点击切牌报错卡死”困惑
      setSafeMode(true);
    }
  }, [pendingKind, stateSync?.stateVersion, tutorialSafeGateActive]);

  // 安全牌一旦设满 4 张且处于教程安全牌闸门结束瞬间，自动退出安全牌选择态以便立即切牌
  const currentSafeCount = stateSync?.self?.safeTileIds.length ?? 0;
  useEffect(() => {
    if (
      matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL &&
      pendingKind === GameStateProto.PendingAction_Kind.PENDING_DISCARD &&
      currentSafeCount >= 4 &&
      safeMode
    ) {
      setSafeMode(false);
    }
  }, [matchMode, pendingKind, currentSafeCount, safeMode]);

  // 预计算切牌听牌提示表（仅在 3n+2 张手牌时执行，纯内存 < 1ms）
  const discardWaitMap = useMemo(() => {
    if (!stateSync || !stateSync.self) return new Map();
    return computeDiscardWaitMap(stateSync);
  }, [stateSync]);

  // 非新手局进入技能阶段时，若 AP 不足以释放任意卡牌或技能，则弹出提示并自动跳过
  const isAutoSkipBlockedByUi = Boolean(
    activeSkillModal ||
      targetingCast ||
      inspectResult ||
      activeWinVideo ||
      drawGameTransitionActive ||
      isAsyncShopOpen,
  );
  useEffect(() => {
    if (pendingKind !== GameStateProto.PendingAction_Kind.PENDING_SKILL || !stateSync) {
      setAutoSkipPending(false);
      return;
    }
    const decision = evaluateSkillPhaseAutoSkip({
      stateSync,
      matchMode,
      cardMap,
      isBlockedByUi: isAutoSkipBlockedByUi,
    });
    if (!decision.shouldSkip || lastAutoSkippedVersionRef.current === stateSync.stateVersion) {
      setAutoSkipPending(false);
      return;
    }

    setAutoSkipPending(true);
    const toastId = autoSkipToastSeqRef.current++;
    setAutoSkipToast({ id: toastId, text: decision.reasonText });
    if (autoSkipToastTimerRef.current !== null) {
      window.clearTimeout(autoSkipToastTimerRef.current);
    }
    autoSkipToastTimerRef.current = window.setTimeout(() => {
      setAutoSkipToast((cur) => (cur?.id === toastId ? null : cur));
      autoSkipToastTimerRef.current = null;
    }, SKILL_PHASE_AUTO_SKIP_TOAST_MS);

    const skipVersion = stateSync.stateVersion;
    const timerId = window.setTimeout(() => {
      if (lastAutoSkippedVersionRef.current === skipVersion) return;
      lastAutoSkippedVersionRef.current = skipVersion;
      endSkillPhase({ silent: true, autoSkipNotice: decision.reasonText });
    }, SKILL_PHASE_AUTO_SKIP_DELAY_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    pendingKind,
    stateSync,
    matchMode,
    cardMap,
    isAutoSkipBlockedByUi,
    endSkillPhase,
  ]);

  if (!stateSync || !stateSync.self) {
    if (!battlePreload.ready) {
      return (
        <PreloadOverlay
          title="正在进入牌桌"
          label={battlePreload.label || '正在加载对局牌面与角色语音...'}
          loaded={battlePreload.loaded}
          total={battlePreload.total}
        />
      );
    }
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-950 text-slate-200">
        <img
          src={BACKGROUNDS.battle}
          alt="牌桌背景"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="relative z-10 flex flex-col items-center gap-3 rounded-2xl border border-amber-400/40 bg-slate-950/90 px-8 py-6 shadow-2xl backdrop-blur">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
          <div className="text-sm font-bold tracking-wider text-amber-200">牌局准备中，正在洗牌...</div>
        </div>
      </div>
    );
  }

  const self = stateSync.self;
  const selfSeat = self.seat;

  const oppByRel = (offset: 1 | 2 | 3) => {
    const targetSeat = (selfSeat + offset) % 4;
    return stateSync.opponents.find((o) => o.seat === targetSeat);
  };
  const rightOpp = oppByRel(1);
  const acrossOpp = oppByRel(2);
  const leftOpp = oppByRel(3);

  const pending = stateSync.pending;
  const isDiscardPending = pendingKind === GameStateProto.PendingAction_Kind.PENDING_DISCARD;
  const isSkillPending = pendingKind === GameStateProto.PendingAction_Kind.PENDING_SKILL;
  const isTributeOfferPending = pendingKind === GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_OFFER;
  const canSetSafe = isDiscardPending && Boolean(pending?.canSetSafeTiles);
  const forcedDiscardSet = new Set(pending?.forcedDiscardTileIds ?? []);

  const safeSet = new Set(self.safeTileIds);
  const selfHasJingu = self.activeStatuses.some(
    (s) => s.type === CommonProto.StatusType.STATUS_JINGU,
  );
  const goldIdSet = new Set(self.myGoldTiles.map((g) => g.tileId));
  const bodyguardIdSet = new Set(
    self.activeStatuses
      .filter((st) => st.type === CommonProto.StatusType.STATUS_SAFEBOX)
      .flatMap((st) => st.affectedTileIds),
  );
  const myJiKindSet = new Set(
    stateSync.specialTiles
      .filter(
        (mk) =>
          mk.markType === CommonProto.SpecialMarkType.MARK_JI &&
          (mk.applySeats.length === 0 || mk.applySeats.includes(selfSeat)),
      )
      .map((mk) => mk.kindIndex),
  );
  if (self.heroId === 3) myJiKindSet.add(18);

  // 手牌拆分：摸入第 3n+2 张时，将“真正刚摸到的那张牌”独立放在最右侧留出物理空隙，
  // 左侧 13（或 3n+1）张理牌后紧密贴合排列，绝不把刚摸入的牌混排到中间。
  const { standingHand, drawnTile } = (() => {
    if (self.handTiles.length % 3 !== 2) {
      return { standingHand: sortHandTiles(self.handTiles), drawnTile: null as CommonProto.Tile | null };
    }
    const targetDrawn =
      (lastDrawnTileId !== null ? self.handTiles.find((t) => t.tileId === lastDrawnTileId) : undefined) ??
      self.handTiles[self.handTiles.length - 1] ??
      null;
    if (!targetDrawn) {
      return { standingHand: sortHandTiles(self.handTiles), drawnTile: null as CommonProto.Tile | null };
    }
    const rest = self.handTiles.filter((t) => t.tileId !== targetDrawn.tileId);
    return { standingHand: sortHandTiles(rest), drawnTile: targetDrawn };
  })();
  const orderedHand = drawnTile ? [...standingHand, drawnTile] : standingHand;

  const marksForSeat = (seat: number) =>
    stateSync.specialTiles.filter((mk) => mk.applySeats.includes(seat));

  const activeEmoteForSeat = (seat: number) => {
    const now = Date.now();
    return emoteBubbles.find((b) => b.seat === seat && b.expiresAt > now)?.emoteId ?? null;
  };

  const toggleSafeTile = (tileId: number) => {
    if (!canSetSafe) return;
    const next = safeSet.has(tileId)
      ? self.safeTileIds.filter((id) => id !== tileId)
      : self.safeTileIds.length < 4
        ? [...self.safeTileIds, tileId]
        : self.safeTileIds;
    setSafeTiles(next);
  };

  const isTutorialActionLocked =
    isTutorialMatch &&
    stateSync !== null &&
    tutorialLockedVersion !== null &&
    tutorialLockedVersion === stateSync.stateVersion;

  const isGuidedTileAction =
    (isDiscardPending && !safeMode && tutorialGuide?.actionKind === 'discard_tile') ||
    (isTributeOfferPending && tutorialGuide?.actionKind === 'tribute_offer');
  const hasGuidedTileInHand =
    isGuidedTileAction && self.handTiles.some((t) => isTargetTile(t, tutorialGuide));

  const handleHandTileClick = (tileId: number) => {
    if (isTutorialActionLocked) return;
    const clickedTile = self.handTiles.find((t) => t.tileId === tileId);
    if (isTributeOfferPending) {
      if (isTutorialMatch && tutorialGuide?.actionKind !== 'tribute_offer') {
        return;
      }
      if (
        hasGuidedTileInHand &&
        tutorialGuide?.actionKind === 'tribute_offer' &&
        clickedTile &&
        !isTargetTile(clickedTile, tutorialGuide)
      ) {
        return;
      }
      if (isTutorialMatch) setTutorialLockedVersion(stateSync.stateVersion);
      tributeOffer(tileId);
      return;
    }
    if (!isDiscardPending) {
      setSelectedHandTileId((prev) => (prev === tileId ? null : tileId));
      return;
    }
    // 教程局安全牌教学首帧防竞态：即使 safeMode 尚未完成渲染提交也强制进入标记逻辑
    if (
      isTutorialMatch &&
      (tutorialSafeGateActive || tutorialGuide?.actionKind === 'mark_safe_tiles')
    ) {
      toggleSafeTile(tileId);
      return;
    }
    if (safeMode && canSetSafe) {
      toggleSafeTile(tileId);
      return;
    }
    if (isTutorialMatch && tutorialGuide?.actionKind !== 'discard_tile') {
      return;
    }
    if (
      hasGuidedTileInHand &&
      tutorialGuide?.actionKind === 'discard_tile' &&
      clickedTile &&
      !isTargetTile(clickedTile, tutorialGuide)
    ) {
      return;
    }
    if (forcedDiscardSet.size > 0 && !forcedDiscardSet.has(tileId)) {
      return;
    }
    if (selectedHandTileId === tileId) {
      if (isTutorialMatch) setTutorialLockedVersion(stateSync.stateVersion);
      discardTile(tileId);
      setSelectedHandTileId(null);
    } else {
      sfx.play('click', 0.6);
      setSelectedHandTileId(tileId);
    }
  };

  const handleCastSkillRequest = (req: SkillCastRequest) => {
    if (isInstantCast(req)) {
      setTargetingCast(null);
      setPreselectedTargetSeat(null);
      if (req.kind === 'card') {
        playSkillCard(req.cardId);
      } else {
        playHeroSkill(req.heroSkill.skillId);
      }
      return;
    }
    if (needsOpponentTarget(req)) {
      setActiveSkillModal(null);
      setPreselectedTargetSeat(null);
      setTargetingCast(req);
      return;
    }
    setTargetingCast(null);
    setPreselectedTargetSeat(null);
    setActiveSkillModal(req);
  };

  // 牌桌直选对手目标态（统一收口：指向型雀卡 5/6/8/11/16 与定缺换三张对手选择）
  const activeSeatTargeting: {
    title: string;
    cardRow?: ServerCardRow;
    cardId?: CommonProto.CardId;
    selectableSeats: number[];
    guidedSeat?: number;
    cancelable: boolean;
  } | null = (() => {
    if (targetingCast && isSkillPending) {
      const selectableSeats =
        targetingCast.kind === 'card'
          ? targetingCast.playable.selectableTargetSeats
          : stateSync.opponents.filter((o) => !o.eliminated).map((o) => o.seat);
      const guidedSeat =
        tutorialGuide?.actionKind === 'cast_reserve_card' &&
        targetingCast.kind === 'card' &&
        targetingCast.cardId === tutorialGuide.targetCardId
          ? tutorialGuide.targetSeat
          : undefined;
      return {
        title: targetingCast.kind === 'card' ? targetingCast.cardRow.name : targetingCast.heroSkill.name,
        cardRow: targetingCast.kind === 'card' ? targetingCast.cardRow : undefined,
        cardId: targetingCast.kind === 'card' ? targetingCast.cardId : undefined,
        selectableSeats,
        guidedSeat,
        cancelable: true,
      };
    }
    if (pendingKind === GameStateProto.PendingAction_Kind.PENDING_CHOOSE_SWAP_TARGET) {
      return {
        title: '定缺 · 换三张',
        selectableSeats: pending?.selectableTargetSeats ?? [],
        cancelable: false,
      };
    }
    return null;
  })();

  const handleTargetOpponentClick = (seat: number) => {
    sfx.play('click', 0.8);
    if (pendingKind === GameStateProto.PendingAction_Kind.PENDING_CHOOSE_SWAP_TARGET) {
      skillTargetResponse({ chosenTargetSeat: seat });
      return;
    }
    if (!targetingCast) return;
    if (isPureOpponentTargetCast(targetingCast) && targetingCast.kind === 'card') {
      playSkillCard(targetingCast.cardId, { targetSeats: [seat] });
      setTargetingCast(null);
      setPreselectedTargetSeat(null);
      return;
    }
    // 例如「懂你意思」：先在牌桌选定对手，再进入仅选支付手牌的参数窗
    setPreselectedTargetSeat(seat);
    setActiveSkillModal(targetingCast);
    setTargetingCast(null);
  };

  const targetingPropsFor = (seat: number): {
    targetingState: 'none' | 'selectable' | 'locked' | 'guided';
    onTargetSelect?: () => void;
  } => {
    if (!activeSeatTargeting) return { targetingState: 'none' };
    const isAllowed = activeSeatTargeting.selectableSeats.includes(seat);
    const isGuidedMatch = activeSeatTargeting.guidedSeat !== undefined && seat === activeSeatTargeting.guidedSeat;
    const isBlockedByGuide = activeSeatTargeting.guidedSeat !== undefined && seat !== activeSeatTargeting.guidedSeat;
    if (!isAllowed || isBlockedByGuide) return { targetingState: 'locked' };
    return {
      targetingState: isGuidedMatch ? 'guided' : 'selectable',
      onTargetSelect: () => handleTargetOpponentClick(seat),
    };
  };

  const playableCardMap = new Map((pending?.playableCards ?? []).map((p) => [p.cardId, p]));

  // 当前悬停或选中的听牌提示
  const focusWaitTileId = hoveredHandTileId ?? selectedHandTileId;
  const activeWaitSummary =
    isDiscardPending && focusWaitTileId !== null ? discardWaitMap.get(focusWaitTileId) ?? null : null;

  const hasBlockingCenterModal =
    Boolean(activeSkillModal) ||
    isAsyncShopOpen ||
    pendingKind === GameStateProto.PendingAction_Kind.PENDING_DRAW_CARD ||
    pendingKind === GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_DECIDE ||
    pendingKind === GameStateProto.PendingAction_Kind.PENDING_HERO_SKILL_WINDOW;

  const activeIntroSlide = introSlideIdx !== null ? TUTORIAL_INTRO_SLIDES[introSlideIdx] ?? null : null;

  return (
    <motion.div
      animate={
        screenShake
          ? {
              x: [
                0,
                -screenShake.intensity,
                screenShake.intensity,
                -screenShake.intensity * 0.7,
                screenShake.intensity * 0.5,
                0,
              ],
              y: [0, screenShake.intensity * 0.45, -screenShake.intensity * 0.4, screenShake.intensity * 0.25, 0],
            }
          : { x: 0, y: 0 }
      }
      transition={{ duration: 0.36, ease: 'easeOut' }}
      className="relative flex h-full w-full flex-col overflow-hidden"
    >
      {/* 方案 A：暖木和风学院部室环境背景 + 复古暖咖边缘暗角 */}
      <img
        src={BACKGROUNDS.battleClubroom}
        alt="学院部室背景"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(28,18,10,0.08) 0%, rgba(18,11,7,0.48) 68%, rgba(10,6,4,0.82) 100%)',
        }}
      />
      {/* 右上角 Persona 风格漫画斜切角饰（透明抠图，pointer-events-none 绝不挡按钮） */}
      <img
        src={BATTLE_UI.cornerSlash}
        alt=""
        draggable={false}
        className="pointer-events-none absolute right-0 top-0 z-[15] w-[300px] max-w-[24%] object-contain opacity-85 drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]"
      />

      {/* ============ 顶部精简信息条（锁定 56px 高度，方案 A 实木漆器黄铜徽章） ============ */}
      <header className="relative z-30 flex h-[56px] shrink-0 items-center justify-between gap-3 px-5 pt-1.5">
        {/* 左上：局次与阶段铭牌 */}
        <div className={`flex h-[44px] items-center gap-2.5 rounded-full px-4 text-base ${BATTLE_TIER2_PILL}`}>
          <span className="font-black text-[#f6d388]">
            {windName(stateSync.prevalentWind)} {stateSync.roundInWind} 局
          </span>
          <span className="text-[#c99b56]/45">|</span>
          <span className="text-[#f6e7cb]">第 {stateSync.turnIndex} 回合</span>
          <span className="text-[#c99b56]/45">|</span>
          <span className="font-bold text-emerald-300">
            {phaseName(stateSync.phase)} · {seatNicknames[stateSync.currentSeat] || `座位${stateSync.currentSeat}`}
          </span>
        </div>

        {/* 中上：轻提示 / 错因提示横幅（全视口宽度均可见） */}
        {(bannerText || (lastActionAck && lastActionAck.code !== CommonProto.ErrorCode.ERR_OK)) && (
          <div
            className={`flex h-[44px] max-w-xl items-center truncate rounded-full border px-5 text-base font-bold shadow backdrop-blur ${
              lastActionAck && lastActionAck.code !== CommonProto.ErrorCode.ERR_OK
                ? 'border-amber-400/75 bg-[#2d170b]/90 text-amber-200'
                : 'border-[#c99b56]/55 bg-[#16100c]/85 text-[#f6e7cb]'
            }`}
          >
            <span className="truncate">{bannerText}</span>
          </div>
        )}

        {/* 右上：音频控制/战报/诊断/大厅（表情入口已移至点击左下角自身头像） */}
        <div className="flex items-center gap-2">
          <AudioControlButton variant="battle" />
          <button
            onClick={() => setShowLogDrawer((v) => !v)}
            className={`inline-flex h-[44px] items-center gap-1.5 rounded-full px-4 text-base font-bold transition ${
              showLogDrawer
                ? BATTLE_TIER2_PILL_ACTIVE
                : `${BATTLE_TIER2_PILL} hover:border-[#e6be78] hover:text-white`
            }`}
          >
            <ScrollText className="h-5 w-5 text-[#e6be78]" />
            战报 ({battleLogs.length})
          </button>
          {IS_DEV_TOOLS_ENABLED && (
            <button
              onClick={() => setDevDrawerOpen(true)}
              className={`inline-flex h-[44px] items-center gap-1.5 rounded-full px-4 text-base font-bold transition hover:border-[#e6be78] hover:text-white ${BATTLE_TIER2_PILL}`}
            >
              <Wrench className="h-5 w-5 text-emerald-400" />
              诊断
            </button>
          )}
          {!isMandatoryTutorial && (
            <button
              onClick={() => {
                sfx.play('click', 0.65);
                setShowExitConfirm(true);
              }}
              className={`inline-flex h-[44px] items-center gap-1.5 rounded-full px-4 text-base font-bold transition hover:border-rose-400/75 hover:text-rose-200 ${BATTLE_TIER2_PILL}`}
            >
              <LogOut className="h-5 w-5" />
              大厅
            </button>
          )}
        </div>
      </header>

      {/* ============ 中央 2.5D 雀魂牌桌主舞台 + 四角名牌（锁定 692px 高度） ============ */}
      <main className="relative z-10 flex h-[692px] shrink-0 items-center justify-center overflow-visible px-3">
        {/* 2.5D 透视麻将桌本体 */}
        <MahjongTable25D
          stateSync={stateSync}
          countdownSec={countdownSec}
          activeDiscardAnim={activeDiscardAnim}
        />

        {/* 技能目标直选暗幕（点击空白取消，仅在可取消的技能选人态生效） */}
        {activeSeatTargeting && (
          <div
            onClick={() => {
              if (activeSeatTargeting.cancelable) setTargetingCast(null);
            }}
            className={`${BATTLE_SCRIM_TABLE_FOCUS} z-[28] ${
              activeSeatTargeting.cancelable ? 'cursor-pointer' : 'cursor-default'
            }`}
          />
        )}

        {/* 技能目标直选顶部 HUD 提示条 */}
        {activeSeatTargeting && (
          <div className="pointer-events-auto absolute left-1/2 top-4 z-[42] flex -translate-x-1/2 items-center gap-3.5 rounded-2xl border-2 border-amber-400/90 bg-slate-950/95 px-5 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.9)] backdrop-blur-md">
            {activeSeatTargeting.cardRow && (
              <SkillCardView
                card={activeSeatTargeting.cardRow}
                cardId={activeSeatTargeting.cardId}
                size="xs"
              />
            )}
            <div className="space-y-0.5 text-left">
              <div className="flex items-center gap-1.5 text-base font-black text-amber-200">
                <Crosshair className="h-5 w-5 text-amber-400" />
                正在施放【{activeSeatTargeting.title}】
              </div>
              <div className="text-sm font-medium text-emerald-200">
                请直接点击牌桌上高亮的对手头像
              </div>
            </div>
            {activeSeatTargeting.cancelable && (
              <button
                type="button"
                onClick={() => setTargetingCast(null)}
                className="ml-2 inline-flex h-[40px] items-center justify-center rounded-xl border border-slate-600 bg-slate-900 px-4 text-sm font-bold text-slate-200 hover:border-rose-400 hover:text-white"
              >
                取消 (ESC)
              </button>
            )}
          </div>
        )}

        {/* 新手局 · 醒目中央浮窗教官指导（有中央弹窗时自动上移顶部居中避免遮挡；放大字体与触控热区） */}
        {isTutorialMatch && introSlideIdx === null && (
          coachCollapsed ? (
            <div className="pointer-events-auto absolute left-1/2 top-2 z-[56] flex h-[50px] -translate-x-1/2 items-center gap-3 rounded-full border-2 border-amber-400/90 bg-slate-950/95 px-5 shadow-[0_10px_28px_rgba(0,0,0,0.85),0_0_20px_rgba(251,191,36,0.28)] backdrop-blur-md">
              <img
                src={tutorialGuide?.speakerHeroId ? getHeroArt(tutorialGuide.speakerHeroId).avatar : BATTLE_UI.npcTeaching}
                alt={tutorialGuide?.speaker ?? '爱麻鹅教官'}
                className="h-8 w-8 rounded-full border border-amber-300/70 object-cover object-top"
              />
              <span className="rounded bg-amber-400 px-2.5 py-0.5 text-sm font-black text-slate-950">
                {tutorialGuide ? tutorialGuide.roundLabel : '入学实战演练'}
              </span>
              <button
                type="button"
                onClick={() => setCoachCollapsed(false)}
                className="inline-flex h-9 items-center gap-1 rounded-full bg-amber-500/20 px-3.5 text-base font-black text-amber-100 hover:bg-amber-500/30"
              >
                <ChevronDown className="h-4 w-4" />
                展开教官指引
              </button>
            </div>
          ) : !tutorialGuide ? (
            <div className="pointer-events-auto absolute left-1/2 top-3 z-[46] flex -translate-x-1/2 items-center gap-3 rounded-full border border-amber-400/75 bg-slate-950/90 px-5 py-2 shadow-[0_12px_28px_rgba(0,0,0,0.82)] backdrop-blur-md">
              <img
                src={BATTLE_UI.npcTeaching}
                alt="爱麻鹅教官"
                className="h-8 w-8 rounded-full border border-amber-300/65 object-cover object-top"
              />
              <span className="text-base font-bold text-amber-100">
                爱麻鹅教官：对手行动中，请观察场上局势变化...
              </span>
            </div>
          ) : tutorialGuide.actionKind === 'observe_opponent' || isAsyncShopOpen ? (
            <div className="pointer-events-auto absolute left-1/2 top-1.5 z-[56] flex max-w-[820px] -translate-x-1/2 items-center gap-2.5 rounded-full border-2 border-amber-400/85 bg-slate-950/95 px-3.5 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.85)] backdrop-blur-md">
              <img
                src={tutorialGuide.speakerHeroId ? getHeroArt(tutorialGuide.speakerHeroId).avatar : BATTLE_UI.npcTeaching}
                alt={tutorialGuide.speaker}
                className="h-8 w-8 shrink-0 rounded-full border border-amber-300/75 object-cover object-top"
              />
              <span className="shrink-0 rounded bg-amber-400 px-2 py-0.5 text-xs font-black text-slate-950">
                {tutorialGuide.roundLabel}
              </span>
              <span className="min-w-0 truncate text-[13px] font-bold leading-snug text-amber-50">
                <GlossaryText text={tutorialGuide.coachText} />
              </span>
              <button
                type="button"
                onClick={() => setCoachCollapsed(true)}
                className="inline-flex h-7 shrink-0 items-center rounded-full border border-slate-700 bg-slate-900 px-3 text-xs font-bold text-slate-300 hover:border-slate-500 hover:text-white"
              >
                收起
              </button>
            </div>
          ) : (
            <div
              className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 flex items-start gap-4 rounded-2xl border-2 border-amber-400/90 bg-slate-950/95 px-5 py-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.88),0_0_28px_rgba(251,191,36,0.28)] backdrop-blur-md transition-all duration-200 ${
                hasBlockingCenterModal
                  ? 'top-2 z-[56] w-[900px]'
                  : activeSeatTargeting
                    ? 'top-[108px] z-[46] w-[840px]'
                    : tutorialGuide.actionKind === 'shop_pick_card'
                      ? 'top-3 z-[46] w-[880px]'
                      : 'top-[13%] z-[46] w-[840px]'
              }`}
            >
              <img
                src={tutorialGuide.speakerHeroId ? getHeroArt(tutorialGuide.speakerHeroId).avatar : BATTLE_UI.npcTeaching}
                alt={tutorialGuide.speaker}
                className="h-16 w-16 shrink-0 rounded-xl border-2 border-amber-300/75 bg-slate-900 object-cover object-top shadow-md"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="truncate rounded-md bg-amber-400 px-2.5 py-1 text-sm font-black tracking-wide text-slate-950">
                      {tutorialGuide.roundLabel}
                    </span>
                    <span className="shrink-0 text-base font-extrabold text-emerald-300">
                      {tutorialGuide.speaker}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCoachCollapsed(true)}
                      className="inline-flex h-[38px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-4 text-sm font-bold text-slate-300 transition hover:border-slate-500 hover:text-white"
                    >
                      <ChevronUp className="h-4 w-4" />
                      收起
                    </button>
                  </div>
                </div>

                <div className="mt-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-lg font-black leading-snug text-amber-100">
                  ▶ <GlossaryText text={tutorialGuide.coachText} />
                </div>
              </div>
            </div>
          )
        )}

        {/* 对家名牌（顶部居中偏左，完全不挡对家牌背与弃牌河） */}
        {acrossOpp && (
          <div
            style={{ left: `${edgeInset}px` }}
            className={`absolute top-2.5 ${
              activeSeatTargeting ? 'z-[42]' : 'z-20 hover:z-40'
            }`}
          >
            <SeatCard
              seat={acrossOpp.seat}
              nickname={seatNicknames[acrossOpp.seat] || acrossOpp.playerId}
              heroId={acrossOpp.heroId}
              heroConfig={heroMap.get(acrossOpp.heroId)}
              tooltipPlacement="top-right"
              hpX10={acrossOpp.hpX10}
              hpMaxX10={acrossOpp.hpMaxX10}
              seatWind={acrossOpp.seatWind}
              eliminated={acrossOpp.eliminated}
              connected={acrossOpp.connected}
              isCurrentTurn={stateSync.currentSeat === acrossOpp.seat}
              isDealer={stateSync.dealerSeat === acrossOpp.seat}
              handCount={acrossOpp.handCount}
              holdCardCount={acrossOpp.holdCardCount}
              statuses={acrossOpp.activeStatuses}
              specialMarks={marksForSeat(acrossOpp.seat)}
              winRecords={acrossOpp.winRecords}
              emoteId={activeEmoteForSeat(acrossOpp.seat)}
              hpPulse={seatHpPulses[acrossOpp.seat] ?? null}
              compact
              {...targetingPropsFor(acrossOpp.seat)}
            />
          </div>
        )}

        {/* 上家名牌（左侧居中） */}
        {leftOpp && (
          <div
            style={{ left: `${edgeInset}px` }}
            className={`absolute top-1/2 -translate-y-1/2 ${
              activeSeatTargeting ? 'z-[42]' : 'z-20 hover:z-40'
            }`}
          >
            <SeatCard
              seat={leftOpp.seat}
              nickname={seatNicknames[leftOpp.seat] || leftOpp.playerId}
              heroId={leftOpp.heroId}
              heroConfig={heroMap.get(leftOpp.heroId)}
              tooltipPlacement="right"
              hpX10={leftOpp.hpX10}
              hpMaxX10={leftOpp.hpMaxX10}
              seatWind={leftOpp.seatWind}
              eliminated={leftOpp.eliminated}
              connected={leftOpp.connected}
              isCurrentTurn={stateSync.currentSeat === leftOpp.seat}
              isDealer={stateSync.dealerSeat === leftOpp.seat}
              handCount={leftOpp.handCount}
              holdCardCount={leftOpp.holdCardCount}
              statuses={leftOpp.activeStatuses}
              specialMarks={marksForSeat(leftOpp.seat)}
              winRecords={leftOpp.winRecords}
              emoteId={activeEmoteForSeat(leftOpp.seat)}
              hpPulse={seatHpPulses[leftOpp.seat] ?? null}
              compact
              {...targetingPropsFor(leftOpp.seat)}
            />
          </div>
        )}

        {/* 下家名牌（右侧居中） */}
        {rightOpp && (
          <div
            style={{ right: `${edgeInset}px` }}
            className={`absolute top-1/2 -translate-y-1/2 ${
              activeSeatTargeting ? 'z-[42]' : 'z-20 hover:z-40'
            }`}
          >
            <SeatCard
              seat={rightOpp.seat}
              nickname={seatNicknames[rightOpp.seat] || rightOpp.playerId}
              heroId={rightOpp.heroId}
              heroConfig={heroMap.get(rightOpp.heroId)}
              tooltipPlacement="left"
              hpX10={rightOpp.hpX10}
              hpMaxX10={rightOpp.hpMaxX10}
              seatWind={rightOpp.seatWind}
              eliminated={rightOpp.eliminated}
              connected={rightOpp.connected}
              isCurrentTurn={stateSync.currentSeat === rightOpp.seat}
              isDealer={stateSync.dealerSeat === rightOpp.seat}
              handCount={rightOpp.handCount}
              holdCardCount={rightOpp.holdCardCount}
              statuses={rightOpp.activeStatuses}
              specialMarks={marksForSeat(rightOpp.seat)}
              winRecords={rightOpp.winRecords}
              emoteId={activeEmoteForSeat(rightOpp.seat)}
              hpPulse={seatHpPulses[rightOpp.seat] ?? null}
              compact
              {...targetingPropsFor(rightOpp.seat)}
            />
          </div>
        )}

        {/* 左下角非遮挡战报抽屉（打开时贴在左下角，放大字体与宽度） */}
        {showLogDrawer && (
          <aside
            style={{ left: `${edgeInset}px` }}
            className={`absolute bottom-2 z-30 flex max-h-[340px] w-[440px] flex-col overflow-hidden rounded-2xl ${BATTLE_TIER3_PANEL}`}
          >
            <div className="flex items-center justify-between border-b border-[#c99b56]/25 px-4 py-2.5 text-base font-black text-[#fff3d6]">
              <span className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-sky-400" />
                实时战报
              </span>
              <button onClick={() => setShowLogDrawer(false)} className="rounded-lg px-2 py-1 text-sm font-bold text-slate-400 hover:bg-slate-800 hover:text-white">
                收起
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 text-sm space-y-1.5">
              {battleLogs.map((log) => (
                <div
                  key={log.id}
                  className={`rounded-lg px-3 py-1.5 leading-snug ${
                    log.tone === 'win'
                      ? 'bg-amber-500/15 text-amber-200'
                      : log.tone === 'damage'
                        ? 'bg-rose-500/15 text-rose-200'
                        : log.tone === 'skill'
                          ? 'bg-sky-500/15 text-sky-200'
                          : log.tone === 'warn'
                            ? 'bg-orange-500/15 text-orange-200'
                            : 'bg-slate-900/90 text-slate-300'
                  }`}
                >
                  <span className="mr-1.5 font-mono text-xs opacity-65">{log.at}</span>
                  <GlossaryText text={log.text} />
                </div>
              ))}
            </div>
          </aside>
        )}

        {/* 《雀魂》悬停听牌浮窗（位于底部浮动操作栏上方，放大便于移动端阅读） */}
        {activeWaitSummary && (
          <div className="pointer-events-none absolute bottom-[68px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-4 rounded-2xl border-2 border-amber-400/75 bg-slate-950/95 px-5 py-3 shadow-2xl backdrop-blur-xl">
            <div>
              <div className="text-base font-black text-amber-300">听牌提示</div>
              <div className="font-mono text-sm font-bold text-emerald-300">共余 {activeWaitSummary.totalRemaining} 张</div>
            </div>
            <div className="flex items-center gap-2.5">
              {activeWaitSummary.waits.map((w: { kindIndex: number; remaining: number }) => (
                <div key={w.kindIndex} className="flex flex-col items-center">
                  <img
                    src={getTileArtByKind(w.kindIndex)}
                    alt={tileNameFromKind(w.kindIndex)}
                    className="h-14 w-11 object-contain drop-shadow"
                  />
                  <span
                    className={`mt-0.5 font-mono text-sm font-black ${
                      w.remaining > 0 ? 'text-amber-200' : 'text-rose-400'
                    }`}
                  >
                    余{w.remaining}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 状态强制提醒横幅（如「你先别急」施加/触发禁锢） */}
        {statusNotice && (
          <div
            key={statusNotice.id}
            className={`pointer-events-none absolute left-1/2 top-16 z-[58] -translate-x-1/2 rounded-2xl border-2 px-6 py-3 text-center shadow-[0_14px_40px_rgba(0,0,0,0.88)] backdrop-blur-md ${
              statusNotice.isSelf
                ? 'border-rose-400 bg-rose-950/95 text-rose-50 ring-2 ring-rose-400/50'
                : 'border-amber-400/85 bg-slate-950/95 text-amber-100'
            }`}
          >
            <div className="text-lg font-black tracking-wide">{statusNotice.title}</div>
            <div className="mt-0.5 text-sm font-medium opacity-90">{statusNotice.subtitle}</div>
          </div>
        )}

        {/* AP 不足自动跳过技能阶段提示浮窗 */}
        {autoSkipToast && (
          <div
            key={autoSkipToast.id}
            className={`pointer-events-none absolute left-1/2 z-[57] flex -translate-x-1/2 items-center gap-2.5 rounded-full border-2 border-[#e6be78]/85 bg-[#16100c]/95 px-6 py-2.5 text-base font-black text-amber-100 shadow-[0_12px_32px_rgba(0,0,0,0.85),0_0_20px_rgba(251,191,36,0.28)] backdrop-blur-md ${
              statusNotice ? 'top-[132px]' : 'top-16'
            }`}
          >
            <Sparkles className="h-5 w-5 shrink-0 text-amber-300" />
            <span>{autoSkipToast.text}</span>
          </div>
        )}

        {/* ============ 阶段动作浮动操作栏（保留与手牌强耦合的安全牌/切出/等待提示；技能与吃碰杠已统一收口至右下角 BattleActionDock） ============ */}
        <div className="pointer-events-none absolute inset-x-0 bottom-2 z-30 flex flex-col items-center gap-2">
          {isSkillPending && selfHasJingu && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border-2 border-rose-400 bg-rose-950/90 px-4 py-1 text-sm font-black text-rose-100 shadow-[0_0_20px_rgba(244,63,94,0.6)] backdrop-blur-md">
              <span>
                <GlossaryText text="禁锢生效中：结束技能阶段后将跳过本回合摸牌与切牌" />
              </span>
            </div>
          )}
          <div className="pointer-events-auto flex items-center justify-center gap-3">
            {isDiscardPending && (
              <>
                {tutorialSafeGateActive && (
                  <div className="flex h-[50px] items-center gap-3 rounded-full border-2 border-amber-400 bg-slate-950/90 px-5 text-sm font-black text-amber-100 shadow-[0_0_22px_rgba(245,158,11,0.55)] backdrop-blur-md">
                    <Shield className="h-5 w-5 shrink-0 text-amber-300" />
                    <span>
                      请先标记满 4 张安全牌 ({self.safeTileIds.length}/4) 后再切牌
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const firstFour = standingHand.slice(0, 4).map((t) => t.tileId);
                        setSafeTiles(firstFour);
                        setSafeMode(false);
                      }}
                      className="relative inline-flex h-[36px] items-center justify-center rounded-full bg-amber-400 px-4 text-sm font-black text-slate-950 hover:bg-amber-300"
                    >
                      一键标记 4 张
                      {tutorialGuide?.actionKind === 'mark_safe_tiles' && (
                        <img
                          src={BATTLE_UI.tutorialHand}
                          alt="一键标记"
                          className="pointer-events-none absolute -right-4 -top-6 h-8 w-8 animate-bounce object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)]"
                        />
                      )}
                    </button>
                  </div>
                )}

                {canSetSafe && (
                  <button
                    onClick={() => setSafeMode((v) => !v)}
                    className={`inline-flex h-[48px] items-center gap-2 rounded-full border-2 px-6 text-sm font-black transition ${
                      safeMode
                        ? 'border-amber-200 bg-amber-500 text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.75)]'
                        : 'border-amber-400/60 bg-slate-950/90 text-amber-200 hover:bg-amber-500/25'
                    }`}
                  >
                    <Shield className="h-4 w-4" />
                    {safeMode
                      ? `安全牌选择中 (${self.safeTileIds.length}/4)`
                      : `安全牌 (${self.safeTileIds.length}/4)`}
                  </button>
                )}

                {selectedHandTileId !== null && !safeMode && (
                  <button
                    disabled={
                      isTutorialActionLocked ||
                      (isTutorialMatch && tutorialGuide?.actionKind !== 'discard_tile')
                    }
                    onClick={() => {
                      if (
                        isTutorialActionLocked ||
                        (isTutorialMatch && tutorialGuide?.actionKind !== 'discard_tile')
                      ) {
                        return;
                      }
                      if (isTutorialMatch) setTutorialLockedVersion(stateSync.stateVersion);
                      discardTile(selectedHandTileId);
                      setSelectedHandTileId(null);
                    }}
                    className="relative inline-flex h-[52px] items-center justify-center rounded-full border-2 border-amber-200 bg-gradient-to-r from-amber-500 to-orange-500 px-8 text-base font-black text-slate-950 shadow-[0_0_22px_rgba(245,158,11,0.75)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    切出【{tileName(self.handTiles.find((t) => t.tileId === selectedHandTileId))}】
                    {tutorialGuide?.actionKind === 'discard_tile' && (
                      <img
                        src={BATTLE_UI.tutorialHand}
                        alt="确认切出"
                        className="pointer-events-none absolute -right-4 -top-6 h-9 w-9 animate-bounce object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
                      />
                    )}
                  </button>
                )}
              </>
            )}

            {!isSkillPending && !isDiscardPending && (
              <span className={`inline-flex h-[40px] items-center rounded-full px-5 text-sm font-semibold ${BATTLE_TIER2_PILL}`}>
                {isTributeOfferPending
                  ? '上贡阶段：请在下方手牌点击 1 张牌上贡'
                  : `等待 ${seatNicknames[stateSync.currentSeat] || `座位${stateSync.currentSeat}`} 行动...`}
              </span>
            )}
          </div>
        </div>

        {/* 正式局/新手局异步雀卡商店（右下角常驻入口，教程局同步引导对手回合选卡） */}
        <AsyncCardShop
          stateSync={stateSync}
          cardMap={cardMap}
          isTutorialMatch={isTutorialMatch}
          tutorialGuide={tutorialGuide}
          edgeInset={edgeInset}
          hasInspectResult={Boolean(inspectResult)}
          hasActiveWinVideo={Boolean(activeWinVideo)}
          drawGameTransitionActive={drawGameTransitionActive}
          hasActiveSkillModal={Boolean(activeSkillModal)}
          hasTargetingCast={Boolean(targetingCast)}
          onOpenChange={setIsAsyncShopOpen}
        />
      </main>

      {/* ============ 一体化红木铜沿底栏：左自家名牌 | 中加大手牌 | 右 3 张备用卡（锁定 152px 高度） ============ */}
      <footer className={`relative z-30 h-[152px] shrink-0 overflow-visible px-3 pb-[14px] pt-[6px] ${BATTLE_FOOTER_RAIL}`}>
        <div className="mx-auto flex h-full w-full max-w-[1720px] items-end justify-between gap-2">
          {/* 左侧：自家名牌 */}
          <div className="shrink-0">
            <SeatCard
              seat={selfSeat}
              nickname={seatNicknames[selfSeat] || authProfile?.nickname || account?.nickname || self.playerId}
              heroId={self.heroId}
              heroConfig={heroMap.get(self.heroId)}
              tooltipPlacement="top"
              hpX10={self.hpX10}
              hpMaxX10={self.hpMaxX10}
              ap={self.ap}
              apMax={self.apMax}
              seatWind={self.seatWind}
              eliminated={self.eliminated}
              isCurrentTurn={stateSync.currentSeat === selfSeat}
              isDealer={stateSync.dealerSeat === selfSeat}
              isSelf
              statuses={self.activeStatuses}
              specialMarks={marksForSeat(selfSeat)}
              winRecords={self.winRecords}
              emoteId={activeEmoteForSeat(selfSeat)}
              hpPulse={seatHpPulses[selfSeat] ?? null}
              emotePickerOpen={showEmoteBar}
              onAvatarClick={() => {
                sfx.play('click', 0.65);
                setShowEmoteBar((v) => !v);
              }}
              onSelectEmote={(eid) => {
                sendEmote(eid);
                setShowEmoteBar(false);
              }}
              onCloseEmotePicker={() => setShowEmoteBar(false)}
            />
          </div>

          {/* 中央：14 张直立 2.5D 手牌排架（71×100px，适配 16:9 底栏不挤压右侧技能卡槽） */}
          <div className="flex min-w-0 flex-1 items-end justify-center">
            {orderedHand.map((t) => {
              const isSeparatedDrawn = drawnTile !== null && t.tileId === drawnTile.tileId;
              const isSafe = safeSet.has(t.tileId);
              const isGold = goldIdSet.has(t.tileId);
              const isJi = myJiKindSet.has(tileKindFromId(t.tileId));
              const isGuidedTile = hasGuidedTileInHand && isTargetTile(t, tutorialGuide);
              const isForced = forcedDiscardSet.has(t.tileId) || isGuidedTile;
              const lockedByGuide =
                (isDiscardPending && !safeMode && tutorialGuide?.actionKind === 'self_kan') ||
                (hasGuidedTileInHand && !isGuidedTile);
              const disabled = lockedByGuide || (isDiscardPending && forcedDiscardSet.size > 0 && !forcedDiscardSet.has(t.tileId));
              const isTenpaiDrop = isDiscardPending && discardWaitMap.has(t.tileId);
              return (
                <TileSprite
                  key={t.tileId}
                  tile={t}
                  size="hand"
                  variant="hand"
                  separated={isSeparatedDrawn}
                  isNewlyDrawn={isSeparatedDrawn && lastDrawnTileId === t.tileId}
                  selected={selectedHandTileId === t.tileId}
                  isSafe={isSafe}
                  isGold={isGold}
                  isJi={isJi}
                  isBodyguard={bodyguardIdSet.has(t.tileId)}
                  isForced={isForced}
                  isTenpaiDrop={isTenpaiDrop}
                  showTutorialPointer={isGuidedTile && selectedHandTileId !== t.tileId}
                  disabled={disabled}
                  onMouseEnter={() => setHoveredHandTileId(t.tileId)}
                  onMouseLeave={() => setHoveredHandTileId((prev) => (prev === t.tileId ? null : prev))}
                  onClick={() => handleHandTileClick(t.tileId)}
                  onDoubleClick={() => {
                    if (isTutorialActionLocked) return;
                    if (
                      isTutorialMatch &&
                      (tutorialSafeGateActive ||
                        tutorialGuide?.actionKind !== 'discard_tile')
                    ) {
                      return;
                    }
                    if (isDiscardPending && !safeMode && !disabled) {
                      if (isTutorialMatch) setTutorialLockedVersion(stateSync.stateVersion);
                      discardTile(t.tileId);
                      setSelectedHandTileId(null);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    toggleSafeTile(t.tileId);
                  }}
                />
              );
            })}
          </div>

          {/* 右侧：备用技能卡 3 槽（固定宽度 252px，标签置顶一行，移动端点击不可用卡也可弹出完整卡面预览） */}
          <div ref={reserveAreaRef} className="flex w-[252px] shrink-0 flex-col items-end gap-1">
            <div className="flex items-center gap-1.5 pr-0.5 text-xs font-bold text-slate-300">
              <span>
                备用卡 {self.holdCards.length}/3 · <span className="font-mono text-slate-400">冷却 {self.cooldownCards.length}</span>
              </span>
            </div>
            <div className="flex gap-1.5">
              {self.holdCards.map((cid, idx) => {
                const row = cardMap.get(cid);
                const playable = playableCardMap.get(cid);
                const isGuidedCard =
                  tutorialGuide?.actionKind === 'cast_reserve_card' && tutorialGuide.targetCardId === cid;
                const lockedByTutorial =
                  isSkillPending &&
                  isTutorialMatch &&
                  !isGuidedCard;
                const isTargetingThisCard =
                  targetingCast?.kind === 'card' && targetingCast.cardId === cid;
                const usable = Boolean(
                  isSkillPending &&
                    playable?.usable &&
                    row &&
                    !lockedByTutorial &&
                    !isTutorialActionLocked,
                );
                const disabledHint = !isSkillPending
                  ? '仅在技能阶段可施放'
                  : lockedByTutorial
                    ? '请先按当前教学引导操作'
                    : playable && !playable.usable
                      ? friendlyErrorCode(playable.reason)
                      : '';
                return (
                  <div
                    key={`${cid}-${idx}`}
                    className="relative"
                    onMouseEnter={() => setHoveredHoldCardIdx(idx)}
                    onMouseLeave={() => setHoveredHoldCardIdx((cur) => (cur === idx ? null : cur))}
                  >
                    <button
                      type="button"
                      aria-disabled={!usable}
                      onClick={() => {
                        if (usable && row && playable) {
                          setHoveredHoldCardIdx(null);
                          if (isTargetingThisCard) {
                            setTargetingCast(null);
                          } else {
                            handleCastSkillRequest({ kind: 'card', cardId: cid, cardRow: row, playable });
                          }
                        } else {
                          setHoveredHoldCardIdx((cur) => (cur === idx ? null : idx));
                        }
                      }}
                      className={`relative rounded-[12px] p-0.5 transition-all duration-150 ${
                        isTargetingThisCard
                          ? '-translate-y-2 scale-105 ring-2 ring-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.85)] cursor-pointer'
                          : isGuidedCard && usable
                            ? 'ring-2 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.85)] hover:-translate-y-2 hover:scale-105 cursor-pointer'
                            : usable
                              ? 'ring-1 ring-amber-400/90 shadow-[0_0_14px_rgba(251,191,36,0.45)] hover:-translate-y-2 hover:scale-105 cursor-pointer'
                              : 'opacity-75 hover:opacity-100 cursor-pointer'
                      }`}
                    >
                      <SkillCardView
                        card={row}
                        cardId={cid}
                        size="xs"
                        selected={(isGuidedCard && usable) || isTargetingThisCard}
                      />
                      {isGuidedCard && usable && !isTargetingThisCard && (
                        <img
                          src={BATTLE_UI.tutorialHand}
                          alt="引导施放"
                          className="pointer-events-none absolute -top-6 left-1/2 z-30 h-8 w-8 -translate-x-1/2 animate-bounce object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
                        />
                      )}
                    </button>

                    {/* 悬停/点击浮出的完整大卡面预览 */}
                    {hoveredHoldCardIdx === idx && (
                      <div className="pointer-events-auto absolute bottom-full right-0 z-50 pb-3">
                        <div className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-amber-300/75 bg-slate-950/95 p-2 shadow-[0_22px_64px_rgba(0,0,0,0.92)] backdrop-blur-xl">
                          <SkillCardView card={row} cardId={cid} size="lg" />
                          <span
                            className={`rounded-full px-4 py-1 text-sm font-black ${
                              isTargetingThisCard
                                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/60'
                                : usable
                                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/50'
                                  : 'bg-slate-800 text-amber-200 ring-1 ring-slate-600'
                            }`}
                          >
                            {isTargetingThisCard
                              ? '选人中 · 再次点击取消'
                              : usable
                                ? '点击立即施放'
                                : disabledHint || '当前不可施放'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {Array.from({ length: Math.max(0, 3 - self.holdCards.length) }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="flex w-[80px] shrink-0 items-center justify-center p-0.5"
                >
                  <div
                    className={`flex aspect-[5/7] w-[76px] items-center justify-center rounded-[10px] text-xs font-bold ${BATTLE_RESERVE_EMPTY_SLOT}`}
                  >
                    空槽
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </footer>

      {/* 动漫技能 / 鸣牌立绘定向切入层 */}
      <CutInBanner cutIns={activeCutIns} selfSeat={selfSeat} />

      {/* KPL 战斗 VFX 综合层：雀币爆裂 / 技能定向光束 / 鸣牌扩散环 / 名牌短气泡 / 顶部技能播报 */}
      <BattleVfxLayer
        selfSeat={selfSeat}
        coinBursts={activeCoinBursts}
        skillImpacts={activeSkillImpacts}
        meldBursts={activeMeldBursts}
        skillNotice={activeSkillNotice}
        seatBubbles={activeSeatBubbles}
      />

      {/* 全屏和牌元素光束、冲击波与大号伤害跳字演出层 */}
      <WinDamageOverlay event={activeWinDamage} selfSeat={selfSeat} seatNicknames={seatNicknames} />

      {/* 荒牌流局过渡循环视频浮层 */}
      <DrawGameTransition active={drawGameTransitionActive} videoIndex={drawGameVideoIndex} />

      {/* 全屏高伤大招 / 第一名胜利视频播放层（不遮挡横屏引导层 z-[100]） */}
      {activeWinVideo && (
        <FullScreenWinVideo video={activeWinVideo} onComplete={completeWinVideo} />
      )}

      {/* 统一右下角对局操作区：主动技能 / 反应技 / 吃碰杠 / 暗杠加杠 / 荣和 / 自摸 / 过 / 结束技能 */}
      <BattleActionDock
        stateSync={stateSync}
        heroConfig={heroMap.get(self.heroId)}
        isTutorialMatch={isTutorialMatch}
        tutorialGuide={tutorialGuide}
        actionLocked={isTutorialActionLocked}
        edgeInset={edgeInset}
        isTargeting={Boolean(activeSeatTargeting)}
        autoSkipPending={autoSkipPending}
        onCastHeroSkill={handleCastSkillRequest}
        onManualEndSkillPhase={() => {
          if (
            isTutorialMatch &&
            (isTutorialActionLocked || tutorialGuide?.actionKind !== 'end_skill_phase')
          ) {
            return;
          }
          if (isTutorialMatch) setTutorialLockedVersion(stateSync.stateVersion);
          lastAutoSkippedVersionRef.current = stateSync.stateVersion;
          setAutoSkipPending(false);
          endSkillPhase();
        }}
      />

      {/* 各类 Pending 居中弹窗与上贡提示条 */}
      <PendingOverlays
        stateSync={stateSync}
        cardMap={cardMap}
        tutorialGuide={tutorialGuide}
      />

      {/* 新手教学开场纯文字引导浮窗（拉宽加大立绘与字体） */}
      {isTutorialMatch && activeIntroSlide && (
        <div className={`${BATTLE_SCRIM_MODAL} z-[58]`}>
          <div className="flex w-[920px] flex-col gap-5 rounded-3xl border-2 border-amber-400/90 bg-slate-950/95 p-7 shadow-[0_24px_72px_rgba(0,0,0,0.92),0_0_40px_rgba(251,191,36,0.28)] backdrop-blur-xl">
            <div className="flex items-start gap-6">
              <img
                src={
                  activeIntroSlide.speakerHeroId
                    ? getHeroArt(activeIntroSlide.speakerHeroId).portraitHalf
                    : BATTLE_UI.npcTeaching
                }
                alt={activeIntroSlide.speaker}
                className="h-40 w-40 shrink-0 rounded-2xl border-2 border-amber-300/80 bg-slate-900 object-cover object-top shadow-lg"
              />
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex items-center gap-3">
                  <span className="rounded-md bg-amber-400 px-3 py-1 text-sm font-black text-slate-950">
                    入学实战开场 {introSlideIdx! + 1}/{TUTORIAL_INTRO_SLIDES.length}
                  </span>
                  <span className="text-lg font-black text-emerald-300">
                    {activeIntroSlide.speaker}
                  </span>
                </div>
                <p className="text-xl font-bold leading-relaxed text-amber-50">
                  “{activeIntroSlide.text}”
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => {
                  setIntroSlideIdx(null);
                }}
                className="inline-flex h-[54px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-7 text-base font-black text-slate-300 transition hover:border-slate-500 hover:text-white"
              >
                跳过开场
              </button>
              <button
                type="button"
                onClick={() => {
                  if (introSlideIdx! + 1 < TUTORIAL_INTRO_SLIDES.length) {
                    setIntroSlideIdx(introSlideIdx! + 1);
                  } else {
                    setIntroSlideIdx(null);
                  }
                }}
                className="inline-flex h-[54px] items-center justify-center rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-8 text-lg font-black text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.55)] transition hover:brightness-110"
              >
                {introSlideIdx! + 1 < TUTORIAL_INTRO_SLIDES.length ? '下一句' : '开始实战！'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 统一技能/卡牌参数收集器 */}
      {activeSkillModal && (
        <InputCollectorModal
          request={activeSkillModal}
          stateSync={stateSync}
          heroConfig={heroMap.get(self.heroId)}
          seatNicknames={seatNicknames}
          tutorialGuide={tutorialGuide}
          preselectedTargetSeat={preselectedTargetSeat}
          onChangeTargetOpponent={() => {
            setTargetingCast(activeSkillModal);
            setActiveSkillModal(null);
            setPreselectedTargetSeat(null);
          }}
          onCancel={() => {
            setActiveSkillModal(null);
            setPreselectedTargetSeat(null);
          }}
          onConfirm={(params) => {
            if (activeSkillModal.kind === 'card') {
              playSkillCard(activeSkillModal.cardId, params);
            } else {
              playHeroSkill(activeSkillModal.heroSkill.skillId, params);
            }
            setActiveSkillModal(null);
            setPreselectedTargetSeat(null);
          }}
        />
      )}

      {/* 返回大厅二次确认弹窗（新手局确认退出时解散当前房间） */}
      {showExitConfirm && (
        <div
          className={`${BATTLE_SCRIM_MODAL} z-50`}
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            className="w-[620px] overflow-hidden rounded-3xl border-2 border-amber-400/75 bg-slate-950/95 shadow-[0_24px_60px_rgba(0,0,0,0.85)] backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-slate-800 bg-gradient-to-r from-rose-950/60 via-slate-900 to-slate-900 px-6 py-4">
              <h3 className="text-xl font-black text-amber-200">
                {isTutorialMatch ? '确认退出新手教学？' : '确认返回学院大厅？'}
              </h3>
            </div>
            <div className="px-6 py-5 text-lg leading-relaxed text-slate-200">
              {isTutorialMatch ? (
                <>
                  现在离开将结束本次<span className="font-bold text-rose-300">入学实战</span>，下次进入「入学回顾」会从头开始。
                </>
              ) : (
                <>
                  返回大厅后本局仍会为你保留，随时可点击大厅上方提示重返牌桌。
                </>
              )}
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-800 bg-slate-900/70 px-6 py-4">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="inline-flex h-[52px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 px-7 text-base font-black text-slate-300 transition hover:border-slate-500 hover:text-white"
              >
                {isTutorialMatch ? '继续教学' : '留在牌桌'}
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.play('click', 0.7);
                  setShowExitConfirm(false);
                  if (isTutorialMatch) {
                    void abandonTutorialToLobby();
                  } else {
                    returnToLobby();
                  }
                }}
                className={`inline-flex h-[52px] items-center justify-center rounded-xl px-7 text-base font-black text-white shadow-lg transition hover:brightness-110 ${
                  isTutorialMatch
                    ? 'bg-gradient-to-r from-rose-600 to-red-600'
                    : 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950'
                }`}
              >
                {isTutorialMatch ? '确认退出' : '返回大厅'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 淘汰保密结算与终局结算页 */}
      <SettleModal />

      {/* 断线重连/直接进局时若资源尚未加载完毕，覆盖进度条 */}
      {!battlePreload.ready && (
        <PreloadOverlay
          title="正在进入牌桌"
          label={battlePreload.label || '正在加载对局牌面与角色语音...'}
          loaded={battlePreload.loaded}
          total={battlePreload.total}
        />
      )}
    </motion.div>
  );
}

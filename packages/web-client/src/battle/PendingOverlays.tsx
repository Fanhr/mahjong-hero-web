import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Shield, Sparkles, X } from 'lucide-react';
import {
  CommonProto,
  GameActionProto,
  GameStateProto,
  sortHandTiles,
  suitName,
  tileName,
  tileNameFromKind,
  tileKindFromId,
  type ServerCardRow,
} from '@mahjong-web/shared';
import { BATTLE_UI } from '../assets/assetMap.js';
import { useGameStore } from '../store/gameStore.js';
import type { SkillCastRequest } from './InputCollectorModal.js';
import { SkillCardView } from './SkillCardView.js';
import type { TutorialStepGuide } from './tutorialGuide.js';
import { TileSprite } from './TileSprite.js';

interface PendingOverlaysProps {
  stateSync: GameStateProto.StateSync;
  cardMap: Map<number, ServerCardRow>;
  tutorialGuide?: TutorialStepGuide | null;
  onOpenSkillModal: (req: SkillCastRequest) => void;
}

function GuidePointerBadge({ className = '-bottom-5 left-1/2 -translate-x-1/2' }: { className?: string }) {
  return (
    <img
      src={BATTLE_UI.tutorialHand}
      alt="引导指向"
      draggable={false}
      className={`pointer-events-none absolute z-30 h-9 w-9 animate-bounce object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.85)] ${className}`}
    />
  );
}

export function PendingOverlays({
  stateSync,
  cardMap,
  tutorialGuide = null,
  onOpenSkillModal,
}: PendingOverlaysProps) {
  const {
    seatNicknames,
    tributeReveal,
    inspectResult,
    chooseDrawCard,
    redrawCard,
    endSkillPhase,
    declareTsumo,
    respondMeld,
    playHeroSkill,
    tributeDecide,
    skillTargetResponse,
    dismissInspectResult,
  } = useGameStore();

  const self = stateSync.self!;
  const pending = stateSync.pending;
  const kind = pending?.kind ?? GameStateProto.PendingAction_Kind.PENDING_NONE;
  const sortedHand = useMemo(() => sortHandTiles(self.handTiles), [self.handTiles]);
  const safeSet = useMemo(() => new Set(self.safeTileIds), [self.safeTileIds]);

  // Draw-card replace selection when reserve is full (3 cards)
  const [pickedCandidate, setPickedCandidate] = useState<CommonProto.CardId | null>(null);
  const [selectedReplaceTarget, setSelectedReplaceTarget] = useState<CommonProto.CardId | null>(null);
  const [hoveredReserveCardIdx, setHoveredReserveCardIdx] = useState<number | null>(null);

  const drawCandidatesKey = (pending?.drawCandidates ?? []).join(',');
  useEffect(() => {
    setPickedCandidate(null);
    setSelectedReplaceTarget(null);
    setHoveredReserveCardIdx(null);
  }, [kind, drawCandidatesKey]);

  // Tribute decide state
  const [selectedOfferTileId, setSelectedOfferTileId] = useState<number | null>(null);
  const [selectedMySwapTileId, setSelectedMySwapTileId] = useState<number | null>(null);

  // Multi-tile target responses (ForcedDiscard / SwapThree / SkillTargetResponse)
  const [pickedResponseTiles, setPickedResponseTiles] = useState<number[]>([]);

  // 1. InspectHandResult Modal (卡8 我要验牌)
  if (inspectResult) {
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
        <div className="w-[1040px] max-w-[90%] rounded-3xl border-2 border-sky-400/55 bg-slate-950/95 p-6 shadow-2xl space-y-5 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-black text-sky-300">
              验牌结果：{seatNicknames[inspectResult.targetSeat] || `座位${inspectResult.targetSeat}`} 的非安全手牌
            </h3>
            <button onClick={dismissInspectResult} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-900 p-4">
            {inspectResult.tiles.length === 0 ? (
              <span className="text-base text-slate-300">对方无可查看的非安全手牌</span>
            ) : (
              sortHandTiles(inspectResult.tiles).map((t) => <TileSprite key={t.tileId} tile={t} size="lg" />)
            )}
          </div>
          <div className="flex justify-end">
            <button
              onClick={dismissInspectResult}
              className="inline-flex h-[52px] items-center justify-center rounded-xl bg-sky-600 px-7 text-base font-black text-white hover:bg-sky-500"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!pending || kind === GameStateProto.PendingAction_Kind.PENDING_NONE) {
    return null;
  }

  // 2. PENDING_DRAW_CARD (抽 3 选 1 技能卡：以标准化完整卡面为主体，满 3 张替换支持悬停看卡面 + 二次确认)
  if (kind === GameStateProto.PendingAction_Kind.PENDING_DRAW_CARD) {
    const reserveFull = self.holdCards.length >= 3;
    const guidePickCard = tutorialGuide?.actionKind === 'pick_card' ? tutorialGuide.targetCardId : undefined;
    const guideMustSkip = tutorialGuide?.actionKind === 'skip_draw_card';
    const hoveredOldCid =
      hoveredReserveCardIdx !== null ? self.holdCards[hoveredReserveCardIdx] ?? null : null;
    const hoveredOldInfo = hoveredOldCid !== null ? cardMap.get(hoveredOldCid) : undefined;
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
        <div className="flex max-h-[840px] w-[1260px] max-w-[92%] flex-col gap-5 overflow-y-auto rounded-3xl border-2 border-amber-400/55 bg-slate-950/95 p-6 shadow-[0_24px_70px_rgba(0,0,0,0.92)] backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div>
              <h3 className="flex items-center gap-2 text-xl font-black text-amber-300">
                <Sparkles className="h-5 w-5" />
                {tutorialGuide
                  ? `抽卡阶段：选择 1 张技能卡加入备用区（${self.holdCards.length}/3）`
                  : `抽卡兜底：选择 1 张技能卡加入备用区（${self.holdCards.length}/3）`}
              </h3>
              <p className="mt-1 text-base text-slate-300">
                {tutorialGuide
                  ? tutorialGuide.coachText
                  : reserveFull
                    ? '备用区已满：先点选上方新卡，再悬停阅读下方备用卡卡面并点选待替换卡，最后点击「确认替换」'
                    : '下轮可在对手回合通过「雀卡商店」提前选卡，轮到你直进技能阶段'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                disabled={self.ap < 1 || Boolean(tutorialGuide)}
                onClick={() => {
                  setPickedCandidate(null);
                  setSelectedReplaceTarget(null);
                  redrawCard();
                }}
                className="inline-flex h-[50px] items-center gap-2 rounded-xl border border-amber-400/55 bg-amber-500/15 px-6 text-base font-black text-amber-200 hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <RefreshCw className="h-4 w-4" />
                重抽 (1 AP)
              </button>
              <button
                disabled={guidePickCard !== undefined}
                onClick={() => {
                  setPickedCandidate(null);
                  setSelectedReplaceTarget(null);
                  chooseDrawCard(CommonProto.CardId.CARD_NONE);
                }}
                className={`relative inline-flex h-[50px] items-center justify-center rounded-xl border px-6 text-base font-black transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  guideMustSkip
                    ? 'border-amber-300 bg-amber-500 text-slate-950 ring-2 ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.85)]'
                    : 'border-slate-700 text-slate-200 hover:text-white'
                }`}
              >
                跳过抽卡
                {guideMustSkip && <GuidePointerBadge className="-bottom-7 left-1/2 -translate-x-1/2" />}
              </button>
            </div>
          </div>

          {/* 3 张候选卡：以标准化完整卡面为视觉主体，拉大间距 */}
          <div className="flex flex-wrap items-center justify-center gap-8 py-1">
            {pending.drawCandidates.map((cid, idx) => {
              const info = cardMap.get(cid);
              const isPicked = pickedCandidate === cid;
              const isGuideTarget = guidePickCard === cid;
              const lockedByGuide =
                (guidePickCard !== undefined && cid !== guidePickCard) || guideMustSkip;
              return (
                <button
                  key={`${cid}-${idx}`}
                  type="button"
                  disabled={lockedByGuide}
                  onClick={() => {
                    if (!reserveFull) {
                      chooseDrawCard(cid);
                    } else {
                      setPickedCandidate(cid);
                    }
                  }}
                  className={`group relative rounded-[12px] p-0.5 transition-all duration-200 focus:outline-none ${
                    lockedByGuide
                      ? 'cursor-not-allowed opacity-30 grayscale'
                      : isGuideTarget
                        ? 'scale-[1.03] hover:-translate-y-2 hover:scale-[1.06]'
                        : isPicked
                          ? '-translate-y-2 scale-[1.04]'
                          : 'hover:-translate-y-2 hover:scale-[1.04]'
                  }`}
                >
                  <SkillCardView
                    card={info}
                    cardId={cid}
                    size="lg"
                    selected={isPicked || isGuideTarget}
                    badgeText={isPicked ? '已选新卡' : isGuideTarget ? '推荐' : undefined}
                    badgeTone={isPicked ? 'emerald' : 'amber'}
                  />
                  {isGuideTarget && <GuidePointerBadge className="-bottom-5 right-3" />}
                </button>
              );
            })}
          </div>

          {/* 备用区已满：常驻展示当前 3 张备用卡，支持悬停放大预览完整卡面 + 安全二次确认替换 */}
          {reserveFull && (
            <div className="relative rounded-xl border border-amber-500/45 bg-slate-900/90 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span className="font-bold text-amber-200">
                  {pickedCandidate
                    ? `请点选要被【${cardMap.get(pickedCandidate)?.name ?? '新技能雀卡'}】替换的备用卡（悬停可查看完整卡面）：`
                    : '当前备用卡（悬停查看完整效果，先在上方选择 1 张新卡即可替换）：'}
                </span>
                {selectedReplaceTarget !== null && (
                  <span className="rounded-full bg-rose-500/20 px-3 py-1 text-sm font-bold text-rose-200">
                    待替换：{cardMap.get(selectedReplaceTarget)?.name ?? '技能雀卡'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4">
                {self.holdCards.map((oldCid, idx) => {
                  const isTarget = selectedReplaceTarget === oldCid;
                  const oldInfo = cardMap.get(oldCid);
                  return (
                    <div
                      key={`${oldCid}-${idx}`}
                      className="relative"
                      onMouseEnter={() => setHoveredReserveCardIdx(idx)}
                      onMouseLeave={() => setHoveredReserveCardIdx((cur) => (cur === idx ? null : cur))}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReplaceTarget((cur) => (cur === oldCid ? null : oldCid));
                        }}
                        className={`relative rounded-[12px] p-0.5 transition-all duration-150 focus:outline-none ${
                          isTarget
                            ? '-translate-y-1.5 scale-105 ring-2 ring-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.65)]'
                            : 'hover:-translate-y-1 hover:scale-[1.03]'
                        }`}
                      >
                        <SkillCardView
                          card={oldInfo}
                          cardId={oldCid}
                          size="sm"
                          selected={isTarget}
                          badgeText={isTarget ? '待替换' : undefined}
                          badgeTone="rose"
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* 显式二次确认栏：只有点击「确认替换」才真正提交 chooseDrawCard */}
              {pickedCandidate !== null && selectedReplaceTarget !== null && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/50 bg-emerald-950/50 px-5 py-3">
                  <div className="text-base font-bold text-emerald-100">
                    确认将备用卡【
                    <span className="text-rose-300">
                      {cardMap.get(selectedReplaceTarget)?.name ?? '技能雀卡'}
                    </span>
                    】替换为新卡【
                    <span className="text-amber-300">
                      {cardMap.get(pickedCandidate)?.name ?? '技能雀卡'}
                    </span>
                    】？
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedReplaceTarget(null)}
                      className="inline-flex h-[48px] items-center justify-center rounded-xl border border-slate-600 bg-slate-900 px-6 text-base font-black text-slate-300 hover:text-white"
                    >
                      取消重选
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        chooseDrawCard(pickedCandidate, selectedReplaceTarget);
                        setPickedCandidate(null);
                        setSelectedReplaceTarget(null);
                        setHoveredReserveCardIdx(null);
                      }}
                      className="inline-flex h-[48px] items-center justify-center rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-6 text-base font-black text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.65)] hover:brightness-110"
                    >
                      确认替换
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 悬停浮出的完整阅读卡面（直接挂载在 1600×900 舞台遮罩层，绝不被滚动容器裁剪） */}
        {hoveredOldCid !== null && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-[60] -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-amber-300/80 bg-slate-950/95 p-2.5 shadow-[0_24px_80px_rgba(0,0,0,0.95)] backdrop-blur-md">
            <div className="mb-1.5 text-center text-[11px] font-black text-amber-200">
              当前备用卡预览 · {hoveredOldInfo?.name ?? '技能雀卡'}
            </div>
            <SkillCardView card={hoveredOldInfo} cardId={hoveredOldCid} size="lg" />
          </div>
        )}
      </div>
    );
  }

  // 3. PENDING_DRAW_TILE (《雀魂》风格浮空自摸大按钮)
  if (kind === GameStateProto.PendingAction_Kind.PENDING_DRAW_TILE) {
    const guideTsumo = tutorialGuide?.actionKind === 'declare_tsumo';
    return (
      <div className="absolute bottom-[168px] right-8 z-30 flex items-center gap-4">
        <button
          onClick={() => declareTsumo(true)}
          className={`relative flex h-[104px] w-[104px] flex-col items-center justify-center rounded-full border-2 border-amber-200 bg-gradient-to-br from-rose-600 via-orange-500 to-amber-500 text-3xl font-black text-white shadow-[0_0_36px_rgba(245,158,11,0.85)] transition hover:scale-105 ${
            guideTsumo ? 'ring-4 ring-amber-300' : ''
          }`}
        >
          自摸
          {guideTsumo && <GuidePointerBadge className="-bottom-7 left-1/2 -translate-x-1/2" />}
        </button>
        <button
          disabled={guideTsumo}
          onClick={() => declareTsumo(false)}
          className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 border-slate-400/70 bg-slate-950/90 text-lg font-black text-slate-200 shadow-xl backdrop-blur-md hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
        >
          跳过
        </button>
      </div>
    );
  }

  // 4. PENDING_RESPOND_MELD (《雀魂》风格浮空圆章按钮：荣和/夺金/明杠/碰/吃/过)
  if (kind === GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD && pending.meldOptions) {
    const opt = pending.meldOptions;
    const RT = GameActionProto.RespondMeldAction_RespondType;
    const guideRon = tutorialGuide?.actionKind === 'respond_ron';
    const guidePass = tutorialGuide?.actionKind === 'respond_pass';
    return (
      <div className="absolute bottom-[168px] right-8 z-30 flex flex-col items-end gap-3">
        {/* 被响应弃牌提示徽章 */}
        <div className="flex items-center gap-3 rounded-full border-2 border-amber-400/65 bg-slate-950/95 px-5 py-2.5 shadow-xl backdrop-blur-md">
          <TileSprite tile={opt.discardedTile} size="md" variant="flat" />
          <span className="text-base font-black text-amber-200">
            {seatNicknames[opt.fromSeat] || `座位${opt.fromSeat}`} 打出【{tileName(opt.discardedTile)}】
            {opt.sourceKind === GameStateProto.MeldOptions_SourceKind.SOURCE_ADDED_KAN ? ' · 可抢杠！' : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3.5">
          {opt.canRon && (
            <button
              disabled={guidePass}
              onClick={() => respondMeld(RT.RESPOND_RON)}
              className={`relative flex h-[104px] w-[104px] items-center justify-center rounded-full border-2 border-amber-200 bg-gradient-to-br from-rose-600 via-red-600 to-amber-500 text-3xl font-black text-white shadow-[0_0_34px_rgba(244,63,94,0.85)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-35 ${
                guideRon ? 'ring-4 ring-amber-300' : ''
              }`}
            >
              荣和
              {guideRon && <GuidePointerBadge className="-bottom-7 left-1/2 -translate-x-1/2" />}
            </button>
          )}

          {opt.usableHeroSkills
            .filter((s) => s.usable)
            .map((hs) => (
              <button
                key={hs.skillId}
                disabled={guideRon || guidePass}
                onClick={() => onOpenSkillModal({ kind: 'hero', heroSkill: hs })}
                className="flex h-[88px] flex-col items-center justify-center rounded-full border-2 border-sky-200/80 bg-gradient-to-br from-sky-500 to-blue-700 px-7 text-base font-black text-white shadow-[0_0_24px_rgba(56,189,248,0.65)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <span>{hs.name}</span>
                <span className="font-mono text-xs text-sky-100">{hs.apCost} AP</span>
              </button>
            ))}

          {opt.canKan && (
            <button
              disabled={guideRon || guidePass}
              onClick={() => respondMeld(RT.RESPOND_KAN)}
              className="flex h-[88px] w-[88px] items-center justify-center rounded-full border-2 border-indigo-200/80 bg-gradient-to-br from-indigo-500 to-violet-700 text-2xl font-black text-white shadow-[0_0_24px_rgba(129,140,248,0.65)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-35"
            >
              杠
            </button>
          )}

          {opt.canPon && (
            <button
              disabled={guideRon || guidePass}
              onClick={() => respondMeld(RT.RESPOND_PON)}
              className="flex h-[88px] w-[88px] items-center justify-center rounded-full border-2 border-emerald-200/80 bg-gradient-to-br from-emerald-500 to-teal-700 text-2xl font-black text-white shadow-[0_0_24px_rgba(16,185,129,0.65)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-35"
            >
              碰
            </button>
          )}

          {opt.chiOptions.map((chi, idx) => {
            const names = chi.tileIds.map((id) => tileNameFromKind(tileKindFromId(id))).join('');
            return (
              <button
                key={idx}
                disabled={guideRon || guidePass}
                onClick={() => respondMeld(RT.RESPOND_CHI, chi.tileIds)}
                className="flex h-[88px] flex-col items-center justify-center rounded-full border-2 border-teal-200/80 bg-gradient-to-br from-teal-500 to-cyan-700 px-6 text-white shadow-[0_0_22px_rgba(20,184,166,0.6)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <span className="text-2xl font-black leading-none">吃</span>
                <span className="mt-1 text-xs font-bold text-teal-100">{names}</span>
              </button>
            );
          })}

          <button
            disabled={guideRon}
            onClick={() => respondMeld(RT.RESPOND_PASS)}
            className={`relative flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 bg-slate-950/90 text-lg font-black shadow-xl backdrop-blur-md transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 ${
              guidePass
                ? 'border-amber-300 text-amber-200 ring-4 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.85)]'
                : 'border-slate-400/70 text-slate-200'
            }`}
          >
            过
            {guidePass && <GuidePointerBadge className="-bottom-7 left-1/2 -translate-x-1/2" />}
          </button>
        </div>
      </div>
    );
  }

  // 5. PENDING_HERO_SKILL_WINDOW (《雀魂》风格浮空英雄反应技按钮)
  if (kind === GameStateProto.PendingAction_Kind.PENDING_HERO_SKILL_WINDOW) {
    const guideActivate = tutorialGuide?.actionKind === 'hero_skill_activate';
    const guideSkip = tutorialGuide?.actionKind === 'hero_skill_skip';
    return (
      <div className="absolute bottom-[168px] right-8 z-30 flex items-center gap-4">
        {pending.usableHeroSkills.map((hs) => (
          <button
            key={hs.skillId}
            disabled={!hs.usable || guideSkip}
            onClick={() => playHeroSkill(hs.skillId)}
            className={`relative flex h-[84px] flex-col items-center justify-center rounded-full border-2 border-amber-200/90 bg-gradient-to-br from-sky-500 to-indigo-600 px-8 text-white shadow-[0_0_28px_rgba(56,189,248,0.75)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-35 ${
              guideActivate ? 'ring-4 ring-amber-300' : ''
            }`}
          >
            <span className="text-lg font-black">发动【{hs.name}】</span>
            <span className="font-mono text-xs text-amber-200">{hs.apCost} AP</span>
            {guideActivate && <GuidePointerBadge className="-bottom-7 left-1/2 -translate-x-1/2" />}
          </button>
        ))}
        <button
          disabled={guideActivate}
          onClick={endSkillPhase}
          className={`relative flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 bg-slate-950/90 text-lg font-black shadow-xl backdrop-blur-md transition disabled:cursor-not-allowed disabled:opacity-35 ${
            guideSkip
              ? 'border-amber-300 text-amber-200 ring-4 ring-amber-300'
              : 'border-slate-400/70 text-slate-200 hover:bg-slate-800 hover:text-white'
          }`}
        >
          跳过
          {guideSkip && <GuidePointerBadge className="-bottom-7 left-1/2 -translate-x-1/2" />}
        </button>
      </div>
    );
  }

  // 6. PENDING_TRIBUTE_DECIDE (和牌者查看上贡牌并决定是否交换)
  if (kind === GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_DECIDE) {
    const offers = tributeReveal?.offers ?? [];
    const availableOffers = offers.filter((o) => !o.unavailable && o.tile && o.tile.tileId >= 0);
    const guideSwap = tutorialGuide?.actionKind === 'tribute_decide_swap';
    const guideOfferId = guideSwap ? tutorialGuide?.targetOfferTileId : undefined;
    const guideSwapOutId = guideSwap ? tutorialGuide?.targetSwapOutTileId : undefined;
    const activeOfferId =
      selectedOfferTileId ??
      (guideOfferId !== undefined && availableOffers.some((o) => o.tile?.tileId === guideOfferId)
        ? guideOfferId
        : availableOffers.length === 1
          ? availableOffers[0]!.tile!.tileId
          : null);

    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
        <div className="w-[1040px] max-w-[90%] rounded-3xl border-2 border-amber-400/60 bg-slate-950/95 p-6 shadow-2xl space-y-5 backdrop-blur-xl">
          <h3 className="text-xl font-black text-amber-300">
            上贡换牌：{guideSwap ? tutorialGuide?.coachText : '可选择 1 张上贡牌与自己的手牌交换'}
          </h3>

          <div className="space-y-2">
            <div className="text-base font-bold text-slate-200">对手上贡的牌（仅你可见）：</div>
            <div className="flex flex-wrap gap-4 rounded-2xl bg-slate-900 p-4">
              {offers.map((o) => (
                <div key={o.fromSeat} className="flex flex-col items-center gap-1.5">
                  <span className="text-sm font-bold text-slate-300">
                    {seatNicknames[o.fromSeat] || `座位${o.fromSeat}`}
                  </span>
                  {o.unavailable || !o.tile ? (
                    <span className="rounded-lg bg-slate-800 px-3 py-4 text-sm text-slate-400">无牌可贡</span>
                  ) : (
                    <TileSprite
                      tile={o.tile}
                      size="lg"
                      selected={activeOfferId === o.tile.tileId}
                      onClick={() => setSelectedOfferTileId(o.tile!.tileId)}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-base font-bold text-slate-200">选择自己要换出去的 1 张手牌：</div>
            <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-900 p-4">
              {sortedHand.map((t) => {
                const isGuideSwapTile = guideSwapOutId !== undefined && t.tileId === guideSwapOutId;
                const lockedOther = guideSwapOutId !== undefined && !isGuideSwapTile;
                return (
                  <div key={t.tileId} className="relative">
                    <TileSprite
                      tile={t}
                      size="lg"
                      isSafe={safeSet.has(t.tileId)}
                      isForced={isGuideSwapTile && selectedMySwapTileId !== t.tileId}
                      disabled={lockedOther}
                      selected={selectedMySwapTileId === t.tileId}
                      onClick={() => setSelectedMySwapTileId(t.tileId)}
                    />
                    {isGuideSwapTile && selectedMySwapTileId !== t.tileId && (
                      <GuidePointerBadge className="-bottom-4 left-1/2 -translate-x-1/2" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              disabled={guideSwap}
              onClick={() => {
                setSelectedOfferTileId(null);
                setSelectedMySwapTileId(null);
                tributeDecide(false);
              }}
              className="inline-flex h-[52px] items-center justify-center rounded-xl border border-slate-700 px-7 text-base font-black text-slate-300 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              不交换（放弃）
            </button>
            <button
              disabled={activeOfferId === null || selectedMySwapTileId === null}
              onClick={() => {
                if (activeOfferId === null || selectedMySwapTileId === null) return;
                tributeDecide(true, activeOfferId, selectedMySwapTileId);
                setSelectedOfferTileId(null);
                setSelectedMySwapTileId(null);
              }}
              className="relative inline-flex h-[52px] items-center justify-center rounded-xl bg-amber-500 px-7 text-base font-black text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              确认交换
              {guideSwap && activeOfferId !== null && selectedMySwapTileId !== null && (
                <GuidePointerBadge className="-bottom-7 left-1/2 -translate-x-1/2" />
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 7. PENDING_CHOOSE_SWAP_TARGET (改为在 BattleScreen 牌桌上直接点击对手头像选择)
  if (kind === GameStateProto.PendingAction_Kind.PENDING_CHOOSE_SWAP_TARGET) {
    return null;
  }

  // 8. PENDING_CHOOSE_QUE (小幺定缺第 2 步：选定缺门 万/筒/条)
  if (kind === GameStateProto.PendingAction_Kind.PENDING_CHOOSE_QUE) {
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
        <div className="w-[680px] rounded-3xl border-2 border-rose-400/55 bg-slate-950/95 p-6 shadow-2xl space-y-5 text-center backdrop-blur-xl">
          <h3 className="text-xl font-black text-rose-300">定缺 · 选择本局定缺花色</h3>
          <p className="text-base text-slate-300">持有定缺花色期间无法和牌</p>
          <div className="grid grid-cols-3 gap-4">
            {[CommonProto.Suit.SUIT_WAN, CommonProto.Suit.SUIT_TONG, CommonProto.Suit.SUIT_TIAO].map((s) => (
              <button
                key={s}
                onClick={() => skillTargetResponse({ chosenSuit: s })}
                className="rounded-2xl border-2 border-rose-500/55 bg-rose-500/15 py-6 text-2xl font-black text-rose-200 hover:bg-rose-500/30"
              >
                缺 {suitName(s)}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 9. PENDING_SWAP_THREE / PENDING_FORCED_DISCARD / PENDING_SKILL_TARGET_RESPONSE
  if (
    kind === GameStateProto.PendingAction_Kind.PENDING_SWAP_THREE ||
    kind === GameStateProto.PendingAction_Kind.PENDING_FORCED_DISCARD ||
    kind === GameStateProto.PendingAction_Kind.PENDING_SKILL_TARGET_RESPONSE
  ) {
    const needCount = Math.max(1, pending.requireTileCount || 1);
    const forcedSet = new Set(pending.forcedDiscardTileIds);
    const isForced = kind === GameStateProto.PendingAction_Kind.PENDING_FORCED_DISCARD;
    const isSwapThree = kind === GameStateProto.PendingAction_Kind.PENDING_SWAP_THREE;

    const firstPickedTile =
      pickedResponseTiles.length > 0 ? self.handTiles.find((t) => t.tileId === pickedResponseTiles[0]) : undefined;
    const lockedSuit =
      pending.requireSuit !== CommonProto.Suit.SUIT_UNKNOWN
        ? pending.requireSuit
        : isSwapThree && firstPickedTile
          ? firstPickedTile.suit
          : CommonProto.Suit.SUIT_UNKNOWN;

    const heading = isForced
      ? `三金倒 · 请选择 ${needCount} 张多余的「金」强制打出`
      : isSwapThree
        ? `定缺换三张 · 请选择 ${needCount} 张同花色手牌${
            lockedSuit !== CommonProto.Suit.SUIT_UNKNOWN ? `（限定：${suitName(lockedSuit)}）` : ''
          }`
        : `响应技能「懂你意思」· 请选择 ${needCount} 张手牌用于交换`;

    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
        <div className="w-[1040px] max-w-[90%] rounded-3xl border-2 border-amber-400/60 bg-slate-950/95 p-6 shadow-2xl space-y-5 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-black text-amber-300">{heading}</h3>
            <span className="font-mono text-base font-bold text-slate-300">
              已选 {pickedResponseTiles.length} / {needCount}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-900 p-4">
            {sortedHand.map((t) => {
              const disabled =
                (isForced && !forcedSet.has(t.tileId)) ||
                (isSwapThree && lockedSuit !== CommonProto.Suit.SUIT_UNKNOWN && t.suit !== lockedSuit);
              const selected = pickedResponseTiles.includes(t.tileId);
              return (
                <TileSprite
                  key={t.tileId}
                  tile={t}
                  size="lg"
                  isSafe={safeSet.has(t.tileId)}
                  isForced={isForced && forcedSet.has(t.tileId)}
                  disabled={disabled && !selected}
                  selected={selected}
                  onClick={() => {
                    if (selected) {
                      setPickedResponseTiles(pickedResponseTiles.filter((x) => x !== t.tileId));
                    } else if (pickedResponseTiles.length < needCount) {
                      setPickedResponseTiles([...pickedResponseTiles, t.tileId]);
                    }
                  }}
                />
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              disabled={pickedResponseTiles.length !== needCount}
              onClick={() => {
                skillTargetResponse({
                  chosenTileIds: pickedResponseTiles,
                  chosenSuit: lockedSuit,
                });
                setPickedResponseTiles([]);
              }}
              className="inline-flex h-[52px] items-center justify-center rounded-xl bg-amber-500 px-7 text-base font-black text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              确认选择
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 10. PENDING_TRIBUTE_OFFER 轻量提示条（直接在主手牌点击 1 张上贡）
  if (kind === GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_OFFER) {
    return (
      <div className="absolute bottom-[168px] left-1/2 z-30 -translate-x-1/2 rounded-2xl border-2 border-amber-400 bg-slate-950/95 px-7 py-4 shadow-2xl backdrop-blur">
        <div className="flex items-center gap-2.5 text-lg font-black text-amber-300">
          <Shield className="h-5 w-5" />
          上贡出牌：请在下方手牌中点击 1 张牌作为上贡牌
        </div>
      </div>
    );
  }

  return null;
}

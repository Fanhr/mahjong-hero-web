import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  CommonProto,
  GameActionProto,
  GameStateProto,
  LoginProto,
  sortHandTiles,
  statusTypeName,
  suitName,
  tileKindFromId,
  tileNameFromKind,
  type ServerCardRow,
} from '@mahjong-web/shared';
import { BATTLE_UI, getHeroArt, getTileArtByKind } from '../assets/assetMap.js';
import { GlossaryText } from '../components/GlossaryText.js';
import { BATTLE_SCRIM_MODAL } from './battleTheme.js';
import { SkillCardView } from './SkillCardView.js';
import { TileSprite } from './TileSprite.js';
import type { TutorialStepGuide } from './tutorialGuide.js';

export type SkillCastRequest =
  | {
      kind: 'card';
      cardId: CommonProto.CardId;
      cardRow: ServerCardRow;
      playable: GameStateProto.PlayableCard;
    }
  | {
      kind: 'hero';
      heroSkill: GameStateProto.UsableHeroSkill;
    };

/** 判断某技能卡或英雄技是否无需参数（可直接 1 键施放） */
export function isInstantCast(req: SkillCastRequest): boolean {
  if (req.kind === 'hero') {
    // 1103 炼金（选金+选目标牌种）、1102 夺金（选1张手牌）、1403 回购（选己方弃牌+手牌）需参数
    return ![1102, 1103, 1403].includes(req.heroSkill.skillId);
  }
  const c = req.cardRow;
  // 无需任何目标/手牌/花色/牌种/状态参数的卡：1 多多益善, 7 有感觉了, 12 向我开炮, 19 休养生息, 20 向死而生
  return (
    c.target !== 'other_seat' &&
    c.param === 'none' &&
    !['random_wall_exchange', 'summon_matching', 'acquire_kinds', 'take_from_own_discard'].includes(c.effect)
  );
}

/** 判断某技能是否需要在牌桌上直接点击对手头像选择目标（卡5/6/8/11/16） */
export function needsOpponentTarget(req: SkillCastRequest): boolean {
  if (req.kind !== 'card') return false;
  return req.cardRow.target === 'other_seat' || req.cardRow.param === 'target_source';
}

/** 判断某技能是否仅需选定 1 名对手即可直接施放（卡6/8/11/16），无需弹出二级参数框 */
export function isPureOpponentTargetCast(req: SkillCastRequest): boolean {
  return needsOpponentTarget(req) && req.kind === 'card' && req.cardRow.effect !== 'target_hand_exchange';
}

interface InputCollectorModalProps {
  request: SkillCastRequest;
  stateSync: GameStateProto.StateSync;
  heroConfig?: LoginProto.HeroConfig;
  seatNicknames: Record<number, string>;
  tutorialGuide?: TutorialStepGuide | null;
  preselectedTargetSeat?: number | null;
  onChangeTargetOpponent?: () => void;
  onCancel: () => void;
  onConfirm: (params: Partial<GameActionProto.SkillParams>) => void;
}

const SUIT_OPTIONS: CommonProto.Suit[] = [
  CommonProto.Suit.SUIT_WAN,
  CommonProto.Suit.SUIT_TONG,
  CommonProto.Suit.SUIT_TIAO,
  CommonProto.Suit.SUIT_HONOR,
];

export function InputCollectorModal({
  request,
  stateSync,
  heroConfig,
  seatNicknames,
  tutorialGuide,
  preselectedTargetSeat = null,
  onChangeTargetOpponent,
  onCancel,
  onConfirm,
}: InputCollectorModalProps) {
  const self = stateSync.self!;
  const sortedHand = useMemo(() => sortHandTiles(self.handTiles), [self.handTiles]);
  const safeSet = useMemo(() => new Set(self.safeTileIds), [self.safeTileIds]);
  const goldIdSet = useMemo(() => new Set(self.myGoldTiles.map((g) => g.tileId)), [self.myGoldTiles]);

  const isGuidedCard =
    tutorialGuide?.actionKind === 'cast_reserve_card' &&
    request.kind === 'card' &&
    request.cardId === tutorialGuide.targetCardId;
  const guidedSeat = isGuidedCard ? tutorialGuide?.targetSeat : undefined;
  const guidedPaySet = useMemo(
    () => (isGuidedCard && tutorialGuide?.targetPayTileIds ? new Set(tutorialGuide.targetPayTileIds) : null),
    [isGuidedCard, tutorialGuide?.targetPayTileIds],
  );

  const [targetSeat, setTargetSeat] = useState<number | null>(
    preselectedTargetSeat !== null
      ? preselectedTargetSeat
      : guidedSeat !== undefined
        ? guidedSeat
        : request.kind === 'card' && request.playable.selectableTargetSeats.length > 0
          ? request.playable.selectableTargetSeats[0]!
          : null,
  );
  const [payTileIds, setPayTileIds] = useState<number[]>([]);
  const [selectedTileIds, setSelectedTileIds] = useState<number[]>([]);
  const [safeBoxTileIds, setSafeBoxTileIds] = useState<number[]>([]);
  const [kindIndices, setKindIndices] = useState<number[]>([]);
  const [suit, setSuit] = useState<CommonProto.Suit>(CommonProto.Suit.SUIT_WAN);
  const [removeStatus, setRemoveStatus] = useState<CommonProto.StatusType>(
    self.activeStatuses.find((s) => s.isNegative)?.type ?? CommonProto.StatusType.STATUS_UNKNOWN,
  );

  // 分析本技能/卡牌需要的参数形态
  const mode = useMemo(() => {
    if (request.kind === 'hero') {
      if (request.heroSkill.skillId === 1102) return 'hero_duojin';
      if (request.heroSkill.skillId === 1103) return 'hero_lianjin';
      if (request.heroSkill.skillId === 1403) return 'own_discard_swap';
      return 'none';
    }
    const { effect, target, param } = request.cardRow;
    if (effect === 'random_wall_exchange') return 'card2_wall_exchange';
    if (effect === 'summon_matching') return 'card3_summon_matching';
    if (effect === 'acquire_kinds') return 'card4_acquire_kinds';
    if (effect === 'target_hand_exchange') return 'card5_target_exchange';
    if (effect === 'take_from_own_discard') return 'own_discard_swap';
    if (effect === 'remove_status') return 'card9_remove_status';
    if (param === 'safe_box_tiles') return 'card10_safebox';
    if (param === 'suit') return 'pick_suit';
    if (param === 'kind') return 'pick_single_kind';
    if (target === 'other_seat' || param === 'target_source') return 'pick_opponent';
    return 'none';
  }, [request]);

  const maxSel = request.kind === 'card' ? Math.max(1, request.cardRow.maxSelection || 1) : 2;
  const selectableSeats =
    request.kind === 'card'
      ? request.playable.selectableTargetSeats
      : stateSync.opponents.filter((o) => !o.eliminated).map((o) => o.seat);

  const toggleInList = (
    id: number,
    max: number,
    setter: React.Dispatch<React.SetStateAction<number[]>>,
  ) => {
    setter((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= max) return prev;
      return [...prev, id];
    });
  };

  const canSubmit = useMemo(() => {
    if (guidedPaySet && mode === 'card2_wall_exchange') {
      return payTileIds.length === guidedPaySet.size && payTileIds.every((id) => guidedPaySet.has(id));
    }
    if (guidedSeat !== undefined && (mode === 'pick_opponent' || mode === 'card5_target_exchange')) {
      if (targetSeat !== guidedSeat) return false;
    }
    switch (mode) {
      case 'card2_wall_exchange':
        return payTileIds.length >= 1 && payTileIds.length <= maxSel;
      case 'card3_summon_matching':
        return selectedTileIds.length === 1 && payTileIds.length === 1;
      case 'card4_acquire_kinds':
        return kindIndices.length >= 1 && kindIndices.length <= maxSel && payTileIds.length === kindIndices.length;
      case 'card5_target_exchange':
        return targetSeat !== null && payTileIds.length === 1;
      case 'own_discard_swap':
        return selectedTileIds.length === 1 && payTileIds.length === 1;
      case 'card9_remove_status':
        return removeStatus !== CommonProto.StatusType.STATUS_UNKNOWN;
      case 'card10_safebox':
        return safeBoxTileIds.length >= 1 && safeBoxTileIds.length <= maxSel;
      case 'pick_suit':
        return suit !== CommonProto.Suit.SUIT_UNKNOWN;
      case 'pick_single_kind':
        return kindIndices.length === 1;
      case 'pick_opponent':
        return targetSeat !== null;
      case 'hero_duojin':
        return payTileIds.length === 1;
      case 'hero_lianjin':
        return (
          selectedTileIds.length >= 1 &&
          selectedTileIds.length <= 2 &&
          kindIndices.length === selectedTileIds.length
        );
      default:
        return true;
    }
  }, [mode, payTileIds, selectedTileIds, safeBoxTileIds, kindIndices, targetSeat, removeStatus, suit, maxSel, guidedPaySet, guidedSeat]);

  const handleConfirm = () => {
    switch (mode) {
      case 'card2_wall_exchange':
        onConfirm({ payTileIds });
        break;
      case 'card3_summon_matching':
        onConfirm({ selectedTileIds, payTileIds, selectedZone: CommonProto.TileZone.ZONE_HAND });
        break;
      case 'card4_acquire_kinds':
        onConfirm({ kindIndices, payTileIds });
        break;
      case 'card5_target_exchange':
        onConfirm({ targetSeats: targetSeat !== null ? [targetSeat] : [], payTileIds });
        break;
      case 'own_discard_swap':
        onConfirm({ selectedTileIds, payTileIds, selectedZone: CommonProto.TileZone.ZONE_DISCARD });
        break;
      case 'card9_remove_status':
        onConfirm({ removeStatus });
        break;
      case 'card10_safebox':
        onConfirm({ safeBoxTileIds });
        break;
      case 'pick_suit':
        onConfirm({ suit });
        break;
      case 'pick_single_kind':
        onConfirm({ kindIndices });
        break;
      case 'pick_opponent':
        onConfirm({ targetSeats: targetSeat !== null ? [targetSeat] : [] });
        break;
      case 'hero_duojin':
        onConfirm({ payTileIds });
        break;
      case 'hero_lianjin':
        onConfirm({ selectedTileIds, kindIndices });
        break;
      default:
        onConfirm({});
    }
  };

  const title = request.kind === 'card' ? request.cardRow.name : request.heroSkill.name;
  const heroSkillDesc =
    request.kind === 'hero'
      ? heroConfig?.skills.find((s) => s.skillId === request.heroSkill.skillId)?.desc
      : undefined;
  const desc =
    request.kind === 'card'
      ? (request.cardRow.fullEffectDesc ?? request.cardRow.effectDesc)
      : heroSkillDesc
        ? `消耗 ${request.heroSkill.apCost} AP · ${heroSkillDesc}`
        : `消耗 ${request.heroSkill.apCost} AP`;
  const [hoverCardPreview, setHoverCardPreview] = useState(false);

  return (
    <div className={`${BATTLE_SCRIM_MODAL} z-40`}>
      <div className="flex max-h-[820px] w-[1040px] max-w-[90%] flex-col rounded-3xl border-2 border-emerald-500/45 bg-slate-950/95 shadow-2xl backdrop-blur-xl">
        {/* Header */}
        <div className="flex items-center justify-between rounded-t-[22px] border-b border-slate-800 bg-slate-900/85 px-6 py-4">
          <div className="flex items-center gap-4">
            {request.kind === 'card' && (
              <div
                className="relative"
                onMouseEnter={() => setHoverCardPreview(true)}
                onMouseLeave={() => setHoverCardPreview(false)}
              >
                <SkillCardView card={request.cardRow} cardId={request.cardId} size="xs" />
                {hoverCardPreview && (
                  <div className="pointer-events-auto absolute left-full top-0 z-[60] pl-3">
                    <div className="rounded-2xl border-2 border-amber-300/80 bg-slate-950/95 p-2 shadow-[0_20px_60px_rgba(0,0,0,0.92)] backdrop-blur-md">
                      <SkillCardView card={request.cardRow} cardId={request.cardId} size="lg" />
                    </div>
                  </div>
                )}
              </div>
            )}
            <div>
              <h3 className="text-xl font-black text-white">施放：{title}</h3>
              <p className="mt-0.5 text-base leading-relaxed text-slate-300">
                <GlossaryText
                  text={desc}
                  excludeTerms={request.kind === 'hero' ? [title] : undefined}
                />
              </p>
            </div>
          </div>
          <button onClick={onCancel} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Dynamic Parameter Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* 1. Target Opponent Picker (若已通过牌桌直选对手头像，则仅展示目标摘要与重选按钮) */}
          {(mode === 'pick_opponent' || mode === 'card5_target_exchange') &&
            (preselectedTargetSeat !== null && targetSeat !== null ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-950/75 px-4 py-3 backdrop-blur-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={getHeroArt(stateSync.opponents.find((o) => o.seat === targetSeat)?.heroId ?? 5).avatar}
                    alt=""
                    className="h-14 w-14 shrink-0 rounded-full border-2 border-amber-300/70 object-cover"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-amber-300">已选定目标对手</div>
                    <div className="truncate text-lg font-black text-white">
                      {seatNicknames[targetSeat] || `座位${targetSeat}`}
                    </div>
                  </div>
                </div>
                {onChangeTargetOpponent && (
                  <button
                    type="button"
                    onClick={onChangeTargetOpponent}
                    className="inline-flex h-[42px] shrink-0 items-center justify-center rounded-xl border border-amber-400/60 bg-slate-900/90 px-5 text-sm font-bold text-amber-200 hover:bg-amber-500/20"
                  >
                    重选对手
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-base font-bold text-emerald-300">选择目标对手：</div>
                <div className="grid grid-cols-3 gap-3">
                  {selectableSeats.map((seat) => {
                    const opp = stateSync.opponents.find((o) => o.seat === seat);
                    const art = getHeroArt(opp?.heroId ?? 5);
                    const active = targetSeat === seat;
                    const seatLocked = guidedSeat !== undefined && seat !== guidedSeat;
                    const isGuidedSeatBtn = guidedSeat !== undefined && seat === guidedSeat;
                    return (
                      <button
                        key={seat}
                        disabled={seatLocked}
                        onClick={() => setTargetSeat(seat)}
                        className={`relative flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition ${
                          seatLocked
                            ? 'cursor-not-allowed border-slate-800/70 bg-slate-900/50 opacity-35 grayscale'
                            : active
                              ? 'border-amber-400 bg-amber-500/20 shadow-[0_0_14px_rgba(251,191,36,0.45)]'
                              : 'border-slate-800 bg-slate-900 hover:border-slate-600'
                        }`}
                      >
                        <img src={art.avatar} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
                        <div className="min-w-0">
                          <div className="truncate text-base font-black text-white">{seatNicknames[seat] || `对手`}</div>
                          <div className="text-sm text-slate-300">
                            {(() => {
                              const rel = (((seat - self.seat) % 4) + 4) % 4;
                              return rel === 1 ? '下家' : rel === 2 ? '对家' : rel === 3 ? '上家' : '对手';
                            })()}
                          </div>
                        </div>
                        {isGuidedSeatBtn && !active && (
                          <img
                            src={BATTLE_UI.tutorialHand}
                            alt="引导"
                            className="pointer-events-none absolute -right-2 -top-3 h-7 w-7 animate-bounce object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

          {/* 2. Suit Picker */}
          {mode === 'pick_suit' && (
            <div className="space-y-2">
              <div className="text-base font-bold text-emerald-300">
                <GlossaryText text="选择指定花色：" />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {SUIT_OPTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSuit(s)}
                    className={`rounded-xl border py-3.5 text-base font-black transition ${
                      suit === s
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {suitName(s)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 3. Remove Negative Status Picker */}
          {mode === 'card9_remove_status' && (
            <div className="space-y-2">
              <div className="text-base font-bold text-emerald-300">
                <GlossaryText text="选择要移除的负面状态：" />
              </div>
              <div className="flex flex-wrap gap-2">
                {self.activeStatuses
                  .filter((st) => st.isNegative)
                  .map((st, i) => (
                    <button
                      key={`${st.type}-${i}`}
                      onClick={() => setRemoveStatus(st.type)}
                      className={`rounded-xl border px-4 py-3 text-base font-bold ${
                        removeStatus === st.type
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {statusTypeName(st.type)}（余 {st.remainTurns} 回合）
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* 4. Own Discard Picker (Card 15 / 爱麻鹅回购) */}
          {mode === 'own_discard_swap' && (
            <div className="space-y-2">
              <div className="text-base font-bold text-emerald-300">
                <GlossaryText text={`步骤 1：从己方弃牌区选择 1 张目标牌（已选 ${selectedTileIds.length}/1）`} />
              </div>
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-900 p-2.5">
                {self.discardTiles.map((t) => (
                  <TileSprite
                    key={t.tileId}
                    tile={t}
                    size="sm"
                    selected={selectedTileIds.includes(t.tileId)}
                    onClick={() => setSelectedTileIds([t.tileId])}
                  />
                ))}
              </div>
            </div>
          )}

          {/* 5. Hand Target Tile Picker (Card 3 召唤同名 / 汐金 炼金选金) */}
          {(mode === 'card3_summon_matching' || mode === 'hero_lianjin') && (
            <div className="space-y-2">
              <div className="text-base font-bold text-emerald-300">
                <GlossaryText
                  text={
                    mode === 'card3_summon_matching'
                      ? `步骤 1：选择 1 张想要召唤同款的手牌（已选 ${selectedTileIds.length}/1）`
                      : `步骤 1：选择手牌中 1~2 张「金」（已选 ${selectedTileIds.length}/2）`
                  }
                />
              </div>
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-900 p-2.5">
                {sortedHand.map((t) => {
                  const disabled = mode === 'hero_lianjin' && !goldIdSet.has(t.tileId);
                  return (
                    <TileSprite
                      key={t.tileId}
                      tile={t}
                      size="lg"
                      isGold={goldIdSet.has(t.tileId)}
                      disabled={disabled}
                      selected={selectedTileIds.includes(t.tileId)}
                      onClick={() =>
                        toggleInList(
                          t.tileId,
                          mode === 'card3_summon_matching' ? 1 : 2,
                          setSelectedTileIds,
                        )
                      }
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. 34-Tile Kind Picker (Card 4 可重复 / Card 18 / 汐金炼金幻化目标) */}
          {(mode === 'card4_acquire_kinds' || mode === 'pick_single_kind' || mode === 'hero_lianjin') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-base">
                <span className="font-bold text-emerald-300">
                  <GlossaryText
                    text={
                      mode === 'pick_single_kind'
                        ? '选择 1 个目标牌种'
                        : mode === 'hero_lianjin'
                          ? `步骤 2：为选中的 ${selectedTileIds.length} 张「金」选择幻化牌种（已选 ${kindIndices.length}/${selectedTileIds.length}）`
                          : `步骤 1：选择 1~${maxSel} 个目标牌种（允许重复，已选 ${kindIndices.length}/${maxSel}）`
                    }
                  />
                </span>
                {kindIndices.length > 0 && (
                  <button onClick={() => setKindIndices([])} className="text-amber-300 hover:underline">
                    清空已选（{kindIndices.map((k) => tileNameFromKind(k)).join('、')}）
                  </button>
                )}
              </div>
              <div className="grid grid-cols-9 gap-1.5 rounded-xl bg-slate-900 p-2.5">
                {Array.from({ length: 34 }, (_, kind) => {
                  const limit =
                    mode === 'pick_single_kind'
                      ? 1
                      : mode === 'hero_lianjin'
                        ? Math.max(1, selectedTileIds.length)
                        : maxSel;
                  const count = kindIndices.filter((x) => x === kind).length;
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => {
                        if (mode === 'pick_single_kind') {
                          setKindIndices([kind]);
                        } else if (kindIndices.length < limit) {
                          setKindIndices([...kindIndices, kind]);
                        }
                      }}
                      className={`relative rounded-lg bg-transparent p-0.5 transition hover:-translate-y-0.5 hover:scale-105 ${
                        count > 0 ? 'ring-2 ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.65)]' : ''
                      }`}
                    >
                      <img
                        src={getTileArtByKind(kind)}
                        alt={tileNameFromKind(kind)}
                        className="h-14 w-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]"
                      />
                      {count > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[9px] font-bold text-slate-950">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 7. Pay / SafeBox Hand Tile Picker */}
          {(mode === 'card2_wall_exchange' ||
            mode === 'card3_summon_matching' ||
            mode === 'card4_acquire_kinds' ||
            mode === 'card5_target_exchange' ||
            mode === 'own_discard_swap' ||
            mode === 'card10_safebox' ||
            mode === 'hero_duojin') && (
            <div className="space-y-2">
              <div className="text-base font-bold text-amber-300">
                <GlossaryText
                  text={
                    mode === 'card10_safebox'
                      ? `选择 1~${maxSel} 张非安全手牌施加私人保镖（已选 ${safeBoxTileIds.length}/${maxSel}）`
                      : mode === 'card2_wall_exchange'
                        ? `选择 1~${maxSel} 张要换掉的手牌（已选 ${payTileIds.length}/${maxSel}）`
                        : mode === 'card4_acquire_kinds'
                          ? `步骤 2：选择 ${kindIndices.length} 张用来换出的手牌（已选 ${payTileIds.length}/${kindIndices.length}）`
                          : `选择 1 张用来换出的手牌（已选 ${payTileIds.length}/1）`
                  }
                />
              </div>
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-900 p-2.5">
                {sortedHand.map((t) => {
                  const isSafe = safeSet.has(t.tileId);
                  const limit =
                    mode === 'card2_wall_exchange' || mode === 'card10_safebox'
                      ? maxSel
                      : mode === 'card4_acquire_kinds'
                        ? Math.max(1, kindIndices.length)
                        : 1;
                  const chosen =
                    mode === 'card10_safebox'
                      ? safeBoxTileIds.includes(t.tileId)
                      : payTileIds.includes(t.tileId);
                  const isGuidedTile = guidedPaySet !== null && guidedPaySet.has(t.tileId);
                  const lockedByGuide = guidedPaySet !== null && !isGuidedTile;
                  // 卡10 必须是非安全牌；卡4 支付牌不能是受保护牌；强引导时锁定非指定牌
                  const disabled =
                    lockedByGuide || ((mode === 'card10_safebox' || mode === 'card4_acquire_kinds') && isSafe);
                  return (
                    <div key={t.tileId} className="relative">
                      <TileSprite
                        tile={t}
                        size="lg"
                        isSafe={isSafe}
                        isGold={goldIdSet.has(t.tileId) || tileKindFromId(t.tileId) === -2}
                        isForced={isGuidedTile && !chosen}
                        disabled={disabled}
                        selected={chosen}
                        onClick={() => {
                          if (disabled) return;
                          if (mode === 'card10_safebox') {
                            toggleInList(t.tileId, limit, setSafeBoxTileIds);
                          } else {
                            toggleInList(t.tileId, limit, setPayTileIds);
                          }
                        }}
                      />
                      {isGuidedTile && !chosen && (
                        <img
                          src={BATTLE_UI.tutorialHand}
                          alt="点击选择"
                          className="pointer-events-none absolute -top-4 left-1/2 z-20 h-6 w-6 -translate-x-1/2 animate-bounce object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 rounded-b-[22px] border-t border-slate-800 bg-slate-900/85 px-6 py-4">
          <button
            onClick={onCancel}
            className="inline-flex h-[52px] items-center justify-center rounded-xl border border-slate-700 px-8 text-lg font-black text-slate-300 hover:text-white"
          >
            取消
          </button>
          <button
            disabled={!canSubmit}
            onClick={handleConfirm}
            className={`relative inline-flex h-[52px] items-center justify-center rounded-xl px-8 text-lg font-black text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isGuidedCard && canSubmit
                ? 'bg-emerald-500 ring-2 ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.75)] hover:bg-emerald-400'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            确认施放
            {isGuidedCard && canSubmit && (
              <img
                src={BATTLE_UI.tutorialHand}
                alt="确认施放"
                className="pointer-events-none absolute -right-4 -top-5 h-7 w-7 animate-bounce object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)]"
              />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

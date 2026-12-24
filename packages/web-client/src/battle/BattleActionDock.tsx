import { Check, Sparkles } from 'lucide-react';
import {
  GameActionProto,
  GameStateProto,
  meldTypeName,
  tileKindFromId,
  tileName,
  tileNameFromKind,
} from '@mahjong-web/shared';
import { BATTLE_UI, getHeroSkillIcon } from '../assets/assetMap.js';
import { friendlyErrorCode, useGameStore } from '../store/gameStore.js';
import {
  BATTLE_ACTION_BUTTON_TONES,
  BATTLE_TIER2_PILL,
  type BattleActionTone,
} from './battleTheme.js';
import type { SkillCastRequest } from './InputCollectorModal.js';
import { formatHeroSkillCost } from './skillPhaseAutoSkip.js';
import { TileSprite } from './TileSprite.js';
import type { TutorialStepGuide } from './tutorialGuide.js';

function GuidePointerBadge({
  className = '-bottom-7 left-1/2 -translate-x-1/2',
}: {
  className?: string;
}) {
  return (
    <img
      src={BATTLE_UI.tutorialHand}
      alt="引导指向"
      draggable={false}
      className={`pointer-events-none absolute z-30 h-9 w-9 animate-bounce object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.85)] ${className}`}
    />
  );
}

interface BattleActionButtonProps {
  tone: BattleActionTone;
  label: string;
  subLabel?: string;
  iconUrl?: string | null;
  leadingIcon?: React.ReactNode;
  size?: 'primary' | 'standard' | 'compact' | 'pill';
  disabled?: boolean;
  highlighted?: boolean;
  showTutorialPointer?: boolean;
  title?: string;
  onClick: () => void;
}

/**
 * 方案 A 鎏金漆器圆章/胶囊统一操作按钮。
 * 供荣和/自摸、主动技能、反应技能、吃/碰/明杠/暗杠/加杠、过/结束技能共用。
 */
export function BattleActionButton({
  tone,
  label,
  subLabel,
  iconUrl,
  leadingIcon,
  size = 'standard',
  disabled = false,
  highlighted = false,
  showTutorialPointer = false,
  title,
  onClick,
}: BattleActionButtonProps) {
  const sizeClass =
    size === 'primary'
      ? 'h-[100px] w-[100px] text-3xl'
      : size === 'compact'
        ? 'h-[76px] w-[76px] text-lg'
        : size === 'pill'
          ? 'h-[80px] min-w-[132px] px-5 text-base'
          : 'h-[84px] min-w-[84px] px-5 text-2xl';

  const hasLeadingMedia = Boolean(iconUrl || leadingIcon);

  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={`relative inline-flex shrink-0 select-none items-center justify-center rounded-full border-2 font-black tracking-wide backdrop-blur-md transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:grayscale ${
        highlighted ? 'ring-4 ring-amber-300' : ''
      } ${hasLeadingMedia ? 'gap-2.5' : 'flex-col gap-0.5'} ${sizeClass} ${
        BATTLE_ACTION_BUTTON_TONES[tone]
      } ${disabled ? '' : 'hover:-translate-y-1 hover:scale-105 active:translate-y-0 active:scale-95'}`}
    >
      {/* 内层鎏金细高光环 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[3px] rounded-full border border-white/25"
      />

      {iconUrl ? (
        <span className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#e6be78]/80 bg-[#120b07]/90 shadow-inner">
          <img src={iconUrl} alt={label} className="h-9 w-9 object-contain" />
        </span>
      ) : leadingIcon ? (
        <span className="relative z-10 flex shrink-0 items-center justify-center">
          {leadingIcon}
        </span>
      ) : null}

      <span
        className={`relative z-10 flex flex-col leading-none ${
          hasLeadingMedia ? 'items-start text-left' : 'items-center text-center'
        }`}
      >
        <span className="whitespace-nowrap">{label}</span>
        {subLabel && (
          <span
            className={`mt-1 whitespace-nowrap rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none ${
              tone === 'skill'
                ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/45'
                : 'bg-black/25 text-amber-100/90'
            }`}
          >
            {subLabel}
          </span>
        )}
      </span>

      {showTutorialPointer && <GuidePointerBadge />}
    </button>
  );
}

interface BattleActionDockProps {
  stateSync: GameStateProto.StateSync;
  tutorialGuide: TutorialStepGuide | null;
  edgeInset: number;
  isTargeting: boolean;
  autoSkipPending: boolean;
  onCastHeroSkill: (req: SkillCastRequest) => void;
  onManualEndSkillPhase: () => void;
}

/**
 * 统一对局右下角操作区（固定于牌桌右下角、常驻「雀卡商店」正上方、右侧名牌下方）：
 * - 自摸 / 跳过
 * - 荣和 / 鸣牌窗口英雄技（夺金）/ 杠 / 碰 / 吃 / 过
 * - 英雄反应技（翻鸡 / 雄辩 / 瑞雪）/ 跳过
 * - 技能阶段主动英雄技（炼金 / 立直 / 回购）/ 结束技能
 * - 自身回合暗杠 / 加杠
 */
export function BattleActionDock({
  stateSync,
  tutorialGuide,
  edgeInset,
  isTargeting,
  autoSkipPending,
  onCastHeroSkill,
  onManualEndSkillPhase,
}: BattleActionDockProps) {
  const { seatNicknames, declareTsumo, respondMeld, selfKan, endSkillPhase } =
    useGameStore();

  const pending = stateSync.pending;
  const kind = pending?.kind ?? GameStateProto.PendingAction_Kind.PENDING_NONE;
  if (!pending || kind === GameStateProto.PendingAction_Kind.PENDING_NONE) {
    return null;
  }

  const wrapClass = `pointer-events-none absolute bottom-[218px] flex flex-col items-end gap-2.5 ${
    isTargeting ? 'z-[27]' : 'z-30'
  }`;

  // 1. 自摸窗口
  if (kind === GameStateProto.PendingAction_Kind.PENDING_DRAW_TILE) {
    const guideTsumo = tutorialGuide?.actionKind === 'declare_tsumo';
    return (
      <div style={{ right: `${edgeInset}px` }} className={wrapClass}>
        <div className="pointer-events-auto flex items-center justify-end gap-3">
          <BattleActionButton
            tone="win"
            size="primary"
            label="自摸"
            highlighted={guideTsumo}
            showTutorialPointer={guideTsumo}
            onClick={() => declareTsumo(true)}
          />
          <BattleActionButton
            tone="pass"
            size="compact"
            label="跳过"
            disabled={guideTsumo}
            onClick={() => declareTsumo(false)}
          />
        </div>
      </div>
    );
  }

  // 2. 鸣牌 / 荣和 / 夺金响应窗口
  if (
    kind === GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD &&
    pending.meldOptions
  ) {
    const opt = pending.meldOptions;
    const RT = GameActionProto.RespondMeldAction_RespondType;
    const guideRon = tutorialGuide?.actionKind === 'respond_ron';
    const guidePass = tutorialGuide?.actionKind === 'respond_pass';
    return (
      <div style={{ right: `${edgeInset}px` }} className={wrapClass}>
        {/* 被响应弃牌提示徽章 */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-full border-2 border-[#d4a55a]/75 bg-[#140e0b]/95 px-4 py-2 shadow-xl backdrop-blur-md">
          <TileSprite tile={opt.discardedTile} size="md" variant="flat" />
          <span className="text-sm font-black text-amber-200">
            {seatNicknames[opt.fromSeat] || `座位${opt.fromSeat}`} 打出【
            {tileName(opt.discardedTile)}】
            {opt.sourceKind ===
            GameStateProto.MeldOptions_SourceKind.SOURCE_ADDED_KAN
              ? ' · 可抢杠！'
              : ''}
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-3">
          {opt.canRon && (
            <BattleActionButton
              tone="win"
              size="primary"
              label="荣和"
              disabled={guidePass}
              highlighted={guideRon}
              showTutorialPointer={guideRon}
              onClick={() => respondMeld(RT.RESPOND_RON)}
            />
          )}

          {opt.usableHeroSkills
            .filter((s) => s.usable)
            .map((hs) => (
              <BattleActionButton
                key={hs.skillId}
                tone="skill"
                size="pill"
                label={hs.name}
                subLabel={formatHeroSkillCost(hs)}
                iconUrl={getHeroSkillIcon(hs.skillId, hs.usable)}
                disabled={guideRon || guidePass}
                title={`消耗 ${formatHeroSkillCost(hs)}`}
                onClick={() => onCastHeroSkill({ kind: 'hero', heroSkill: hs })}
              />
            ))}

          {opt.canKan && (
            <BattleActionButton
              tone="kan"
              label="杠"
              disabled={guideRon || guidePass}
              onClick={() => respondMeld(RT.RESPOND_KAN)}
            />
          )}

          {opt.canPon && (
            <BattleActionButton
              tone="pon"
              label="碰"
              disabled={guideRon || guidePass}
              onClick={() => respondMeld(RT.RESPOND_PON)}
            />
          )}

          {opt.chiOptions.map((chi, idx) => {
            const names = chi.tileIds
              .map((id) => tileNameFromKind(tileKindFromId(id)))
              .join('');
            return (
              <BattleActionButton
                key={idx}
                tone="chi"
                label="吃"
                subLabel={names}
                disabled={guideRon || guidePass}
                onClick={() => respondMeld(RT.RESPOND_CHI, chi.tileIds)}
              />
            );
          })}

          <BattleActionButton
            tone="pass"
            size="compact"
            label="过"
            disabled={guideRon}
            highlighted={guidePass}
            showTutorialPointer={guidePass}
            onClick={() => respondMeld(RT.RESPOND_PASS)}
          />
        </div>
      </div>
    );
  }

  // 3. 英雄反应技窗口（翻鸡 / 雄辩 / 瑞雪）
  if (kind === GameStateProto.PendingAction_Kind.PENDING_HERO_SKILL_WINDOW) {
    const guideActivate = tutorialGuide?.actionKind === 'hero_skill_activate';
    const guideSkip = tutorialGuide?.actionKind === 'hero_skill_skip';
    return (
      <div style={{ right: `${edgeInset}px` }} className={wrapClass}>
        <div className="pointer-events-auto flex items-center justify-end gap-3">
          {pending.usableHeroSkills.map((hs) => (
            <BattleActionButton
              key={hs.skillId}
              tone="skill"
              size="pill"
              label={hs.name}
              subLabel={formatHeroSkillCost(hs)}
              iconUrl={getHeroSkillIcon(hs.skillId, hs.usable)}
              disabled={!hs.usable || guideSkip}
              highlighted={guideActivate && hs.usable}
              showTutorialPointer={guideActivate && hs.usable}
              title={
                hs.usable
                  ? `消耗 ${formatHeroSkillCost(hs)}`
                  : friendlyErrorCode(hs.reason)
              }
              onClick={() => onCastHeroSkill({ kind: 'hero', heroSkill: hs })}
            />
          ))}
          <BattleActionButton
            tone="pass"
            size="compact"
            label="跳过"
            disabled={guideActivate}
            highlighted={guideSkip}
            showTutorialPointer={guideSkip}
            onClick={() => endSkillPhase()}
          />
        </div>
      </div>
    );
  }

  // 4. 技能阶段（英雄主动技如炼金 / 立直 / 回购 + 结束技能）
  if (kind === GameStateProto.PendingAction_Kind.PENDING_SKILL) {
    const guideEndSkill = tutorialGuide?.actionKind === 'end_skill_phase';
    const lockEndSkill = tutorialGuide?.actionKind === 'cast_reserve_card';
    return (
      <div style={{ right: `${edgeInset}px` }} className={wrapClass}>
        {autoSkipPending && (
          <div
            className={`pointer-events-none inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-black text-amber-200 ${BATTLE_TIER2_PILL}`}
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            雀灵不足 · 自动跳过中...
          </div>
        )}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-3">
          {(pending.usableHeroSkills ?? []).map((hs) => {
            const lockedByTutorial = Boolean(tutorialGuide);
            return (
              <BattleActionButton
                key={hs.skillId}
                tone="skill"
                size="pill"
                label={hs.name}
                subLabel={formatHeroSkillCost(hs)}
                iconUrl={getHeroSkillIcon(hs.skillId, hs.usable)}
                disabled={!hs.usable || lockedByTutorial}
                title={
                  hs.usable
                    ? `消耗 ${formatHeroSkillCost(hs)}`
                    : friendlyErrorCode(hs.reason)
                }
                onClick={() => onCastHeroSkill({ kind: 'hero', heroSkill: hs })}
              />
            );
          })}
          <BattleActionButton
            tone="endSkill"
            size="pill"
            label="结束技能"
            subLabel="进入摸牌"
            leadingIcon={<Check className="h-5 w-5 text-emerald-100" />}
            disabled={lockEndSkill}
            highlighted={guideEndSkill}
            showTutorialPointer={guideEndSkill}
            onClick={onManualEndSkillPhase}
          />
        </div>
      </div>
    );
  }

  // 5. 自身回合暗杠 / 加杠
  if (
    kind === GameStateProto.PendingAction_Kind.PENDING_DISCARD &&
    (pending.selfKanOptions?.length ?? 0) > 0
  ) {
    const guideSelfKan = tutorialGuide?.actionKind === 'self_kan';
    return (
      <div style={{ right: `${edgeInset}px` }} className={wrapClass}>
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-3">
          {(pending.selfKanOptions ?? []).map((opt, idx) => (
            <BattleActionButton
              key={idx}
              tone="kan"
              label={meldTypeName(opt.kanType)}
              subLabel={tileNameFromKind(opt.kindIndex)}
              highlighted={guideSelfKan}
              showTutorialPointer={guideSelfKan}
              onClick={() => selfKan(opt.kanType, opt.tileIds)}
            />
          ))}
        </div>
      </div>
    );
  }

  return null;
}

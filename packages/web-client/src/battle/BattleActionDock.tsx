import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import {
  GameActionProto,
  GameStateProto,
  LoginProto,
  meldTypeName,
  tileKindFromId,
  tileName,
  tileNameFromKind,
} from '@mahjong-web/shared';
import { BATTLE_UI, getHeroSkillIcon } from '../assets/assetMap.js';
import { GlossaryText } from '../components/GlossaryText.js';
import { friendlyErrorCode, useGameStore } from '../store/gameStore.js';
import {
  BATTLE_ACTION_BUTTON_TONES,
  BATTLE_TIER2_PILL,
  BATTLE_TIER3_PANEL,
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

interface HeroSkillActionButtonProps {
  heroSkill: GameStateProto.UsableHeroSkill;
  heroConfig?: LoginProto.HeroConfig;
  disabled: boolean;
  highlighted?: boolean;
  showTutorialPointer?: boolean;
  onClick: () => void;
}

function HeroSkillActionButton({
  heroSkill,
  heroConfig,
  disabled,
  highlighted = false,
  showTutorialPointer = false,
  onClick,
}: HeroSkillActionButtonProps) {
  const [hovered, setHovered] = useState(false);
  const skillDef = heroConfig?.skills.find((s) => s.skillId === heroSkill.skillId);
  const iconUrl = getHeroSkillIcon(heroSkill.skillId, heroSkill.usable);
  const costLabel = formatHeroSkillCost(heroSkill);

  return (
    <div
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <BattleActionButton
        tone="skill"
        size="pill"
        label={heroSkill.name}
        subLabel={costLabel}
        iconUrl={iconUrl}
        disabled={disabled}
        highlighted={highlighted}
        showTutorialPointer={showTutorialPointer}
        title={
          skillDef
            ? undefined
            : heroSkill.usable
              ? `消耗 ${costLabel}`
              : friendlyErrorCode(heroSkill.reason)
        }
        onClick={onClick}
      />

      {hovered && skillDef && (
        <div className="pointer-events-auto absolute bottom-full right-0 z-50 pb-3">
          <div className={`w-[320px] rounded-2xl p-3.5 text-left ${BATTLE_TIER3_PANEL}`}>
            <div className="flex items-center gap-2.5">
              {iconUrl ? (
                <img
                  src={iconUrl}
                  alt={skillDef.name}
                  className="h-10 w-10 shrink-0 rounded-lg border border-[#d4a55a]/55 bg-[#120d10] object-contain p-0.5 shadow"
                />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
                  <Sparkles className="h-5 w-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-black text-white">{skillDef.name}</span>
                  <span className="ml-auto shrink-0 rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/40">
                    {costLabel}
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-100">
              <GlossaryText text={skillDef.desc} excludeTerms={[skillDef.name]} />
            </p>
            {!heroSkill.usable && heroSkill.reason && (
              <div className="mt-2 rounded-lg border border-rose-400/40 bg-rose-950/50 px-2.5 py-1 text-[11px] font-bold text-rose-200">
                {friendlyErrorCode(heroSkill.reason)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface BattleActionDockProps {
  stateSync: GameStateProto.StateSync;
  heroConfig?: LoginProto.HeroConfig;
  isTutorialMatch: boolean;
  tutorialGuide: TutorialStepGuide | null;
  actionLocked?: boolean;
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
  heroConfig,
  isTutorialMatch,
  tutorialGuide,
  actionLocked = false,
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
            disabled={actionLocked || (isTutorialMatch && !guideTsumo)}
            highlighted={guideTsumo}
            showTutorialPointer={guideTsumo && !actionLocked}
            onClick={() => declareTsumo(true)}
          />
          <BattleActionButton
            tone="pass"
            size="compact"
            label="跳过"
            disabled={actionLocked || isTutorialMatch}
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
              disabled={actionLocked || (isTutorialMatch && !guideRon)}
              highlighted={guideRon}
              showTutorialPointer={guideRon && !actionLocked}
              onClick={() => respondMeld(RT.RESPOND_RON)}
            />
          )}

          {opt.usableHeroSkills
            .filter((s) => s.usable)
            .map((hs) => (
              <HeroSkillActionButton
                key={hs.skillId}
                heroSkill={hs}
                heroConfig={heroConfig}
                disabled={actionLocked || isTutorialMatch}
                onClick={() => onCastHeroSkill({ kind: 'hero', heroSkill: hs })}
              />
            ))}

          {opt.canKan && (
            <BattleActionButton
              tone="kan"
              label="杠"
              disabled={actionLocked || isTutorialMatch}
              onClick={() => respondMeld(RT.RESPOND_KAN)}
            />
          )}

          {opt.canPon && (
            <BattleActionButton
              tone="pon"
              label="碰"
              disabled={actionLocked || isTutorialMatch}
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
                disabled={actionLocked || isTutorialMatch}
                onClick={() => respondMeld(RT.RESPOND_CHI, chi.tileIds)}
              />
            );
          })}

          <BattleActionButton
            tone="pass"
            size="compact"
            label="过"
            disabled={actionLocked || (isTutorialMatch && !guidePass)}
            highlighted={guidePass}
            showTutorialPointer={guidePass && !actionLocked}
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
            <HeroSkillActionButton
              key={hs.skillId}
              heroSkill={hs}
              heroConfig={heroConfig}
              disabled={actionLocked || !hs.usable || (isTutorialMatch && !guideActivate)}
              highlighted={guideActivate && hs.usable}
              showTutorialPointer={guideActivate && hs.usable && !actionLocked}
              onClick={() => onCastHeroSkill({ kind: 'hero', heroSkill: hs })}
            />
          ))}
          <BattleActionButton
            tone="pass"
            size="compact"
            label="跳过"
            disabled={actionLocked || (isTutorialMatch && !guideSkip)}
            highlighted={guideSkip}
            showTutorialPointer={guideSkip && !actionLocked}
            onClick={() => endSkillPhase()}
          />
        </div>
      </div>
    );
  }

  // 4. 技能阶段（英雄主动技如炼金 / 立直 / 回购 + 结束技能）
  if (kind === GameStateProto.PendingAction_Kind.PENDING_SKILL) {
    const guideEndSkill = tutorialGuide?.actionKind === 'end_skill_phase';
    const lockEndSkill = actionLocked || (isTutorialMatch && !guideEndSkill);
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
            const lockedByTutorial = isTutorialMatch;
            return (
              <HeroSkillActionButton
                key={hs.skillId}
                heroSkill={hs}
                heroConfig={heroConfig}
                disabled={actionLocked || !hs.usable || lockedByTutorial}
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
            showTutorialPointer={guideEndSkill && !actionLocked}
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
              disabled={actionLocked || (isTutorialMatch && !guideSelfKan)}
              highlighted={guideSelfKan}
              showTutorialPointer={guideSelfKan && !actionLocked}
              onClick={() => selfKan(opt.kanType, opt.tileIds)}
            />
          ))}
        </div>
      </div>
    );
  }

  return null;
}

import { CommonProto, GameStateProto, type ServerCardRow } from '@mahjong-web/shared';

/** AP 不足自动跳过技能阶段前的短暂提示停留时长（ms） */
export const SKILL_PHASE_AUTO_SKIP_DELAY_MS = 750;

/** 顶部自动跳过提示浮窗显示时长（ms） */
export const SKILL_PHASE_AUTO_SKIP_TOAST_MS = 2200;

export interface SkillPhaseAutoSkipArgs {
  stateSync: GameStateProto.StateSync | null;
  matchMode: CommonProto.MatchMode;
  cardMap: Map<number, ServerCardRow>;
  isBlockedByUi: boolean;
}

export interface SkillPhaseAutoSkipDecision {
  shouldSkip: boolean;
  reasonText: string;
}

/**
 * 格式化英雄主动/反应技能的消耗文案。
 * - 澪·立直（1303）：0 AP，实际消耗 6 点 HP；
 * - 其余技能：apCost > 0 时显示 `${apCost} AP`，否则显示 `免费`。
 */
export function formatHeroSkillCost(hs: GameStateProto.UsableHeroSkill): string {
  if (hs.skillId === 1303) return '6 HP';
  if (hs.apCost > 0) return `${hs.apCost} AP`;
  return '免费';
}

/**
 * 判断非新手局进入 PENDING_SKILL 时，是否应因 AP 不足自动跳过技能阶段。
 */
export function evaluateSkillPhaseAutoSkip(
  args: SkillPhaseAutoSkipArgs,
): SkillPhaseAutoSkipDecision {
  const { stateSync, matchMode, cardMap, isBlockedByUi } = args;
  const self = stateSync?.self;
  const pending = stateSync?.pending;

  if (
    !self ||
    !pending ||
    pending.kind !== GameStateProto.PendingAction_Kind.PENDING_SKILL
  ) {
    return { shouldSkip: false, reasonText: '' };
  }

  // 新手教学局绝不自动跳过，以免打断教官配音与强引导步骤
  if (matchMode === CommonProto.MatchMode.MATCH_MODE_TUTORIAL) {
    return { shouldSkip: false, reasonText: '' };
  }

  if (self.eliminated || isBlockedByUi) {
    return { shouldSkip: false, reasonText: '' };
  }

  const playableCards = pending.playableCards ?? [];
  const usableHeroSkills = pending.usableHeroSkills ?? [];

  // 存在任一可释放卡牌或英雄技（含 0 AP 可发动的澪·立直）时绝不跳过
  if (playableCards.some((c) => c.usable) || usableHeroSkills.some((s) => s.usable)) {
    return { shouldSkip: false, reasonText: '' };
  }

  const ap = self.ap;
  const hasApBlockedItem =
    playableCards.some((c) => c.reason === CommonProto.ErrorCode.ERR_NOT_ENOUGH_AP) ||
    usableHeroSkills.some((s) => s.reason === CommonProto.ErrorCode.ERR_NOT_ENOUGH_AP);

  const asyncCandidates = self.asyncDrawCandidates ?? [];
  const allShopCandidatesTooExpensive =
    asyncCandidates.length > 0 &&
    asyncCandidates.every((cid) => {
      const row = cardMap.get(cid);
      return row ? row.apCost > ap : false;
    });

  if (
    ap <= 0 ||
    hasApBlockedItem ||
    (playableCards.length === 0 && usableHeroSkills.length === 0 && allShopCandidatesTooExpensive)
  ) {
    return {
      shouldSkip: true,
      reasonText: `当前 ${ap} AP 不足以释放任意卡牌或技能，已自动跳过技能阶段`,
    };
  }

  return { shouldSkip: false, reasonText: '' };
}

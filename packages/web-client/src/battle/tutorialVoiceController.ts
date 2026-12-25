import { TUTORIAL_STEP_ORDER } from './tutorialGuide.js';

export interface TutorialVoiceState {
  sessionKey: string | null;
  highestStepOrder: number;
  playedStepKeys: Set<string>;
  playedIntroIndices: Set<number>;
  activeSourceKey: string | null;
}

export interface TutorialVoiceInput {
  sessionKey: string | null;
  isTutorialMatch: boolean;
  preloadReady: boolean;
  blockedByOverlay: boolean;
  introPendingInit: boolean;
  introSlideIdx: number | null;
  introVoiceUrl: string | null;
  stepKey: string | null;
  stepVoiceUrl: string | null;
}

export type TutorialVoiceDecision =
  | { action: 'play'; voiceUrl: string; expandCoach: boolean }
  | { action: 'stop'; expandCoach: boolean }
  | { action: 'noop'; expandCoach: false };

export function createTutorialVoiceState(): TutorialVoiceState {
  return {
    sessionKey: null,
    highestStepOrder: -1,
    playedStepKeys: new Set<string>(),
    playedIntroIndices: new Set<number>(),
    activeSourceKey: null,
  };
}

/**
 * 统一协调新手教官语音播放与打断：
 * - 按 room/sessionKey 严格隔离并维护单调步骤序号，已越过的步骤永不重播
 * - 玩家操作过快进入无待办态/无语音步/过渡遮罩时立即发送 stop 打断上一句语音
 * - 首帧等待开场弹窗初始化期间返回 noop，避免抢播 r1_pick_card 语音
 */
export function reconcileTutorialVoice(
  state: TutorialVoiceState,
  input: TutorialVoiceInput,
): TutorialVoiceDecision {
  if (input.sessionKey !== state.sessionKey) {
    state.sessionKey = input.sessionKey;
    state.highestStepOrder = -1;
    state.playedStepKeys.clear();
    state.playedIntroIndices.clear();
    state.activeSourceKey = null;
  }

  if (!input.isTutorialMatch || !input.preloadReady || input.blockedByOverlay) {
    state.activeSourceKey = null;
    return { action: 'stop', expandCoach: false };
  }

  if (input.introPendingInit) {
    return { action: 'noop', expandCoach: false };
  }

  if (input.introSlideIdx !== null) {
    if (state.highestStepOrder >= 0) {
      state.activeSourceKey = null;
      return { action: 'stop', expandCoach: false };
    }
    const sourceKey = `intro:${input.introSlideIdx}`;
    if (state.activeSourceKey === sourceKey) {
      return { action: 'noop', expandCoach: false };
    }
    if (state.playedIntroIndices.has(input.introSlideIdx)) {
      state.activeSourceKey = sourceKey;
      return { action: 'stop', expandCoach: false };
    }
    state.playedIntroIndices.add(input.introSlideIdx);
    state.activeSourceKey = sourceKey;
    if (input.introVoiceUrl) {
      return { action: 'play', voiceUrl: input.introVoiceUrl, expandCoach: false };
    }
    return { action: 'stop', expandCoach: false };
  }

  if (input.stepKey === null) {
    if (state.activeSourceKey !== null) {
      state.activeSourceKey = null;
      return { action: 'stop', expandCoach: false };
    }
    return { action: 'noop', expandCoach: false };
  }

  if (state.activeSourceKey === input.stepKey) {
    return { action: 'noop', expandCoach: false };
  }

  const stepOrder = TUTORIAL_STEP_ORDER[input.stepKey];
  const alreadyPassed =
    state.playedStepKeys.has(input.stepKey) ||
    (stepOrder !== undefined && stepOrder <= state.highestStepOrder);

  state.activeSourceKey = input.stepKey;

  if (alreadyPassed) {
    return { action: 'stop', expandCoach: false };
  }

  state.playedStepKeys.add(input.stepKey);
  if (stepOrder !== undefined) {
    state.highestStepOrder = Math.max(state.highestStepOrder, stepOrder);
  }

  if (input.stepVoiceUrl) {
    return { action: 'play', voiceUrl: input.stepVoiceUrl, expandCoach: true };
  }
  return { action: 'stop', expandCoach: true };
}

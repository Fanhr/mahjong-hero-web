import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTutorialVoiceState, reconcileTutorialVoice } from './tutorialVoiceController.js';

const BASE_INPUT = {
  sessionKey: 'room_tut_1',
  isTutorialMatch: true,
  preloadReady: true,
  blockedByOverlay: false,
  introPendingInit: false,
  introSlideIdx: null as number | null,
  introVoiceUrl: null as string | null,
  stepKey: null as string | null,
  stepVoiceUrl: null as string | null,
};

describe('reconcileTutorialVoice', () => {
  it('immediately stops voice when player acts faster and enters null step', () => {
    const state = createTutorialVoiceState();
    const play = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: 'r1_discard_ji',
      stepVoiceUrl: '/assets/audio/tutorial/16.m4a',
    });
    assert.deepEqual(play, {
      action: 'play',
      voiceUrl: '/assets/audio/tutorial/16.m4a',
      expandCoach: true,
    });

    const stop = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: null,
      stepVoiceUrl: null,
    });
    assert.deepEqual(stop, { action: 'stop', expandCoach: false });

    const idle = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: null,
      stepVoiceUrl: null,
    });
    assert.deepEqual(idle, { action: 'noop', expandCoach: false });
  });

  it('stops previous voice and expands coach when moving to a voiceless step', () => {
    const state = createTutorialVoiceState();
    reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: 'r3_shop_pick_card',
      stepVoiceUrl: '/assets/audio/tutorial/33.m4a',
    });

    const next = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: 'r3_end_skill',
      stepVoiceUrl: null,
    });
    assert.deepEqual(next, { action: 'stop', expandCoach: true });
  });

  it('never replays an already-passed step or older step and stops stale audio', () => {
    const state = createTutorialVoiceState();
    reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: 'r2_end_skill',
      stepVoiceUrl: '/assets/audio/tutorial/34.m4a',
    });

    const regressed = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: 'r1_shop_pick_card',
      stepVoiceUrl: '/assets/audio/tutorial/35.m4a',
    });
    assert.deepEqual(regressed, { action: 'stop', expandCoach: false });

    const skippedPassed = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: 'r1_discard_ji',
      stepVoiceUrl: '/assets/audio/tutorial/16.m4a',
    });
    assert.deepEqual(skippedPassed, { action: 'stop', expandCoach: false });

    const repeated = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: 'r2_end_skill',
      stepVoiceUrl: '/assets/audio/tutorial/34.m4a',
    });
    assert.deepEqual(repeated, { action: 'stop', expandCoach: false });
  });

  it('prevents premature r1_shop_pick_card playback while intro initialization is pending', () => {
    const state = createTutorialVoiceState();
    const wait = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      introPendingInit: true,
      stepKey: 'r1_shop_pick_card',
      stepVoiceUrl: '/assets/audio/tutorial/35.m4a',
    });
    assert.deepEqual(wait, { action: 'noop', expandCoach: false });

    const intro = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      introSlideIdx: 0,
      introVoiceUrl: '/assets/audio/tutorial/40.m4a',
    });
    assert.deepEqual(intro, {
      action: 'play',
      voiceUrl: '/assets/audio/tutorial/40.m4a',
      expandCoach: false,
    });

    const r1 = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      introSlideIdx: null,
      stepKey: 'r1_shop_pick_card',
      stepVoiceUrl: '/assets/audio/tutorial/35.m4a',
    });
    assert.deepEqual(r1, {
      action: 'play',
      voiceUrl: '/assets/audio/tutorial/35.m4a',
      expandCoach: true,
    });
  });

  it('stops playback immediately when blocked by video or settle overlay', () => {
    const state = createTutorialVoiceState();
    reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      stepKey: 'r6_declare_tsumo',
      stepVoiceUrl: '/assets/audio/tutorial/21.m4a',
    });

    const blocked = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      blockedByOverlay: true,
      stepKey: 'r6_declare_tsumo',
      stepVoiceUrl: '/assets/audio/tutorial/21.m4a',
    });
    assert.deepEqual(blocked, { action: 'stop', expandCoach: false });
  });

  it('resets progression cleanly on a new tutorial sessionKey', () => {
    const state = createTutorialVoiceState();
    reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      sessionKey: 'room_tut_1',
      stepKey: 'r2_end_skill',
      stepVoiceUrl: '/assets/audio/tutorial/34.m4a',
    });

    const newRoomIntro = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      sessionKey: 'room_tut_2',
      introSlideIdx: 0,
      introVoiceUrl: '/assets/audio/tutorial/40.m4a',
    });
    assert.deepEqual(newRoomIntro, {
      action: 'play',
      voiceUrl: '/assets/audio/tutorial/40.m4a',
      expandCoach: false,
    });

    const newRoomR1 = reconcileTutorialVoice(state, {
      ...BASE_INPUT,
      sessionKey: 'room_tut_2',
      stepKey: 'r1_shop_pick_card',
      stepVoiceUrl: '/assets/audio/tutorial/35.m4a',
    });
    assert.deepEqual(newRoomR1, {
      action: 'play',
      voiceUrl: '/assets/audio/tutorial/35.m4a',
      expandCoach: true,
    });
  });
});

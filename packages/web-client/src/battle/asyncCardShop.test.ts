import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto, GameStateProto } from '@mahjong-web/shared';
import { hasAsyncCardOffer, shouldShowAsyncCardShop } from './AsyncCardShop.js';

const BASE_ARGS = {
  isTutorialMatch: false,
  eliminated: false,
  candidates: [
    CommonProto.CardId.CARD_DUODUO_YISHAN,
    CommonProto.CardId.CARD_WOYAO_CHONGKAI,
    CommonProto.CardId.CARD_GUANGHE_ZUOYONG,
  ],
  pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE,
  hasInspectResult: false,
  hasActiveWinVideo: false,
  drawGameTransitionActive: false,
  hasActiveSkillModal: false,
  hasTargetingCast: false,
};

describe('AsyncCardShop visibility and offer state', () => {
  it('detects drawable offer state accurately', () => {
    assert.equal(hasAsyncCardOffer(BASE_ARGS.candidates), true);
    assert.equal(hasAsyncCardOffer([]), false);
  });

  it('keeps persistent shop badge visible in formal matches across normal turn states even when candidates are empty', () => {
    assert.equal(shouldShowAsyncCardShop(BASE_ARGS), true);
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, candidates: [] }), true);
    assert.equal(
      shouldShowAsyncCardShop({
        ...BASE_ARGS,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL,
      }),
      true,
    );
    assert.equal(
      shouldShowAsyncCardShop({
        ...BASE_ARGS,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_DISCARD,
      }),
      true,
    );
  });

  it('keeps shop badge visible in tutorial matches too and still hides after elimination', () => {
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, isTutorialMatch: true }), true);
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, isTutorialMatch: true, candidates: [] }), true);
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, eliminated: true }), false);
  });

  it('auto-hides during blocking/urgent overlays and pending windows', () => {
    assert.equal(
      shouldShowAsyncCardShop({
        ...BASE_ARGS,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_DRAW_CARD,
      }),
      false,
    );
    assert.equal(
      shouldShowAsyncCardShop({
        ...BASE_ARGS,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_DRAW_TILE,
      }),
      false,
    );
    assert.equal(
      shouldShowAsyncCardShop({
        ...BASE_ARGS,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD,
      }),
      false,
    );
    assert.equal(
      shouldShowAsyncCardShop({
        ...BASE_ARGS,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_HERO_SKILL_WINDOW,
      }),
      false,
    );
    assert.equal(
      shouldShowAsyncCardShop({
        ...BASE_ARGS,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_OFFER,
      }),
      false,
    );
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, hasInspectResult: true }), false);
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, hasActiveWinVideo: true }), false);
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, drawGameTransitionActive: true }), false);
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, hasActiveSkillModal: true }), false);
    assert.equal(shouldShowAsyncCardShop({ ...BASE_ARGS, hasTargetingCast: true }), false);
  });
});

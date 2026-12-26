import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto, GameStateProto } from '@mahjong-web/shared';
import { resolveTutorialGuide, TUTORIAL_INTRO_SLIDES } from './tutorialGuide.js';

function makeState(opts: {
  discards: number;
  pendingKind: GameStateProto.PendingAction_Kind;
  ap?: number;
  holdCards?: CommonProto.CardId[];
  asyncDrawCandidates?: CommonProto.CardId[];
  canRon?: boolean;
  chiCount?: number;
  turnIndex?: number;
}): GameStateProto.StateSync {
  const discardTiles = Array.from({ length: opts.discards }, (_, i) =>
    CommonProto.Tile.create({ tileId: i * 4, suit: CommonProto.Suit.SUIT_WAN, rank: (i % 9) + 1 }),
  );
  return GameStateProto.StateSync.create({
    turnIndex: opts.turnIndex ?? opts.discards + 1,
    self: GameStateProto.SelfView.create({
      seat: 0,
      heroId: 3,
      ap: opts.ap ?? 2,
      hpX10: 1000,
      hpMaxX10: 1000,
      discardTiles,
      handTiles: [],
      holdCards: opts.holdCards ?? [],
      asyncDrawCandidates: opts.asyncDrawCandidates ?? [],
    }),
    pending: GameStateProto.PendingAction.create({
      kind: opts.pendingKind,
      meldOptions:
        opts.pendingKind === GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD
          ? GameStateProto.MeldOptions.create({
              canRon: Boolean(opts.canRon),
              chiOptions: Array.from({ length: opts.chiCount ?? 0 }, () =>
                GameStateProto.ChiOption.create({ tileIds: [76, 80] }),
              ),
            })
          : undefined,
    }),
  });
}

describe('Tutorial guide async shop & text-only flow', () => {
  it('guides R1 shop pick -> cast 我要重开 -> end skill without voice fields', () => {
    const pick = resolveTutorialGuide(
      makeState({
        discards: 0,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL,
        asyncDrawCandidates: [CommonProto.CardId.CARD_WOYAO_CHONGKAI],
      }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(pick);
    assert.equal(pick.actionKind, 'shop_pick_card');
    assert.equal(pick.targetCardId, CommonProto.CardId.CARD_WOYAO_CHONGKAI);
    assert.equal('voiceUrl' in pick, false);

    const cast = resolveTutorialGuide(
      makeState({
        discards: 0,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL,
        ap: 2,
        holdCards: [CommonProto.CardId.CARD_WOYAO_CHONGKAI],
      }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(cast);
    assert.equal(cast.actionKind, 'cast_reserve_card');

    const end = resolveTutorialGuide(
      makeState({
        discards: 0,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL,
        ap: 0,
        holdCards: [],
      }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(end);
    assert.equal(end.actionKind, 'end_skill_phase');
  });

  it('guides opponent-turn async shop purchases for R2, R3, and R4 with own-turn fallback', () => {
    const r2Opp = resolveTutorialGuide(
      makeState({ discards: 1, pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(r2Opp);
    assert.equal(r2Opp.actionKind, 'observe_opponent');

    const r3OppShop = resolveTutorialGuide(
      makeState({
        discards: 2,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE,
        asyncDrawCandidates: [CommonProto.CardId.CARD_WOYAO_YANPAI],
      }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(r3OppShop);
    assert.equal(r3OppShop.actionKind, 'shop_pick_card');
    assert.equal(r3OppShop.targetCardId, CommonProto.CardId.CARD_WOYAO_YANPAI);

    const r3OppDone = resolveTutorialGuide(
      makeState({
        discards: 2,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE,
        holdCards: [CommonProto.CardId.CARD_WOYAO_YANPAI],
      }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(r3OppDone);
    assert.equal(r3OppDone.actionKind, 'observe_opponent');

    const r4Fallback = resolveTutorialGuide(
      makeState({
        discards: 3,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL,
        asyncDrawCandidates: [CommonProto.CardId.CARD_ZAOYOU_FANGBEI],
      }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(r4Fallback);
    assert.equal(r4Fallback.actionKind, 'shop_pick_card');
    assert.equal(r4Fallback.targetCardId, CommonProto.CardId.CARD_ZAOYOU_FANGBEI);
  });

  it('keeps intro slides text-only and enforces respond_pass on unexpected melds', () => {
    for (const slide of TUTORIAL_INTRO_SLIDES) {
      assert.equal('voiceUrl' in slide, false);
      assert.ok(slide.text.length > 0);
    }

    const unexpected = resolveTutorialGuide(
      makeState({
        discards: 1,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD,
        canRon: false,
        chiCount: 1,
        turnIndex: 4,
      }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(unexpected);
    assert.equal(unexpected.actionKind, 'respond_pass');

    const ron = resolveTutorialGuide(
      makeState({
        discards: 3,
        pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD,
        canRon: true,
      }),
      CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
    );
    assert.ok(ron);
    assert.equal(ron.actionKind, 'respond_ron');

    assert.equal(
      resolveTutorialGuide(
        makeState({
          discards: 1,
          pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD,
          chiCount: 1,
        }),
        CommonProto.MatchMode.MATCH_MODE_NORMAL,
      ),
      null,
    );
  });

  it('uses immersive player-POV copy without spoilers or meta-design phrasing', () => {
    const forbidden = /教学|弹窗|打断|反应窗口|留到第|大结局|迎接.*自摸|准备下一轮暗杠/;
    const samples = [
      makeState({ discards: 0, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, asyncDrawCandidates: [CommonProto.CardId.CARD_WOYAO_CHONGKAI] }),
      makeState({ discards: 0, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, ap: 2, holdCards: [CommonProto.CardId.CARD_WOYAO_CHONGKAI] }),
      makeState({ discards: 0, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, ap: 0 }),
      makeState({ discards: 0, pendingKind: GameStateProto.PendingAction_Kind.PENDING_DISCARD }),
      makeState({ discards: 1, pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE }),
      makeState({ discards: 1, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL }),
      makeState({ discards: 1, pendingKind: GameStateProto.PendingAction_Kind.PENDING_DISCARD }),
      makeState({ discards: 2, pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE, asyncDrawCandidates: [CommonProto.CardId.CARD_WOYAO_YANPAI] }),
      makeState({ discards: 2, pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE, holdCards: [CommonProto.CardId.CARD_WOYAO_YANPAI] }),
      makeState({ discards: 2, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, asyncDrawCandidates: [CommonProto.CardId.CARD_WOYAO_YANPAI] }),
      makeState({ discards: 2, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, holdCards: [CommonProto.CardId.CARD_WOYAO_YANPAI] }),
      makeState({ discards: 2, pendingKind: GameStateProto.PendingAction_Kind.PENDING_DISCARD }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE, asyncDrawCandidates: [CommonProto.CardId.CARD_ZAOYOU_FANGBEI] }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE, holdCards: [CommonProto.CardId.CARD_ZAOYOU_FANGBEI] }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_OFFER }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_HERO_SKILL_WINDOW, ap: 1 }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_HERO_SKILL_WINDOW, ap: 0 }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD, canRon: true }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_DECIDE }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, asyncDrawCandidates: [CommonProto.CardId.CARD_ZAOYOU_FANGBEI] }),
      makeState({ discards: 3, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, holdCards: [CommonProto.CardId.CARD_ZAOYOU_FANGBEI] }),
      makeState({ discards: 4, pendingKind: GameStateProto.PendingAction_Kind.PENDING_NONE }),
      makeState({ discards: 4, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, ap: 1, holdCards: [CommonProto.CardId.CARD_ZAOYOU_FANGBEI] }),
      makeState({ discards: 4, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL, ap: 0 }),
      makeState({ discards: 4, pendingKind: GameStateProto.PendingAction_Kind.PENDING_DISCARD }),
      makeState({ discards: 5, pendingKind: GameStateProto.PendingAction_Kind.PENDING_TRIBUTE_OFFER }),
      makeState({ discards: 5, pendingKind: GameStateProto.PendingAction_Kind.PENDING_SKILL }),
      makeState({ discards: 5, pendingKind: GameStateProto.PendingAction_Kind.PENDING_DRAW_TILE }),
      makeState({ discards: 1, pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD, chiCount: 1, turnIndex: 4 }),
    ];
    for (const s of samples) {
      const g = resolveTutorialGuide(s, CommonProto.MatchMode.MATCH_MODE_TUTORIAL);
      assert.ok(g);
      assert.equal(forbidden.test(g.roundLabel), false, `Forbidden copy in roundLabel: ${g.roundLabel}`);
      assert.equal(forbidden.test(g.coachText), false, `Forbidden copy in coachText: ${g.coachText}`);
    }
  });
});

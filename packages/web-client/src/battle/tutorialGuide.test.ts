import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto, GameStateProto } from '@mahjong-web/shared';
import { resolveTutorialGuide } from './tutorialGuide.js';

function makeState(opts: {
  discards: number;
  pendingKind: GameStateProto.PendingAction_Kind;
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
      hpX10: 1000,
      hpMaxX10: 1000,
      discardTiles,
      handTiles: [],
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

describe('Tutorial guide strict safety rules', () => {
  it('forces respond_pass on unexpected chi/pon/kan windows in R1/R2', () => {
    const state = makeState({
      discards: 1,
      pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD,
      canRon: false,
      chiCount: 1,
      turnIndex: 4,
    });
    const guide = resolveTutorialGuide(state, CommonProto.MatchMode.MATCH_MODE_TUTORIAL);
    assert.ok(guide);
    assert.equal(guide.actionKind, 'respond_pass');
  });

  it('guides respond_ron in R3 when canRon is true', () => {
    const state = makeState({
      discards: 3,
      pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD,
      canRon: true,
    });
    const guide = resolveTutorialGuide(state, CommonProto.MatchMode.MATCH_MODE_TUTORIAL);
    assert.ok(guide);
    assert.equal(guide.actionKind, 'respond_ron');
  });

  it('returns null outside tutorial mode', () => {
    const state = makeState({
      discards: 1,
      pendingKind: GameStateProto.PendingAction_Kind.PENDING_RESPOND_MELD,
      chiCount: 1,
    });
    assert.equal(resolveTutorialGuide(state, CommonProto.MatchMode.MATCH_MODE_NORMAL), null);
  });
});

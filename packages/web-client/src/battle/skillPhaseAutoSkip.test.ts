import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CommonProto,
  GameStateProto,
  type ServerCardRow,
} from '@mahjong-web/shared';
import {
  evaluateSkillPhaseAutoSkip,
  formatHeroSkillCost,
} from './skillPhaseAutoSkip.js';

function makeCardRow(id: number, name: string, apCost: number): ServerCardRow {
  return {
    id,
    name,
    category: '谋',
    effectDesc: '',
    apCost,
    minWall: 0,
    effect: 'none',
    target: 'self',
    param: 'none',
    status: 0,
    magnitude: 0,
    duration: 0,
    trigger: 0,
    visibility: 1,
    limitScope: 0,
    maxSelection: 0,
    refundApOnFailure: 0,
  };
}

function makeStateSync(overrides?: {
  ap?: number;
  eliminated?: boolean;
  pendingKind?: GameStateProto.PendingAction_Kind;
  playableCards?: Partial<GameStateProto.PlayableCard>[];
  usableHeroSkills?: Partial<GameStateProto.UsableHeroSkill>[];
  asyncDrawCandidates?: CommonProto.CardId[];
}): GameStateProto.StateSync {
  return GameStateProto.StateSync.create({
    self: {
      seat: 0,
      ap: overrides?.ap ?? 0,
      eliminated: overrides?.eliminated ?? false,
      asyncDrawCandidates: overrides?.asyncDrawCandidates ?? [],
    },
    pending: {
      kind:
        overrides?.pendingKind ?? GameStateProto.PendingAction_Kind.PENDING_SKILL,
      playableCards: (overrides?.playableCards ?? []).map((c) =>
        GameStateProto.PlayableCard.create({
          cardId: c.cardId ?? CommonProto.CardId.CARD_WOYAO_CHONGKAI,
          apCost: c.apCost ?? 2,
          usable: c.usable ?? false,
          reason: c.reason ?? CommonProto.ErrorCode.ERR_NOT_ENOUGH_AP,
        }),
      ),
      usableHeroSkills: (overrides?.usableHeroSkills ?? []).map((s) =>
        GameStateProto.UsableHeroSkill.create({
          skillId: s.skillId ?? 1103,
          name: s.name ?? '炼金',
          apCost: s.apCost ?? 1,
          usable: s.usable ?? false,
          reason: s.reason ?? CommonProto.ErrorCode.ERR_NOT_ENOUGH_AP,
        }),
      ),
    },
  });
}

const DEFAULT_CARD_MAP = new Map<number, ServerCardRow>([
  [CommonProto.CardId.CARD_DUODUO_YISHAN, makeCardRow(1, '多多益善', 1)],
  [CommonProto.CardId.CARD_WOYAO_CHONGKAI, makeCardRow(2, '我要重开', 2)],
  [CommonProto.CardId.CARD_WOYAO_YANPAI, makeCardRow(8, '我要验牌', 4)],
  [CommonProto.CardId.CARD_XIUYANG_SHENGXI, makeCardRow(19, '休养生息', 3)],
]);

describe('formatHeroSkillCost', () => {
  it('formats Mio Riichi as 6 HP, positive AP skills as X AP, and free skills as 免费', () => {
    assert.equal(
      formatHeroSkillCost(
        GameStateProto.UsableHeroSkill.create({ skillId: 1303, name: '立直', apCost: 0 }),
      ),
      '6 HP',
    );
    assert.equal(
      formatHeroSkillCost(
        GameStateProto.UsableHeroSkill.create({ skillId: 1103, name: '炼金', apCost: 1 }),
      ),
      '1 AP',
    );
    assert.equal(
      formatHeroSkillCost(
        GameStateProto.UsableHeroSkill.create({ skillId: 1102, name: '夺金', apCost: 2 }),
      ),
      '2 AP',
    );
    assert.equal(
      formatHeroSkillCost(
        GameStateProto.UsableHeroSkill.create({ skillId: 9999, name: '测试技', apCost: 0 }),
      ),
      '免费',
    );
  });
});

describe('evaluateSkillPhaseAutoSkip', () => {
  it('never auto-skips in tutorial mode even with 0 AP', () => {
    const decision = evaluateSkillPhaseAutoSkip({
      stateSync: makeStateSync({ ap: 0 }),
      matchMode: CommonProto.MatchMode.MATCH_MODE_TUTORIAL,
      cardMap: DEFAULT_CARD_MAP,
      isBlockedByUi: false,
    });
    assert.equal(decision.shouldSkip, false);
  });

  it('never auto-skips while blocked by UI (e.g. AsyncCardShop open)', () => {
    const decision = evaluateSkillPhaseAutoSkip({
      stateSync: makeStateSync({ ap: 0 }),
      matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
      cardMap: DEFAULT_CARD_MAP,
      isBlockedByUi: true,
    });
    assert.equal(decision.shouldSkip, false);
  });

  it('never auto-skips when any card or 0-AP Mio Riichi is usable', () => {
    assert.equal(
      evaluateSkillPhaseAutoSkip({
        stateSync: makeStateSync({
          ap: 0,
          usableHeroSkills: [
            { skillId: 1303, name: '立直', apCost: 0, usable: true, reason: CommonProto.ErrorCode.ERR_OK },
          ],
        }),
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        cardMap: DEFAULT_CARD_MAP,
        isBlockedByUi: false,
      }).shouldSkip,
      false,
    );

    assert.equal(
      evaluateSkillPhaseAutoSkip({
        stateSync: makeStateSync({
          ap: 2,
          playableCards: [
            {
              cardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
              apCost: 2,
              usable: true,
              reason: CommonProto.ErrorCode.ERR_OK,
            },
          ],
        }),
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        cardMap: DEFAULT_CARD_MAP,
        isBlockedByUi: false,
      }).shouldSkip,
      false,
    );
  });

  it('auto-skips when AP is 0 and nothing is usable', () => {
    const decision = evaluateSkillPhaseAutoSkip({
      stateSync: makeStateSync({ ap: 0 }),
      matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
      cardMap: DEFAULT_CARD_MAP,
      isBlockedByUi: false,
    });
    assert.equal(decision.shouldSkip, true);
    assert.match(decision.reasonText, /0 AP/);
  });

  it('auto-skips when AP is 1 and all held cards / hero skills are blocked by ERR_NOT_ENOUGH_AP', () => {
    const decision = evaluateSkillPhaseAutoSkip({
      stateSync: makeStateSync({
        ap: 1,
        playableCards: [
          {
            cardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
            apCost: 2,
            usable: false,
            reason: CommonProto.ErrorCode.ERR_NOT_ENOUGH_AP,
          },
        ],
      }),
      matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
      cardMap: DEFAULT_CARD_MAP,
      isBlockedByUi: false,
    });
    assert.equal(decision.shouldSkip, true);
    assert.match(decision.reasonText, /1 AP/);
  });

  it('auto-skips when reserve is empty and all shop candidates cost more than current AP', () => {
    const decision = evaluateSkillPhaseAutoSkip({
      stateSync: makeStateSync({
        ap: 1,
        asyncDrawCandidates: [
          CommonProto.CardId.CARD_WOYAO_CHONGKAI,
          CommonProto.CardId.CARD_XIUYANG_SHENGXI,
          CommonProto.CardId.CARD_WOYAO_YANPAI,
        ],
      }),
      matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
      cardMap: DEFAULT_CARD_MAP,
      isBlockedByUi: false,
    });
    assert.equal(decision.shouldSkip, true);
  });

  it('does not auto-skip when reserve is empty and shop offers an affordable card', () => {
    const decision = evaluateSkillPhaseAutoSkip({
      stateSync: makeStateSync({
        ap: 1,
        asyncDrawCandidates: [
          CommonProto.CardId.CARD_DUODUO_YISHAN,
          CommonProto.CardId.CARD_WOYAO_YANPAI,
        ],
      }),
      matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
      cardMap: DEFAULT_CARD_MAP,
      isBlockedByUi: false,
    });
    assert.equal(decision.shouldSkip, false);
  });

  it('does not misreport AP shortage when card is blocked solely by non-AP condition', () => {
    const decision = evaluateSkillPhaseAutoSkip({
      stateSync: makeStateSync({
        ap: 2,
        playableCards: [
          {
            cardId: CommonProto.CardId.CARD_BUCHI_YALI,
            apCost: 1,
            usable: false,
            reason: CommonProto.ErrorCode.ERR_STATUS_NOT_FOUND,
          },
        ],
      }),
      matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
      cardMap: DEFAULT_CARD_MAP,
      isBlockedByUi: false,
    });
    assert.equal(decision.shouldSkip, false);
  });

  it('does not auto-skip outside PENDING_SKILL or after elimination', () => {
    assert.equal(
      evaluateSkillPhaseAutoSkip({
        stateSync: makeStateSync({
          ap: 0,
          pendingKind: GameStateProto.PendingAction_Kind.PENDING_DISCARD,
        }),
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        cardMap: DEFAULT_CARD_MAP,
        isBlockedByUi: false,
      }).shouldSkip,
      false,
    );
    assert.equal(
      evaluateSkillPhaseAutoSkip({
        stateSync: makeStateSync({ ap: 0, eliminated: true }),
        matchMode: CommonProto.MatchMode.MATCH_MODE_NORMAL,
        cardMap: DEFAULT_CARD_MAP,
        isBlockedByUi: false,
      }).shouldSkip,
      false,
    );
  });
});

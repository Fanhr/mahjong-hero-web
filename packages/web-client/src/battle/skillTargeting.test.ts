import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CommonProto, GameStateProto, type ServerCardRow } from '@mahjong-web/shared';
import {
  isInstantCast,
  isPureOpponentTargetCast,
  needsOpponentTarget,
  type SkillCastRequest,
} from './InputCollectorModal.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');

function makeCardReq(cardRow: ServerCardRow): SkillCastRequest {
  return {
    kind: 'card',
    cardId: cardRow.id as CommonProto.CardId,
    cardRow,
    playable: GameStateProto.PlayableCard.create({
      cardId: cardRow.id as CommonProto.CardId,
      usable: true,
      selectableTargetSeats: [1, 2, 3],
    }),
  };
}

describe('Direct On-Table Opponent Skill Targeting Classification', () => {
  it('classifies all 20 ServerCards accurately for instant, direct avatar target, and hybrid casts', () => {
    const serverCards = JSON.parse(
      fs.readFileSync(path.join(PUBLIC_DIR, 'config/ServerCards.json'), 'utf-8'),
    ) as ServerCardRow[];
    assert.equal(serverCards.length, 20);

    const instantIds = serverCards.filter((c) => isInstantCast(makeCardReq(c))).map((c) => c.id);
    const opponentTargetIds = serverCards.filter((c) => needsOpponentTarget(makeCardReq(c))).map((c) => c.id);
    const pureOpponentTargetIds = serverCards
      .filter((c) => isPureOpponentTargetCast(makeCardReq(c)))
      .map((c) => c.id);

    assert.deepEqual(instantIds, [1, 7, 12, 19, 20]);
    assert.deepEqual(opponentTargetIds, [5, 6, 8, 11, 16]);
    assert.deepEqual(pureOpponentTargetIds, [6, 8, 11, 16]);
  });
});

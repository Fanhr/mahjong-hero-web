import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { ServerCardRow } from '@mahjong-web/shared';
import { mergeCardFullDescriptions } from '../config/configLoader.js';
import { resolveSkillCardDisplay } from './skillCardTemplate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');

const EXPECTED_DURATION: Record<number, { kind: 'instant' | 'turns'; turns: number }> = {
  1: { kind: 'instant', turns: 0 },
  2: { kind: 'instant', turns: 0 },
  3: { kind: 'instant', turns: 0 },
  4: { kind: 'instant', turns: 0 },
  5: { kind: 'instant', turns: 0 },
  6: { kind: 'turns', turns: 1 },
  7: { kind: 'turns', turns: 3 },
  8: { kind: 'instant', turns: 0 },
  9: { kind: 'instant', turns: 0 },
  10: { kind: 'turns', turns: 2 },
  11: { kind: 'turns', turns: 3 },
  12: { kind: 'turns', turns: 3 },
  13: { kind: 'turns', turns: 1 },
  14: { kind: 'turns', turns: 1 },
  15: { kind: 'instant', turns: 0 },
  16: { kind: 'turns', turns: 3 },
  17: { kind: 'turns', turns: 1 },
  18: { kind: 'turns', turns: 1 },
  19: { kind: 'turns', turns: 3 },
  20: { kind: 'turns', turns: 5 },
};

describe('Unified Skill Card Paradigm, Art & Duration UI Metadata', () => {
  it('resolves all 20 cards to existing unique illustrations, clean duration-free copy, and exact Clock badge semantics', () => {
    const serverCards = JSON.parse(
      fs.readFileSync(path.join(PUBLIC_DIR, 'config/ServerCards.json'), 'utf-8'),
    ) as ServerCardRow[];
    const skillRows = JSON.parse(
      fs.readFileSync(path.join(PUBLIC_DIR, 'config/Skill.json'), 'utf-8'),
    ) as Array<{ m_Id: number; m_EffectDesc?: string }>;

    const merged = mergeCardFullDescriptions(serverCards, skillRows);
    assert.equal(merged.length, 20);

    const seenArt = new Set<string>();
    const forbiddenLegacyPhrases = ['回合内', '持续：', '即时生效', '下回合开始前'];

    for (const card of merged) {
      const display = resolveSkillCardDisplay(card);
      assert.ok(
        display.illustrationUrl.endsWith('.webp'),
        `Expected WebP illustration for card #${card.id}, got ${display.illustrationUrl}`,
      );
      const diskPath = path.join(PUBLIC_DIR, display.illustrationUrl.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Missing unique illustration for card #${card.id}: ${diskPath}`);
      seenArt.add(display.illustrationUrl);

      const expected = EXPECTED_DURATION[card.id]!;
      assert.equal(display.durationKind, expected.kind, `Card #${card.id} durationKind mismatch`);
      assert.equal(display.durationTurns, expected.turns, `Card #${card.id} durationTurns mismatch`);

      assert.ok(display.effectText.length >= 8, `Effect description too short for card #${card.id}`);
      for (const phrase of forbiddenLegacyPhrases) {
        assert.ok(
          !display.effectText.includes(phrase),
          `Card #${card.id} effectText still contains legacy duration phrase "${phrase}": ${display.effectText}`,
        );
      }

      if (card.minWall > 0) {
        assert.equal(display.conditionTag, `牌山 ≥ ${card.minWall}`);
      }
      if (card.id === 3) {
        assert.ok(
          display.effectText.includes('返还1点AP'),
          `Expected explicit failure-refund text in card #3 effectText: ${display.effectText}`,
        );
      }
      if (card.id === 4) {
        assert.ok(
          display.effectText.includes('置换失败返还2点AP'),
          `Expected explicit failure-refund text in card #4 effectText: ${display.effectText}`,
        );
      }
    }

    assert.equal(seenArt.size, 20, 'Expected all 20 cards to have unique illustration paths');
  });
});

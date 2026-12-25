import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto } from '@mahjong-web/shared';
import {
  CARD_EXTRA_NOTES,
  CARD_SYSTEM_RULES,
  COMPLETE_YAKU_LIST,
  DAMAGE_TIER_TABLE,
  STATUS_CODEX_LIST,
} from './rulesCodex.js';

const FORBIDDEN_PATTERN =
  /川麻|贵麻|贵州|闽麻|福建|日麻|日本|捉鸡|StateSync|FrameStack|Projector|cards\.csv|SQLite|protobuf|\.proto|C\+\+/i;

describe('rulesCodex completeness and player-facing copy', () => {
  it('covers every non-zero CommonProto.YakuId enum value', () => {
    const covered = new Set<number>();
    for (const entry of COMPLETE_YAKU_LIST) {
      for (const id of entry.yakuIds) {
        covered.add(id);
      }
    }

    const expected = Object.entries(CommonProto.YakuId)
      .filter(([key, val]) => key.startsWith('YAKU_') && typeof val === 'number' && val > 0)
      .map(([key, val]) => ({ key, val: val as number }));

    assert.ok(expected.length >= 40);
    for (const { key, val } of expected) {
      assert.ok(covered.has(val), `Missing YakuId ${key} (${val}) in COMPLETE_YAKU_LIST`);
    }
  });

  it('has valid 14-tile examples with at most 4 copies per tile kind', () => {
    for (const entry of COMPLETE_YAKU_LIST) {
      if (!entry.exampleTiles) continue;
      assert.equal(
        entry.exampleTiles.length,
        14,
        `Example tiles for ${entry.name} must have 14 tiles, got ${entry.exampleTiles.length}`,
      );
      const counts = new Map<string, number>();
      for (const [suit, rank] of entry.exampleTiles) {
        const key = `${suit}:${rank}`;
        const next = (counts.get(key) ?? 0) + 1;
        assert.ok(next <= 4, `Tile ${key} exceeds 4 copies in ${entry.name}`);
        counts.set(key, next);
      }
    }
  });

  it('provides extra notes for all 20 skill cards', () => {
    for (let id = 1; id <= 20; id++) {
      assert.ok(CARD_EXTRA_NOTES[id], `Missing CARD_EXTRA_NOTES for card #${id}`);
    }
  });

  it('contains zero regional mahjong terms or dev jargon', () => {
    const texts: string[] = [];
    for (const y of COMPLETE_YAKU_LIST) {
      texts.push(y.name, y.hanLabel, y.openPenaltyNote ?? '', y.desc);
    }
    for (const row of DAMAGE_TIER_TABLE) {
      texts.push(row.label, row.baseDmg, row.note);
    }
    for (const st of STATUS_CODEX_LIST) {
      texts.push(st.name, st.desc);
    }
    for (const r of CARD_SYSTEM_RULES) {
      texts.push(r.title, r.badge, r.desc);
    }
    for (const note of Object.values(CARD_EXTRA_NOTES)) {
      texts.push(note.visibility, note.tip);
    }

    for (const text of texts) {
      assert.doesNotMatch(text, FORBIDDEN_PATTERN, `Forbidden term found in: ${text}`);
    }
  });
});

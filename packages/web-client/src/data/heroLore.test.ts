import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getHeroArt } from '../assets/assetMap.js';
import {
  getHeroLore,
  HERO_LORE,
  isValidPlayableHeroId,
  loadSavedLobbyHeroId,
  LOBBY_HERO_STORAGE_KEY,
  PLAYABLE_HERO_IDS,
  saveLobbyHeroId,
} from './heroLore.js';

const FORBIDDEN_REGIONAL_PATTERN = /川麻|贵麻|贵州|闽麻|福建|日麻|日本|捉鸡/;

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('heroLore worldview & compliance', () => {
  it('provides complete worldview metadata for all 4 playable heroes', () => {
    for (const id of PLAYABLE_HERO_IDS) {
      const lore = getHeroLore(id);
      assert.equal(lore.heroId, id);
      assert.ok(lore.name.length > 0);
      assert.ok(lore.academyName.length > 0);
      assert.ok(lore.academyTag.length > 0);
      assert.ok(lore.title.length > 0);
      assert.ok(lore.homeland.length > 0);
      assert.ok(lore.archetype.length > 0);
      assert.ok(lore.watermarkChar.length === 1);
      assert.ok(lore.combatSummary.length >= 10);
      assert.ok(lore.quote.length >= 6);
      assert.ok(lore.story.length >= 60);
    }
  });

  it('keeps all hero lore fields and assetMap academyTag free of regional mahjong names', () => {
    for (const id of [1, 2, 3, 4, 5]) {
      const lore = HERO_LORE[id];
      assert.ok(lore);
      const fields = [
        lore.name,
        lore.academyName,
        lore.academyTag,
        lore.title,
        lore.homeland,
        lore.archetype,
        lore.combatSummary,
        lore.quote,
        lore.story,
        getHeroArt(id).academyTag,
      ];
      for (const text of fields) {
        assert.equal(
          FORBIDDEN_REGIONAL_PATTERN.test(text),
          false,
          `hero ${id} contains forbidden regional term in: ${text}`,
        );
      }
    }
  });

  it('falls back to hero 5 (instructor) for unknown hero IDs', () => {
    assert.equal(getHeroLore(999).heroId, 5);
  });
});

describe('lobby hero persistence helpers', () => {
  it('validates playable hero IDs strictly as integers 1..4', () => {
    assert.equal(isValidPlayableHeroId(1), true);
    assert.equal(isValidPlayableHeroId(4), true);
    assert.equal(isValidPlayableHeroId(0), false);
    assert.equal(isValidPlayableHeroId(5), false);
    assert.equal(isValidPlayableHeroId(2.5), false);
  });

  it('saves and loads valid lobby hero IDs and ignores invalid values', () => {
    const store = createMemoryStorage();
    assert.equal(loadSavedLobbyHeroId(store), null);

    saveLobbyHeroId(2, store);
    assert.equal(loadSavedLobbyHeroId(store), 2);

    saveLobbyHeroId(5, store);
    assert.equal(loadSavedLobbyHeroId(store), 2);

    const badStore = createMemoryStorage({ [LOBBY_HERO_STORAGE_KEY]: 'invalid' });
    assert.equal(loadSavedLobbyHeroId(badStore), null);
  });
});

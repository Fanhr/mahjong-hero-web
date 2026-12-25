import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DRAW_GAME_VIDEOS, getHeroSkillIcon, HERO_WIN_VIDEOS } from './assetMap.js';
import { getPrimaryBgmUrls, getSecondaryBgmUrls } from '../audio/sfxManager.js';
import {
  areAssetsPreloaded,
  getBattleCommonPreloadUrls,
  getHeroBattlePreloadUrls,
  getHeroEmotePreloadUrls,
  getLobbyPreloadUrls,
  getLobbySecondaryPreloadUrls,
  getOnboardingStoryPreloadUrls,
  getOnboardingStoryVoiceUrls,
  getTutorialPreloadUrls,
  preloadAssets,
  resetPreloadCacheForTest,
} from './assetPreloader.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');

function assertAllExistOnDisk(groupName: string, urls: readonly string[]): void {
  assert.ok(urls.length > 0, `${groupName} should not be empty`);
  const missing: string[] = [];
  for (const rawUrl of urls) {
    const cleanRel = decodeURI(rawUrl).replace(/^\/+/, '');
    const diskPath = path.join(PUBLIC_DIR, cleanRel);
    if (!fs.existsSync(diskPath)) {
      missing.push(`${rawUrl} -> ${diskPath}`);
    }
  }
  assert.equal(missing.length, 0, `${groupName} has missing files:\n${missing.join('\n')}`);
}

describe('Asset preloader manifests and runtime caching', () => {
  it('maps every lobby, battle, hero, and tutorial preload URL to an existing file on disk', () => {
    assertAllExistOnDisk('lobby', getLobbyPreloadUrls());
    assertAllExistOnDisk('lobbySecondary', getLobbySecondaryPreloadUrls());
    assertAllExistOnDisk('battleCommon', getBattleCommonPreloadUrls());
    assertAllExistOnDisk('heroes(1..5)', getHeroBattlePreloadUrls([1, 2, 3, 4, 5]));
    assertAllExistOnDisk('emotes(1..4)', getHeroEmotePreloadUrls([1, 2, 3, 4]));
    assertAllExistOnDisk('primaryBgm', getPrimaryBgmUrls());
    assertAllExistOnDisk('secondaryBgm', getSecondaryBgmUrls());
    assertAllExistOnDisk('tutorial', getTutorialPreloadUrls());
    assertAllExistOnDisk('onboardingStory', getOnboardingStoryPreloadUrls());
    assertAllExistOnDisk('onboardingStoryVoices', getOnboardingStoryVoiceUrls());
    assertAllExistOnDisk('heroWinVideos', Object.values(HERO_WIN_VIDEOS));
    assertAllExistOnDisk('drawGameVideos', DRAW_GAME_VIDEOS);
  });

  it('includes all 12 playable hero active skill icons in initial lobby preload', () => {
    const lobbySet = new Set(getLobbyPreloadUrls());
    const skillIds = [1001, 1002, 1003, 1101, 1102, 1103, 1201, 1202, 1203, 1301, 1302, 1303];
    for (const id of skillIds) {
      const iconUrl = getHeroSkillIcon(id, true);
      assert.ok(iconUrl, `Skill ${id} should resolve to an active icon URL`);
      assert.equal(lobbySet.has(iconUrl), true, `Lobby preload should include active icon for skill ${id}: ${iconUrl}`);
    }
  });

  it('deduplicates URLs, respects concurrency, reports monotonic progress, and caches results', async () => {
    resetPreloadCacheForTest();
    let inFlight = 0;
    let maxInFlight = 0;
    const calls: string[] = [];
    const ratios: number[] = [];

    const urls = ['/a.webp', '/b.webp', '/a.webp', '/c.m4a', '/d.webp', '/e.webp'];
    const result = await preloadAssets(urls, {
      concurrency: 2,
      loader: async (url) => {
        calls.push(url);
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 10));
        inFlight--;
      },
      onProgress: (p) => {
        ratios.push(p.ratio);
      },
    });

    assert.equal(result.total, 5);
    assert.equal(result.loaded, 5);
    assert.equal(result.ratio, 1);
    assert.equal(result.done, true);
    assert.equal(result.timedOut, false);
    assert.equal(calls.length, 5);
    assert.ok(maxInFlight <= 2, `Expected max concurrency <= 2, got ${maxInFlight}`);
    assert.equal(areAssetsPreloaded(urls), true);
    for (let i = 1; i < ratios.length; i++) {
      assert.ok(ratios[i]! >= ratios[i - 1]!, 'Progress ratio must be monotonic');
    }

    // Second run must serve from cache with zero loader calls
    const secondCalls: string[] = [];
    const second = await preloadAssets(urls, {
      loader: async (url) => {
        secondCalls.push(url);
      },
    });
    assert.equal(secondCalls.length, 0);
    assert.equal(second.loaded, 5);
    assert.equal(second.ratio, 1);
    assert.equal(second.done, true);
    resetPreloadCacheForTest();
  });

  it('resolves cleanly with timedOut=true when preload exceeds timeoutMs', async () => {
    resetPreloadCacheForTest();
    const res = await preloadAssets(['/slow-1.webp', '/slow-2.webp'], {
      timeoutMs: 30,
      loader: async () => {
        await new Promise((r) => setTimeout(r, 120));
      },
    });
    assert.equal(res.done, true);
    assert.equal(res.timedOut, true);
    resetPreloadCacheForTest();
  });
});

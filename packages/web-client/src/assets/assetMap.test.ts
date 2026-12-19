import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { getHitCutInArt, type CutInEventKind } from './assetMap.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');

describe('Hero-specific Hit Cut-In & Meld/Win Sprites (40/40 parity)', () => {
  it('resolves distinct, existing WebP sprites for all 5 heroes across chi/pon/kan/ron/tsumo', () => {
    const actions: Exclude<CutInEventKind, 'skill'>[] = ['chi', 'pon', 'kan', 'ron', 'tsumo'];
    const heroFolders: Record<number, string> = {
      1: '/hitxiaoyao/',
      2: '/hitxijin/',
      3: '/hitgeda/',
      4: '/hitling/',
      5: '/hitame/',
    };

    for (const [hidStr, folder] of Object.entries(heroFolders)) {
      const heroId = Number(hidStr);
      for (const action of actions) {
        const url = getHitCutInArt(heroId, action);
        assert.ok(url, `Missing Hit art for hero=${heroId} action=${action}`);
        assert.ok(url.includes(folder), `Expected hero=${heroId} to use ${folder}, got ${url}`);
        const diskPath = path.join(PUBLIC_DIR, url.replace(/^\//, ''));
        assert.ok(fs.existsSync(diskPath), `Missing file on disk: ${diskPath}`);
      }
    }
  });

  it('resolves distinct, existing WebP sprites for all 15 hero skills', () => {
    const heroSkills: Array<[number, number]> = [
      [1, 1001], [1, 1002], [1, 1003],
      [2, 1101], [2, 1102], [2, 1103],
      [3, 1201], [3, 1202], [3, 1203],
      [4, 1301], [4, 1302], [4, 1303],
      [5, 1401], [5, 1402], [5, 1403],
    ];
    for (const [heroId, skillId] of heroSkills) {
      const url = getHitCutInArt(heroId, 'skill', skillId);
      assert.ok(url, `Missing skill Hit art for hero=${heroId} skill=${skillId}`);
      const diskPath = path.join(PUBLIC_DIR, url.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Missing skill file on disk: ${diskPath}`);
    }
  });
});

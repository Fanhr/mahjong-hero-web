import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  HERO_SHOWCASE_DATA,
  ONBOARDING_PAGES,
  getInitialOnboardingPageId,
  getNextOnboardingPageId,
  getOnboardingChapterLabel,
  getOnboardingPage,
  getOnboardingProgressPct,
  getOnboardingVoiceUrl,
  type OnboardingFlow,
  type OnboardingVisualSceneId,
} from './onboardingStory.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');
const VOICE_DIR = path.resolve(__dirname, '../../public/assets/audio/tutorial');
const ALL_VISUAL_SCENES = new Set<OnboardingVisualSceneId>([
  'tiles_overview',
  'tiles_suits_honors',
  'turn_order',
  'draw_tile',
  'discard_tile',
  'draw_discard_cycle',
  'hand_melds_anatomy',
  'win_formula',
  'yaku_showcase',
  'meld_pon',
  'meld_chi',
  'meld_kan',
  'open_melds',
  'tenpai_explain',
  'ron_vs_tsumo',
  'queka_intro',
  'queka_schools',
  'ap_system',
  'card_shop',
  'card_reserve',
  'hero_obtained',
]);
const VALID_FLOWS = new Set<OnboardingFlow>([
  'intro',
  'traditional',
  'skill_cards',
  'hero',
  'graduation',
]);
const FORBIDDEN_REGIONAL_PATTERN = /川麻|贵麻|贵州|闽麻|福建|日麻|日本|捉鸡/;

describe('onboardingStory data & assets', () => {
  it('contains all 45 pages with unique sequential IDs 1..45 and valid flow labels', () => {
    assert.equal(ONBOARDING_PAGES.length, 45);
    const seen = new Set<number>();

    for (let id = 1; id <= 45; id++) {
      const page = getOnboardingPage(id);
      assert.ok(page, `missing onboarding page ${id}`);
      assert.equal(page.id, id);
      assert.equal(seen.has(id), false);
      seen.add(id);
      assert.ok(VALID_FLOWS.has(page.flow), `invalid flow for page ${id}: ${page.flow}`);
      assert.ok(getOnboardingChapterLabel(page.flow).length > 0);
      assert.ok(page.dialogText.length > 0, `empty dialogText on page ${id}`);
    }

    assert.equal(getOnboardingProgressPct(1) > 0, true);
    assert.equal(getOnboardingProgressPct(45), 100);
  });

  it('uses only live Web backgrounds/portraits and Web-native visualScene IDs (zero legacy Unity tutorial assets)', () => {
    const usedScenes = new Set<OnboardingVisualSceneId>();
    for (const page of ONBOARDING_PAGES) {
      assert.equal(
        page.backgroundPath.includes('/assets/tutorial/'),
        false,
        `page ${page.id} references obsolete Unity background: ${page.backgroundPath}`,
      );
      const bgFile = path.join(PUBLIC_DIR, page.backgroundPath.replace(/^\//, ''));
      assert.ok(fs.existsSync(bgFile), `missing background file for page ${page.id}: ${bgFile}`);
      assert.ok(fs.statSync(bgFile).size > 0, `empty background file for page ${page.id}: ${bgFile}`);

      if (page.portraitPath) {
        assert.equal(
          page.portraitPath.includes('/assets/tutorial/'),
          false,
          `page ${page.id} references obsolete Unity portrait: ${page.portraitPath}`,
        );
        const portraitFile = path.join(PUBLIC_DIR, page.portraitPath.replace(/^\//, ''));
        assert.ok(fs.existsSync(portraitFile), `missing portrait file for page ${page.id}: ${portraitFile}`);
        assert.ok(fs.statSync(portraitFile).size > 0, `empty portrait file for page ${page.id}: ${portraitFile}`);
      }

      if (page.visualScene) {
        assert.ok(ALL_VISUAL_SCENES.has(page.visualScene), `unknown visualScene: ${page.visualScene}`);
        usedScenes.add(page.visualScene);
      }
    }
    assert.equal(usedScenes.size, ALL_VISUAL_SCENES.size);
    assert.equal(
      fs.existsSync(path.join(PUBLIC_DIR, 'assets/tutorial')),
      false,
      'obsolete public/assets/tutorial directory should be removed',
    );
  });

  it('resolves every page voiceFile to an existing non-empty .m4a file', () => {
    let voicedCount = 0;
    for (const page of ONBOARDING_PAGES) {
      if (!page.voiceFile) {
        assert.equal(getOnboardingVoiceUrl(page), null);
        continue;
      }
      voicedCount++;
      assert.ok(page.voiceFile.endsWith('.m4a'), `expected .m4a on page ${page.id}: ${page.voiceFile}`);
      const fullPath = path.join(VOICE_DIR, page.voiceFile);
      assert.ok(fs.existsSync(fullPath), `missing voice file for page ${page.id}: ${fullPath}`);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 0, `empty voice file for page ${page.id}: ${fullPath}`);

      const url = getOnboardingVoiceUrl(page);
      assert.ok(url && url.includes('/assets/audio/tutorial/'));
      assert.equal(url.includes(' '), false);
    }
    // Page 7 (nickname_input) has no voice file; the other 44 pages all have voice files
    assert.equal(voicedCount, 44);
  });

  it('fixes page 25 typo, strips U+2028 line separators, and avoids regional mahjong names', () => {
    const page25 = getOnboardingPage(25);
    assert.ok(page25);
    assert.equal(page25.dialogText.includes('可以怕'), false);
    assert.equal(page25.dialogText.includes('可以【杠】'), true);

    for (const page of ONBOARDING_PAGES) {
      assert.equal(
        page.dialogText.includes('\u2028'),
        false,
        `page ${page.id} still contains U+2028`,
      );
      assert.equal(
        FORBIDDEN_REGIONAL_PATTERN.test(page.dialogText),
        false,
        `page ${page.id} contains forbidden regional term`,
      );
    }

    for (const entry of Object.values(HERO_SHOWCASE_DATA)) {
      for (const skill of entry.skills) {
        for (const line of skill.effects) {
          assert.equal(FORBIDDEN_REGIONAL_PATTERN.test(line), false);
        }
      }
    }
  });

  it('provides accurate hero showcase entries for 咯哒 (3) and 爱麻鹅 (5)', () => {
    assert.equal(HERO_SHOWCASE_DATA[3].name, '咯哒');
    assert.equal(HERO_SHOWCASE_DATA[3].difficulty, 2);
    assert.deepEqual(
      HERO_SHOWCASE_DATA[3].skills.map((s) => s.name),
      ['冲锋鸡', '生蛋', '翻鸡'],
    );

    assert.equal(HERO_SHOWCASE_DATA[5].name, '爱麻鹅');
    assert.equal(HERO_SHOWCASE_DATA[5].difficulty, 1);
    assert.deepEqual(
      HERO_SHOWCASE_DATA[5].skills.map((s) => s.name),
      ['瑞雪', '稳重', '回购'],
    );
  });
});

describe('onboardingStory branching state machine', () => {
  it('includes nickname page 7 in mandatory mode and skips it in review mode', () => {
    assert.equal(getInitialOnboardingPageId('intro'), 1);
    assert.equal(getNextOnboardingPageId(6, { mode: 'mandatory' }), 7);
    assert.equal(getNextOnboardingPageId(7, { mode: 'mandatory' }), 8);
    assert.equal(getNextOnboardingPageId(8, { mode: 'mandatory' }), 9);

    assert.equal(getNextOnboardingPageId(6, { mode: 'review' }), 8);
    assert.equal(getNextOnboardingPageId(8, { mode: 'review' }), 9);
  });

  it('branches cleanly at experience choice (page 9) and traditional summary (page 29)', () => {
    assert.equal(getNextOnboardingPageId(9), null);
    assert.equal(getNextOnboardingPageId(9, { choice: 'beginner' }), 10);
    assert.equal(getNextOnboardingPageId(9, { choice: 'experienced' }), 30);

    assert.equal(getNextOnboardingPageId(29), null);
    assert.equal(getNextOnboardingPageId(29, { choice: 'review_traditional' }), 10);
    assert.equal(getNextOnboardingPageId(29, { choice: 'continue' }), 31);
  });

  it('stops at battle_start (page 43) and completes graduation (44 -> 45 -> null)', () => {
    assert.equal(getNextOnboardingPageId(43), null);
    assert.equal(getInitialOnboardingPageId('graduation'), 44);
    assert.equal(getNextOnboardingPageId(44), 45);
    assert.equal(getNextOnboardingPageId(45), null);
    assert.equal(getNextOnboardingPageId(999), null);
  });
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { getOnboardingVoiceUrl, ONBOARDING_PAGES } from '../../data/onboardingStory.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../../public');

test('all onboarding story voice assets exist as non-empty .m4a files', () => {
  const voiceUrls = new Set<string>();
  for (const page of ONBOARDING_PAGES) {
    const url = getOnboardingVoiceUrl(page);
    if (url) voiceUrls.add(url);
  }

  assert.ok(voiceUrls.size > 0, 'expected onboarding story voice assets');

  for (const url of voiceUrls) {
    const decoded = decodeURI(url);
    assert.ok(decoded.startsWith('/assets/audio/tutorial/'), `unexpected voice path prefix: ${decoded}`);
    assert.ok(decoded.endsWith('.m4a'), `expected .m4a voice file: ${decoded}`);
    const filePath = path.join(PUBLIC_DIR, decoded.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `missing onboarding voice file: ${filePath}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 0, `empty onboarding voice file: ${filePath}`);
  }
});

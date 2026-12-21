import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  TUTORIAL_INTRO_SLIDES,
  TUTORIAL_SETTLE_VOICE,
  TUTORIAL_VOICE_FILES,
} from '../tutorialGuide.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../../public');

test('all referenced tutorial voice assets exist as non-empty .m4a files', () => {
  const allUrls = new Set<string>([
    ...TUTORIAL_VOICE_FILES,
    ...TUTORIAL_INTRO_SLIDES.map((s) => s.voiceUrl),
    TUTORIAL_SETTLE_VOICE,
  ]);

  assert.ok(allUrls.size > 0, 'expected at least one tutorial voice file');

  for (const url of allUrls) {
    assert.ok(url.startsWith('/assets/audio/tutorial/'), `unexpected voice path prefix: ${url}`);
    assert.ok(url.endsWith('.m4a'), `expected .m4a voice file: ${url}`);
    const filePath = path.join(PUBLIC_DIR, url.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `missing tutorial voice file: ${filePath}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 0, `empty tutorial voice file: ${filePath}`);
  }
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.resolve(__dirname, '..');

function walkSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out.sort();
}

describe('Tailwind v3 utility class sanity', () => {
  it('contains no non-multiple-of-5 opacity modifiers or missing default size utilities', () => {
    const badOpacityRe =
      /(?:bg|text|border|from|via|to|ring|shadow|divide|outline|fill|stroke)-[a-z0-9-]+\/(?:[1-46-9]|[1-9][1-46-9])\b/g;
    const badSizeRe = /\b(?:h|w|size)-(?:13|15|17|18|19|21|22|23)\b/g;
    const violations: string[] = [];

    for (const file of walkSourceFiles(SRC_DIR)) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        const opMatches = line.match(badOpacityRe);
        if (opMatches) {
          violations.push(`${path.relative(SRC_DIR, file)}:${idx + 1} invalid opacity: ${opMatches.join(', ')}`);
        }
        const szMatches = line.match(badSizeRe);
        if (szMatches) {
          violations.push(`${path.relative(SRC_DIR, file)}:${idx + 1} invalid size: ${szMatches.join(', ')}`);
        }
      });
    }

    assert.equal(violations.length, 0, `Found invalid Tailwind v3 classes:\n${violations.join('\n')}`);
  });
});

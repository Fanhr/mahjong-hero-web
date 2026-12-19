#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function findTests(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findTests(full, out);
    } else if (entry.name.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

const files = findTests(path.join(ROOT, 'packages')).sort();
if (files.length === 0) {
  console.error('No test files found.');
  process.exit(1);
}

const tsxBin = path.join(ROOT, 'node_modules/.bin/tsx');
const res = spawnSync(tsxBin, ['--test', ...files], { stdio: 'inherit', cwd: ROOT });
process.exit(res.status ?? 1);

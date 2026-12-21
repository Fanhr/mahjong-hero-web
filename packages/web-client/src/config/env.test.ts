import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAssetUrl } from './env.js';

test('resolveAssetUrl preserves root-relative paths on default / base', () => {
  assert.equal(resolveAssetUrl('/assets/tiles/一万.webp', '/'), '/assets/tiles/一万.webp');
  assert.equal(resolveAssetUrl('assets/ui/lobby/bg.webp', '/'), '/assets/ui/lobby/bg.webp');
  assert.equal(resolveAssetUrl('/config/ServerCards.json', '/'), '/config/ServerCards.json');
});

test('resolveAssetUrl prefixes GitHub Pages subpath base cleanly without double slashes', () => {
  assert.equal(resolveAssetUrl('/assets/a.webp', '/MahjongHero-Web/'), '/MahjongHero-Web/assets/a.webp');
  assert.equal(resolveAssetUrl('/assets/a.webp', '/MahjongHero-Web'), '/MahjongHero-Web/assets/a.webp');
  assert.equal(resolveAssetUrl('assets/a.webp', '/MahjongHero-Web/'), '/MahjongHero-Web/assets/a.webp');
});

test('resolveAssetUrl leaves absolute http(s) URLs untouched', () => {
  assert.equal(resolveAssetUrl('https://cdn.example.com/a.webp', '/MahjongHero-Web/'), 'https://cdn.example.com/a.webp');
  assert.equal(resolveAssetUrl('http://127.0.0.1:4173/a.webp', '/'), 'http://127.0.0.1:4173/a.webp');
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ShufflePlaylist } from './sfxManager.js';

describe('ShufflePlaylist', () => {
  it('picks a preferred cached track first when available', () => {
    const tracks = [
      '/assets/audio/bgm/Battle-1.m4a',
      '/assets/audio/bgm/Battle-2.m4a',
      '/assets/audio/bgm/Battle-3.m4a',
      '/assets/audio/bgm/Battle-4.m4a',
    ];
    for (let trial = 0; trial < 30; trial++) {
      const playlist = new ShufflePlaylist(tracks);
      const first = playlist.next((url) => url.endsWith('Battle-1.m4a'));
      assert.equal(first, '/assets/audio/bgm/Battle-1.m4a');
    }
  });

  it('never repeats the same track consecutively across multiple bag refills', () => {
    const tracks = [
      '/assets/audio/bgm/Battle-1.m4a',
      '/assets/audio/bgm/Battle-2.m4a',
      '/assets/audio/bgm/Battle-3.m4a',
      '/assets/audio/bgm/Battle-4.m4a',
    ];
    const playlist = new ShufflePlaylist(tracks);
    let prev: string | null = null;
    for (let i = 0; i < 60; i++) {
      const cur = playlist.next((url) => url.endsWith('Battle-1.m4a') || url.endsWith('Battle-2.m4a'));
      assert.ok(cur);
      assert.notEqual(cur, prev, `Repeated track ${cur} at step ${i}`);
      prev = cur;
    }
  });

  it('visits every track once per full cycle', () => {
    const tracks = [
      '/assets/audio/bgm/Lobby-1.m4a',
      '/assets/audio/bgm/Lobby-2.m4a',
      '/assets/audio/bgm/Lobby-3.m4a',
    ];
    const playlist = new ShufflePlaylist(tracks);
    const seen = new Set<string>();
    for (let i = 0; i < tracks.length; i++) {
      const t = playlist.next();
      assert.ok(t);
      seen.add(t);
    }
    assert.equal(seen.size, tracks.length);
  });
});

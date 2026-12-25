import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ANNOUNCEMENT_RELEASES,
  ANNOUNCEMENT_SEEN_KEY,
  getSeenAnnouncementVersion,
  hasUnreadAnnouncement,
  LATEST_ANNOUNCEMENT,
  LATEST_ANNOUNCEMENT_VERSION,
  markAnnouncementSeen,
} from './announcements.js';

const FORBIDDEN_TECH_TERMS =
  /WebGL|Three\.js|SQLite|Tailwind|C\+\+|Matchmaker|proto|ws-gateway|clipPath|Raymarch/i;

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('announcements release notes', () => {
  it('provides non-empty well-formed release entries ordered with latest first', () => {
    assert.ok(ANNOUNCEMENT_RELEASES.length >= 3);
    assert.equal(LATEST_ANNOUNCEMENT.version, ANNOUNCEMENT_RELEASES[0]!.version);
    assert.equal(LATEST_ANNOUNCEMENT_VERSION, LATEST_ANNOUNCEMENT.version);
    for (const rel of ANNOUNCEMENT_RELEASES) {
      assert.match(rel.version, /^v\d+\.\d+\.\d+$/);
      assert.match(rel.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(rel.title.length >= 4);
      assert.ok(rel.summary.length >= 6);
      assert.ok(rel.highlights.length >= 2);
    }
  });

  it('uses strictly player-facing copy with zero internal tech jargon', () => {
    for (const rel of ANNOUNCEMENT_RELEASES) {
      const texts = [rel.title, rel.summary, ...rel.highlights];
      for (const text of texts) {
        assert.equal(
          FORBIDDEN_TECH_TERMS.test(text),
          false,
          `Release ${rel.version} leaked technical jargon: ${text}`,
        );
      }
    }
  });

  it('tracks read/unread announcement state per version in storage', () => {
    const store = createMemoryStorage();
    assert.equal(getSeenAnnouncementVersion(store), null);
    assert.equal(hasUnreadAnnouncement(store), true);

    markAnnouncementSeen('v0.6.4', store);
    assert.equal(getSeenAnnouncementVersion(store), 'v0.6.4');
    assert.equal(hasUnreadAnnouncement(store), true);

    markAnnouncementSeen(LATEST_ANNOUNCEMENT_VERSION, store);
    assert.equal(getSeenAnnouncementVersion(store), LATEST_ANNOUNCEMENT_VERSION);
    assert.equal(hasUnreadAnnouncement(store), false);

    const otherStore = createMemoryStorage({ [ANNOUNCEMENT_SEEN_KEY]: '  ' });
    assert.equal(hasUnreadAnnouncement(otherStore), true);
  });
});

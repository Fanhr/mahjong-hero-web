export const DEFAULT_AVATAR_ID = 'hero_3';

export type AvatarUnlockRule =
  | { kind: 'default' }
  | { kind: 'ranked_matches'; target: number; label: string };

export interface ServerAvatarDef {
  id: string;
  category: 'hero' | 'emote';
  heroId: number;
  emoteIndex?: number;
  label: string;
  unlock: AvatarUnlockRule;
}

export interface AvatarUnlockStats {
  rankedMatches: number;
  rankedWins: number;
}

const HERO_NAMES: ReadonlyArray<{ heroId: number; name: string }> = [
  { heroId: 1, name: '小幺' },
  { heroId: 2, name: '汐金' },
  { heroId: 3, name: '咯哒' },
  { heroId: 4, name: '澪' },
];

/**
 * 头像图鉴（服务端权威白名单与解锁规则）：
 * - 4 款初始角色头像（默认解锁）
 * - 8 款初始角色表情头像（每位伙伴 2 款，默认解锁）
 * - 8 款成就解锁表情头像（每位伙伴再各 2 款：完成 3 场 / 10 场段位赛解锁）
 * 其余表情保留给后续成就与活动奖励发放。
 */
export const SERVER_AVATAR_CATALOG: readonly ServerAvatarDef[] = [
  // 4 Hero portraits (default unlocked)
  ...HERO_NAMES.map<ServerAvatarDef>(({ heroId, name }) => ({
    id: `hero_${heroId}`,
    category: 'hero',
    heroId,
    label: name,
    unlock: { kind: 'default' },
  })),
  // 8 Starter emotes (2 per hero, default unlocked)
  ...HERO_NAMES.flatMap<ServerAvatarDef>(({ heroId, name }) => [
    {
      id: `emote_${heroId}_01`,
      category: 'emote',
      heroId,
      emoteIndex: 1,
      label: `${name} · 表情 I`,
      unlock: { kind: 'default' },
    },
    {
      id: `emote_${heroId}_02`,
      category: 'emote',
      heroId,
      emoteIndex: 2,
      label: `${name} · 表情 II`,
      unlock: { kind: 'default' },
    },
  ]),
  // 8 Achievement-unlockable emotes (2 per hero: 3 & 10 ranked matches)
  ...HERO_NAMES.flatMap<ServerAvatarDef>(({ heroId, name }) => [
    {
      id: `emote_${heroId}_03`,
      category: 'emote',
      heroId,
      emoteIndex: 3,
      label: `${name} · 表情 III`,
      unlock: { kind: 'ranked_matches', target: 3, label: '完成 3 场段位赛解锁' },
    },
    {
      id: `emote_${heroId}_04`,
      category: 'emote',
      heroId,
      emoteIndex: 4,
      label: `${name} · 表情 IV`,
      unlock: { kind: 'ranked_matches', target: 10, label: '完成 10 场段位赛解锁' },
    },
  ]),
];

export const DEFAULT_UNLOCKED_AVATAR_IDS: readonly string[] = SERVER_AVATAR_CATALOG.filter(
  (item) => item.unlock.kind === 'default',
).map((item) => item.id);

const AVATAR_BY_ID = new Map<string, ServerAvatarDef>(
  SERVER_AVATAR_CATALOG.map((item) => [item.id, item]),
);

export function getServerAvatarDef(id: string): ServerAvatarDef | null {
  return AVATAR_BY_ID.get(id) ?? null;
}

export function isKnownAvatarId(id: string): boolean {
  return AVATAR_BY_ID.has(id);
}

export function normalizeAvatarId(id: string | null | undefined): string {
  if (typeof id === 'string' && AVATAR_BY_ID.has(id)) {
    return id;
  }
  return DEFAULT_AVATAR_ID;
}

export function isAvatarUnlocked(def: ServerAvatarDef, stats: AvatarUnlockStats): boolean {
  if (def.unlock.kind === 'default') return true;
  if (def.unlock.kind === 'ranked_matches') {
    return stats.rankedMatches >= def.unlock.target;
  }
  return false;
}

export function getUnlockedAvatarIds(stats: AvatarUnlockStats): string[] {
  return SERVER_AVATAR_CATALOG.filter((def) => isAvatarUnlocked(def, stats)).map((def) => def.id);
}

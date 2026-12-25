import { getEmoteArt, getHeroArt } from '../assets/assetMap.js';

export const DEFAULT_AVATAR_ID = 'hero_3';

export type AvatarCategory = 'hero' | 'emote';

export interface AvatarDef {
  id: string;
  category: AvatarCategory;
  heroId: number;
  emoteIndex?: number;
}

const HERO_IDS: readonly number[] = [1, 2, 3, 4];

/**
 * 玩家头像图鉴（不含任何内部解锁规则文案）：
 * 前 4 款为角色头像，后续为各角色表情头像。
 */
export const AVATAR_CATALOG: readonly AvatarDef[] = [
  ...HERO_IDS.map<AvatarDef>((heroId) => ({
    id: `hero_${heroId}`,
    category: 'hero',
    heroId,
  })),
  ...HERO_IDS.flatMap<AvatarDef>((heroId) => [1, 2, 3, 4].map<AvatarDef>((emoteIndex) => ({
    id: `emote_${heroId}_0${emoteIndex}`,
    category: 'emote',
    heroId,
    emoteIndex,
  }))),
];

export const DEFAULT_UNLOCKED_AVATAR_IDS: ReadonlySet<string> = new Set(
  AVATAR_CATALOG.filter((item) => item.category === 'hero' || (item.emoteIndex ?? 99) <= 2).map(
    (item) => item.id,
  ),
);

const AVATAR_MAP = new Map<string, AvatarDef>(AVATAR_CATALOG.map((item) => [item.id, item]));

export function getAvatarDef(avatarId: string | null | undefined): AvatarDef | null {
  if (!avatarId) return null;
  return AVATAR_MAP.get(avatarId) ?? null;
}

export function isEmoteAvatarId(avatarId: string | null | undefined): boolean {
  const def = getAvatarDef(avatarId);
  return def?.category === 'emote';
}

export function resolveAvatarUrl(
  avatarId: string | null | undefined,
  fallbackHeroId = 3,
): string {
  const def = getAvatarDef(avatarId);
  if (def) {
    if (def.category === 'emote' && def.emoteIndex) {
      return getEmoteArt(def.heroId, def.emoteIndex);
    }
    return getHeroArt(def.heroId).avatar;
  }
  const safeHeroId = fallbackHeroId >= 1 && fallbackHeroId <= 4 ? fallbackHeroId : 3;
  return getHeroArt(safeHeroId).avatar;
}

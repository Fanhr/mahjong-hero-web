import { isEmoteAvatarId, resolveAvatarUrl } from '../data/avatarCatalog.js';

interface PlayerAvatarProps {
  avatarId?: string | null;
  fallbackHeroId?: number;
  alt?: string;
  className?: string;
  imgClassName?: string;
}

/**
 * 统一玩家自定义头像组件：
 * - 角色肖像（hero_*）使用 object-cover 满框呈现
 * - 表情头像（emote_*）使用 object-contain + 深色径向衬底，避免 Q 版贴纸被裁切
 */
export function PlayerAvatar({
  avatarId,
  fallbackHeroId = 3,
  alt = '玩家头像',
  className = '',
  imgClassName = '',
}: PlayerAvatarProps) {
  const isEmote = isEmoteAvatarId(avatarId);
  const src = resolveAvatarUrl(avatarId, fallbackHeroId);

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-b from-zinc-800 via-zinc-900 to-zinc-950 ${className}`}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className={`h-full w-full ${isEmote ? 'object-contain p-0.5' : 'object-cover'} ${imgClassName}`}
      />
    </div>
  );
}

import { motion } from 'framer-motion';
import { CommonProto, isDisguisedTile, tileName } from '@mahjong-web/shared';
import { BATTLE_UI, getTileArt, getTileBackArt } from '../assets/assetMap.js';

export interface TileSpriteProps {
  tile?: CommonProto.Tile;
  faceDown?: boolean;
  size?: 'xs' | 'river' | 'sm' | 'md' | 'lg' | 'hand';
  /** 牌面摆放形态：hand=直立手牌（带拟真玉色底座厚边与弹簧位移动效）；flat=桌面倒牌 */
  variant?: 'hand' | 'flat';
  /** 紧密贴合排列：抵消 WebP 贴图两侧 7.8% 透明留白，让相邻牌边缘几乎无缝贴合 */
  compact?: boolean;
  selected?: boolean;
  isSafe?: boolean;
  isGold?: boolean;
  isJi?: boolean;
  isBodyguard?: boolean;
  isForced?: boolean;
  isLatest?: boolean;
  isTenpaiDrop?: boolean;
  /** 刚摸入的那张牌：触发顺滑落位动效 */
  isNewlyDrawn?: boolean;
  disabled?: boolean;
  /** 摸入的第 14 张牌与左侧 13 张立牌之间的物理空隙 */
  separated?: boolean;
  /** 新手强引导：在牌上方显示弹跳指示手 */
  showTutorialPointer?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
}

const SIZE_CLASSES: Record<NonNullable<TileSpriteProps['size']>, string> = {
  xs: 'h-[35px] w-[26px]',
  river: 'h-[40px] w-[30px]',
  sm: 'h-[44px] w-[33px]',
  md: 'h-[56px] w-[42px]',
  lg: 'h-[72px] w-[54px]',
  hand: 'h-[104px] w-[78px]',
};

/**
 * KPL 原版牌面 WebP (205x256) 实测透明边距：左右各 7.8%、上下各 3.9%。
 * 通过与尺寸精确匹配的负外边距吸收透明留白，使手牌与弃牌河均呈实体瓷牌紧密接触感。
 */
const COMPACT_MARGIN_CLASSES: Record<NonNullable<TileSpriteProps['size']>, string> = {
  xs: '-mx-[1.8px] -my-[1.1px]',
  river: '-mx-[2.1px] -my-[1.3px]',
  sm: '-mx-[2.3px] -my-[1.4px]',
  md: '-mx-[2.8px] -my-[1.8px]',
  lg: '-mx-[3.6px] -my-[2.2px]',
  hand: '-mx-[6px]',
};

const SEPARATED_MARGIN_CLASSES: Record<NonNullable<TileSpriteProps['size']>, string> = {
  xs: 'ml-2 -mr-[1.8px] -my-[1.1px]',
  river: 'ml-2.5 -mr-[2.1px] -my-[1.3px]',
  sm: 'ml-3 -mr-[2.3px] -my-[1.4px]',
  md: 'ml-3.5 -mr-[2.8px] -my-[1.8px]',
  lg: 'ml-4 -mr-[3.6px] -my-[2.2px]',
  hand: 'ml-6 -mr-[6px]',
};

/**
 * 2.5D 物理质感麻将牌组件：
 * - 精准贴合 WebP 实心轮廓（inset-x 8.5%, inset-y 4.5%）绘制玉绿厚底与阴影
 * - 手牌开启 Framer Motion 弹簧物理位移动效（摸切/理牌时自然靠拢滑动）
 * - 摸入牌支持独立右侧空隙与轻快下落回弹
 */
export function TileSprite({
  tile,
  faceDown = false,
  size = 'md',
  variant = 'flat',
  compact = true,
  selected = false,
  isSafe = false,
  isGold = false,
  isJi = false,
  isBodyguard = false,
  isForced = false,
  isLatest = false,
  isTenpaiDrop = false,
  isNewlyDrawn = false,
  disabled = false,
  separated = false,
  showTutorialPointer = false,
  onClick,
  onDoubleClick,
  onMouseEnter,
  onMouseLeave,
  onContextMenu,
}: TileSpriteProps) {
  const src = faceDown || !tile ? getTileBackArt() : getTileArt(tile);
  const label = faceDown || !tile ? '牌背' : tileName(tile);
  const disguised = !faceDown && tile ? isDisguisedTile(tile) : false;
  const interactive = Boolean(onClick) && !disabled;

  const spacingClass = separated
    ? SEPARATED_MARGIN_CLASSES[size]
    : compact
      ? COMPACT_MARGIN_CLASSES[size]
      : '';

  const liftY = selected ? -16 : 0;

  return (
    <motion.button
      type="button"
      layout={variant === 'hand' ? 'position' : false}
      initial={
        isNewlyDrawn
          ? { y: -26, opacity: 0.2, rotate: 2.5 }
          : false
      }
      animate={{
        y: liftY,
        opacity: disabled ? 0.45 : 1,
        scale: selected ? 1.04 : 1,
        rotate: 0,
      }}
      whileHover={
        interactive && !selected
          ? { y: -11, transition: { type: 'spring', stiffness: 520, damping: 30 } }
          : undefined
      }
      whileTap={interactive ? { scale: 0.98 } : undefined}
      transition={{
        type: 'spring',
        stiffness: 460,
        damping: 34,
        mass: 0.68,
      }}
      disabled={disabled}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onContextMenu={onContextMenu}
      title={label}
      className={`group relative inline-flex shrink-0 select-none items-center justify-center bg-transparent p-0 focus:outline-none ${
        SIZE_CLASSES[size]
      } ${spacingClass} ${
        selected
          ? 'z-30'
          : interactive
            ? 'cursor-pointer hover:z-20'
            : 'cursor-default'
      } ${disabled ? 'saturate-50' : ''}`}
    >
      {/* 听牌指示金标（《雀魂》切牌听牌提示） */}
      {isTenpaiDrop && !disabled && (
        <span
          title="打出此牌可听牌"
          className="pointer-events-none absolute -top-4 left-1/2 z-30 flex -translate-x-1/2 items-center justify-center rounded-full bg-amber-400 px-2 py-[1px] text-[11px] font-black text-slate-950 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
        >
          听
        </span>
      )}

      {/* 最新弃牌浮动青色箭头（《雀魂》河底指示标） */}
      {isLatest && (
        <span className="pointer-events-none absolute -top-3.5 left-1/2 z-30 -translate-x-1/2 animate-bounce text-xs font-black text-cyan-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.95)]">
          ▼
        </span>
      )}

      {/* 2.5D 玉色实体厚度底层（严密贴合 WebP 瓷牌实体轮廓，无白边溢出） */}
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-x-[8.5%] inset-y-[4.5%] rounded-[12%] ${
          variant === 'hand'
            ? selected
              ? 'translate-y-[6px] bg-gradient-to-b from-[#82ccb5] via-[#4a9280] to-[#1e4a3f] shadow-[0_14px_20px_rgba(0,0,0,0.68)]'
              : 'translate-y-[5px] bg-gradient-to-b from-[#74baa5] via-[#458a79] to-[#1f4d41] shadow-[0_8px_13px_rgba(0,0,0,0.6)]'
            : 'translate-y-[2.5px] bg-gradient-to-b from-[#66aa98] to-[#245347] shadow-[0_3px_5px_rgba(0,0,0,0.52)]'
        }`}
      />

      {/* 选中 / 强制出牌 / 河底光晕（贴合瓷面外缘） */}
      {(selected || isForced || isLatest) && (
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-x-[6.5%] inset-y-[2.5%] z-20 rounded-[14%] ${
            selected
              ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.75)]'
              : isForced
                ? 'ring-2 ring-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.75)]'
                : 'ring-2 ring-cyan-300/90 shadow-[0_0_10px_rgba(34,211,238,0.7)]'
          }`}
        />
      )}

      {/* KPL 原版手牌常驻光效移植（安全牌金盾呼吸 / 金牌鎏金扫光 / 鸡牌烈焰脉动 / 幻化秘术微光） */}
      {!faceDown && (isSafe || isGold || isJi || disguised) && variant === 'hand' && (
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-x-[6.5%] inset-y-[2.5%] z-[15] rounded-[14%] ${
            disguised
              ? 'mh-aura-disguise ring-1 ring-fuchsia-300/80'
              : isGold
                ? 'mh-aura-gold ring-1 ring-yellow-200/80'
                : isJi
                  ? 'mh-aura-ji ring-1 ring-orange-300/85'
                  : 'mh-aura-safe ring-1 ring-amber-300/75'
          }`}
        />
      )}

      {/* 真实立体瓷面 WebP 麻将牌 */}
      <img
        src={src}
        alt={label}
        draggable={false}
        className="relative z-10 h-full w-full object-contain pointer-events-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]"
      />

      {/* 安全牌金盾 */}
      {isSafe && (
        <span
          title="安全牌（免疫换牌与验牌）"
          className="absolute right-[4%] top-[1%] z-20 flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-600 text-[11px] font-black text-slate-950 shadow ring-1 ring-white/90"
        >
          安
        </span>
      )}

      {/* 私人保镖蓝盾 */}
      {isBodyguard && !isSafe && (
        <span
          title="私人保镖保护"
          className="absolute right-[4%] top-[1%] z-20 flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-sky-300 to-blue-600 text-[11px] font-black text-white shadow ring-1 ring-white/90"
        >
          保
        </span>
      )}

      {/* 金 / 鸡 / 幻化角标 */}
      {(isGold || isJi || disguised) && (
        <span
          className={`absolute left-[4%] top-[1%] z-20 rounded px-1.5 py-[1px] text-[11px] font-black shadow ring-1 ring-white/70 ${
            disguised
              ? 'bg-fuchsia-600 text-white'
              : isGold
                ? 'bg-gradient-to-br from-yellow-300 to-amber-500 text-slate-950'
                : 'bg-gradient-to-br from-orange-500 to-red-600 text-white'
          }`}
        >
          {disguised ? '幻' : isGold ? '金' : '鸡'}
        </span>
      )}
      {/* 新手强引导红手指示器（直接挂在牌上，不破坏兄弟牌紧密排列与弹簧布局） */}
      {showTutorialPointer && (
        <img
          src={BATTLE_UI.tutorialHand}
          alt="引导点击"
          draggable={false}
          className="pointer-events-none absolute -top-9 left-1/2 z-40 h-9 w-9 -translate-x-1/2 animate-bounce object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.95)]"
        />
      )}
    </motion.button>
  );
}

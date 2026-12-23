import { motion } from 'framer-motion';
import { CommonProto, isDisguisedTile, tileName } from '@mahjong-web/shared';
import { BATTLE_UI, getTileArt, getTileBackArt } from '../assets/assetMap.js';

export interface TileSpriteProps {
  tile?: CommonProto.Tile;
  faceDown?: boolean;
  size?: 'xs' | 'river' | 'sm' | 'md' | 'lg' | 'hand';
  /** 牌面摆放形态：hand=直立手牌（带拟真玉色顶盖与瓷体厚边）；flat=桌面倒牌 */
  variant?: 'hand' | 'flat';
  /** 在 preserve-3d 牌桌平面内启用真实 CSS 3D 四面挤压厚边（用于弃牌河与副露区） */
  extruded3d?: boolean;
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
  extruded3d = false,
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
  const isExtruded3d = extruded3d && variant === 'flat';
  const extrudeDepth = size === 'xs' ? 7 : size === 'river' ? 9 : 10;

  return (
    <motion.button
      type="button"
      layout={variant === 'hand' ? 'position' : false}
      style={isExtruded3d ? { transformStyle: 'preserve-3d' } : undefined}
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

      {/* ============ 3D 实体建模层：立牌顶盖+瓷体 / 桌面四面挤压厚块 ============ */}
      {variant === 'hand' ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-[7.5%] inset-y-[3.5%] z-0"
        >
          {/* 顶部 3D 斜切双层顶盖（后半翡翠玉背 + 前半温润象牙白倒角唇边） */}
          <span
            className="absolute -top-[10px] inset-x-0 h-[13px]"
            style={{
              clipPath: 'polygon(7% 0, 93% 0, 100% 100%, 0 100%)',
              background:
                'linear-gradient(180deg, #1b5c49 0%, #2d876c 44%, #4cb294 60%, #fffef9 63%, #ece3cf 100%)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45)',
            }}
          />
          {/* 顶部棱线高光 */}
          <span className="absolute -top-[1px] inset-x-[2px] h-[1.5px] bg-gradient-to-r from-white/50 via-white/95 to-white/50" />
          {/* 象牙瓷牌主体厚块与桌面投影 */}
          <span
            className={`absolute inset-0 rounded-[7px] ring-1 ring-[#2b1f16]/35 ${
              selected
                ? 'bg-gradient-to-b from-[#fffef9] via-[#f7f1e3] to-[#e0d4bb] shadow-[0_18px_26px_rgba(0,0,0,0.72),0_4px_0_#1c4f41,inset_0_1.5px_0_rgba(255,255,255,0.95),inset_-2px_-3px_5px_rgba(92,72,46,0.3)]'
                : 'bg-gradient-to-b from-[#fffdf7] via-[#f4eee0] to-[#ddd1b8] shadow-[0_10px_16px_rgba(0,0,0,0.62),0_3px_0_#1c4f41,inset_0_1.5px_0_rgba(255,255,255,0.95),inset_-2px_-3px_4px_rgba(92,72,46,0.28)]'
            }`}
          />
          {/* 底部微弱翡翠玉底边反光 */}
          <span className="absolute -bottom-[3px] inset-x-[2px] h-[4px] rounded-b-[5px] bg-gradient-to-r from-[#1a4a3c] via-[#348d72] to-[#1a4a3c]" />
        </span>
      ) : isExtruded3d ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-[8%] inset-y-[4.5%] z-0"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* 桌面环境遮蔽阴影（贴合 Z=0 绿呢表面） */}
          <span
            className="absolute -inset-[1px] rounded-[4px] bg-black/55 blur-[1.5px]"
            style={{ transform: 'translate3d(1.5px, 2.5px, 0px)' }}
          />
          {/* 底面墙（+Y -> +Z） */}
          <span
            className="absolute inset-x-0 bottom-0"
            style={{
              height: `${extrudeDepth}px`,
              transformOrigin: 'bottom center',
              transform: 'rotateX(-90deg)',
              background:
                'linear-gradient(180deg, #ede5d4 0%, #cfc3a7 45%, #2d8267 48%, #154536 100%)',
            }}
          />
          {/* 顶面墙（-Y -> +Z） */}
          <span
            className="absolute inset-x-0 top-0"
            style={{
              height: `${extrudeDepth}px`,
              transformOrigin: 'top center',
              transform: 'rotateX(90deg)',
              background:
                'linear-gradient(0deg, #f3ecdc 0%, #d8ccb2 45%, #379779 48%, #1c5845 100%)',
            }}
          />
          {/* 左侧墙（-X -> +Z，受光略亮） */}
          <span
            className="absolute inset-y-0 left-0"
            style={{
              width: `${extrudeDepth}px`,
              transformOrigin: 'left center',
              transform: 'rotateY(-90deg)',
              background:
                'linear-gradient(90deg, #1b5643 0%, #38997b 52%, #d9ceb5 55%, #f5efe1 100%)',
            }}
          />
          {/* 右侧墙（+X -> +Z，背光略暗） */}
          <span
            className="absolute inset-y-0 right-0"
            style={{
              width: `${extrudeDepth}px`,
              transformOrigin: 'right center',
              transform: 'rotateY(90deg)',
              background:
                'linear-gradient(270deg, #133e31 0%, #27735b 52%, #c9bca0 55%, #e8e0cd 100%)',
            }}
          />
        </span>
      ) : (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-[8.5%] inset-y-[4.5%] rounded-[12%] translate-y-[2.5px] bg-gradient-to-b from-[#66aa98] to-[#245347] shadow-[0_3px_5px_rgba(0,0,0,0.52)]"
        />
      )}

      {/* 选中 / 强制出牌 / 河底光晕（贴合瓷面外缘） */}
      {(selected || isForced || isLatest) && (
        <span
          aria-hidden
          style={isExtruded3d ? { transform: `translateZ(${extrudeDepth + 1}px)` } : undefined}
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

      {/* 真实立体瓷面 WebP 麻将牌（3D 挤压模式下抬升至 translateZ(extrudeDepth) 顶面） */}
      <img
        src={src}
        alt={label}
        draggable={false}
        style={isExtruded3d ? { transform: `translateZ(${extrudeDepth}px)` } : undefined}
        className={`relative z-10 h-full w-full object-contain pointer-events-none ${
          isExtruded3d
            ? 'contrast-[1.03]'
            : variant === 'hand'
              ? 'scale-[0.94] contrast-[1.04] drop-shadow-[0_1px_1px_rgba(0,0,0,0.22)]'
              : 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]'
        }`}
      />

      {/* 立牌釉面高光微掠 */}
      {variant === 'hand' && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-[9%] top-[5%] z-[12] h-[34%] rounded-t-[6px] bg-gradient-to-b from-white/35 via-white/10 to-transparent"
        />
      )}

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

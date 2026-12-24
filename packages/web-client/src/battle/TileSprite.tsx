import { motion } from 'framer-motion';
import { CommonProto, isDisguisedTile, tileName } from '@mahjong-web/shared';
import { BATTLE_UI, getTileArt } from '../assets/assetMap.js';

export interface TileSpriteProps {
  tile?: CommonProto.Tile;
  faceDown?: boolean;
  size?: 'xs' | 'river' | 'sm' | 'md' | 'lg' | 'hand';
  /** 牌面摆放形态：hand=直立微仰手牌（圆润翡翠顶肩+象牙白瓷面）；flat=平放圆润瓷牌 */
  variant?: 'hand' | 'flat';
  /** @deprecated 已切换至离线光线步进圆润瓷牌壳体，保留属性以兼容历史调用 */
  extruded3d?: boolean;
  /** 紧密贴合排列：抵消壳体透明外边距，呈现实体瓷牌紧密靠拢感 */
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
  xs: 'h-[36px] w-[26px]',
  river: 'h-[42px] w-[31px]',
  sm: 'h-[46px] w-[34px]',
  md: 'h-[58px] w-[43px]',
  lg: 'h-[76px] w-[56px]',
  hand: 'h-[112px] w-[78px]',
};

/**
 * 正交光线步进瓷牌壳体左右边缘笔直平行（每侧透明边仅约 1.4%）。
 * 精准微小负外边距使相邻手牌沿整条垂直边无缝贴合，零 V 形缝隙、零遮挡。
 */
const COMPACT_MARGIN_CLASSES: Record<NonNullable<TileSpriteProps['size']>, string> = {
  xs: '-mx-[0.5px]',
  river: '-mx-[0.5px]',
  sm: '-mx-[0.5px]',
  md: '-mx-[0.8px]',
  lg: '-mx-[1px]',
  hand: '-mx-[1px]',
};

const SEPARATED_MARGIN_CLASSES: Record<NonNullable<TileSpriteProps['size']>, string> = {
  xs: 'ml-2 -mr-[0.5px]',
  river: 'ml-2.5 -mr-[0.5px]',
  sm: 'ml-3 -mr-[0.5px]',
  md: 'ml-3.5 -mr-[0.8px]',
  lg: 'ml-4 -mr-[1px]',
  hand: 'ml-5 -mr-[1px]',
};

/**
 * 《雀魂》质感圆润双色釉面麻将牌组件：
 * - 使用 SDF 离线光线步进渲染的高清圆润壳体（翡翠玉背 + 明亮奶油象牙白瓷面 + 柔和底座阴影）
 * - 字面通过精准裁切 + mix-blend-multiply 无缝融于瓷面高台，零白边、零灰框、零尖锐 CSS 折角
 * - 完整保留 Framer Motion 弹簧理牌动画、听牌金标、安全/金/鸡/幻化光环与新手红手指引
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
  const isBack = faceDown || !tile;
  const label = isBack ? '牌背' : tileName(tile);
  const disguised = !isBack && tile ? isDisguisedTile(tile) : false;
  const interactive = Boolean(onClick) && !disabled;

  const isHand = variant === 'hand';
  const shellSrc = isHand
    ? isBack
      ? BATTLE_UI.tileHandBackShell
      : BATTLE_UI.tileHandShell
    : isBack
      ? BATTLE_UI.tileFlatBackShell
      : BATTLE_UI.tileFlatShell;

  const faceSrc = isBack ? '' : getTileArt(tile);
  const isWhiteDragon = !isBack && tile?.suit === CommonProto.Suit.SUIT_HONOR && tile?.rank === 7;

  const spacingClass = separated
    ? SEPARATED_MARGIN_CLASSES[size]
    : compact
      ? COMPACT_MARGIN_CLASSES[size]
      : '';

  const liftY = selected ? -16 : 0;

  return (
    <motion.button
      type="button"
      layout={isHand ? 'position' : false}
      initial={isNewlyDrawn ? { y: -26, opacity: 0.2, rotate: 2.5 } : false}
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

      {/* 1. 离线光线步进渲染圆润双层 3D 瓷牌壳体（翡翠玉背 + 明亮象牙瓷面 + 柔和底座影） */}
      <img
        src={shellSrc}
        alt={isBack ? label : ''}
        aria-hidden={!isBack}
        draggable={false}
        className={`pointer-events-none relative z-0 h-full w-full object-contain ${
          selected ? 'brightness-105 drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]' : ''
        }`}
      />

      {/* 2. 正面牌面字迹（居中贴合象牙白瓷面，避开顶部圆润翡翠玉肩，multiply + 白点提亮消除底纹色块） */}
      {!isBack && (
        <div
          aria-hidden
          className={`pointer-events-none absolute z-10 flex items-center justify-center overflow-hidden ${
            isHand
              ? 'inset-x-[10%] top-[21%] bottom-[10%]'
              : 'inset-x-[10%] top-[12%] bottom-[12%]'
          }`}
        >
          {isWhiteDragon ? (
            <span className="block h-[76%] w-[74%] rounded-[4px] border-2 border-[#c2ccd8] bg-white/20 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.65)]" />
          ) : (
            <img
              src={faceSrc}
              alt={label}
              draggable={false}
              className="h-[118%] w-[118%] max-w-none object-contain mix-blend-multiply contrast-[1.18] brightness-[1.10]"
              style={{
                clipPath: 'inset(11% 12% 11% 12%)',
              }}
            />
          )}
        </div>
      )}

      {/* 3. 选中 / 强制出牌 / 河底光晕（贴合圆润瓷体轮廓） */}
      {(selected || isForced || isLatest) && (
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-x-[6%] inset-y-[5%] z-20 rounded-[16%] ${
            selected
              ? 'ring-2 ring-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.8)]'
              : isForced
                ? 'ring-2 ring-rose-400 shadow-[0_0_14px_rgba(251,113,133,0.75)]'
                : 'ring-2 ring-cyan-300/90 shadow-[0_0_12px_rgba(34,211,238,0.7)]'
          }`}
        />
      )}

      {/* 4. KPL 原版手牌常驻光效（安全牌金盾呼吸 / 金牌鎏金扫光 / 鸡牌烈焰脉动 / 幻化秘术微光） */}
      {!isBack && (isSafe || isGold || isJi || disguised) && isHand && (
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-x-[7%] inset-y-[6%] z-[15] rounded-[16%] ${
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

      {/* 5. 柔和釉面斜掠高光（仅提升手牌温润陶瓷质感） */}
      {isHand && !isBack && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-[11%] top-[19%] z-[12] h-[26%] rounded-t-[8px] bg-gradient-to-b from-white/30 via-white/5 to-transparent"
        />
      )}

      {/* 安全牌金盾 */}
      {isSafe && (
        <span
          title="安全牌（免疫换牌与验牌）"
          className="absolute right-[3%] top-[2%] z-20 flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-600 text-[11px] font-black text-slate-950 shadow ring-1 ring-white/90"
        >
          安
        </span>
      )}

      {/* 私人保镖蓝盾 */}
      {isBodyguard && !isSafe && (
        <span
          title="私人保镖保护"
          className="absolute right-[3%] top-[2%] z-20 flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-sky-300 to-blue-600 text-[11px] font-black text-white shadow ring-1 ring-white/90"
        >
          保
        </span>
      )}

      {/* 金 / 鸡 / 幻化角标 */}
      {(isGold || isJi || disguised) && (
        <span
          className={`absolute left-[3%] top-[2%] z-20 rounded px-1.5 py-[1px] text-[11px] font-black shadow ring-1 ring-white/70 ${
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

      {/* 新手强引导红手指示器 */}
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

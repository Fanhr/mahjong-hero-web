import { CommonProto } from '@mahjong-web/shared';

/** 拖拽/点选换卡后的撤回时间窗口（毫秒） */
export const SHOP_UNDO_WINDOW_MS = 5000;

export type ShopDragZone = 'top' | 'bottom';

export interface StagedShopSwap {
  /** 商店上方被选走的卡槽下标（0..candidates.length-1） */
  topIndex: number;
  /** 本轮从上方选入的新卡 ID */
  pickedCardId: CommonProto.CardId;
  /** 备用区目标槽位下标（0..2） */
  slotIndex: number;
  /** 被换出的旧备用卡 ID；放入空槽时为 null */
  replacedCardId: CommonProto.CardId | null;
  /** 暂存时间戳（ms） */
  stagedAtMs: number;
  /** 撤回窗口到期时间戳（ms） */
  expiresAtMs: number;
}

export interface ShopTopDisplaySlot {
  index: number;
  cardId: CommonProto.CardId | null;
  /** 已完成一次换卡时，上方全部槽位变灰锁定 */
  dimmed: boolean;
  /** 是否为刚被换出（或腾空等待拖回）的槽位 */
  isSwappedOut: boolean;
  /** 当前是否可拖拽 */
  draggable: boolean;
}

export interface ShopBottomDisplaySlot {
  index: number;
  cardId: CommonProto.CardId | null;
  /** 刚从上方换下来的卡槽高亮提醒 */
  highlighted: boolean;
  /** 当前是否可拖拽（仅刚换入的卡可拖回原位撤回） */
  draggable: boolean;
}

/**
 * 构造一次待确认的「上方商店卡 -> 下方备用槽」交换暂存记录。
 * - 落在已有卡槽位上（无论备用区是否满 3 张）都会记录 replacedCardId 用于原子替换；
 * - 落在空槽上时归一化到首个空槽（holdCards.length），replacedCardId 为 null。
 */
export function createStagedSwap(
  candidates: readonly CommonProto.CardId[],
  holdCards: readonly CommonProto.CardId[],
  topIndex: number,
  slotIndex: number,
  nowMs: number,
): StagedShopSwap | null {
  if (topIndex < 0 || topIndex >= candidates.length) return null;
  if (slotIndex < 0 || slotIndex > 2) return null;
  const pickedCardId = candidates[topIndex];
  if (pickedCardId === undefined || pickedCardId === CommonProto.CardId.CARD_NONE) return null;

  if (slotIndex < holdCards.length) {
    return {
      topIndex,
      pickedCardId,
      slotIndex,
      replacedCardId: holdCards[slotIndex]!,
      stagedAtMs: nowMs,
      expiresAtMs: nowMs + SHOP_UNDO_WINDOW_MS,
    };
  }
  return {
    topIndex,
    pickedCardId,
    slotIndex: holdCards.length,
    replacedCardId: null,
    stagedAtMs: nowMs,
    expiresAtMs: nowMs + SHOP_UNDO_WINDOW_MS,
  };
}

/**
 * 判断一次拖拽是否为“把刚刚交换的两张牌重新换回原位”的撤回手势。
 */
export function isReverseUndoDrag(
  staged: StagedShopSwap | null,
  fromZone: ShopDragZone,
  fromIndex: number,
  toZone: ShopDragZone,
  toIndex: number,
): boolean {
  if (!staged) return false;
  return (
    (fromZone === 'bottom' &&
      fromIndex === staged.slotIndex &&
      toZone === 'top' &&
      toIndex === staged.topIndex) ||
    (fromZone === 'top' &&
      fromIndex === staged.topIndex &&
      toZone === 'bottom' &&
      toIndex === staged.slotIndex)
  );
}

/**
 * 计算商店上方 3 个商品槽与下方 3 个备用槽的展示态。
 */
export function computeShopDisplaySlots(
  candidates: readonly CommonProto.CardId[],
  holdCards: readonly CommonProto.CardId[],
  staged: StagedShopSwap | null,
): { topSlots: ShopTopDisplaySlot[]; bottomSlots: ShopBottomDisplaySlot[] } {
  const topSlots: ShopTopDisplaySlot[] = candidates.map((cid, index) => {
    if (!staged) {
      return {
        index,
        cardId: cid,
        dimmed: false,
        isSwappedOut: false,
        draggable: true,
      };
    }
    const isSwappedOut = index === staged.topIndex;
    return {
      index,
      cardId: isSwappedOut ? staged.replacedCardId : cid,
      dimmed: true,
      isSwappedOut,
      draggable: isSwappedOut && staged.replacedCardId !== null,
    };
  });

  const bottomSlots: ShopBottomDisplaySlot[] = [0, 1, 2].map((index) => {
    if (!staged) {
      return {
        index,
        cardId: holdCards[index] ?? null,
        highlighted: false,
        draggable: false,
      };
    }
    const isSwappedIn = index === staged.slotIndex;
    return {
      index,
      cardId: isSwappedIn ? staged.pickedCardId : holdCards[index] ?? null,
      highlighted: isSwappedIn,
      draggable: isSwappedIn,
    };
  });

  return { topSlots, bottomSlots };
}

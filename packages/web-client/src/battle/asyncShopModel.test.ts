import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CommonProto } from '@mahjong-web/shared';
import {
  computeShopDisplaySlots,
  createStagedSwap,
  isReverseUndoDrag,
  SHOP_UNDO_WINDOW_MS,
} from './asyncShopModel.js';

const C1 = CommonProto.CardId.CARD_DUODUO_YISHAN;
const C2 = CommonProto.CardId.CARD_WOYAO_CHONGKAI;
const C3 = CommonProto.CardId.CARD_GUANGHE_ZUOYONG;
const H1 = CommonProto.CardId.CARD_BUCHI_YALI;
const H2 = CommonProto.CardId.CARD_WOYAO_YANPAI;

describe('asyncShopModel drag-to-swap and undo', () => {
  it('stages moving into first empty slot when dropping onto any empty slot', () => {
    const staged = createStagedSwap([C1, C2, C3], [H1], 1, 2, 1000);
    assert.ok(staged);
    assert.equal(staged.topIndex, 1);
    assert.equal(staged.pickedCardId, C2);
    assert.equal(staged.slotIndex, 1);
    assert.equal(staged.replacedCardId, null);
    assert.equal(staged.expiresAtMs, 1000 + SHOP_UNDO_WINDOW_MS);
  });

  it('stages explicit replacement even when reserve has fewer than 3 cards', () => {
    const staged = createStagedSwap([C1, C2, C3], [H1, H2], 2, 0, 2000);
    assert.ok(staged);
    assert.equal(staged.topIndex, 2);
    assert.equal(staged.pickedCardId, C3);
    assert.equal(staged.slotIndex, 0);
    assert.equal(staged.replacedCardId, H1);
  });

  it('grays out all top slots, highlights the newly swapped-in bottom slot, and exposes reverse drag', () => {
    const staged = createStagedSwap([C1, C2, C3], [H1, H2], 0, 1, 5000);
    assert.ok(staged);
    const { topSlots, bottomSlots } = computeShopDisplaySlots([C1, C2, C3], [H1, H2], staged);

    assert.equal(topSlots.every((s) => s.dimmed), true);
    assert.equal(topSlots[0]!.isSwappedOut, true);
    assert.equal(topSlots[0]!.cardId, H2);
    assert.equal(topSlots[0]!.draggable, true);
    assert.equal(topSlots[1]!.draggable, false);
    assert.equal(topSlots[2]!.draggable, false);

    assert.equal(bottomSlots[0]!.highlighted, false);
    assert.equal(bottomSlots[0]!.cardId, H1);
    assert.equal(bottomSlots[1]!.highlighted, true);
    assert.equal(bottomSlots[1]!.cardId, C1);
    assert.equal(bottomSlots[1]!.draggable, true);
    assert.equal(bottomSlots[2]!.cardId, null);
  });

  it('recognizes both bottom-to-top and top-to-bottom drag-back undo gestures only on the exact pair', () => {
    const staged = createStagedSwap([C1, C2, C3], [H1, H2], 1, 0, 100);
    assert.equal(isReverseUndoDrag(staged, 'bottom', 0, 'top', 1), true);
    assert.equal(isReverseUndoDrag(staged, 'top', 1, 'bottom', 0), true);
    assert.equal(isReverseUndoDrag(staged, 'bottom', 0, 'top', 2), false);
    assert.equal(isReverseUndoDrag(staged, 'bottom', 1, 'top', 1), false);
    assert.equal(isReverseUndoDrag(null, 'bottom', 0, 'top', 1), false);
  });
});

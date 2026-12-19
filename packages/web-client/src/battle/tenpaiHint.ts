import { CommonProto, GameStateProto, tileEffectiveKind } from '@mahjong-web/shared';

export interface WaitTileInfo {
  kindIndex: number;
  remaining: number; // 0..4 依据牌桌所有可见区域推算的剩余枚数
}

export interface DiscardWaitSummary {
  discardTileId: number;
  waits: WaitTileInfo[];
  totalRemaining: number;
}

const YAOJIU_KINDS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33] as const;

function canFormMelds(counts: Int8Array, meldsLeft: number, startIdx: number): boolean {
  if (meldsLeft === 0) return true;
  let i = startIdx;
  while (i < 34 && counts[i] === 0) i++;
  if (i >= 34) return false;

  // 1. 尝试刻子
  if (counts[i]! >= 3) {
    counts[i] = (counts[i]! - 3) as number;
    if (canFormMelds(counts, meldsLeft - 1, i)) {
      counts[i] = (counts[i]! + 3) as number;
      return true;
    }
    counts[i] = (counts[i]! + 3) as number;
  }

  // 2. 尝试顺子（仅数牌 0..26 且同花色点数 <= 7）
  if (i < 27 && i % 9 <= 6 && counts[i + 1]! > 0 && counts[i + 2]! > 0) {
    counts[i] = (counts[i]! - 1) as number;
    counts[i + 1] = (counts[i + 1]! - 1) as number;
    counts[i + 2] = (counts[i + 2]! - 1) as number;
    if (canFormMelds(counts, meldsLeft - 1, i)) {
      counts[i] = (counts[i]! + 1) as number;
      counts[i + 1] = (counts[i + 1]! + 1) as number;
      counts[i + 2] = (counts[i + 2]! + 1) as number;
      return true;
    }
    counts[i] = (counts[i]! + 1) as number;
    counts[i + 1] = (counts[i + 1]! + 1) as number;
    counts[i + 2] = (counts[i + 2]! + 1) as number;
  }

  return false;
}

/** 判断一组总计 (3*meldsNeeded + 2) 张的牌计数是否构成和牌（标准型 / 七对 / 国士） */
export function isWinningCounts(counts: Int8Array, meldCountInArea: number): boolean {
  const meldsNeeded = 4 - meldCountInArea;
  if (meldsNeeded < 0) return false;

  // 门清特型：七对子 & 国士无双
  if (meldCountInArea === 0) {
    let pairCount = 0;
    let isChiitoi = true;
    for (let i = 0; i < 34; i++) {
      const c = counts[i]!;
      if (c === 2) pairCount++;
      else if (c !== 0) {
        isChiitoi = false;
        break;
      }
    }
    if (isChiitoi && pairCount === 7) return true;

    let yaojiuUnique = 0;
    let hasYaojiuPair = false;
    let totalYaojiu = 0;
    for (const k of YAOJIU_KINDS) {
      const c = counts[k]!;
      if (c >= 1) yaojiuUnique++;
      if (c === 2) hasYaojiuPair = true;
      totalYaojiu += c;
    }
    if (yaojiuUnique === 13 && hasYaojiuPair && totalYaojiu === 14) return true;
  }

  // 标准 4 面子 + 1 雀头
  for (let pair = 0; pair < 34; pair++) {
    if (counts[pair]! < 2) continue;
    counts[pair] = (counts[pair]! - 2) as number;
    const ok = canFormMelds(counts, meldsNeeded, 0);
    counts[pair] = (counts[pair]! + 2) as number;
    if (ok) return true;
  }
  return false;
}

/** 计算给定 13/10/7/4/1 张手牌所听的全部牌种（0..33） */
export function computeWaitingKinds(
  handKinds: readonly number[],
  meldCount: number,
  voidSuit: CommonProto.Suit = CommonProto.Suit.SUIT_UNKNOWN,
): number[] {
  const counts = new Int8Array(34);
  for (const k of handKinds) {
    if (k >= 0 && k < 34) counts[k] = (counts[k]! + 1) as number;
  }

  // 小幺定缺检查：若现有手牌仍含定缺花色，则当前无法听牌
  if (voidSuit >= CommonProto.Suit.SUIT_WAN && voidSuit <= CommonProto.Suit.SUIT_TIAO) {
    const start = (voidSuit - 1) * 9;
    for (let k = start; k < start + 9; k++) {
      if (counts[k]! > 0) return [];
    }
  }

  const waits: number[] = [];
  for (let cand = 0; cand < 34; cand++) {
    if (voidSuit >= CommonProto.Suit.SUIT_WAN && voidSuit <= CommonProto.Suit.SUIT_TIAO) {
      const start = (voidSuit - 1) * 9;
      if (cand >= start && cand < start + 9) continue;
    }
    if (counts[cand]! >= 4) continue;
    counts[cand] = (counts[cand]! + 1) as number;
    if (isWinningCounts(counts, meldCount)) {
      waits.push(cand);
    }
    counts[cand] = (counts[cand]! - 1) as number;
  }
  return waits;
}

/** 统计场上所有对本人可见区域的牌种出现次数（己方手牌 + 四家弃牌 + 四家副露 + 四家荣和记录） */
export function countVisibleKinds(stateSync: GameStateProto.StateSync): Int8Array {
  const seen = new Int8Array(34);
  const addTile = (t: CommonProto.Tile) => {
    const k = tileEffectiveKind(t);
    if (k >= 0 && k < 34) seen[k] = (seen[k]! + 1) as number;
  };

  if (stateSync.self) {
    stateSync.self.handTiles.forEach(addTile);
    stateSync.self.discardTiles.forEach(addTile);
    stateSync.self.melds.forEach((m) => m.tiles.forEach(addTile));
    stateSync.self.winRecords?.ronTiles.forEach(addTile);
  }
  for (const opp of stateSync.opponents) {
    opp.discardTiles.forEach(addTile);
    opp.melds.forEach((m) => m.tiles.forEach(addTile));
    opp.winRecords?.ronTiles.forEach(addTile);
  }
  return seen;
}

/**
 * 切牌阶段（3n+2 张手牌）预计算：打出哪几张手牌后可以听牌，以及各自听哪些牌、牌池还剩几张。
 */
export function computeDiscardWaitMap(stateSync: GameStateProto.StateSync): Map<number, DiscardWaitSummary> {
  const result = new Map<number, DiscardWaitSummary>();
  const self = stateSync.self;
  if (!self) return result;
  if (self.handTiles.length % 3 !== 2) return result;

  const voidStatus = self.activeStatuses.find((s) => s.type === CommonProto.StatusType.STATUS_QUE_SUIT);
  const voidSuit = voidStatus?.targetSuit ?? CommonProto.Suit.SUIT_UNKNOWN;
  const visible = countVisibleKinds(stateSync);
  const meldCount = self.melds.length;

  // 相同牌种缓存计算结果，避免 14 张手牌重复枚举
  const cacheByKind = new Map<number, WaitTileInfo[]>();

  for (let i = 0; i < self.handTiles.length; i++) {
    const dropTile = self.handTiles[i]!;
    const dropKind = tileEffectiveKind(dropTile);
    let waits = cacheByKind.get(dropKind);
    if (!waits) {
      const restKinds: number[] = [];
      for (let j = 0; j < self.handTiles.length; j++) {
        if (j === i) continue;
        restKinds.push(tileEffectiveKind(self.handTiles[j]!));
      }
      const kinds = computeWaitingKinds(restKinds, meldCount, voidSuit);
      waits = kinds.map((k) => ({
        kindIndex: k,
        remaining: Math.max(0, 4 - visible[k]!),
      }));
      cacheByKind.set(dropKind, waits);
    }
    if (waits.length > 0) {
      const totalRemaining = waits.reduce((acc, w) => acc + w.remaining, 0);
      result.set(dropTile.tileId, {
        discardTileId: dropTile.tileId,
        waits,
        totalRemaining,
      });
    }
  }
  return result;
}

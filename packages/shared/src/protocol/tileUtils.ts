import {
  MeldType,
  PhaseType,
  StatusType,
  Suit,
  Wind,
  YakuId,
  type Tile,
} from '../proto/common.js';

const CN_NUMS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'] as const;
const HONOR_NAMES = ['', '东', '南', '西', '北', '中', '发', '白'] as const;

export function tileKindFromId(tileId: number): number {
  if (tileId < 0 || tileId > 135) return -1;
  return Math.floor(tileId / 4);
}

export function suitRankFromKind(kindIndex: number): { suit: Suit; rank: number } {
  if (kindIndex < 0 || kindIndex > 33) {
    return { suit: Suit.SUIT_UNKNOWN, rank: 0 };
  }
  if (kindIndex < 27) {
    return {
      suit: (Math.floor(kindIndex / 9) + 1) as Suit,
      rank: (kindIndex % 9) + 1,
    };
  }
  return {
    suit: Suit.SUIT_HONOR,
    rank: kindIndex - 26,
  };
}

export function tileKindFromSuitRank(suit: Suit, rank: number): number {
  if (suit === Suit.SUIT_WAN && rank >= 1 && rank <= 9) return rank - 1;
  if (suit === Suit.SUIT_TONG && rank >= 1 && rank <= 9) return 9 + rank - 1;
  if (suit === Suit.SUIT_TIAO && rank >= 1 && rank <= 9) return 18 + rank - 1;
  if (suit === Suit.SUIT_HONOR && rank >= 1 && rank <= 7) return 26 + rank;
  return -1;
}

export function tileNameFromSuitRank(suit: Suit, rank: number): string {
  if (suit === Suit.SUIT_WAN && rank >= 1 && rank <= 9) return `${CN_NUMS[rank]}万`;
  if (suit === Suit.SUIT_TONG && rank >= 1 && rank <= 9) return `${CN_NUMS[rank]}筒`;
  if (suit === Suit.SUIT_TIAO && rank >= 1 && rank <= 9) return `${CN_NUMS[rank]}条`;
  if (suit === Suit.SUIT_HONOR && rank >= 1 && rank <= 7) return HONOR_NAMES[rank] ?? '牌背';
  return '牌背';
}

export function tileNameFromKind(kindIndex: number): string {
  const { suit, rank } = suitRankFromKind(kindIndex);
  return tileNameFromSuitRank(suit, rank);
}

export function tileName(tile: Pick<Tile, 'suit' | 'rank' | 'tileId'> | undefined): string {
  if (!tile) return '牌背';
  if (tile.suit !== Suit.SUIT_UNKNOWN && tile.rank > 0) {
    return tileNameFromSuitRank(tile.suit, tile.rank);
  }
  if (tile.tileId >= 0) {
    return tileNameFromKind(tileKindFromId(tile.tileId));
  }
  return '牌背';
}

export function tileEffectiveKind(tile: Pick<Tile, 'suit' | 'rank' | 'tileId'>): number {
  const k = tileKindFromSuitRank(tile.suit, tile.rank);
  return k >= 0 ? k : tileKindFromId(tile.tileId);
}

export function isDisguisedTile(tile: Pick<Tile, 'suit' | 'rank' | 'tileId'>): boolean {
  if (tile.tileId < 0) return false;
  const trueKind = tileKindFromId(tile.tileId);
  const shownKind = tileKindFromSuitRank(tile.suit, tile.rank);
  return shownKind >= 0 && trueKind >= 0 && shownKind !== trueKind;
}

export function sortHandTiles(tiles: readonly Tile[]): Tile[] {
  return [...tiles].sort((a, b) => {
    const ka = tileEffectiveKind(a);
    const kb = tileEffectiveKind(b);
    if (ka !== kb) return ka - kb;
    return a.tileId - b.tileId;
  });
}

export function windName(wind: Wind): string {
  switch (wind) {
    case Wind.WIND_EAST:
      return '东';
    case Wind.WIND_SOUTH:
      return '南';
    case Wind.WIND_WEST:
      return '西';
    case Wind.WIND_NORTH:
      return '北';
    default:
      return '?';
  }
}

export function suitName(suit: Suit): string {
  switch (suit) {
    case Suit.SUIT_WAN:
      return '万';
    case Suit.SUIT_TONG:
      return '筒';
    case Suit.SUIT_TIAO:
      return '条';
    case Suit.SUIT_HONOR:
      return '字';
    default:
      return '未知';
  }
}

export function phaseName(phase: PhaseType): string {
  switch (phase) {
    case PhaseType.PHASE_TURN_START:
      return '回合开始';
    case PhaseType.PHASE_DRAW_CARD:
      return '抽卡阶段';
    case PhaseType.PHASE_SKILL:
      return '技能阶段';
    case PhaseType.PHASE_DRAW_TILE:
      return '摸牌阶段';
    case PhaseType.PHASE_DISCARD:
      return '切牌阶段';
    case PhaseType.PHASE_RESPONSE_WINDOW:
      return '鸣牌响应';
    case PhaseType.PHASE_TRIBUTE:
      return '上贡结算';
    default:
      return '准备中';
  }
}

export function meldTypeName(type: MeldType): string {
  switch (type) {
    case MeldType.MELD_CHI:
      return '吃';
    case MeldType.MELD_PON:
      return '碰';
    case MeldType.MELD_KAN_OPEN:
      return '明杠';
    case MeldType.MELD_KAN_CLOSED:
      return '暗杠';
    case MeldType.MELD_KAN_ADDED:
      return '加杠';
    default:
      return '副露';
  }
}

export function statusTypeName(type: StatusType): string {
  switch (type) {
    case StatusType.STATUS_JINGU:
      return '禁锢';
    case StatusType.STATUS_KANGFEN:
      return '亢奋';
    case StatusType.STATUS_HUDUN:
      return '护盾';
    case StatusType.STATUS_JINSHEN:
      return '金身';
    case StatusType.STATUS_YUSHENG:
      return '愈生';
    case StatusType.STATUS_YISHANG:
      return '移伤';
    case StatusType.STATUS_CHENGSHANG:
      return '承伤';
    case StatusType.STATUS_SAFEBOX:
      return '私人保镖';
    case StatusType.STATUS_BUDUI:
      return '不对不对';
    case StatusType.STATUS_DUIDE:
      return '对的对的';
    case StatusType.STATUS_QUE_SUIT:
      return '定缺';
    case StatusType.STATUS_TSUMO_ONLY:
      return '只能自摸';
    case StatusType.STATUS_RIICHI:
      return '立直';
    case StatusType.STATUS_HAND_LOCK:
      return '手牌锁定';
    default:
      return `状态#${type}`;
  }
}

const YAKU_NAMES: Partial<Record<YakuId, string>> = {
  [YakuId.YAKU_MENQIAN_TSUMO]: '门前清自摸',
  [YakuId.YAKU_PINGHU]: '平和',
  [YakuId.YAKU_DUANYAO]: '断幺',
  [YakuId.YAKU_YIBEIKOU]: '一杯口',
  [YakuId.YAKU_YAKUHAI_ZHONG]: '役牌·中',
  [YakuId.YAKU_YAKUHAI_FA]: '役牌·发',
  [YakuId.YAKU_YAKUHAI_BAI]: '役牌·白',
  [YakuId.YAKU_YAKUHAI_PREVALENT_WIND]: '役牌·圈风',
  [YakuId.YAKU_YAKUHAI_SEAT_WIND]: '役牌·门风',
  [YakuId.YAKU_LINGSHANG]: '岭上开花',
  [YakuId.YAKU_QIANGGANG]: '抢杠',
  [YakuId.YAKU_HAIDI]: '海底摸月',
  [YakuId.YAKU_HEDI]: '河底捞鱼',
  [YakuId.YAKU_QIDUIZI]: '七对子',
  [YakuId.YAKU_DUIDUIHU]: '对对和',
  [YakuId.YAKU_SANSE_TONGSHUN]: '三色同顺',
  [YakuId.YAKU_SANSE_TONGKE]: '三色同刻',
  [YakuId.YAKU_YIQITONGGUAN]: '一气通贯',
  [YakuId.YAKU_HUNLAOTOU]: '混老头',
  [YakuId.YAKU_XIAOSANYUAN]: '小三元',
  [YakuId.YAKU_SANANKE]: '三暗刻',
  [YakuId.YAKU_SANGANGZI]: '三杠子',
  [YakuId.YAKU_HUNYISE]: '混一色',
  [YakuId.YAKU_QUANDAIYAO]: '全带幺',
  [YakuId.YAKU_ERBEIKOU]: '二杯口',
  [YakuId.YAKU_QINGYISE]: '清一色',
  [YakuId.YAKU_LIUJU_MANGUAN]: '流局满贯',
  [YakuId.YAKU_TIANHE]: '天和',
  [YakuId.YAKU_DIHE]: '地和',
  [YakuId.YAKU_GUOSHI]: '国士无双',
  [YakuId.YAKU_DASANYUAN]: '大三元',
  [YakuId.YAKU_XIAOSIXI]: '小四喜',
  [YakuId.YAKU_ZIYISE]: '字一色',
  [YakuId.YAKU_SIANKE]: '四暗刻',
  [YakuId.YAKU_QINGLAOTOU]: '清老头',
  [YakuId.YAKU_LVYISE]: '绿一色',
  [YakuId.YAKU_SIGANGZI]: '四杠子',
  [YakuId.YAKU_JIULIAN]: '九莲宝灯',
  [YakuId.YAKU_DASIXI]: '大四喜',
  [YakuId.YAKU_GUOSHI_13]: '国士无双十三面',
  [YakuId.YAKU_CHUNZHENG_JIULIAN]: '纯正九莲宝灯',
  [YakuId.YAKU_SIANKE_DANQI]: '四暗刻单骑',
};

export function yakuName(yaku: YakuId): string {
  return YAKU_NAMES[yaku] ?? `番种#${yaku}`;
}

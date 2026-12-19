import { CommonProto, tileName, tileNameFromKind, windName } from '@mahjong-web/shared';

/**
 * 统一 WebP 美术资产路径映射表（全部复用自 KPL 离线转码后的 /assets/ 目录）
 */
export const BACKGROUNDS = {
  login: '/assets/backgrounds/school-gate.webp',
  lobby: '/assets/backgrounds/academy-panorama.webp',
  room: '/assets/backgrounds/classroom.webp',
  battle: '/assets/backgrounds/battle-silhouette.webp',
  tabletop25d: '/assets/backgrounds/mahjong-table-25d.webp',
  continent: '/assets/backgrounds/continent-far.webp',
} as const;

/** 原 KPL 客户端 Persona 潮酷漫画风大厅与战斗 UI 贴图 */
export const LOBBY_UI = {
  bg: '/assets/ui/lobby/lobby-bg.webp',
  btnTutorial: '/assets/ui/lobby/btn-tutorial.webp',
  btnRules: '/assets/ui/lobby/btn-rules.webp',
  btnArchives: '/assets/ui/lobby/btn-archives.webp',
  btnCards: '/assets/ui/lobby/btn-cards.webp',
  btnFriend: '/assets/ui/lobby/btn-friend.webp',
  btnStart: '/assets/ui/lobby/btn-start.webp',
  btnShop: '/assets/ui/lobby/btn-shop.webp',
  btnBag: '/assets/ui/lobby/btn-bag.webp',
  btnFriends: '/assets/ui/lobby/btn-friends.webp',
  btnEvents: '/assets/ui/lobby/btn-events.webp',
  yakuGuide: '/assets/ui/lobby/yaku-guide.webp',
  mascotAimae: '/assets/characters/npc/datinge.webp',
} as const;

export const BATTLE_UI = {
  avatarFrame: '/assets/ui/battle/avatar-frame.webp',
  hpFrame: '/assets/ui/battle/hp-frame.webp',
  hpBlood: '/assets/ui/battle/hp-blood.webp',
  apFlame: '/assets/ui/battle/ap-flame.webp',
  quebi: '/assets/ui/battle/quebi.webp',
  outStamp: '/assets/characters/state/Lose/out.webp',
  emoteBubble: '/assets/characters/state/Emoji/biaoqingbaoqipao.webp',
  tutorialHand: '/assets/ui/battle/tutorial-hand.webp',
  npcTeaching: '/assets/characters/npc/teaching.webp',
  discardHandFrames: [
    '/assets/ui/battle/discard-hand-0.webp',
    '/assets/ui/battle/discard-hand-1.webp',
    '/assets/ui/battle/discard-hand-2.webp',
    '/assets/ui/battle/discard-hand-3.webp',
    '/assets/ui/battle/discard-hand-4.webp',
    '/assets/ui/battle/discard-hand-5.webp',
    '/assets/ui/battle/discard-hand-6.webp',
    '/assets/ui/battle/discard-hand-7.webp',
  ],
} as const;

export interface HeroArtBundle {
  avatar: string;
  avatarDead: string;
  portraitHalf: string;
  portraitCard: string;
  loseIllustration: string;
  accentColor: string;
  academyTag: string;
}

const HERO_ART_MAP: Record<number, HeroArtBundle> = {
  1: {
    avatar: '/assets/characters/avatar/txxiaoyao.webp',
    avatarDead: '/assets/characters/avatar/txgeda/txxiaoyao_die.webp',
    portraitHalf: '/assets/characters/state/dating/xiaoyao-half.webp',
    portraitCard: '/assets/characters/portrait/ypxiaoyao.webp',
    loseIllustration: '/assets/characters/state/Lose/losexiaoyao.webp',
    accentColor: '#ef4444',
    academyTag: '烈焰学院 · 川麻定缺',
  },
  2: {
    avatar: '/assets/characters/avatar/txxijin.webp',
    avatarDead: '/assets/characters/avatar/txgeda/txxijin_die.webp',
    portraitHalf: '/assets/characters/state/dating/xijin-half.webp',
    portraitCard: '/assets/characters/portrait/ypxijin.webp',
    loseIllustration: '/assets/characters/state/Lose/losexijin.webp',
    accentColor: '#38bdf8',
    academyTag: '观澜学院 · 闽麻炼金',
  },
  3: {
    avatar: '/assets/characters/avatar/txgeda.webp',
    avatarDead: '/assets/characters/avatar/txgeda/txgeda_die.webp',
    portraitHalf: '/assets/characters/state/dating/geda-half.webp',
    portraitCard: '/assets/characters/portrait/ypgeda.webp',
    loseIllustration: '/assets/characters/state/Lose/losegeda.webp',
    accentColor: '#f59e0b',
    academyTag: '山鸣学院 · 贵州捉鸡',
  },
  4: {
    avatar: '/assets/characters/avatar/txling.webp',
    avatarDead: '/assets/characters/avatar/txgeda/txling_die.webp',
    portraitHalf: '/assets/characters/state/dating/mio-half.webp',
    portraitCard: '/assets/characters/portrait/ypling.webp',
    loseIllustration: '/assets/characters/state/Lose/loseling.webp',
    accentColor: '#34d399',
    academyTag: '静水学院 · 日麻立直',
  },
  5: {
    avatar: '/assets/characters/avatar/txaimae.webp',
    avatarDead: '/assets/characters/avatar/txgeda/txaimae_die.webp',
    portraitHalf: '/assets/characters/npc/datinge.webp',
    portraitCard: '/assets/characters/npc/normal.webp',
    loseIllustration: '/assets/characters/state/Lose/loseame.webp',
    accentColor: '#a78bfa',
    academyTag: '学院陪练 · 爱麻鹅',
  },
};

export function getHeroArt(heroId: number): HeroArtBundle {
  return HERO_ART_MAP[heroId] ?? HERO_ART_MAP[5]!;
}

/** 20 张技能卡 WebP 路径映射（ID 1~20） */
const CARD_ART_MAP: Record<number, string> = {
  1: '/assets/skillcards/mou1.webp',
  2: '/assets/skillcards/mou2.webp',
  3: '/assets/skillcards/mou3.webp',
  4: '/assets/skillcards/mou4.webp',
  5: '/assets/skillcards/zhan1.webp',
  6: '/assets/skillcards/zhan2.webp',
  7: '/assets/skillcards/zhan3.webp',
  8: '/assets/skillcards/zhan4.webp',
  9: '/assets/skillcards/yu1.webp',
  10: '/assets/skillcards/yu2.webp',
  11: '/assets/skillcards/yu3.webp',
  12: '/assets/skillcards/yu4.webp',
  13: '/assets/skillcards/yun1.webp',
  14: '/assets/skillcards/yun2.webp',
  15: '/assets/skillcards/yun3.webp',
  16: '/assets/skillcards/yun4.webp',
  17: '/assets/skillcards/sheng1.webp',
  18: '/assets/skillcards/sheng2.webp',
  19: '/assets/skillcards/sheng3.webp',
  20: '/assets/skillcards/sheng4.webp',
};

export type SkillCardSchoolKey = 'mou' | 'zhan' | 'yu' | 'yun' | 'sheng';

/** 标准化技能卡空白底图模板（由 Nano Banana 生成，文字与数值层由前端动态填充） */
export const SKILL_CARD_TEMPLATES: Record<SkillCardSchoolKey, string> = {
  mou: '/assets/skillcards/templates/tpl-mou.webp',
  zhan: '/assets/skillcards/templates/tpl-zhan.webp',
  yu: '/assets/skillcards/templates/tpl-yu.webp',
  yun: '/assets/skillcards/templates/tpl-yun.webp',
  sheng: '/assets/skillcards/templates/tpl-sheng.webp',
};

export function getSkillCardTemplateArt(school: SkillCardSchoolKey): string {
  return SKILL_CARD_TEMPLATES[school] ?? SKILL_CARD_TEMPLATES.mou;
}

/** 使用 Nano Banana 高精 WebP 的卡牌 ID（其余 14 张暂用同规范漫画波普矢量插画 SVG，可随时无缝替换） */
const RASTER_CARD_ART_IDS = new Set([1, 2, 3, 4, 5, 15]);

/** 每张技能卡专属无字插画（1..20，统一 4:3 漫画波普风，存放在 /assets/skillcards/art/card-XX.{webp,svg}） */
export function getSkillCardIllustrationArt(cardId: number): string {
  const clamped = Math.max(1, Math.min(20, Math.floor(cardId) || 1));
  const ext = RASTER_CARD_ART_IDS.has(clamped) ? 'webp' : 'svg';
  return `/assets/skillcards/art/card-${String(clamped).padStart(2, '0')}.${ext}`;
}

export function getSkillCardArt(cardId: number): string {
  return CARD_ART_MAP[cardId] ?? '/assets/skillcards/cbmou.webp';
}

/** 英雄技能图标（激活态 1-* / 置灰态 2-*） */
const HERO_SKILL_ICON_BASE: Record<number, string> = {
  1001: 'xytiaoshi',
  1002: 'xydingque',
  1003: 'xyxiongbian',
  1101: 'xjaipin',
  1102: 'xjduojin',
  1103: 'xjlianjin',
  1201: 'gdchongfengji',
  1202: 'gdfanji',
  1203: 'gdshengdan',
  1301: 'lingwuhui',
  1302: 'lingqingbai',
  1303: 'linglizhi',
};

export function getHeroSkillIcon(skillId: number, active: boolean): string | null {
  const base = HERO_SKILL_ICON_BASE[skillId];
  if (!base) return null;
  return `/assets/icons/skills/${active ? '1' : '2'}-${base}.webp`;
}

/** 状态图标 */
export function getStatusIcon(type: CommonProto.StatusType, targetSuit?: CommonProto.Suit): string {
  switch (type) {
    case CommonProto.StatusType.STATUS_JINGU:
      return '/assets/icons/states/stjingu.webp';
    case CommonProto.StatusType.STATUS_KANGFEN:
      return '/assets/icons/states/stkangfen.webp';
    case CommonProto.StatusType.STATUS_HUDUN:
      return '/assets/icons/states/sthudun.webp';
    case CommonProto.StatusType.STATUS_JINSHEN:
      return '/assets/icons/states/stjinshen.webp';
    case CommonProto.StatusType.STATUS_YUSHENG:
      return '/assets/icons/states/styusheng.webp';
    case CommonProto.StatusType.STATUS_YISHANG:
      return '/assets/icons/states/styishang.webp';
    case CommonProto.StatusType.STATUS_CHENGSHANG:
      return '/assets/icons/states/stchengshang.webp';
    case CommonProto.StatusType.STATUS_SAFEBOX:
      return '/assets/icons/states/stsafebox.webp';
    case CommonProto.StatusType.STATUS_BUDUI:
      return '/assets/icons/states/stbudui.webp';
    case CommonProto.StatusType.STATUS_DUIDE:
      return '/assets/icons/states/stduide.webp';
    case CommonProto.StatusType.STATUS_RIICHI:
    case CommonProto.StatusType.STATUS_HAND_LOCK:
      return '/assets/icons/states/stlizhi.webp';
    case CommonProto.StatusType.STATUS_QUE_SUIT:
      if (targetSuit === CommonProto.Suit.SUIT_WAN) return '/assets/icons/states/wan-F.webp';
      if (targetSuit === CommonProto.Suit.SUIT_TONG) return '/assets/icons/states/tong-F.webp';
      if (targetSuit === CommonProto.Suit.SUIT_TIAO) return '/assets/icons/states/tiao-F.webp';
      return '/assets/icons/states/wan-F.webp';
    default:
      return '/assets/icons/states/stbudui.webp';
  }
}

export function getTileArt(tile: Pick<CommonProto.Tile, 'suit' | 'rank' | 'tileId'> | undefined): string {
  return encodeURI(`/assets/tiles/${tileName(tile)}.webp`);
}

export function getTileArtByKind(kindIndex: number): string {
  return encodeURI(`/assets/tiles/${tileNameFromKind(kindIndex)}.webp`);
}

export function getTileBackArt(): string {
  return encodeURI('/assets/tiles/牌背.webp');
}

export function getWindIcon(wind: CommonProto.Wind): string {
  const name = windName(wind);
  if (name === '东' || name === '南' || name === '西' || name === '北') {
    return encodeURI(`/assets/icons/winds/${name}.webp`);
  }
  return encodeURI('/assets/icons/winds/东.webp');
}

export function getEmoteArt(heroId: number, emoteId: number): string {
  const idx = String(Math.max(1, Math.min(9, emoteId))).padStart(2, '0');
  const folder =
    heroId === 1
      ? ['emojixiaoyao', 'xiaoyao']
      : heroId === 2
        ? ['emojixijin', 'xijin']
        : heroId === 4
          ? ['emojiling', 'ling']
          : ['emojigeda', 'geda'];
  return `/assets/characters/state/Emoji/${folder[0]}/${folder[1]}_${idx}.webp`;
}

export type CutInEventKind = 'chi' | 'pon' | 'kan' | 'ron' | 'tsumo' | 'skill';

/** 获取角色专属动漫切入立绘（复用 KPL Hit/hit* 目录全部 40 张立绘） */
export function getHitCutInArt(heroId: number, kind: CutInEventKind, heroSkillId?: number): string | null {
  const suffix =
    heroId === 1
      ? 'xiaoyao'
      : heroId === 2
        ? 'xijin'
        : heroId === 3
          ? 'geda'
          : heroId === 4
            ? 'ling'
            : 'ame';
  const dir = `/assets/characters/state/Hit/hit${suffix}`;

  if (kind === 'chi') return `${dir}/chi${suffix}.webp`;
  if (kind === 'pon') return `${dir}/peng${suffix}.webp`;
  if (kind === 'kan') return `${dir}/gang${suffix}.webp`;
  if (kind === 'ron') return `${dir}/hu${suffix}.webp`;
  if (kind === 'tsumo') return `${dir}/zimo${suffix}.webp`;

  // 英雄专属技能立绘映射
  const skillPrefixMap: Record<number, string> = {
    1001: 'ts', // 小幺·挑食
    1002: 'dq', // 小幺·定缺
    1003: 'xb', // 小幺·雄辩
    1101: 'ap', // 汐金·爱拼才会赢
    1102: 'dj', // 汐金·夺金
    1103: 'lj', // 汐金·炼金
    1201: 'cfj', // 咯哒·冲锋鸡
    1202: 'fj', // 咯哒·翻鸡
    1203: 'sd', // 咯哒·生蛋
    1301: 'wh', // 澪·无悔
    1302: 'qb', // 澪·清白
    1303: 'lz', // 澪·立直
    1401: 'rx', // 爱麻鹅·瑞雪
    1402: 'wz', // 爱麻鹅·稳重
    1403: 'hg', // 爱麻鹅·回购
  };
  if (heroSkillId && skillPrefixMap[heroSkillId]) {
    return `${dir}/${skillPrefixMap[heroSkillId]}${suffix}.webp`;
  }
  return null;
}

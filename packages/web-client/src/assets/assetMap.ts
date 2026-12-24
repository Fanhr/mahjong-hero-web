import { CommonProto, tileName, tileNameFromKind, windName } from '@mahjong-web/shared';
import { assetUrl } from '../config/env.js';
import { getHeroLore } from '../data/heroLore.js';

/**
 * 统一 WebP 美术资产路径映射表（自动适配本地 / 与 GitHub Pages 子路径）
 */
export const BACKGROUNDS = {
  login: assetUrl('/assets/backgrounds/school-gate.webp'),
  lobby: assetUrl('/assets/backgrounds/academy-panorama.webp'),
  room: assetUrl('/assets/backgrounds/classroom.webp'),
  battle: assetUrl('/assets/backgrounds/battle-silhouette.webp'),
  battleClubroom: assetUrl('/assets/backgrounds/battle-clubroom-bg.webp'),
  tabletop25d: assetUrl('/assets/backgrounds/mahjong-table-25d.webp'),
  tabletopConceptA: assetUrl('/assets/backgrounds/table-concept-a-top.webp'),
  continent: assetUrl('/assets/backgrounds/continent-far.webp'),
} as const;

/** 原 KPL 客户端 Persona 潮酷漫画风大厅与战斗 UI 贴图 */
export const LOBBY_UI = {
  bg: assetUrl('/assets/ui/lobby/lobby-bg.webp'),
  btnTutorial: assetUrl('/assets/ui/lobby/btn-tutorial.webp'),
  btnRules: assetUrl('/assets/ui/lobby/btn-rules.webp'),
  btnArchives: assetUrl('/assets/ui/lobby/btn-archives.webp'),
  btnCards: assetUrl('/assets/ui/lobby/btn-cards.webp'),
  btnFriend: assetUrl('/assets/ui/lobby/btn-friend.webp'),
  btnStart: assetUrl('/assets/ui/lobby/btn-start.webp'),
  btnShop: assetUrl('/assets/ui/lobby/btn-shop.webp'),
  btnBag: assetUrl('/assets/ui/lobby/btn-bag.webp'),
  btnFriends: assetUrl('/assets/ui/lobby/btn-friends.webp'),
  btnEvents: assetUrl('/assets/ui/lobby/btn-events.webp'),
  yakuGuide: assetUrl('/assets/ui/lobby/yaku-guide.webp'),
  mascotAimae: assetUrl('/assets/characters/npc/datinge.webp'),
} as const;

/** 原 KPL 客户端 Persona 5 Royal 风格加载/匹配美术 */
export const P5_UI = {
  loadingBg: assetUrl('/assets/ui/p5/p5-loading-bg.webp'),
  loadingBar: assetUrl('/assets/ui/p5/p5-loading-bar.webp'),
  loadingMascot: assetUrl('/assets/ui/p5/p5-loading-mascot.webp'),
} as const;

export const BATTLE_UI = {
  avatarFrame: assetUrl('/assets/ui/battle/avatar-frame.webp'),
  compassBezel: assetUrl('/assets/ui/battle/compass-brass-bezel.webp'),
  cornerSlash: assetUrl('/assets/ui/battle/corner-slash-accent.webp'),
  tileHandShell: assetUrl('/assets/ui/battle/tile-hand-shell.webp'),
  tileHandBackShell: assetUrl('/assets/ui/battle/tile-hand-back-shell.webp'),
  tileFlatShell: assetUrl('/assets/ui/battle/tile-flat-shell.webp'),
  tileFlatBackShell: assetUrl('/assets/ui/battle/tile-flat-back-shell.webp'),
  hpFrame: assetUrl('/assets/ui/battle/hp-frame.webp'),
  hpBlood: assetUrl('/assets/ui/battle/hp-blood.webp'),
  apFlame: assetUrl('/assets/ui/battle/ap-flame.webp'),
  quebi: assetUrl('/assets/ui/battle/quebi.webp'),
  outStamp: assetUrl('/assets/characters/state/Lose/out.webp'),
  emoteBubble: assetUrl('/assets/characters/state/Emoji/biaoqingbaoqipao.webp'),
  tutorialHand: assetUrl('/assets/ui/battle/tutorial-hand.webp'),
  npcTeaching: assetUrl('/assets/characters/npc/teaching.webp'),
  discardHandFrames: [
    assetUrl('/assets/ui/battle/discard-hand-0.webp'),
    assetUrl('/assets/ui/battle/discard-hand-1.webp'),
    assetUrl('/assets/ui/battle/discard-hand-2.webp'),
    assetUrl('/assets/ui/battle/discard-hand-3.webp'),
    assetUrl('/assets/ui/battle/discard-hand-4.webp'),
    assetUrl('/assets/ui/battle/discard-hand-5.webp'),
    assetUrl('/assets/ui/battle/discard-hand-6.webp'),
    assetUrl('/assets/ui/battle/discard-hand-7.webp'),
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
    avatar: assetUrl('/assets/characters/avatar/txxiaoyao.webp'),
    avatarDead: assetUrl('/assets/characters/avatar/txgeda/txxiaoyao_die.webp'),
    portraitHalf: assetUrl('/assets/characters/state/dating/xiaoyao-half.webp'),
    portraitCard: assetUrl('/assets/characters/portrait/ypxiaoyao.webp'),
    loseIllustration: assetUrl('/assets/characters/state/Lose/losexiaoyao.webp'),
    accentColor: '#ef4444',
    academyTag: getHeroLore(1).academyTag,
  },
  2: {
    avatar: assetUrl('/assets/characters/avatar/txxijin.webp'),
    avatarDead: assetUrl('/assets/characters/avatar/txgeda/txxijin_die.webp'),
    portraitHalf: assetUrl('/assets/characters/state/dating/xijin-half.webp'),
    portraitCard: assetUrl('/assets/characters/portrait/ypxijin.webp'),
    loseIllustration: assetUrl('/assets/characters/state/Lose/losexijin.webp'),
    accentColor: '#38bdf8',
    academyTag: getHeroLore(2).academyTag,
  },
  3: {
    avatar: assetUrl('/assets/characters/avatar/txgeda.webp'),
    avatarDead: assetUrl('/assets/characters/avatar/txgeda/txgeda_die.webp'),
    portraitHalf: assetUrl('/assets/characters/state/dating/geda-half.webp'),
    portraitCard: assetUrl('/assets/characters/portrait/ypgeda.webp'),
    loseIllustration: assetUrl('/assets/characters/state/Lose/losegeda.webp'),
    accentColor: '#f59e0b',
    academyTag: getHeroLore(3).academyTag,
  },
  4: {
    avatar: assetUrl('/assets/characters/avatar/txling.webp'),
    avatarDead: assetUrl('/assets/characters/avatar/txgeda/txling_die.webp'),
    portraitHalf: assetUrl('/assets/characters/state/dating/mio-half.webp'),
    portraitCard: assetUrl('/assets/characters/portrait/ypling.webp'),
    loseIllustration: assetUrl('/assets/characters/state/Lose/loseling.webp'),
    accentColor: '#34d399',
    academyTag: getHeroLore(4).academyTag,
  },
  5: {
    avatar: assetUrl('/assets/characters/avatar/txaimae.webp'),
    avatarDead: assetUrl('/assets/characters/avatar/txgeda/txaimae_die.webp'),
    portraitHalf: assetUrl('/assets/characters/npc/datinge.webp'),
    portraitCard: assetUrl('/assets/characters/npc/normal.webp'),
    loseIllustration: assetUrl('/assets/characters/state/Lose/loseame.webp'),
    accentColor: '#a78bfa',
    academyTag: getHeroLore(5).academyTag,
  },
};

export function getHeroArt(heroId: number): HeroArtBundle {
  return HERO_ART_MAP[heroId] ?? HERO_ART_MAP[5]!;
}

/** 20 张技能卡 WebP 路径映射（ID 1~20） */
const CARD_ART_MAP: Record<number, string> = {
  1: assetUrl('/assets/skillcards/mou1.webp'),
  2: assetUrl('/assets/skillcards/mou2.webp'),
  3: assetUrl('/assets/skillcards/mou3.webp'),
  4: assetUrl('/assets/skillcards/mou4.webp'),
  5: assetUrl('/assets/skillcards/zhan1.webp'),
  6: assetUrl('/assets/skillcards/zhan2.webp'),
  7: assetUrl('/assets/skillcards/zhan3.webp'),
  8: assetUrl('/assets/skillcards/zhan4.webp'),
  9: assetUrl('/assets/skillcards/yu1.webp'),
  10: assetUrl('/assets/skillcards/yu2.webp'),
  11: assetUrl('/assets/skillcards/yu3.webp'),
  12: assetUrl('/assets/skillcards/yu4.webp'),
  13: assetUrl('/assets/skillcards/yun1.webp'),
  14: assetUrl('/assets/skillcards/yun2.webp'),
  15: assetUrl('/assets/skillcards/yun3.webp'),
  16: assetUrl('/assets/skillcards/yun4.webp'),
  17: assetUrl('/assets/skillcards/sheng1.webp'),
  18: assetUrl('/assets/skillcards/sheng2.webp'),
  19: assetUrl('/assets/skillcards/sheng3.webp'),
  20: assetUrl('/assets/skillcards/sheng4.webp'),
};

export type SkillCardSchoolKey = 'mou' | 'zhan' | 'yu' | 'yun' | 'sheng';

/** 标准化技能卡空白底图模板（由 Nano Banana 生成，文字与数值层由前端动态填充） */
export const SKILL_CARD_TEMPLATES: Record<SkillCardSchoolKey, string> = {
  mou: assetUrl('/assets/skillcards/templates/tpl-mou.webp'),
  zhan: assetUrl('/assets/skillcards/templates/tpl-zhan.webp'),
  yu: assetUrl('/assets/skillcards/templates/tpl-yu.webp'),
  yun: assetUrl('/assets/skillcards/templates/tpl-yun.webp'),
  sheng: assetUrl('/assets/skillcards/templates/tpl-sheng.webp'),
};

export function getSkillCardTemplateArt(school: SkillCardSchoolKey): string {
  return SKILL_CARD_TEMPLATES[school] ?? SKILL_CARD_TEMPLATES.mou;
}

/** 每张技能卡专属无字插画（1..20，统一 4:3 漫画波普风 WebP，存放在 /assets/skillcards/art/card-XX.webp） */
export function getSkillCardIllustrationArt(cardId: number): string {
  const clamped = Math.max(1, Math.min(20, Math.floor(cardId) || 1));
  return assetUrl(`/assets/skillcards/art/card-${String(clamped).padStart(2, '0')}.webp`);
}

export function getSkillCardArt(cardId: number): string {
  return CARD_ART_MAP[cardId] ?? assetUrl('/assets/skillcards/cbmou.webp');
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
  return assetUrl(`/assets/icons/skills/${active ? '1' : '2'}-${base}.webp`);
}

/** 状态图标 */
export function getStatusIcon(type: CommonProto.StatusType, targetSuit?: CommonProto.Suit): string {
  switch (type) {
    case CommonProto.StatusType.STATUS_JINGU:
      return assetUrl('/assets/icons/states/stjingu.webp');
    case CommonProto.StatusType.STATUS_KANGFEN:
      return assetUrl('/assets/icons/states/stkangfen.webp');
    case CommonProto.StatusType.STATUS_HUDUN:
      return assetUrl('/assets/icons/states/sthudun.webp');
    case CommonProto.StatusType.STATUS_JINSHEN:
      return assetUrl('/assets/icons/states/stjinshen.webp');
    case CommonProto.StatusType.STATUS_YUSHENG:
      return assetUrl('/assets/icons/states/styusheng.webp');
    case CommonProto.StatusType.STATUS_YISHANG:
      return assetUrl('/assets/icons/states/styishang.webp');
    case CommonProto.StatusType.STATUS_CHENGSHANG:
      return assetUrl('/assets/icons/states/stchengshang.webp');
    case CommonProto.StatusType.STATUS_SAFEBOX:
      return assetUrl('/assets/icons/states/stsafebox.webp');
    case CommonProto.StatusType.STATUS_BUDUI:
      return assetUrl('/assets/icons/states/stbudui.webp');
    case CommonProto.StatusType.STATUS_DUIDE:
      return assetUrl('/assets/icons/states/stduide.webp');
    case CommonProto.StatusType.STATUS_RIICHI:
    case CommonProto.StatusType.STATUS_HAND_LOCK:
      return assetUrl('/assets/icons/states/stlizhi.webp');
    case CommonProto.StatusType.STATUS_QUE_SUIT:
      if (targetSuit === CommonProto.Suit.SUIT_WAN) return assetUrl('/assets/icons/states/wan-F.webp');
      if (targetSuit === CommonProto.Suit.SUIT_TONG) return assetUrl('/assets/icons/states/tong-F.webp');
      if (targetSuit === CommonProto.Suit.SUIT_TIAO) return assetUrl('/assets/icons/states/tiao-F.webp');
      return assetUrl('/assets/icons/states/wan-F.webp');
    default:
      return assetUrl('/assets/icons/states/stbudui.webp');
  }
}

export function getTileArt(tile: Pick<CommonProto.Tile, 'suit' | 'rank' | 'tileId'> | undefined): string {
  return encodeURI(assetUrl(`/assets/tiles/${tileName(tile)}.webp`));
}

export function getTileArtByKind(kindIndex: number): string {
  return encodeURI(assetUrl(`/assets/tiles/${tileNameFromKind(kindIndex)}.webp`));
}

/** 一体化 3D 正交雕刻烘焙直立手牌贴图（零贴纸分层） */
export function getHandTileArt(tile: Pick<CommonProto.Tile, 'suit' | 'rank' | 'tileId'> | undefined): string {
  return encodeURI(assetUrl(`/assets/tiles/hand/${tileName(tile)}.webp`));
}

export function getHandTileArtByKind(kindIndex: number): string {
  return encodeURI(assetUrl(`/assets/tiles/hand/${tileNameFromKind(kindIndex)}.webp`));
}

/** 一体化 3D 正交雕刻烘焙平放瓷牌贴图（弹窗/结算/规则手册） */
export function getFlatTileArt(tile: Pick<CommonProto.Tile, 'suit' | 'rank' | 'tileId'> | undefined): string {
  return encodeURI(assetUrl(`/assets/tiles/flat/${tileName(tile)}.webp`));
}

export function getFlatTileArtByKind(kindIndex: number): string {
  return encodeURI(assetUrl(`/assets/tiles/flat/${tileNameFromKind(kindIndex)}.webp`));
}

export function getTileBackArt(): string {
  return encodeURI(assetUrl('/assets/tiles/牌背.webp'));
}

export function getWindIcon(wind: CommonProto.Wind): string {
  const name = windName(wind);
  if (name === '东' || name === '南' || name === '西' || name === '北') {
    return encodeURI(assetUrl(`/assets/icons/winds/${name}.webp`));
  }
  return encodeURI(assetUrl('/assets/icons/winds/东.webp'));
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
  return assetUrl(`/assets/characters/state/Emoji/${folder[0]}/${folder[1]}_${idx}.webp`);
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

  if (kind === 'chi') return assetUrl(`${dir}/chi${suffix}.webp`);
  if (kind === 'pon') return assetUrl(`${dir}/peng${suffix}.webp`);
  if (kind === 'kan') return assetUrl(`${dir}/gang${suffix}.webp`);
  if (kind === 'ron') return assetUrl(`${dir}/hu${suffix}.webp`);
  if (kind === 'tsumo') return assetUrl(`${dir}/zimo${suffix}.webp`);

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
    return assetUrl(`${dir}/${skillPrefixMap[heroSkillId]}${suffix}.webp`);
  }
  return null;
}

/** KPL 原版英雄高伤害 / 第一名全屏胜利视频（Web H.264 Main Profile + faststart） */
export const HERO_WIN_VIDEOS: Record<number, string> = {
  1: assetUrl('/assets/videos/xiaoyao-win.mp4'),
  2: assetUrl('/assets/videos/xijin-win.mp4'),
  3: assetUrl('/assets/videos/geda-win.mp4'),
  4: assetUrl('/assets/videos/ling-win.mp4'),
};

export function getHeroWinVideoUrl(heroId: number): string | null {
  return HERO_WIN_VIDEOS[heroId] ?? null;
}

/** KPL 原版荒牌流局过渡循环视频（静音轻量 H.264） */
export const DRAW_GAME_VIDEOS: readonly string[] = [
  assetUrl('/assets/videos/draw-0.mp4'),
  assetUrl('/assets/videos/draw-1.mp4'),
  assetUrl('/assets/videos/draw-2.mp4'),
  assetUrl('/assets/videos/draw-3.mp4'),
];

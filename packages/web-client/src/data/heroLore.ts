export interface HeroLoreEntry {
  heroId: number;
  name: string;
  academyName: string;
  academyTag: string;
  title: string;
  homeland: string;
  archetype: string;
  watermarkChar: string;
  difficulty: 1 | 2 | 3 | 4;
  combatSummary: string;
  quote: string;
  story: string;
}

export const PLAYABLE_HERO_IDS = [1, 2, 3, 4] as const;

export const HERO_LORE: Record<number, HeroLoreEntry> = {
  1: {
    heroId: 1,
    name: '小幺',
    academyName: '烈焰学院',
    academyTag: '烈焰学院 · 炽椒辩士',
    title: '炽椒辩士',
    homeland: '赤盆云雾郡 · 椒香老街',
    archetype: '疾攻强压',
    watermarkChar: '烈',
    difficulty: 2,
    combatSummary: '舍弃多余牵绊、专注速成牌势，擅长以高节奏攻势与开杠奇袭压制全场。',
    quote: '“废话少说，牌桌上的胜负就该像红锅一样滚烫痛快！”',
    story:
      '出身于雀知大陆西境的赤盆云雾郡。那里终年雾气缭绕、翠竹漫山，唯有茶肆里翻涌的红椒锅气与彻夜不歇的清脆雀牌声最是炽热。从小在老茶馆听书斗嘴长大的小幺，性格如红油般爽朗火爆，最讨厌拖泥带水的试探——对她而言，牌桌就像一场痛快的辩论，认准方向便果断舍去杂念，用最利落的节奏抢先点燃战局。来到麻神力攻学院后，她凭借干脆凌厉的打法迅速成为烈焰学院最具人气的风头人物。',
  },
  2: {
    heroId: 2,
    name: '汐金',
    academyName: '观澜学院',
    academyTag: '观澜学院 · 踏浪炼金师',
    title: '踏浪炼金师',
    homeland: '东溟红厝港 · 潮汐商埠',
    archetype: '幻变奇谋',
    watermarkChar: '澜',
    difficulty: 4,
    combatSummary: '以专属「金」牌为核心，擅长夺牌化形与奇招突袭，在风浪中反转牌局。',
    quote: '“风浪越大，成色越足——这手牌的命运，由我自己来点化。”',
    story:
      '来自雀知大陆东南临海的红厝古港。那里燕尾红瓦连绵入海，白日里商船迎着咸涩海风远航，入夜后灯火与工夫茶香映满潮头。生于航海世家的汐金，骨子里刻着海港儿女敢闯敢拼的胆魄，更迷恋将稀世牌灵熔炼重塑的「炼金术」。在她眼中，牌山如潮汐般瞬息万变，与其坐等风平浪静，不如主动踏浪抢占先机，把不起眼的普通手牌点化为扭转乾坤的奇牌。入读观澜学院以来，她始终是对手最难捉摸的牌桌魔术师。',
  },
  3: {
    heroId: 3,
    name: '咯哒',
    academyName: '山鸣学院',
    academyTag: '山鸣学院 · 千山晨鸣',
    title: '千山晨鸣',
    homeland: '翠岭千峰寨 · 雾谷梯田',
    archetype: '烈势爆发',
    watermarkChar: '鸣',
    difficulty: 1,
    combatSummary: '上手直爽、爆发惊人，围绕「幺鸡」与翻鸡增伤持续滚起伤害雪球。',
    quote: '“听见山谷里的第一声晨鸣了吗？别眨眼，我可要冲锋啦！”',
    story:
      '成长在雀知大陆南境层峦叠嶂的翠岭千峰寨。清晨第一声清亮啼鸣穿透云海梯田，寨子里的篝火与欢笑便会一路回荡在山谷之间。作为山鸣学院元气满满的先遣学姐，咯哒带着山野间最纯粹的朝气与一往无前的冲劲——她从不吝啬把热忱分给身边的伙伴，踏上牌桌时更是敢打敢冲，喜欢用石破天惊的先手攻势为整场对局定下基调。虽然偶尔会因太过冒进而挨上一记反击，但只要听见她爽朗的笑声，整张牌桌的气氛便瞬间沸腾起来。',
  },
  4: {
    heroId: 4,
    name: '澪',
    academyName: '静水学院',
    academyTag: '静水学院 · 澄镜守心',
    title: '澄镜守心',
    homeland: '雪见霜林社 · 静水庭院',
    archetype: '静守反杀',
    watermarkChar: '静',
    difficulty: 3,
    combatSummary: '崇尚纯粹门清与稳健防线，蓄势待发后以破釜沉舟的姿态一击制胜。',
    quote: '“心若澄镜，则杂念不生；待时机至，一击足以定局。”',
    story:
      '来自雀知大陆东北海雾深处的静水古庭。那里竹筒敲石、细雪落池，时间仿佛在青苔与明镜般的水面间悄然停驻。自幼修习古庭礼法与心镜之道的澪，行事沉静克制、极重分寸，从不轻易借助外力打乱手牌原本的澄澈秩序。人们常以为她只擅长滴水不漏的防守，却往往忽略了静水之下潜藏的凌厉剑意——一旦手牌臻于完美、决意亮出锋芒，她便会毫不犹豫押上自身气力，以无可动摇的专注终结整场牌局。',
  },
  5: {
    heroId: 5,
    name: '爱麻鹅',
    academyName: '麻神力攻学院',
    academyTag: '学院陪练 · 爱麻鹅',
    title: '首席陪练教官',
    homeland: '麻神力攻学院 · 教学礼堂',
    archetype: '稳健教学',
    watermarkChar: '鹅',
    difficulty: 1,
    combatSummary: '步步为营、稳扎稳打的学院实战教官。',
    quote: '“先打好基本功，再谈花哨的牌技哦~”',
    story:
      '麻神力攻学院最可靠的实战教官，常年驻守教学礼堂，陪伴每一位新生迈出雀知大陆的第一步。',
  },
};

export function getHeroLore(heroId: number): HeroLoreEntry {
  return HERO_LORE[heroId] ?? HERO_LORE[5]!;
}

export const LOBBY_HERO_STORAGE_KEY = 'mahjong_web_lobby_hero_v1';

export function isValidPlayableHeroId(id: number): boolean {
  return Number.isInteger(id) && id >= 1 && id <= 4;
}

export function loadSavedLobbyHeroId(
  storage?: Pick<Storage, 'getItem'> | null,
): number | null {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return null;
  try {
    const raw = target.getItem(LOBBY_HERO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return isValidPlayableHeroId(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLobbyHeroId(
  heroId: number,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  if (!isValidPlayableHeroId(heroId)) return;
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return;
  try {
    target.setItem(LOBBY_HERO_STORAGE_KEY, String(heroId));
  } catch {
    // ignore storage quota errors
  }
}

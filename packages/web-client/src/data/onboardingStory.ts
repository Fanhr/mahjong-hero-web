import { assetUrl } from '../config/env.js';

export type OnboardingFlow = 'intro' | 'traditional' | 'skill_cards' | 'hero' | 'graduation';

export type OnboardingMode = 'mandatory' | 'review';

export type OnboardingInitialPhase = 'intro' | 'graduation';

export type OnboardingChoice = 'beginner' | 'experienced' | 'review_traditional' | 'continue';

export type OnboardingPageKind =
  | 'dialogue'
  | 'nickname_input'
  | 'experience_choice'
  | 'traditional_summary'
  | 'hero_showcase'
  | 'battle_start'
  | 'graduation_end';

export type OnboardingVisualSceneId =
  | 'tiles_overview'
  | 'tiles_suits_honors'
  | 'turn_order'
  | 'draw_tile'
  | 'discard_tile'
  | 'draw_discard_cycle'
  | 'hand_melds_anatomy'
  | 'win_formula'
  | 'yaku_showcase'
  | 'meld_pon'
  | 'meld_chi'
  | 'meld_kan'
  | 'open_melds'
  | 'tenpai_explain'
  | 'ron_vs_tsumo'
  | 'queka_intro'
  | 'queka_schools'
  | 'ap_system'
  | 'card_shop'
  | 'card_reserve'
  | 'hero_obtained';

export interface OnboardingPage {
  id: number;
  flow: OnboardingFlow;
  kind: OnboardingPageKind;
  backgroundPath: string;
  visualScene?: OnboardingVisualSceneId;
  speakerName?: string;
  portraitPath?: string;
  dialogText: string;
  voiceFile?: string;
  showcaseHeroId?: 3 | 5;
}

export interface HeroShowcaseSkill {
  skillId: number;
  name: string;
  tag: string;
  effects: readonly string[];
}

export interface HeroShowcaseEntry {
  heroId: 3 | 5;
  name: string;
  academyLabel: string;
  difficulty: 1 | 2;
  accentHex: string;
  skills: readonly HeroShowcaseSkill[];
}

const CHAPTER_LABELS: Record<OnboardingFlow, string> = {
  intro: '序章 · 入学日',
  traditional: '基础篇 · 麻将入门',
  skill_cards: '学院篇 · 雀卡与雀灵',
  hero: '实战篇 · 伙伴登场',
  graduation: '毕业礼',
};

const BG = {
  continent: '/assets/backgrounds/continent-far.webp',
  silhouette: '/assets/backgrounds/battle-silhouette.webp',
  schoolGate: '/assets/backgrounds/school-gate.webp',
  academy: '/assets/backgrounds/academy-panorama.webp',
  classroom: '/assets/backgrounds/classroom.webp',
  battleTable: '/assets/backgrounds/battle-clubroom-bg.webp',
  heroObtained: '/assets/ui/lobby/lobby-bg.webp',
  lobbyPreview: '/assets/ui/lobby/lobby-bg.webp',
} as const;

const NPC = {
  happy: '/assets/characters/npc/happy.webp',
  think: '/assets/characters/npc/think.webp',
  normal: '/assets/characters/npc/normal.webp',
  teaching: '/assets/characters/npc/teaching.webp',
  gedaHalf: '/assets/characters/state/dating/geda-half.webp',
} as const;

export const HERO_SHOWCASE_DATA: Readonly<Record<3 | 5, HeroShowcaseEntry>> = {
  3: {
    heroId: 3,
    name: '咯哒',
    academyLabel: '山鸣学院 · 学姐搭档',
    difficulty: 2,
    accentHex: '#f59e0b',
    skills: [
      {
        skillId: 1201,
        name: '冲锋鸡',
        tag: '被动，无AP',
        effects: [
          '每局首张幺鸡（一条）打出时结算——若是你打出且未被副露响应，你立即对全场对手造成 6 点伤害；否则你自己承受 6 点。',
        ],
      },
      {
        skillId: 1203,
        name: '生蛋',
        tag: '被动，+1AP',
        effects: [
          '仅自己摸牌阶段摸到“鸡”或幺鸡时，立即 +1 AP。',
          '当你受到和牌伤害时，伤害来源每有一张“鸡”或幺鸡，自己受到的伤害 +6 点。',
          '当你打出的牌中有“鸡”或幺鸡，则伤害也 +6 点。',
        ],
      },
      {
        skillId: 1202,
        name: '翻鸡',
        tag: '主动，-1AP',
        effects: [
          '每局当你造成或受到和牌伤害后，你可以消耗 1 点 AP，随机确定一种牌面作为你的“鸡”，全局上限 5 张。',
        ],
      },
    ],
  },
  5: {
    heroId: 5,
    name: '爱麻鹅',
    academyLabel: '新生实战教官 · 陪练阵容',
    difficulty: 1,
    accentHex: '#a78bfa',
    skills: [
      {
        skillId: 1401,
        name: '瑞雪',
        tag: '主动，-1AP',
        effects: ['场上任意对手进行副露时，你可以消耗 1 点 AP，立即对副露者造成 3 点伤害。'],
      },
      {
        skillId: 1402,
        name: '稳重',
        tag: '被动，0AP',
        effects: ['当你和牌时，若本次和牌的番数 ≤ 3，你造成的和牌伤害 +6。'],
      },
      {
        skillId: 1403,
        name: '回购',
        tag: '主动，-1AP',
        effects: [
          '你可以消耗 1 点 AP，从手牌中选择 1 张牌，与自己弃牌堆中的 1 张牌交换（交换不可被鸣牌响应）。',
        ],
      },
    ],
  },
};

export const ONBOARDING_PAGES: readonly OnboardingPage[] = [
  // ============ Flow: intro (1–9) ============
  {
    id: 1,
    flow: 'intro',
    kind: 'dialogue',
    backgroundPath: BG.continent,
    dialogText: '雀知大陆，一片以麻将竞技决定荣誉的大陆。',
    voiceFile: '01_世界背景交代-1.m4a',
  },
  {
    id: 2,
    flow: 'intro',
    kind: 'dialogue',
    backgroundPath: BG.silhouette,
    dialogText: '在这里，牌手能够以和牌唤醒麻将神力，让一场牌局化为真正的战斗。',
    voiceFile: '02_世界背景交代-2.m4a',
  },
  {
    id: 3,
    flow: 'intro',
    kind: 'dialogue',
    backgroundPath: BG.schoolGate,
    dialogText: '而所有渴望登上牌道顶点的人，最终都会来到这里——麻神力攻学院。',
    voiceFile: '03_世界背景交代-3.m4a',
  },
  {
    id: 4,
    flow: 'intro',
    kind: 'dialogue',
    backgroundPath: BG.academy,
    dialogText: '今天，是麻神力攻学院的新生开放日。',
    voiceFile: '04_玩家入学.m4a',
  },
  {
    id: 5,
    flow: 'intro',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.happy,
    dialogText: '欢迎欢迎！本鹅是你的入学引导员，带过好多好多届新生喔~',
    voiceFile: '05_NPC入场.m4a',
  },
  {
    id: 6,
    flow: 'intro',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.think,
    dialogText: '（闻闻）你的身上有一股不一样的味道，和初代雀神很像，你的名字是什么啊？',
    voiceFile: '06_NPC埋钩子-询问姓名.m4a',
  },
  {
    id: 7,
    flow: 'intro',
    kind: 'nickname_input',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.think,
    dialogText: '（闻闻）你的身上有一股不一样的味道，和初代雀神很像，你的名字是什么啊？',
  },
  {
    id: 8,
    flow: 'intro',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.normal,
    dialogText: '真是个好名字，我们学院已经很久没有雀神的诞生了，不知道小同学你的麻将水平如何呢？',
    voiceFile: '08_NPC询问麻将技术.m4a',
  },
  {
    id: 9,
    flow: 'intro',
    kind: 'experience_choice',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.normal,
    dialogText: '真是个好名字，我们学院已经很久没有雀神的诞生了，不知道小同学你的麻将水平如何呢？',
    voiceFile: '09_跳出教程选择.m4a',
  },

  // ============ Flow: traditional (10–29) ============
  {
    id: 10,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.normal,
    dialogText: '没问题！每位厉害的牌手，都是从认识第一张麻将牌开始的。',
    voiceFile: '10_寒暄引入-1.m4a',
  },
  {
    id: 11,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.normal,
    dialogText: '接下来就由我带你认识麻将的基础规则吧！',
    voiceFile: '11_寒暄引入-2.m4a',
  },
  {
    id: 12,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'tiles_overview',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '来，先坐到牌桌前，我们先认识一下手里的这些牌。',
    voiceFile: '12_花色教程-1.m4a',
  },
  {
    id: 13,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'tiles_suits_honors',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText:
      '麻将牌分为两大类，数牌和字牌；这些带数字的，叫【数牌】，数字从1到9，分成三种花色：万、条、筒。而这些没有数字的，叫【字牌】。东、南、西、北是【风牌】，中、发、白是【箭牌】。',
    voiceFile: '13_花色教程-2.m4a',
  },
  {
    id: 14,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'turn_order',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText:
      '麻将由四个人一起打。你右边的是下家，左边的是上家，正对面的是对家。出牌按逆时针进行：轮到你，你打一张；然后是下家，再是对家、上家。战斗中打败这3个人才可以获胜哦~',
    voiceFile: '14_座位与顺序.m4a',
  },
  {
    id: 15,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'draw_tile',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '轮到你时，系统会给你发放一张牌，这称为摸牌。',
    voiceFile: '15_摸牌切牌-1.m4a',
  },
  {
    id: 16,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'discard_tile',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '现在你有14张牌，需要打出一张不需要的。这叫做切牌。',
    voiceFile: '16_摸牌切牌-2.m4a',
  },
  {
    id: 17,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'draw_discard_cycle',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '就是这样：摸一张、打一张，轮流进行，直到有人和牌。',
    voiceFile: '17_摸牌切牌-3.m4a',
  },
  {
    id: 18,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '接下来，我们来认识和牌的规则。',
    voiceFile: '18_胡牌教学-1.m4a',
  },
  {
    id: 19,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'hand_melds_anatomy',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText:
      '两张一模一样的牌，叫【对子】；三张一模一样的牌，叫【刻子】。同一种花色、数字连续的三张牌，叫【顺子】。注意，字牌不能组成顺子哦。四张一模一样的牌，叫【杠子】。后面的三个也统称为【面子】。',
    voiceFile: '19_胡牌教学-2.m4a',
  },
  {
    id: 20,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'win_formula',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '和牌的标准形状是：4 个面子，加 1 个对子。',
    voiceFile: '20_胡牌教学-3.m4a',
  },
  {
    id: 21,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'yaku_showcase',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '同样是和牌，牌型不同，价值也不一样～番数越高，牌型越难凑，也越强大。',
    voiceFile: '21_胡牌教学-4.m4a',
  },
  {
    id: 22,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '有时候你差一张牌就能组成面子，正好别人打了出来，这时你可以【吃、碰、杠】。',
    voiceFile: '22_吃碰杠教程-1.m4a',
  },
  {
    id: 23,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'meld_pon',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '当别人打的牌，和你手里的两张一样，可以【碰】，组成刻子。',
    voiceFile: '23_吃碰杠教程-2(碰).m4a',
  },
  {
    id: 24,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'meld_chi',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '只有上家打的牌，才能【吃】，用来组成顺子。',
    voiceFile: '24_吃碰杠教程-3(吃).m4a',
  },
  {
    id: 25,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'meld_kan',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '凑齐四张相同的牌，可以【杠】。杠了以后要补摸一张牌。',
    voiceFile: '25_吃碰杠教程-4(杠).m4a',
  },
  {
    id: 26,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'open_melds',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '吃碰杠能帮你更快凑齐面子，但也会亮出你的牌，用不用要看情况。',
    voiceFile: '26_吃碰杠教程-4(总结).m4a',
  },
  {
    id: 27,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'tenpai_explain',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText:
      '当你只差一张牌就能和牌，这个状态就叫【听牌】。你看，现在你有【2饼、3饼】，只要再来一张【1饼】或【4饼】，就能组成顺子和牌。系统会帮你标出你在等哪些牌，注意留意这个提示。',
    voiceFile: '27_听牌教程-1.m4a',
  },
  {
    id: 28,
    flow: 'traditional',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'ron_vs_tsumo',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText:
      '如果你等的牌是别人打出来的，你和了，这叫【荣和】，也叫【点炮和】。如果你等的牌是自己摸到的，这叫【自摸】。',
    voiceFile: '28_荣和和自摸-1.m4a',
  },
  {
    id: 29,
    flow: 'traditional',
    kind: 'traditional_summary',
    backgroundPath: BG.battleTable,
    speakerName: '爱麻鹅',
    portraitPath: NPC.happy,
    dialogText: '太棒了！传统麻将的基础，你已经全部掌握啦！接下来，就让我带你看看，我们这里的麻将，到底有什么不一样吧！',
    voiceFile: '29_传统教学小结.m4a',
  },

  // ============ Flow: skill_cards (30–37) ============
  {
    id: 30,
    flow: 'skill_cards',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.happy,
    dialogText: '原来是经验丰富的牌手！那传统规则就不多介绍了。',
    voiceFile: '30_寒喧引入-1.m4a',
  },
  {
    id: 31,
    flow: 'skill_cards',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.normal,
    dialogText: '但是在我们雀知大陆，不同的英雄、技能卡，都会彻底改变牌局！胡牌就等于伤害哦！一场战斗中，不断地攻击别人活到最后的才是赢家。',
    voiceFile: '31_寒喧引入-2.m4a',
  },
  {
    id: 32,
    flow: 'skill_cards',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    visualScene: 'queka_intro',
    speakerName: '爱麻鹅',
    portraitPath: NPC.happy,
    dialogText: '首先，我们来认识下技能卡，在这里我们称之为雀卡，传说是初代雀圣发明的帮助我们快速战斗的道具。',
    voiceFile: '32_雀卡教育引入.m4a',
  },
  {
    id: 33,
    flow: 'skill_cards',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    visualScene: 'queka_schools',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '雀卡分为“谋、战、御、运、生”五种类型，五大类别的雀卡各有千秋，在战斗中合理运用雀卡可以帮助我们更快地胡牌。',
    voiceFile: '33_雀卡认识-1(分类).m4a',
  },
  {
    id: 34,
    flow: 'skill_cards',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    visualScene: 'ap_system',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '使用雀卡也是需要代价的，在战斗中有一个重要的资产叫【雀灵(AP)】，在每回合的开始阶段都会自动获得 1 点雀灵，最多5点。',
    voiceFile: '34_雀卡认识-2(AP).m4a',
  },
  {
    id: 35,
    flow: 'skill_cards',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'card_shop',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '每局轮到你选择雀卡的时候，就可以从随机 3 张卡里选 1 张放进雀牌区；如果这三张都不是想要的就可以消耗1AP进行刷新。',
    voiceFile: '35_雀卡实战-1.m4a',
  },
  {
    id: 36,
    flow: 'skill_cards',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    visualScene: 'card_reserve',
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '选择的技能卡会放置在技能卡区哦，最多存3张~超过三张后可以选择替换。',
    voiceFile: '36_雀卡实战-3.m4a',
  },
  {
    id: 37,
    flow: 'skill_cards',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    speakerName: '爱麻鹅',
    portraitPath: NPC.teaching,
    dialogText: '丰富的雀卡等着你之后在实战中探索，好好利用这些雀卡吧~',
    voiceFile: '37_总结.m4a',
  },

  // ============ Flow: hero (38–43) ============
  {
    id: 38,
    flow: 'hero',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.normal,
    dialogText: '好了好了！唠叨了这么多也累了，如果你想要成为雀圣，首先就要通过四大流派的考核，四大流派攻击风格各不相同，作为刚入学的新人选择第1个流派学习非常重要。',
    voiceFile: '38_寒暄引入-1.m4a',
  },
  {
    id: 39,
    flow: 'hero',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '爱麻鹅',
    portraitPath: NPC.normal,
    dialogText: '好消息，正好【山鸣流派】的学姐咯哒在这里！我带你去向她学习！',
    voiceFile: '39_寒暄引入-2.m4a',
  },
  {
    id: 40,
    flow: 'hero',
    kind: 'dialogue',
    backgroundPath: BG.classroom,
    speakerName: '咯哒',
    portraitPath: NPC.gedaHalf,
    dialogText: '你好啊，小同学！早早就听说来了一个很厉害的人物！终于让我见到你了！来吧，赶紧来一起进入战斗试试身手！我会帮助你的！',
    voiceFile: '40_咯哒入场.m4a',
  },
  {
    id: 41,
    flow: 'hero',
    kind: 'hero_showcase',
    backgroundPath: BG.battleTable,
    speakerName: '咯哒',
    showcaseHeroId: 3,
    dialogText: '我是咯哒！了解一下我的技能就开战吧！别担心，我会全程帮助你的。',
    voiceFile: '41_英雄技能教学.m4a',
  },
  {
    id: 42,
    flow: 'hero',
    kind: 'dialogue',
    backgroundPath: BG.battleTable,
    speakerName: '爱麻鹅',
    portraitPath: NPC.happy,
    dialogText: '借助学姐的力量进入战斗吧！试试能不能战胜我的3个好homie~他们也是有技能的哦~',
    voiceFile: '42_战斗引入.m4a',
  },
  {
    id: 43,
    flow: 'hero',
    kind: 'battle_start',
    backgroundPath: BG.battleTable,
    speakerName: '爱麻鹅',
    showcaseHeroId: 5,
    dialogText:
      '小tips，我们爱麻鹅的麻将技能专治“手痒”的——你一碰牌吃牌它就攻击你。主要靠又快又小的牌一口口磨你血，还能把丢掉的牌捡回来接着用，所以跟我们打别乱动、稳稳凑自己的牌就行。',
    voiceFile: '43_爱麻鹅技能介绍.m4a',
  },

  // ============ Flow: graduation (44–45) ============
  {
    id: 44,
    flow: 'graduation',
    kind: 'dialogue',
    backgroundPath: BG.heroObtained,
    visualScene: 'hero_obtained',
    speakerName: '爱麻鹅',
    portraitPath: NPC.happy,
    dialogText:
      '恭喜你！咯哒就是你的搭档啦~ 接下来就和她一起去麻神力攻战斗吧！相信你也注意到了，每打完一局，你的学分会上升，当你的学分修够了，其他学姐也会成为你的伙伴哦~',
    voiceFile: '44_完成结算.m4a',
  },
  {
    id: 45,
    flow: 'graduation',
    kind: 'graduation_end',
    backgroundPath: BG.lobbyPreview,
    speakerName: '爱麻鹅',
    portraitPath: NPC.happy,
    dialogText: '好了，新人小课堂到这里就结束了，但我还会一直陪伴你，有什么问题随时找我，接下来请尽情的去战斗吧！',
    voiceFile: '45_新手结算.m4a',
  },
];

const PAGE_BY_ID = new Map<number, OnboardingPage>(ONBOARDING_PAGES.map((page) => [page.id, page]));

export function getOnboardingPage(id: number): OnboardingPage | null {
  return PAGE_BY_ID.get(id) ?? null;
}

export function getInitialOnboardingPageId(phase: OnboardingInitialPhase): number {
  return phase === 'graduation' ? 44 : 1;
}

export function getOnboardingChapterLabel(flow: OnboardingFlow): string {
  return CHAPTER_LABELS[flow];
}

export function getOnboardingProgressPct(pageId: number): number {
  const total = ONBOARDING_PAGES.length;
  const clamped = Math.max(1, Math.min(total, Math.floor(pageId) || 1));
  return Math.round((clamped / total) * 100);
}

export function getOnboardingVoiceUrl(page: Pick<OnboardingPage, 'voiceFile'> | null | undefined): string | null {
  if (!page?.voiceFile) return null;
  return encodeURI(assetUrl(`/assets/audio/tutorial/${page.voiceFile}`));
}

export function getNextOnboardingPageId(
  currentId: number,
  opts?: { mode?: OnboardingMode; choice?: OnboardingChoice },
): number | null {
  if (!PAGE_BY_ID.has(currentId)) return null;
  const mode = opts?.mode ?? 'mandatory';

  if (currentId === 6) {
    return mode === 'review' ? 8 : 7;
  }
  if (currentId === 7) {
    return 8;
  }
  if (currentId === 9) {
    if (opts?.choice === 'beginner') return 10;
    if (opts?.choice === 'experienced') return 30;
    return null;
  }
  if (currentId === 29) {
    if (opts?.choice === 'review_traditional') return 10;
    if (opts?.choice === 'continue') return 31;
    return null;
  }
  if (currentId === 43 || currentId === 45) {
    return null;
  }
  return currentId + 1 <= ONBOARDING_PAGES.length ? currentId + 1 : null;
}

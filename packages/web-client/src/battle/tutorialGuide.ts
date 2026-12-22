import { CommonProto, GameStateProto, tileKindFromId } from '@mahjong-web/shared';

export interface TutorialIntroSlide {
  key: string;
  speaker: '爱麻鹅教官' | '咯哒学姐';
  speakerHeroId?: number;
  voiceUrl: string;
  voiceText: string;
}

export const TUTORIAL_INTRO_SLIDES: readonly TutorialIntroSlide[] = [
  {
    key: 'intro_geda',
    speaker: '咯哒学姐',
    speakerHeroId: 3,
    voiceUrl: '/assets/audio/tutorial/40_咯哒入场.m4a',
    voiceText: '你好啊，小同学！早早就听说来了一个很厉害的人物！终于让我见到你了！来吧，赶紧来一起进入战斗试试身手！我会帮助你的！',
  },
  {
    key: 'intro_battle',
    speaker: '爱麻鹅教官',
    voiceUrl: '/assets/audio/tutorial/42_战斗引入.m4a',
    voiceText: '借助学姐的力量进入战斗吧！试试能不能战胜我的3个好homie~他们也是有技能的哦~',
  },
];

export const TUTORIAL_SETTLE_VOICE = '/assets/audio/tutorial/44_完成结算.m4a';
export const TUTORIAL_SETTLE_TEXT =
  '恭喜你！咯哒就是你的搭档啦~ 接下来就和她一起去麻神力攻战斗吧！相信你也注意到了，每打完一局，你的学分会上升，当你的学分修够了，其他学姐也会成为你的伙伴哦~';

export const TUTORIAL_VOICE_FILES: readonly string[] = [
  '/assets/audio/tutorial/40_咯哒入场.m4a',
  '/assets/audio/tutorial/42_战斗引入.m4a',
  '/assets/audio/tutorial/44_完成结算.m4a',
  '/assets/audio/tutorial/35_雀卡实战-1.m4a',
  '/assets/audio/tutorial/36_雀卡实战-3.m4a',
  '/assets/audio/tutorial/15_摸牌切牌-1.m4a',
  '/assets/audio/tutorial/16_摸牌切牌-2.m4a',
  '/assets/audio/tutorial/34_雀卡认识-2(AP).m4a',
  '/assets/audio/tutorial/17_摸牌切牌-3.m4a',
  '/assets/audio/tutorial/43_爱麻鹅技能介绍.m4a',
  '/assets/audio/tutorial/33_雀卡认识-1(分类).m4a',
  '/assets/audio/tutorial/27_听牌教程-1.m4a',
  '/assets/audio/tutorial/31_寒喧引入-2.m4a',
  '/assets/audio/tutorial/41_英雄技能教学.m4a',
  '/assets/audio/tutorial/28_荣和和自摸-1.m4a',
  '/assets/audio/tutorial/37_总结.m4a',
  '/assets/audio/tutorial/25_吃碰杠教程-4(杠).m4a',
  '/assets/audio/tutorial/21_胡牌教学-4.m4a',
];

export interface TutorialStepGuide {
  /** 稳定步骤键（用于语音去重与收起态自动重展，如 r1_pick_card / r3_mark_safe） */
  stepKey: string;
  /** 说话人名称（爱麻鹅教官 / 咯哒学姐） */
  speaker: '爱麻鹅教官' | '咯哒学姐';
  /** 说话人头像英雄 ID（undefined 表示爱麻鹅教官教学图，3 表示咯哒头像） */
  speakerHeroId?: number;
  /** 原版新手语音文件（位于 /assets/audio/tutorial/，与 voiceText 逐字对应） */
  voiceUrl?: string;
  /** 与原版配音逐字一致的台词（有配音时作为主台词展示） */
  voiceText?: string;
  /** 所属教学轮次 1..6 */
  roundLabel: string;
  /** 清晰的操作步骤指令 */
  coachText: string;
  /** 明确引导玩家进行的动作类型 */
  actionKind:
    | 'pick_card'
    | 'skip_draw_card'
    | 'cast_reserve_card'
    | 'end_skill_phase'
    | 'mark_safe_tiles'
    | 'discard_tile'
    | 'self_kan'
    | 'tribute_offer'
    | 'hero_skill_activate'
    | 'hero_skill_skip'
    | 'respond_ron'
    | 'respond_pass'
    | 'tribute_decide_swap'
    | 'declare_tsumo';
  /** 允许的卡牌 ID（抽卡或施放备用卡） */
  targetCardId?: CommonProto.CardId;
  /** 技能弹窗内推荐勾选的手牌 tileId 列表（如 R1 我要重开选 1/4/7 万） */
  targetPayTileIds?: number[];
  /** 技能弹窗内推荐选择的目标座位（如 R5 早有防备对 A） */
  targetSeat?: number;
  /** 允许切出或上贡的目标 tileId（若精确 tileId 存在优先匹配，否则按 kind 兜底） */
  targetTileId?: number;
  targetTileKind?: number;
  /** 上贡决策阶段推荐接受的供牌 & 换出的手牌 */
  targetOfferTileId?: number;
  targetSwapOutTileId?: number;
}

/**
 * 1:1 对齐服务端 TutorialScriptGeda.cpp 的 6 轮咯哒新手实战强引导状态机：
 * 纯粹由权威 StateSync 推导当前应执行的引导步，断线重连/刷新页面也绝不会步序错位。
 */
export function resolveTutorialGuide(
  stateSync: GameStateProto.StateSync | null,
  matchMode: CommonProto.MatchMode,
): TutorialStepGuide | null {
  if (matchMode !== CommonProto.MatchMode.MATCH_MODE_TUTORIAL || !stateSync?.self || !stateSync.pending) {
    return null;
  }

  const self = stateSync.self;
  const pending = stateSync.pending;
  const pk = pending.kind;
  const PK = GameStateProto.PendingAction_Kind;

  if (pk === PK.PENDING_NONE) return null;

  const discards = self.discardTiles.length;
  const melds = self.melds.length;
  const hasCard = (cid: CommonProto.CardId) => self.holdCards.includes(cid);
  const hasTile = (tid: number) => self.handTiles.some((t) => t.tileId === tid);
  const hasKind = (k: number) => self.handTiles.some((t) => tileKindFromId(t.tileId) === k);

  // ---------------- R1 (discards = 0) ----------------
  if (discards === 0) {
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        stepKey: 'r1_pick_card',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/35_雀卡实战-1.m4a',
        voiceText: '每局轮到你选择雀卡的时候，就可以从随机 3 张卡里选 1 张放进雀牌区；如果这三张都不是想要的就可以消耗 1 AP 进行刷新。',
        roundLabel: '第 1 轮 · 雀卡换牌',
        coachText: '起手三张万牌较散，点击收入【我要重开】来换掉它们吧！',
        actionKind: 'pick_card',
        targetCardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
      };
    }
    if (pk === PK.PENDING_SKILL) {
      if (hasCard(CommonProto.CardId.CARD_WOYAO_CHONGKAI) && self.ap >= 2) {
        return {
          stepKey: 'r1_cast_card',
          speaker: '爱麻鹅教官',
          voiceUrl: '/assets/audio/tutorial/36_雀卡实战-3.m4a',
          voiceText: '选择的技能卡会放置在技能卡区哦，最多存 3 张~超过三张后可以选择替换。',
          roundLabel: '第 1 轮 · 施放雀卡',
          coachText: '点击右下角备用区的【我要重开】，勾选 一万、四万、七万 换三张新牌！',
          actionKind: 'cast_reserve_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
          targetPayTileIds: [0, 12, 24],
        };
      }
      return {
        stepKey: 'r1_end_skill',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/15_摸牌切牌-1.m4a',
        voiceText: '轮到你时，系统会给你发放一张牌，这称为摸牌。',
        roundLabel: '第 1 轮 · 进入摸牌',
        coachText: '换牌成功！手牌已接近条子清一色，点击【结束技能阶段】去摸牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        stepKey: 'r1_discard_ji',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/16_摸牌切牌-2.m4a',
        voiceText: '现在你有 14 张牌，需要打出一张不需要的。这叫做切牌。',
        roundLabel: '第 1 轮 · 咯哒冲锋鸡',
        coachText: '摸到幺鸡触发【生蛋】回 1 AP！现在打出最右侧【一条】体验【冲锋鸡】全场爆伤！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(75) ? 75 : undefined,
        targetTileKind: 18,
      };
    }
  }

  // ---------------- R2 (discards = 1) ----------------
  if (discards === 1) {
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        stepKey: 'r2_skip_draw',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/34_雀卡认识-2(AP).m4a',
        voiceText: '使用雀卡也是需要代价的，在战斗中有一个重要的资产叫【雀灵(AP)】，在每回合的开始阶段都会自动获得 1 点雀灵，最多 5 点。',
        roundLabel: '第 2 轮 · 积蓄 AP',
        coachText: '本轮先保留 AP 节奏，点击右上【跳过抽卡】直接进入下一阶段。',
        actionKind: 'skip_draw_card',
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        stepKey: 'r2_end_skill',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/17_摸牌切牌-3.m4a',
        voiceText: '就是这样：摸一张、打一张，轮流进行，直到有人和牌。',
        roundLabel: '第 2 轮 · 进入摸牌',
        coachText: '点击【结束技能阶段】摸入新牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        stepKey: 'r2_discard_west',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/43_爱麻鹅技能介绍.m4a',
        voiceText: '小tips，我们爱麻鹅的麻将技能专治"手痒"的——你一碰牌吃牌它就攻击你。主要靠又快又小的牌一口口磨你血，还能把丢掉的牌捡回来接着用，所以跟我们打别乱动、稳稳凑自己的牌就行。',
        roundLabel: '第 2 轮 · 整理听牌',
        coachText: '打出孤张【西】，让条子牌型进一步成型！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(116) ? 116 : undefined,
        targetTileKind: 29,
      };
    }
  }

  // ---------------- R3 (discards = 2 -> 安全牌教学 & 切四条) ----------------
  if (discards === 2) {
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        stepKey: 'r3_pick_card',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/33_雀卡认识-1(分类).m4a',
        voiceText: '雀卡分为“谋、战、御、运、生”五种类型，五大类别的雀卡各有千秋，在战斗中合理运用雀卡可以帮助我们更快地胡牌。',
        roundLabel: '第 3 轮 · 备用雀卡',
        coachText: '点击收入【我要验牌】放入备用区。',
        actionKind: 'pick_card',
        targetCardId: CommonProto.CardId.CARD_WOYAO_YANPAI,
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        stepKey: 'r3_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 进入安全牌教学',
        coachText: '点击【结束技能阶段】进入摸牌与安全牌标记教学。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      if (pending.canSetSafeTiles && self.safeTileIds.length < 4) {
        return {
          stepKey: 'r3_mark_safe',
          speaker: '爱麻鹅教官',
          roundLabel: '第 3 轮 · 安全牌教学',
          coachText: `请先点击手牌标记满 4 张安全牌（${self.safeTileIds.length}/4），保护关键牌不被对手偷换或验牌！`,
          actionKind: 'mark_safe_tiles',
        };
      }
      return {
        stepKey: 'r3_discard_4s',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/27_听牌教程-1.m4a',
        voiceText: '当你只差一张牌就能和牌，这个状态就叫【听牌】。你看，现在你有【2饼、3饼】，只要再来一张【1饼】或【4饼】，就能组成顺子和牌。系统会帮你标出你在等哪些牌，注意留意这个提示。',
        roundLabel: '第 3 轮 · 听牌切出',
        coachText: '安全牌已设满 4/4！现在切出【四条】进入听牌状态！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(85) ? 85 : undefined,
        targetTileKind: 21,
      };
    }
  }

  // ---------------- R3 后续响应 & R4 (discards = 3) ----------------
  if (discards === 3) {
    if (pk === PK.PENDING_TRIBUTE_OFFER) {
      return {
        stepKey: 'r3_tribute_offer',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/31_寒喧引入-2.m4a',
        voiceText: '但是在我们雀知大陆，不同的英雄、技能卡，都会彻底改变牌局！胡牌就等于伤害哦！一场战斗中，不断地攻击别人活到最后的才是赢家。',
        roundLabel: '第 3 轮 · 上贡教学',
        coachText: '爱麻鹅 A 自摸了！请点击手牌中的【红中】作为上贡牌交出。',
        actionKind: 'tribute_offer',
        targetTileId: hasTile(124) ? 124 : undefined,
        targetTileKind: 31,
      };
    }
    if (pk === PK.PENDING_HERO_SKILL_WINDOW) {
      const hasEastJi = stateSync.specialTiles.some(
        (mk) =>
          mk.markType === CommonProto.SpecialMarkType.MARK_JI &&
          mk.kindIndex === 27 &&
          (mk.applySeats.length === 0 || mk.applySeats.includes(self.seat)),
      );
      if (!hasEastJi && self.ap >= 1) {
        return {
          stepKey: 'r3_hero_fanji',
          speaker: '咯哒学姐',
          speakerHeroId: 3,
          voiceUrl: '/assets/audio/tutorial/41_英雄技能教学.m4a',
          voiceText: '我是咯哒！了解一下我的技能就开战吧！别担心，我会全程帮助你的。',
          roundLabel: '第 3 轮 · 咯哒翻鸡',
          coachText: '对手和牌后触发窗口！点击发动咯哒技能【翻鸡】，追加全场鸡牌增伤！',
          actionKind: 'hero_skill_activate',
        };
      }
      return {
        stepKey: 'r3_hero_skip',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 保留 AP',
        coachText: '爱麻鹅 C 已被淘汰！本次点击【跳过】保留 AP 供下轮防御使用。',
        actionKind: 'hero_skill_skip',
      };
    }
    if (pk === PK.PENDING_RESPOND_MELD && pending.meldOptions?.canRon) {
      return {
        stepKey: 'r3_respond_ron',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/28_荣和和自摸-1.m4a',
        voiceText: '如果你等的牌是别人打出来的，你和了，这叫【荣和】，也叫【点炮和】。如果你等的牌是自己摸到的，这叫【自摸】。',
        roundLabel: '第 3 轮 · 荣和淘汰',
        coachText: '爱麻鹅 C 点炮啦！立刻点击【荣和】一举淘汰爱麻鹅 C！',
        actionKind: 'respond_ron',
      };
    }
    if (pk === PK.PENDING_TRIBUTE_DECIDE) {
      return {
        stepKey: 'r3_tribute_decide',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 接受上贡换牌',
        coachText: '选中爱麻鹅 C 上贡的【一条】与自己的【红中】，点击【确认交换】凑齐清一色！',
        actionKind: 'tribute_decide_swap',
        targetOfferTileId: 74,
        targetSwapOutTileId: hasTile(125) ? 125 : hasTile(124) ? 124 : undefined,
      };
    }

    // 进入 R4
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        stepKey: 'r4_pick_card',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/37_总结.m4a',
        voiceText: '丰富的雀卡等着你之后在实战中探索，好好利用这些雀卡吧~',
        roundLabel: '第 4 轮 · 备战防御卡',
        coachText: '点击收入防御神卡【早有防备】（金身免伤），下回合用来挡下爱麻鹅 A 的荣和！',
        actionKind: 'pick_card',
        targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        stepKey: 'r4_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 4 轮 · 进入摸牌',
        coachText: '先将【早有防备】留到下回合发动，点击【结束技能阶段】摸牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      if (melds === 0 && (pending.selfKanOptions?.length ?? 0) > 0) {
        return {
          stepKey: 'r4_self_kan',
          speaker: '爱麻鹅教官',
          voiceUrl: '/assets/audio/tutorial/25_吃碰杠教程-4(杠).m4a',
          voiceText: '凑齐四张相同的牌，可以【杠】。杠了以后要补摸一张牌。',
          roundLabel: '第 4 轮 · 暗杠补牌',
          coachText: '摸到第四张八条！点击【暗杠 · 八条】杠尾补牌并提升和牌番数！',
          actionKind: 'self_kan',
        };
      }
      if (hasKind(31)) {
        return {
          stepKey: 'r4_discard_zhong',
          speaker: '爱麻鹅教官',
          roundLabel: '第 4 轮 · 听牌五条',
          coachText: '暗杠补牌完成！切出最后一张孤张【红中】，全条子清一色正式听牌！',
          actionKind: 'discard_tile',
          targetTileId: hasTile(124) ? 124 : hasTile(125) ? 125 : undefined,
          targetTileKind: 31,
        };
      }
    }
  }

  // ---------------- R5 (discards = 4) ----------------
  if (discards === 4) {
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        stepKey: 'r5_skip_draw',
        speaker: '爱麻鹅教官',
        roundLabel: '第 5 轮 · 准备金身',
        coachText: '备用区已有【早有防备】，点击【跳过抽卡】直接进入技能阶段！',
        actionKind: 'skip_draw_card',
      };
    }
    if (pk === PK.PENDING_SKILL) {
      if (hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI) && self.ap >= 1) {
        return {
          stepKey: 'r5_cast_card',
          speaker: '爱麻鹅教官',
          roundLabel: '第 5 轮 · 施放早有防备',
          coachText: '爱麻鹅 A 已听牌！点击备用区的【早有防备】并指定【爱麻鹅 A】开启金身免伤！',
          actionKind: 'cast_reserve_card',
          targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
          targetSeat: 1,
        };
      }
      return {
        stepKey: 'r5_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 5 轮 · 进入摸牌',
        coachText: '金身护体已生效！点击【结束技能阶段】去摸牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        stepKey: 'r5_discard_9s',
        speaker: '爱麻鹅教官',
        roundLabel: '第 5 轮 · 金身抗荣和',
        coachText: '放心切出刚摸入的【九条】，看看金身如何零伤化解爱麻鹅 A 的荣和！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(106) ? 106 : undefined,
        targetTileKind: 26,
      };
    }
  }

  // ---------------- R5 上贡 & R6 决胜自摸 (discards >= 5) ----------------
  if (discards >= 5) {
    if (pk === PK.PENDING_TRIBUTE_OFFER) {
      return {
        stepKey: 'r5_tribute_offer',
        speaker: '爱麻鹅教官',
        roundLabel: '第 5 轮 · 上贡七条',
        coachText: '金身完美挡下伤害！点击交出【七条】完成上贡，下回合迎来清一色大结局！',
        actionKind: 'tribute_offer',
        targetTileId: hasTile(96) ? 96 : undefined,
        targetTileKind: 24,
      };
    }
    if (pk === PK.PENDING_DRAW_CARD) {
      return {
        stepKey: 'r6_skip_draw',
        speaker: '爱麻鹅教官',
        roundLabel: '第 6 轮 · 决胜回合',
        coachText: '最后一轮决胜时刻！点击【跳过抽卡】直接摸牌！',
        actionKind: 'skip_draw_card',
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        stepKey: 'r6_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 6 轮 · 命运一摸',
        coachText: '点击【结束技能阶段】，迎接清一色绝杀自摸！',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DRAW_TILE) {
      return {
        stepKey: 'r6_declare_tsumo',
        speaker: '爱麻鹅教官',
        voiceUrl: '/assets/audio/tutorial/21_胡牌教学-4.m4a',
        voiceText: '同样是和牌，牌型不同，价值也不一样～番数越高，牌型越难凑，也越强大。',
        roundLabel: '第 6 轮 · 清一色双杀',
        coachText: '五条到手！点击【自摸】发动清一色门清自摸一举双杀夺冠！',
        actionKind: 'declare_tsumo',
      };
    }
  }

  // 防御兜底：教程局若因异常偏离剧本出现非预期的吃/碰/杠响应窗口，强制引导点击【过】
  if (pk === PK.PENDING_RESPOND_MELD) {
    return {
      stepKey: `unexpected_meld_pass_${stateSync.turnIndex}_${discards}`,
      speaker: '爱麻鹅教官',
      roundLabel: '保持门清牌型',
      coachText: '先不要吃碰杠，点击【过】保持手牌结构继续推进！',
      actionKind: 'respond_pass',
    };
  }

  return null;
}

export function isTargetTile(tile: CommonProto.Tile, guide: TutorialStepGuide | null): boolean {
  if (!guide) return false;
  if (guide.targetTileId !== undefined) return tile.tileId === guide.targetTileId;
  if (guide.targetTileKind !== undefined) return tileKindFromId(tile.tileId) === guide.targetTileKind;
  return false;
}

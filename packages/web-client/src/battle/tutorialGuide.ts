import { CommonProto, GameStateProto, tileKindFromId } from '@mahjong-web/shared';

export interface TutorialIntroSlide {
  key: string;
  speaker: '爱麻鹅教官' | '咯哒学姐';
  speakerHeroId?: number;
  text: string;
}

export const TUTORIAL_INTRO_SLIDES: readonly TutorialIntroSlide[] = [
  {
    key: 'intro_geda',
    speaker: '咯哒学姐',
    speakerHeroId: 3,
    text: '你好啊，小同学！早早就听说来了一个很厉害的人物！终于让我见到你了！来吧，赶紧来一起进入战斗试试身手！我会帮助你的！',
  },
  {
    key: 'intro_battle',
    speaker: '爱麻鹅教官',
    text: '借助学姐的力量进入战斗吧！试试能不能战胜我的 3 个好 homie～他们也是有技能的哦！',
  },
];

export const TUTORIAL_SETTLE_TEXT =
  '恭喜你！咯哒就是你的搭档啦～接下来就和她一起去麻神力攻战斗吧！每打完一局你的学分会上升，修够学分后，其他学姐也会成为你的伙伴哦！';

export const TUTORIAL_STEP_ORDER: Readonly<Record<string, number>> = {
  r1_shop_pick_card: 10,
  r1_cast_card: 20,
  r1_end_skill: 30,
  r1_discard_ji: 40,
  r2_opp_shop_intro: 45,
  r2_end_skill: 60,
  r2_discard_west: 70,
  r3_shop_pick_card: 80,
  r3_opp_shop_done: 85,
  r3_end_skill: 90,
  r3_mark_safe: 100,
  r3_discard_4s: 110,
  r3_tribute_offer: 120,
  r3_hero_fanji: 130,
  r3_respond_ron: 140,
  r3_tribute_decide: 150,
  r3_hero_skip: 160,
  r4_shop_pick_card: 170,
  r4_opp_shop_done: 175,
  r4_end_skill: 180,
  r4_self_kan: 190,
  r4_discard_zhong: 200,
  r5_opp_ready: 205,
  r5_cast_card: 220,
  r5_end_skill: 230,
  r5_discard_9s: 240,
  r5_tribute_offer: 250,
  r6_end_skill: 270,
  r6_declare_tsumo: 280,
};

export interface TutorialStepGuide {
  /** 稳定步骤键（用于收起态自动重展） */
  stepKey: string;
  /** 说话人名称（爱麻鹅教官 / 咯哒学姐） */
  speaker: '爱麻鹅教官' | '咯哒学姐';
  /** 说话人头像英雄 ID（undefined 表示爱麻鹅教官教学图，3 表示咯哒头像） */
  speakerHeroId?: number;
  /** 所属教学轮次 1..6 */
  roundLabel: string;
  /** 清晰简洁的纯文字操作指令（新手局已统一去除配音） */
  coachText: string;
  /** 明确引导玩家进行的动作类型 */
  actionKind:
    | 'shop_pick_card'
    | 'observe_opponent'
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
  /** 允许的卡牌 ID（异步商店选购或施放备用卡） */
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
 * 1:1 对齐服务端 TutorialScriptGeda.cpp 的异步雀卡商店版 6 轮咯哒新手实战强引导状态机：
 * - 纯粹由权威 StateSync 推导，断线重连/刷新页面也绝不会步序错位；
 * - 全部步骤统一使用纯文字指引（无对局配音），并将选卡流程自然融入对手回合的右下角【雀卡商店】。
 */
export function resolveTutorialGuide(
  stateSync: GameStateProto.StateSync | null,
  matchMode: CommonProto.MatchMode,
): TutorialStepGuide | null {
  if (matchMode !== CommonProto.MatchMode.MATCH_MODE_TUTORIAL || !stateSync?.self) {
    return null;
  }

  const self = stateSync.self;
  const pending = stateSync.pending;
  const PK = GameStateProto.PendingAction_Kind;
  const pk = pending?.kind ?? PK.PENDING_NONE;

  const discards = self.discardTiles.length;
  const melds = self.melds.length;
  const asyncCandidates = self.asyncDrawCandidates ?? [];
  const hasCard = (cid: CommonProto.CardId) => self.holdCards.includes(cid);
  const hasOffer = (cid: CommonProto.CardId) => asyncCandidates.includes(cid);
  const hasTile = (tid: number) => self.handTiles.some((t) => t.tileId === tid);
  const hasKind = (k: number) => self.handTiles.some((t) => tileKindFromId(t.tileId) === k);

  // ---------------- 对手回合 / 异步雀卡商店窗口（PENDING_NONE） ----------------
  if (pk === PK.PENDING_NONE) {
    if (discards === 1) {
      return {
        stepKey: 'r2_opp_shop_intro',
        speaker: '爱麻鹅教官',
        roundLabel: '对手回合 · 商店上新',
        coachText:
          '回合结束，右下角【雀卡商店】又上了 3 张新卡，对手回合也能随时点开看。现在牌型挺顺，先不急着买，看看他们怎么打。',
        actionKind: 'observe_opponent',
      };
    }
    if (discards === 2) {
      if (!hasCard(CommonProto.CardId.CARD_WOYAO_YANPAI) && hasOffer(CommonProto.CardId.CARD_WOYAO_YANPAI)) {
        return {
          stepKey: 'r3_shop_pick_card',
          speaker: '爱麻鹅教官',
          roundLabel: '对手回合 · 逛雀卡商店',
          coachText:
            '趁对手还在出牌，点开右下角【雀卡商店】，先把【我要验牌】收进备用区备着！',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_YANPAI,
        };
      }
      if (hasCard(CommonProto.CardId.CARD_WOYAO_YANPAI)) {
        return {
          stepKey: 'r3_opp_shop_done',
          speaker: '爱麻鹅教官',
          roundLabel: '备用区已就绪',
          coachText: '【我要验牌】到手！等对手出完牌，马上就轮到你了。',
          actionKind: 'observe_opponent',
        };
      }
    }
    if (discards === 3) {
      if (!hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI) && hasOffer(CommonProto.CardId.CARD_ZAOYOU_FANGBEI)) {
        return {
          stepKey: 'r4_shop_pick_card',
          speaker: '爱麻鹅教官',
          roundLabel: '对手回合 · 购入防身卡',
          coachText:
            '趁对手出牌的空档，点开右下角【雀卡商店】把【早有防备】收进备用区吧——场上两家虎视眈眈，留张金身防身很稳妥！',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
        };
      }
      if (hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI)) {
        return {
          stepKey: 'r4_opp_shop_done',
          speaker: '爱麻鹅教官',
          roundLabel: '防身卡就绪',
          coachText: '【早有防备】收入备用区，心里踏实多了！先看看对手怎么出牌。',
          actionKind: 'observe_opponent',
        };
      }
    }
    if (discards === 4) {
      return {
        stepKey: 'r5_opp_ready',
        speaker: '爱麻鹅教官',
        roundLabel: '对手回合 · 局势紧张',
        coachText: '你已经听清一色了，手里还捏着【早有防备】，稳住阵脚观察对手出牌吧！',
        actionKind: 'observe_opponent',
      };
    }
    return null;
  }

  // ---------------- R1 (discards = 0) ----------------
  if (discards === 0) {
    if (pk === PK.PENDING_SKILL) {
      if (!hasCard(CommonProto.CardId.CARD_WOYAO_CHONGKAI) && hasOffer(CommonProto.CardId.CARD_WOYAO_CHONGKAI)) {
        return {
          stepKey: 'r1_shop_pick_card',
          speaker: '爱麻鹅教官',
          roundLabel: '第 1 轮 · 雀卡商店',
          coachText:
            '起手这三张万牌有点散呀！点开右下角【雀卡商店】，先把【我要重开】收进备用区吧——每回合结束后商店都会刷新，对手回合也能随时来逛。',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
        };
      }
      if (hasCard(CommonProto.CardId.CARD_WOYAO_CHONGKAI) && self.ap >= 2) {
        return {
          stepKey: 'r1_cast_card',
          speaker: '爱麻鹅教官',
          roundLabel: '第 1 轮 · 施放雀卡',
          coachText:
            '【我要重开】已经放进右下备用区啦（最多存 3 张）！点击它，把一万、四万、七万三张孤张换掉，试试手气！',
          actionKind: 'cast_reserve_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
          targetPayTileIds: [0, 12, 24],
        };
      }
      return {
        stepKey: 'r1_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 1 轮 · 准备摸牌',
        coachText: '哇，换得真漂亮！满手都是条子，大有做清一色的势头！点【结束技能】去摸一张牌吧。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        stepKey: 'r1_discard_ji',
        speaker: '爱麻鹅教官',
        roundLabel: '第 1 轮 · 咯哒冲锋鸡',
        coachText:
          '摸到幺鸡触发咯哒的【生蛋】，回复了 1 点 AP！把刚摸到的【一条】切出去，就能触发【冲锋鸡】给所有对手来记 6 点直伤！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(75) ? 75 : undefined,
        targetTileKind: 18,
      };
    }
  }

  // ---------------- R2 (discards = 1) ----------------
  if (discards === 1) {
    if (pk === PK.PENDING_SKILL) {
      return {
        stepKey: 'r2_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 2 轮 · 积蓄雀灵',
        coachText: '这轮不用出卡，直接点【结束技能】去摸牌，把雀灵（AP）留给关键回合。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        stepKey: 'r2_discard_west',
        speaker: '爱麻鹅教官',
        roundLabel: '第 2 轮 · 整理手牌',
        coachText: '刚看到爱麻鹅碰牌挨【瑞雪】掉血了吧？咱们先稳扎稳打不乱副露，把孤张【西】切出去！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(116) ? 116 : undefined,
        targetTileKind: 29,
      };
    }
  }

  // ---------------- R3 (discards = 2 -> 安全牌标记 & 切四条) ----------------
  if (discards === 2) {
    if (pk === PK.PENDING_SKILL) {
      if (!hasCard(CommonProto.CardId.CARD_WOYAO_YANPAI) && hasOffer(CommonProto.CardId.CARD_WOYAO_YANPAI)) {
        return {
          stepKey: 'r3_shop_pick_card',
          speaker: '爱麻鹅教官',
          roundLabel: '第 3 轮 · 选购雀卡',
          coachText: '刚才没来得及逛店，现在点开右下角【雀卡商店】，把【我要验牌】收进备用区吧！',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_YANPAI,
        };
      }
      return {
        stepKey: 'r3_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 准备摸牌',
        coachText: '【我要验牌】先留着，点【结束技能】摸一张牌看看。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      if (pending?.canSetSafeTiles && self.safeTileIds.length < 4) {
        return {
          stepKey: 'r3_mark_safe',
          speaker: '爱麻鹅教官',
          roundLabel: '第 3 轮 · 标记安全牌',
          coachText: `手牌越来越整齐了，先点 4 张手牌设为安全牌（${self.safeTileIds.length}/4），防止关键牌被对手偷换或偷看！`,
          actionKind: 'mark_safe_tiles',
        };
      }
      return {
        stepKey: 'r3_discard_4s',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 正式听牌',
        coachText: '4 张安全牌设好啦！切出这张【四条】就听牌了，留意牌面上方亮起的听牌提示！',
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
        roundLabel: '第 3 轮 · 择牌上贡',
        coachText: '糟了，爱麻鹅 A 自摸了！按规则受伤害后得交一张手牌上贡，点【红中】交出去吧。',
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
          roundLabel: '第 3 轮 · 咯哒翻鸡',
          coachText: '刚挨了和牌伤害，正好能发动咯哒的【翻鸡】！快点技能追加鸡牌，反击时伤害更猛！',
          actionKind: 'hero_skill_activate',
        };
      }
      return {
        stepKey: 'r3_hero_skip',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 留存 AP',
        coachText: '爱麻鹅 C 已经出局啦！这次先点【跳过】，把 AP 省下来留着应急。',
        actionKind: 'hero_skill_skip',
      };
    }
    if (pk === PK.PENDING_RESPOND_MELD && pending?.meldOptions?.canRon) {
      return {
        stepKey: 'r3_respond_ron',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 抓炮荣和',
        coachText: '机会来了！爱麻鹅 C 打出了咱们听的【红中】，快点【荣和】拿下他！',
        actionKind: 'respond_ron',
      };
    }
    if (pk === PK.PENDING_TRIBUTE_DECIDE) {
      return {
        stepKey: 'r3_tribute_decide',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 挑选供牌',
        coachText: '爱麻鹅 C 上贡了一张【一条】！选中它并换出咱们手里的【红中】，整副手牌就能往清一色靠拢啦！',
        actionKind: 'tribute_decide_swap',
        targetOfferTileId: 74,
        targetSwapOutTileId: hasTile(125) ? 125 : hasTile(124) ? 124 : undefined,
      };
    }

    // 进入 R4
    if (pk === PK.PENDING_SKILL) {
      if (!hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI) && hasOffer(CommonProto.CardId.CARD_ZAOYOU_FANGBEI)) {
        return {
          stepKey: 'r4_shop_pick_card',
          speaker: '爱麻鹅教官',
          roundLabel: '第 4 轮 · 购入防身卡',
          coachText: '点开右下角【雀卡商店】把【早有防备】收进备用区吧，关键时刻能开金身挡下一次致命伤害！',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
        };
      }
      return {
        stepKey: 'r4_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 4 轮 · 准备摸牌',
        coachText: '【早有防备】先揣着防身，这回合不急着用，点【结束技能】摸一张牌！',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      if (melds === 0 && (pending?.selfKanOptions?.length ?? 0) > 0) {
        return {
          stepKey: 'r4_self_kan',
          speaker: '爱麻鹅教官',
          roundLabel: '第 4 轮 · 暗杠八条',
          coachText: '手气不错，竟然摸齐了第四张【八条】！快点【暗杠 · 八条】顺便补张牌——暗杠不算副露，既保门清也不吃瑞雪！',
          actionKind: 'self_kan',
        };
      }
      if (hasKind(31)) {
        return {
          stepKey: 'r4_discard_zhong',
          speaker: '爱麻鹅教官',
          roundLabel: '第 4 轮 · 清一色听牌',
          coachText: '杠尾补进一张【四条】，太顺了！把最后一张孤张【红中】切掉，清一色正式听牌！',
          actionKind: 'discard_tile',
          targetTileId: hasTile(124) ? 124 : hasTile(125) ? 125 : undefined,
          targetTileKind: 31,
        };
      }
    }
  }

  // ---------------- R5 (discards = 4) ----------------
  if (discards === 4) {
    if (pk === PK.PENDING_SKILL) {
      if (hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI) && self.ap >= 1) {
        return {
          stepKey: 'r5_cast_card',
          speaker: '爱麻鹅教官',
          roundLabel: '第 5 轮 · 开启金身',
          coachText: '爱麻鹅 A 之前和过牌，攻势最猛！现在赶紧对【爱麻鹅 A】用出【早有防备】，先给自己套上金身免伤！',
          actionKind: 'cast_reserve_card',
          targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
          targetSeat: 1,
        };
      }
      return {
        stepKey: 'r5_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 5 轮 · 准备摸牌',
        coachText: '金身套好了，这下底气十足！点【结束技能】去摸牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        stepKey: 'r5_discard_9s',
        speaker: '爱麻鹅教官',
        roundLabel: '第 5 轮 · 果断切牌',
        coachText: '摸到一张用不上的【九条】，虽然看着有点危险，但咱们身上挂着金身呢，放心切出去！',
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
        roundLabel: '第 5 轮 · 金身化险',
        coachText: '好险！果然点炮给爱麻鹅 A 了，多亏刚才开了金身一滴血没掉！交一张【七条】上贡，稳住手牌等下一摸！',
        actionKind: 'tribute_offer',
        targetTileId: hasTile(96) ? 96 : undefined,
        targetTileKind: 24,
      };
    }
    if (pk === PK.PENDING_SKILL) {
      return {
        stepKey: 'r6_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 6 轮 · 静待摸牌',
        coachText: '清一色已经听好了，点【结束技能】摸牌，看看能不能摸到想要的【五条】！',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DRAW_TILE) {
      return {
        stepKey: 'r6_declare_tsumo',
        speaker: '爱麻鹅教官',
        roundLabel: '第 6 轮 · 绝杀自摸',
        coachText: '哇，运气太好了，真的摸到【五条】啦！快点【自摸】，用门前清清一色一举拿下胜利！',
        actionKind: 'declare_tsumo',
      };
    }
  }

  // 防御兜底：教程局若因异常偏离剧本出现非预期的吃/碰/杠响应窗口，强制引导点击【过】
  if (pk === PK.PENDING_RESPOND_MELD) {
    return {
      stepKey: `unexpected_meld_pass_${stateSync.turnIndex}_${discards}`,
      speaker: '爱麻鹅教官',
      roundLabel: '保持门清',
      coachText: '这张牌先不吃碰杠，点【过】留着门清牌型更好打！',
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

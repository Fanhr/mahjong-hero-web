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
    text: '借助学姐的力量进入战斗吧！试试能不能战胜我的 3 个好 homie～他们也是有技能的哦！本场全程使用文字指引，你可以按自己的节奏操作。',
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
        roundLabel: '对手回合 · 商店已刷新',
        coachText:
          '回合结束后，右下角【雀卡商店】已自动上架 3 张新卡！今后都可以在对手回合随时逛店选卡，不打断出牌节奏。本轮手牌很顺，暂不购卡，先观察爱麻鹅们出牌吧。',
        actionKind: 'observe_opponent',
      };
    }
    if (discards === 2) {
      if (!hasCard(CommonProto.CardId.CARD_WOYAO_YANPAI) && hasOffer(CommonProto.CardId.CARD_WOYAO_YANPAI)) {
        return {
          stepKey: 'r3_shop_pick_card',
          speaker: '爱麻鹅教官',
          roundLabel: '对手回合 · 趁机逛商店',
          coachText:
            '趁对手行动的空档，点开右下角【雀卡商店】，选中【我要验牌】提前收入备用区！',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_YANPAI,
        };
      }
      if (hasCard(CommonProto.CardId.CARD_WOYAO_YANPAI)) {
        return {
          stepKey: 'r3_opp_shop_done',
          speaker: '爱麻鹅教官',
          roundLabel: '第 3 轮 · 预购完成',
          coachText: '【我要验牌】已收入备用区！等对手出完牌，轮到你即可直接行动。',
          actionKind: 'observe_opponent',
        };
      }
    }
    if (discards === 3) {
      if (!hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI) && hasOffer(CommonProto.CardId.CARD_ZAOYOU_FANGBEI)) {
        return {
          stepKey: 'r4_shop_pick_card',
          speaker: '爱麻鹅教官',
          roundLabel: '对手回合 · 预购防御卡',
          coachText:
            '趁对手回合点开右下角【雀卡商店】，提前收入【早有防备】（金身免伤），留到第 5 轮挡下爱麻鹅 A 的荣和！',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
        };
      }
      if (hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI)) {
        return {
          stepKey: 'r4_opp_shop_done',
          speaker: '爱麻鹅教官',
          roundLabel: '第 4 轮 · 备战就绪',
          coachText: '【早有防备】已收入备用区！观察对手行动，准备下一轮暗杠与听牌。',
          actionKind: 'observe_opponent',
        };
      }
    }
    if (discards === 4) {
      return {
        stepKey: 'r5_opp_ready',
        speaker: '爱麻鹅教官',
        roundLabel: '第 5 轮 · 准备金身',
        coachText: '手握【早有防备】无需购卡，等下回合轮到你时直接对爱麻鹅 A 开启金身免伤！',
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
          roundLabel: '第 1 轮 · 认识雀卡商店',
          coachText:
            '起手三张万牌较散！先点开右下角【雀卡商店】，收入【我要重开】放到备用区。之后每回合结束商店都会自动刷新，还能在对手回合提前买卡！',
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
            '雀卡已进入右下备用区（最多存 3 张）！现在点击【我要重开】，勾选一万、四万、七万换三张新牌。',
          actionKind: 'cast_reserve_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_CHONGKAI,
          targetPayTileIds: [0, 12, 24],
        };
      }
      return {
        stepKey: 'r1_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 1 轮 · 进入摸牌',
        coachText: '换牌成功！手牌已接近条子清一色，点击【结束技能】进入摸牌阶段。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        stepKey: 'r1_discard_ji',
        speaker: '爱麻鹅教官',
        roundLabel: '第 1 轮 · 咯哒冲锋鸡',
        coachText:
          '摸到幺鸡触发【生蛋】回 1 AP！现在切出最右侧【一条】，体验【冲锋鸡】对全场对手造成 6 点直伤！',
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
        roundLabel: '第 2 轮 · 顺畅摸牌',
        coachText: '商店不强制弹窗打断节奏！本轮直接点击【结束技能】摸入新牌，积蓄雀灵（AP）。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      return {
        stepKey: 'r2_discard_west',
        speaker: '爱麻鹅教官',
        roundLabel: '第 2 轮 · 整理听牌',
        coachText: '爱麻鹅的【瑞雪】专治乱副露，稳凑自己的牌就好。切出孤张【西】，让条子牌型进一步成型！',
        actionKind: 'discard_tile',
        targetTileId: hasTile(116) ? 116 : undefined,
        targetTileKind: 29,
      };
    }
  }

  // ---------------- R3 (discards = 2 -> 安全牌教学 & 切四条) ----------------
  if (discards === 2) {
    if (pk === PK.PENDING_SKILL) {
      if (!hasCard(CommonProto.CardId.CARD_WOYAO_YANPAI) && hasOffer(CommonProto.CardId.CARD_WOYAO_YANPAI)) {
        return {
          stepKey: 'r3_shop_pick_card',
          speaker: '爱麻鹅教官',
          roundLabel: '第 3 轮 · 补领雀卡',
          coachText: '刚才错过对手回合购卡啦，现在点开右下角【雀卡商店】把【我要验牌】收入备用区吧！',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_WOYAO_YANPAI,
        };
      }
      return {
        stepKey: 'r3_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 进入安全牌教学',
        coachText: '点击【结束技能】进入摸牌与安全牌标记教学。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      if (pending?.canSetSafeTiles && self.safeTileIds.length < 4) {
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
        roundLabel: '第 3 轮 · 听牌切出',
        coachText: '安全牌已设满 4/4！切出【四条】正式进入听牌状态，留意牌面上方的听牌提示。',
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
        roundLabel: '第 3 轮 · 上贡教学',
        coachText: '爱麻鹅 A 自摸造成伤害！点击手牌中的【红中】作为上贡牌交出。',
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
          coachText: '受到和牌伤害触发反应窗口！点击发动咯哒技能【翻鸡】，追加鸡牌增伤！',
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
    if (pk === PK.PENDING_RESPOND_MELD && pending?.meldOptions?.canRon) {
      return {
        stepKey: 'r3_respond_ron',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 荣和淘汰',
        coachText: '爱麻鹅 C 点炮打出【红中】！立刻点击【荣和】一举淘汰爱麻鹅 C！',
        actionKind: 'respond_ron',
      };
    }
    if (pk === PK.PENDING_TRIBUTE_DECIDE) {
      return {
        stepKey: 'r3_tribute_decide',
        speaker: '爱麻鹅教官',
        roundLabel: '第 3 轮 · 上贡换牌',
        coachText: '选中爱麻鹅 C 上贡的【一条】与自己的【红中】，点击【确认交换】凑齐清一色骨架！',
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
          roundLabel: '第 4 轮 · 补领防御卡',
          coachText: '点开右下角【雀卡商店】收入防御卡【早有防备】（金身免伤），留到第 5 轮使用！',
          actionKind: 'shop_pick_card',
          targetCardId: CommonProto.CardId.CARD_ZAOYOU_FANGBEI,
        };
      }
      return {
        stepKey: 'r4_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 4 轮 · 进入摸牌',
        coachText: '先将【早有防备】留到下回合发动，点击【结束技能】去摸牌。',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DISCARD) {
      if (melds === 0 && (pending?.selfKanOptions?.length ?? 0) > 0) {
        return {
          stepKey: 'r4_self_kan',
          speaker: '爱麻鹅教官',
          roundLabel: '第 4 轮 · 暗杠补牌',
          coachText: '摸到第四张八条！点击【暗杠 · 八条】杠尾补牌（暗杠不破坏门前清，也不会触发瑞雪）！',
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
    if (pk === PK.PENDING_SKILL) {
      if (hasCard(CommonProto.CardId.CARD_ZAOYOU_FANGBEI) && self.ap >= 1) {
        return {
          stepKey: 'r5_cast_card',
          speaker: '爱麻鹅教官',
          roundLabel: '第 5 轮 · 开启金身',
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
        coachText: '金身护体已生效！点击【结束技能】去摸牌。',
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
    if (pk === PK.PENDING_SKILL) {
      return {
        stepKey: 'r6_end_skill',
        speaker: '爱麻鹅教官',
        roundLabel: '第 6 轮 · 命运一摸',
        coachText: '点击【结束技能】，迎接清一色绝杀自摸！',
        actionKind: 'end_skill_phase',
      };
    }
    if (pk === PK.PENDING_DRAW_TILE) {
      return {
        stepKey: 'r6_declare_tsumo',
        speaker: '爱麻鹅教官',
        roundLabel: '第 6 轮 · 清一色双杀',
        coachText: '五条到手！点击【自摸】发动门前清清一色自摸，一举双杀夺冠！',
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

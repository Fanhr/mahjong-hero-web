export type GlossaryCategory = '基础牌理' | '鸣牌与和牌' | '学院机制' | '战斗状态';

export interface GlossaryEntry {
  id: string;
  term: string;
  aliases?: string[];
  category: GlossaryCategory;
  brief: string;
  detail?: string;
}

export interface GlossaryToken {
  text: string;
  entry?: GlossaryEntry;
}

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  // ================= 基础牌理 =================
  {
    id: 'mianzi',
    term: '面子',
    category: '基础牌理',
    brief: '顺子、刻子与杠子的统称。',
    detail: '标准和牌牌型需要集齐 4 组面子外加 1 对雀头（将牌）。',
  },
  {
    id: 'shunzi',
    term: '顺子',
    category: '基础牌理',
    brief: '同一种数牌中点数连续的 3 张牌（如 234 万）。',
    detail: '可由手牌自然凑齐（暗顺），也可吃上家弃牌组成副露顺子（明顺）；字牌无法组成顺子。',
  },
  {
    id: 'kezi',
    term: '刻子',
    category: '基础牌理',
    brief: '3 张花色与点数完全相同的牌。',
    detail: '手牌自然摸齐的称为暗刻，借由他家弃牌【碰】出的称为明刻。',
  },
  {
    id: 'gangzi',
    term: '杠子',
    category: '基础牌理',
    brief: '4 张花色与点数完全相同的牌，在和牌结构中算作 1 组面子。',
    detail: '分为大明杠（明杠）、加杠（小明杠）与暗杠三种；每次开杠均须从牌山尾部补摸 1 张岭上牌。',
  },
  {
    id: 'duizi',
    term: '对子',
    category: '基础牌理',
    brief: '2 张花色与点数完全相同的牌。',
    detail: '标准牌型中作雀头使用，也可用于凑齐特殊番种【七对子】。',
  },
  {
    id: 'quetou',
    term: '雀头',
    aliases: ['将牌', '眼牌'],
    category: '基础牌理',
    brief: '标准和牌牌型（4 面子 + 1 雀头）中必需的那 1 对相同牌，亦称将牌。',
  },
  {
    id: 'shupai',
    term: '数牌',
    category: '基础牌理',
    brief: '带有 1~9 序数的牌，分为万子、筒子、条子三种花色，共 27 种。',
    detail: '其中 1 与 9 称老头牌，2~8 称中张牌；仅数牌可组成顺子。',
  },
  {
    id: 'zipai',
    term: '字牌',
    category: '基础牌理',
    brief: '无数字序数的风牌（东、南、西、北）与箭牌（中、发、白），共 7 种。',
    detail: '字牌无法构成顺子，只能组成对子、刻子或杠子。',
  },
  {
    id: 'yaojiu',
    term: '幺九牌',
    category: '基础牌理',
    brief: '数牌两端的 1、9（老头牌）与全部字牌（东南西北中发白）的统称，共 13 种。',
    detail: '是国士无双、混老头、全带幺、流局满贯等番种的核心构成牌。',
  },
  {
    id: 'laotoupai',
    term: '老头牌',
    category: '基础牌理',
    brief: '仅指万、筒、条三种数牌两端的 1 和 9（共 6 种，不含字牌）。',
  },
  {
    id: 'fengpai',
    term: '风牌',
    category: '基础牌理',
    brief: '东、南、西、北四种字牌的统称。',
  },
  {
    id: 'jianpai',
    term: '箭牌',
    aliases: ['三元牌'],
    category: '基础牌理',
    brief: '红中、发财、白板三种字牌的统称。',
    detail: '任意一种凑成刻子或杠子均可计为 1 番役牌。',
  },
  {
    id: 'quanfeng',
    term: '圈风',
    aliases: ['场风'],
    category: '基础牌理',
    brief: '当前大局（如东风场）指定的公共风位，又称场风。',
    detail: '持有当前圈风的刻子或杠子时，可计 1 番役牌。',
  },
  {
    id: 'menfeng',
    term: '门风',
    aliases: ['自风'],
    category: '基础牌理',
    brief: '各座位按逆时针分配的个人风位（庄家为东，依次为南、西、北），又称自风。',
    detail: '持有自身门风的刻子或杠子时，可计 1 番役牌。',
  },
  {
    id: 'lianfeng',
    term: '连风',
    aliases: ['双风牌'],
    category: '基础牌理',
    brief: '自身门风与当前圈风相重合的风牌（如东风场东家手中的东风）。',
    detail: '连风刻子或杠子同时满足圈风与门风，一次性计 2 番。',
  },
  {
    id: 'yakuhai',
    term: '役牌',
    aliases: ['役牌·中', '役牌·发', '役牌·白', '役牌·圈风', '役牌·门风'],
    category: '基础牌理',
    brief: '凑成刻子或杠子即可计 1 番的字牌：中、发、白、圈风、门风。',
    detail: '多种役牌之间彼此独立计算并线性叠加。',
  },
  {
    id: 'paishan',
    term: '牌山',
    category: '基础牌理',
    brief: '牌桌中央供摸牌与开杠补牌的 136 张未翻开牌堆。',
    detail: '正常摸牌自牌山头部依次取出，开杠自牌山尾部补摸；部分雀卡需牌山余牌 ≥ 3 或 ≥ 5 才可施放，摸尽仍无人和牌则进入荒牌。',
  },
  {
    id: 'qipaiqu',
    term: '弃牌区',
    aliases: ['弃牌堆'],
    category: '基础牌理',
    brief: '每位玩家按打出顺序公开陈列在桌面的弃牌区域，亦称弃牌堆。',
    detail: '可供【如果可以】【回购】置换回收，也用于【光合作用】【生生不息】【对的对的】与澪【无悔】的判定。',
  },
  {
    id: 'huase',
    term: '花色',
    category: '基础牌理',
    brief: '麻将牌按类别划分为万子、筒子、条子三种数牌花色与字牌。',
    detail: '用于【定缺】选门及按花色触发的雀卡（如【不对不对】【对的对的】【光合作用】）。',
  },
  {
    id: 'tongmingpai',
    term: '同名牌',
    aliases: ['同种牌'],
    category: '基础牌理',
    brief: '花色与点数完全相同的牌，牌山中共计 4 张。',
    detail: '用于【就差这张】定向召唤、【生生不息】弃牌回血以及澪【无悔】的免伤判定。',
  },
  {
    id: 'paizhong',
    term: '牌种',
    category: '基础牌理',
    brief: '麻将中互不相同的独立牌面种类，共 34 种（27 种数牌 + 7 种字牌）。',
    detail: '用于【拿来吧你】指定目标牌与汐金【炼金】指定幻化目标。',
  },
  {
    id: 'shoupai',
    term: '手牌',
    category: '基础牌理',
    brief: '仅本人可见的暗置立牌（常规 13 张，摸牌后 14 张），不含已亮出的副露。',
    detail: '未标记为安全牌或受【私人保镖】保护的手牌，可被对手的换牌与验牌雀卡影响。',
  },
  {
    id: 'mopai',
    term: '摸牌',
    category: '基础牌理',
    brief: '回合开始时从牌山头部抽取 1 张新牌加入手牌的行为。',
    detail: '开杠后从牌山尾部补摸 1 张牌也属于摸牌；【不对不对】会在下次常规摸牌时触发。',
  },
  {
    id: 'moqie',
    term: '摸切',
    category: '基础牌理',
    brief: '将本回合刚刚摸入的牌直接打出。',
    detail: '手牌被【立直】锁定期间，除和牌与暗杠外仅可执行摸切。',
  },
  {
    id: 'huangpai',
    term: '荒牌',
    aliases: ['流局'],
    category: '基础牌理',
    brief: '牌山全部摸尽仍无人和牌导致的平局结束，又称流局。',
    detail: '在本学院血战规则下，荒牌后流转庄家与门风并开启下一局，保留各自 HP、AP、备用卡、冷却与淘汰席位，重置安全牌与牌山。',
  },
  {
    id: 'fanshu',
    term: '番数',
    category: '基础牌理',
    brief: '衡量和牌牌型稀缺度与基础伤害的等级单位。',
    detail: '学院无起和番限制：0 番基础伤害 6，每多 1 番 +6；累计 ≥13 番按 1 倍役满封顶。',
  },
  {
    id: 'yakuman',
    term: '役满',
    category: '基础牌理',
    brief: '最高档位的顶级和牌番种，基础伤害 78。',
    detail: '役满会覆盖普通番数；同时达成多种役满时基础伤害线性叠加（78 × n）。',
  },
  {
    id: 'double_yakuman',
    term: '双倍役满',
    category: '基础牌理',
    brief: '尤为稀有的终极役满牌型，基础伤害 156。',
    detail: '包含大四喜、国士无双十三面、纯正九莲宝灯与四暗刻单骑。',
  },

  // ================= 鸣牌与和牌 =================
  {
    id: 'ron',
    term: '荣和',
    aliases: ['荣胡'],
    category: '鸣牌与和牌',
    brief: '借助他家打出的弃牌宣告和牌，由点炮者独自承受本次伤害。',
    detail: '响应优先级最高，多名玩家同时听牌时允许一炮多响。',
  },
  {
    id: 'dianpao',
    term: '点炮',
    aliases: ['放炮'],
    category: '鸣牌与和牌',
    brief: '自己打出的弃牌被他家直接宣告荣和（亦称放炮）。',
    detail: '点炮者需独自承受本次荣和造成的全部伤害。',
  },
  {
    id: 'tsumo',
    term: '自摸',
    category: '鸣牌与和牌',
    brief: '自己从牌山摸到所听之牌直接宣告和牌。',
    detail: '总伤害会放大至 1.5 倍后均摊给所有存活对手，收益高于荣和。',
  },
  {
    id: 'tenpai',
    term: '听牌',
    aliases: ['听张'],
    category: '鸣牌与和牌',
    brief: '距离和牌仅差最后 1 张特定牌的就绪状态。',
    detail: '悬停带「听」金标的手牌可查看打出该张后所听牌种与剩余张数。',
  },
  {
    id: 'menzen',
    term: '门前清',
    aliases: ['门清'],
    category: '鸣牌与和牌',
    brief: '未进行吃、碰、明杠或加杠的纯净手牌状态。',
    detail: '暗杠不会破坏门前清；部分番种（如平和、七对子、一杯口）与【立直】要求门前清。',
  },
  {
    id: 'hepai',
    term: '和牌',
    aliases: ['胡牌'],
    category: '鸣牌与和牌',
    brief: '集齐合法牌型（4 面子 + 1 雀头，或七对子、国士无双等）宣告胜利并对对手造成伤害。',
    detail: '分为自摸与荣和两种方式；学院无起和番限制，0 番基础伤害 6，每多 1 番 +6。',
  },
  {
    id: 'fulu',
    term: '副露',
    aliases: ['副露区', '明副露'],
    category: '鸣牌与和牌',
    brief: '将吃、碰、明杠或加杠组成的面子亮出并摆放在手牌侧面的牌组状态。',
    detail: '副露会打破门前清（暗杠不视作副露，不破坏门前清），部分番种在副露状态下会降 1 番。',
  },
  {
    id: 'mingpai',
    term: '鸣牌',
    category: '鸣牌与和牌',
    brief: '宣告并取用他家打出的弃牌以执行吃、碰或大明杠的行为。',
    detail: '鸣牌后会形成副露并跳过轮次直达行动者；响应优先级为：荣和 > 碰 / 大明杠 > 吃。',
  },
  {
    id: 'chi',
    term: '吃牌',
    aliases: ['【吃】', '「吃」'],
    category: '鸣牌与和牌',
    brief: '仅可取上家打出的数牌，与手中 2 张同花色数牌凑成顺子并亮出。',
    detail: '响应优先级低于碰、明杠与荣和。',
  },
  {
    id: 'peng',
    term: '碰牌',
    aliases: ['【碰】', '「碰」'],
    category: '鸣牌与和牌',
    brief: '取任意他家打出的牌，与手中 2 张相同牌凑成明刻并亮出。',
    detail: '响应优先级高于吃，与明杠同级。',
  },
  {
    id: 'gang_generic',
    term: '杠牌',
    aliases: ['【杠】', '「杠」', '开杠'],
    category: '鸣牌与和牌',
    brief: '凑齐 4 张相同牌宣告杠子并从牌山尾部补摸 1 张牌。',
    detail: '分为明杠、暗杠与加杠三种方式。',
  },
  {
    id: 'minggang',
    term: '明杠',
    aliases: ['大明杠'],
    category: '鸣牌与和牌',
    brief: '手中已有 3 张相同牌时，取任意他家打出的第 4 张直接开杠（又称大明杠）。',
    detail: '属于鸣牌与副露，会破坏门前清；随后须从牌山尾部补摸 1 张牌。',
  },
  {
    id: 'angang',
    term: '暗杠',
    category: '鸣牌与和牌',
    brief: '自己手牌集齐 4 张相同牌，于自身回合自行宣告开杠。',
    detail: '不破坏门前清，也不会触发「他家副露」类技能；开杠后须从牌山尾部补摸 1 张牌。',
  },
  {
    id: 'jiagang',
    term: '加杠',
    aliases: ['小明杠'],
    category: '鸣牌与和牌',
    brief: '在已碰出的明刻上，补入自己摸到的第 4 张相同牌升级为杠子（又称小明杠）。',
    detail: '补杠瞬间若该牌恰好为他家听牌，可能被对手直接触发【抢杠】荣和。',
  },
  {
    id: 'lingshang',
    term: '岭上开花',
    category: '鸣牌与和牌',
    brief: '开杠补摸的那张牌恰好直接自摸和牌，计 1 番。',
  },
  {
    id: 'qianggang',
    term: '抢杠',
    aliases: ['枪杠'],
    category: '鸣牌与和牌',
    brief: '他家执行加杠时，所补那张牌正是自己听牌张而直接宣告荣和，计 1 番。',
  },
  {
    id: 'liuju_manguan',
    term: '流局满贯',
    category: '鸣牌与和牌',
    brief: '荒牌流局时，自身弃牌全为幺九牌且未被他人鸣走的彩蛋役。',
    detail: '触发后向每名存活对手造成 30 点基础伤害。',
  },
  {
    id: 'menqian_tsumo',
    term: '门前清自摸',
    aliases: ['门清自摸'],
    category: '鸣牌与和牌',
    brief: '门前清状态下靠自己摸牌完成和牌，计 1 番。',
  },
  {
    id: 'pinghu',
    term: '平和',
    category: '鸣牌与和牌',
    brief: '门前清状态下由 4 组顺子与 1 对非役牌雀头组成，且以两面听张和牌，计 1 番。',
    detail: '非役牌指非三元牌、非当前圈风且非自身门风的牌；边张、嵌张或单骑听牌不成立平和。',
  },
  {
    id: 'duanyao',
    term: '断幺',
    aliases: ['断幺九'],
    category: '鸣牌与和牌',
    brief: '全部 14 张牌（含副露）仅由 2~8 的中张数牌构成，不含 1、9 与任何字牌，计 1 番。',
  },
  {
    id: 'yibeikou',
    term: '一杯口',
    category: '鸣牌与和牌',
    brief: '门前清状态下包含 2 组花色与点数完全相同的顺子，计 1 番。',
  },
  {
    id: 'haidi',
    term: '海底摸月',
    category: '鸣牌与和牌',
    brief: '摸到本局牌山最后 1 张牌并直接自摸和牌，计 1 番。',
  },
  {
    id: 'hedi',
    term: '河底捞鱼',
    category: '鸣牌与和牌',
    brief: '在牌山已摸空的最后一巡弃牌上直接荣和，计 1 番。',
  },
  {
    id: 'qiduizi',
    term: '七对子',
    aliases: ['七小对'],
    category: '鸣牌与和牌',
    brief: '门前清状态下由 7 组互不相同的对子构成的特殊和牌牌型，计 2 番。',
    detail: '不按「4 面子 + 1 雀头」拆解；4 张相同牌不可视作 2 组对子。',
  },
  {
    id: 'duiduihu',
    term: '对对和',
    aliases: ['碰碰和', '碰碰胡'],
    category: '鸣牌与和牌',
    brief: '由 4 组刻子（或杠子）加 1 对雀头组成，不含顺子，可副露，计 2 番。',
  },
  {
    id: 'sanse_tongshun',
    term: '三色同顺',
    category: '鸣牌与和牌',
    brief: '万、筒、条三种花色各有一组点数完全相同的顺子，计 2 番（副露 1 番）。',
  },
  {
    id: 'sanse_tongke',
    term: '三色同刻',
    category: '鸣牌与和牌',
    brief: '万、筒、条三种花色各有一组点数完全相同的刻子或杠子，计 2 番。',
  },
  {
    id: 'yiqitongguan',
    term: '一气通贯',
    category: '鸣牌与和牌',
    brief: '同一种数牌同时集齐 123、456、789 三组顺子，计 2 番（副露 1 番）。',
  },
  {
    id: 'hunlaotou',
    term: '混老头',
    category: '鸣牌与和牌',
    brief: '全部 14 张牌仅由老头牌（1、9）与字牌构成，计 2 番。',
  },
  {
    id: 'xiaosanyuan',
    term: '小三元',
    category: '鸣牌与和牌',
    brief: '中、发、白中 2 组刻/杠加 1 种作雀头，计 2 番（另叠 2 组役牌共 4 番）。',
  },
  {
    id: 'sananke',
    term: '三暗刻',
    category: '鸣牌与和牌',
    brief: '手牌中包含 3 组未通过碰出的暗刻（含暗杠），计 2 番。',
  },
  {
    id: 'sangangzi',
    term: '三杠子',
    category: '鸣牌与和牌',
    brief: '本局累计完成 3 组杠子并成功和牌，计 2 番。',
  },
  {
    id: 'hunyise',
    term: '混一色',
    category: '鸣牌与和牌',
    brief: '全部手牌仅由同一种数牌（万/筒/条）与字牌构成，计 3 番（副露 2 番）。',
  },
  {
    id: 'quandaiyao',
    term: '全带幺',
    aliases: ['混全带幺九'],
    category: '鸣牌与和牌',
    brief: '4 组面子与雀头的每一组均至少包含 1 张幺九牌（1、9 或字牌），计 3 番（副露 2 番）。',
  },
  {
    id: 'erbeikou',
    term: '二杯口',
    category: '鸣牌与和牌',
    brief: '门前清状态下包含 2 组独立的一杯口，计 3 番。',
  },
  {
    id: 'qingyise',
    term: '清一色',
    category: '鸣牌与和牌',
    brief: '全部 14 张手牌均为同一种数牌，不含字牌，计 6 番（副露 5 番）。',
  },
  {
    id: 'tianhe',
    term: '天和',
    category: '鸣牌与和牌',
    brief: '庄家首巡摸入第一张牌即直接自摸和牌（役满）。',
  },
  {
    id: 'dihe',
    term: '地和',
    category: '鸣牌与和牌',
    brief: '闲家首巡无人鸣牌的情况下，第一次摸牌即自摸和牌（役满）。',
  },
  {
    id: 'guoshi',
    term: '国士无双',
    category: '鸣牌与和牌',
    brief: '集齐全部 13 种幺九牌再加任意 1 张幺九对子和牌（役满）。',
  },
  {
    id: 'guoshi_13',
    term: '国士无双十三面',
    category: '鸣牌与和牌',
    brief: '集齐 13 种各异幺九牌并听全部 13 种幺九牌完成和牌（双倍役满）。',
  },
  {
    id: 'dasanyuan',
    term: '大三元',
    category: '鸣牌与和牌',
    brief: '集齐中、发、白全部 3 组刻子或杠子（役满）。',
  },
  {
    id: 'xiaosixi',
    term: '小四喜',
    category: '鸣牌与和牌',
    brief: '东、南、西、北中 3 组刻/杠加剩下 1 种风牌作雀头（役满）。',
  },
  {
    id: 'dasixi',
    term: '大四喜',
    category: '鸣牌与和牌',
    brief: '集齐东、南、西、北全部 4 组刻子或杠子（双倍役满）。',
  },
  {
    id: 'ziyise',
    term: '字一色',
    category: '鸣牌与和牌',
    brief: '全部 14 张牌均由字牌（东南西北中发白）构成（役满）。',
  },
  {
    id: 'sianke',
    term: '四暗刻',
    category: '鸣牌与和牌',
    brief: '门前清状态下集齐 4 组暗刻（含暗杠），且在双碰听牌时通过自摸和牌（役满）。',
    detail: '若以双碰听牌荣和他家弃牌，所凑成的第 4 组刻子视作明刻，不计四暗刻。',
  },
  {
    id: 'sianke_danqi',
    term: '四暗刻单骑',
    category: '鸣牌与和牌',
    brief: '门前清状态下已备齐 4 组暗刻，以单骑听雀头完成和牌（自摸荣和皆可，双倍役满）。',
  },
  {
    id: 'qinglaotou',
    term: '清老头',
    category: '鸣牌与和牌',
    brief: '全部 14 张牌仅由 1、9 老头牌组成（役满）。',
  },
  {
    id: 'lvyise',
    term: '绿一色',
    category: '鸣牌与和牌',
    brief: '全部 14 张牌仅由 2/3/4/6/8 条与发财组成（役满）。',
  },
  {
    id: 'sigangzi',
    term: '四杠子',
    category: '鸣牌与和牌',
    brief: '本局完成全部 4 组杠子并单骑凑齐雀头和牌（役满）。',
  },
  {
    id: 'jiulian',
    term: '九莲宝灯',
    category: '鸣牌与和牌',
    brief: '门前清同一数牌呈「1112345678999 + 同花色任意 1 张」（役满）。',
  },
  {
    id: 'chunzheng_jiulian',
    term: '纯正九莲宝灯',
    category: '鸣牌与和牌',
    brief: '和牌前严格持有一门「1112345678999」并听同花色 9 面牌（双倍役满）。',
  },

  // ================= 学院机制 =================
  {
    id: 'xuezhan',
    term: '血战到底',
    aliases: ['血战'],
    category: '学院机制',
    brief: '学院核心淘汰赛制：和牌转化为扣血伤害，HP 归零即淘汰出局。',
    detail: '正式局与友人赛初始 75 HP，场上仅剩最后 1 名存活雀士时立刻决出胜者。',
  },
  {
    id: 'queling',
    term: '雀灵',
    aliases: ['AP'],
    category: '学院机制',
    brief: '施放英雄主动技、雀卡与商店重抽共用的行动能量。',
    detail: '开局默认 1 AP，上限 5 AP；自己每次正常回合开始时自动 +1 AP。',
  },
  {
    id: 'queka',
    term: '雀卡',
    aliases: ['技能卡'],
    category: '学院机制',
    brief: '分属「谋/战/御/运/生」五大流派的对局战术卡牌。',
    detail: '每人拥有 20 张独立私池，备用槽上限 3 张，施放后进入 3 轮冷却再归还卡池。',
  },
  {
    id: 'anquanpai',
    term: '安全牌',
    category: '学院机制',
    brief: '玩家亲手标记的金盾保护牌，免疫对手的换牌与验牌干扰。',
    detail: '正常摸切阶段右键手牌或点按钮最多标记 4 张，荒牌续局后自动清空。',
  },
  {
    id: 'feianquanpai',
    term: '非安全牌',
    aliases: ['非安全手牌'],
    category: '学院机制',
    brief: '手牌中既未被标记为安全牌、也未处于【私人保镖】保护下的牌。',
    detail: '可以被【拿来吧你】作为置换支付牌，也会被【我要验牌】查看，或被【私人保镖】选为保护目标。',
  },
  {
    id: 'hp',
    term: '生命值',
    aliases: ['HP'],
    category: '学院机制',
    brief: '雀士的对局耐久数值，正式局与友人赛初始为 75 HP，归零即淘汰出局。',
    detail: '和牌与直伤技能会扣减生命值，生系雀卡可回复生命值；澪发动【立直】需主动消耗 6 HP。',
  },
  {
    id: 'yaoji',
    term: '幺鸡',
    aliases: ['「一条」', '【一条】'],
    category: '学院机制',
    brief: '即条子数牌中的「1 条」（一条），是咯哒专属机制的核心牌。',
    detail: '本局首张被切出的幺鸡会触发【冲锋鸡】结算；咯哒摸到幺鸡还会触发【生蛋】回 1 AP 并提供伤害加成。',
  },
  {
    id: 'shanggong',
    term: '上贡',
    category: '学院机制',
    brief: '每次和牌后，输家需交出 1 张手牌供和牌者私密查看并决定是否互换。',
    detail: '自摸时所有对手各交 1 张，和牌者最多可挑 1 张交换；淘汰者由系统自动代选。',
  },
  {
    id: 'anzhi',
    term: '暗置触发',
    aliases: ['暗置'],
    category: '学院机制',
    brief: '首次触发生效前对对手隐藏的战术部署。',
    detail: '适合制造信息差反制对手，如亢奋、护盾、金身与私人保镖等。',
  },
  {
    id: 'xiaoguo_moqie',
    term: '效果摸切',
    category: '学院机制',
    brief: '由雀卡或状态触发的额外摸牌并立即切出。',
    detail: '效果摸切不会回复 AP，正常情况下仍可触发场上弃牌响应。',
  },
  {
    id: 'jineng_jieduan',
    term: '技能阶段',
    category: '学院机制',
    brief: '自己回合内摸牌前的阶段，可自由施放雀卡或英雄主动技。',
    detail: '若当前 AP 不足以发动任意可用技能或卡牌，系统将自动跳过并进入摸牌。',
  },
  {
    id: 'sanjindao',
    term: '三金倒',
    category: '学院机制',
    brief: '汐金持有 3 张专属「金」牌时可触发的强力换牌与全场直伤效果。',
    detail: '触发后可重整手牌并对全体存活对手造成 6 点直接伤害。',
  },
  {
    id: 'chongfengji',
    term: '冲锋鸡',
    category: '学院机制',
    brief: '咯哒专属机制：争夺本局首张被切出的「一条」。',
    detail: '若由自己切出且未被鸣走，对全体对手造成 6 点直伤；否则自己承受 6 点直伤。',
  },
  {
    id: 'fanji',
    term: '翻鸡',
    category: '学院机制',
    brief: '咯哒造成或受到和牌伤害后，消耗 1 AP 随机将 1 种牌指定为己方「鸡」。',
    detail: '每局最多拥有 5 个鸡牌标记，结算时每持 1 张鸡牌额外 +6 伤害。',
  },
  {
    id: 'mark_jin',
    term: '「金」',
    aliases: ['【金】', '“金”'],
    category: '学院机制',
    brief: '汐金每局随机指定的专属标记牌种。',
    detail: '持有「金」期间只能自摸，但可配合夺金、炼金与三金倒打出高额奇袭。',
  },
  {
    id: 'mark_ji',
    term: '「鸡」',
    aliases: ['【鸡】', '“鸡”', '鸡牌'],
    category: '学院机制',
    brief: '咯哒本局累计翻出的鸡牌标记（含一条）。',
    detail: '摸到鸡牌可 +1 AP；和牌伤害结算时来源每持 1 张鸡牌伤害 +6。',
  },

  // ================= 战斗状态 =================
  {
    id: 'status_dingque',
    term: '定缺',
    aliases: ['定缺牌', '缺门'],
    category: '战斗状态',
    brief: '小幺专属机制：开局选定 1 门花色为缺门。',
    detail: '手牌、副露或和牌张中仍持有缺门花色时，无法宣告和牌。',
  },
  {
    id: 'status_riichi',
    term: '立直',
    category: '战斗状态',
    brief: '澪专属状态：门清听牌时消耗 6 HP 锁定手牌进入备战态。',
    detail: '锁定期间仅可摸切，但造成和牌伤害 +50%，受到和牌伤害 -50%。',
  },
  {
    id: 'status_jingu',
    term: '禁锢',
    category: '战斗状态',
    brief: '跳过下一次正常的「摸牌 + 切牌」阶段。',
    detail: '属于公开负面状态，被禁锢回合仍可使用英雄技能与雀卡。',
  },
  {
    id: 'status_chengshang',
    term: '承伤',
    category: '战斗状态',
    brief: '由【跟你爆了】施加的公开负面状态，分担对手转嫁的伤害。',
    detail: '承接目标经过自身减伤后剩余伤害的 30%。',
  },
  {
    id: 'status_yishang',
    term: '移伤',
    category: '战斗状态',
    brief: '将自身经防御与金身判定后剩余伤害的 30% 转嫁给绑定目标。',
    detail: '转嫁后的伤害不会再次触发二次转移或目标护盾。',
  },
  {
    id: 'status_kangfen',
    term: '亢奋',
    category: '战斗状态',
    brief: '暗置增益：鸣牌与和牌相关伤害 +30%（攻方倍率区）。',
  },
  {
    id: 'status_hudun',
    term: '护盾',
    category: '战斗状态',
    brief: '暗置增益：因放炮（被荣和）所受伤害 -50%（守方倍率区）。',
  },
  {
    id: 'status_jinshen',
    term: '金身',
    aliases: ['伤害豁免', '豁免'],
    category: '战斗状态',
    brief: '暗置免伤：直接豁免即将到来的伤害并使其归 0。',
    detail: '【早有防备】限定指定对手 1 次；【向死而生】提供全源 3 次免伤。',
  },
  {
    id: 'status_yusheng',
    term: '愈生',
    category: '战斗状态',
    brief: '暗置续航：满足对应弃牌、副露或吸血条件时回复生命值。',
  },
  {
    id: 'status_safebox',
    term: '私人保镖',
    category: '战斗状态',
    brief: '暗置保护：保护至多 3 张非安全手牌免受换牌与验牌影响。',
    detail: '具体受保护的牌始终仅本人可见。',
  },
  {
    id: 'status_budui',
    term: '不对不对',
    category: '战斗状态',
    brief: '暗置控牌：下次摸牌若非指定花色，自动与牌山随机 1 张交换。',
  },
  {
    id: 'status_duide',
    term: '对的对的',
    category: '战斗状态',
    brief: '暗置节奏：下回合前场上每切出 1 张指定花色牌，下回合初兑现 1 次额外摸切。',
  },
  {
    id: 'fumian_zhuangtai',
    term: '负面状态',
    category: '战斗状态',
    brief: '对自身不利的公开减益效果（目前包含【禁锢】与【承伤】）。',
    detail: '在名牌状态栏中以红框高亮显示，可使用御系净化雀卡指定移除其中 1 项。',
  },
  {
    id: 'shoupai_suoding',
    term: '手牌锁定',
    aliases: ['锁定状态', '锁定手牌', '锁手牌'],
    category: '战斗状态',
    brief: '澪宣告【立直】后进入的手牌冻结状态，期间仅可执行摸切、和牌或不影响听牌结构的暗杠。',
    detail: '锁定期间无法使用换牌类雀卡（【多多益善】与【不对不对】不受此限）。',
  },
];

const SURFACE_TO_ENTRY = new Map<string, GlossaryEntry>();
for (const entry of GLOSSARY_ENTRIES) {
  SURFACE_TO_ENTRY.set(entry.term, entry);
  if (entry.aliases) {
    for (const alias of entry.aliases) {
      SURFACE_TO_ENTRY.set(alias, entry);
    }
  }
}

const ALL_SURFACES = Array.from(SURFACE_TO_ENTRY.keys()).sort(
  (a, b) => b.length - a.length || a.localeCompare(b, 'zh-CN'),
);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSurfacePattern(surface: string): string {
  const escaped = escapeRegExp(surface);
  // 纯 ASCII 字母缩写（如 AP）强制要求两侧无其他英文字母，避免误命中 APPLE / map
  if (/^[A-Za-z]+$/.test(surface)) {
    return `(?<![A-Za-z])${escaped}(?![A-Za-z])`;
  }
  return escaped;
}

const DEFAULT_MATCH_REGEX = new RegExp(ALL_SURFACES.map(buildSurfacePattern).join('|'), 'g');

export function lookupGlossaryTerm(term: string): GlossaryEntry | null {
  const trimmed = term.trim();
  if (!trimmed) return null;
  return SURFACE_TO_ENTRY.get(trimmed) ?? null;
}

export function tokenizeGlossaryText(
  text: string,
  options?: { excludeTerms?: string[] },
): GlossaryToken[] {
  if (!text) return [];

  let regex = DEFAULT_MATCH_REGEX;
  const excludeList = options?.excludeTerms;
  if (excludeList && excludeList.length > 0) {
    const excludeSet = new Set(excludeList.map((s) => s.trim()).filter(Boolean));
    if (excludeSet.size > 0) {
      const filtered = ALL_SURFACES.filter((surface) => {
        if (excludeSet.has(surface)) return false;
        const entry = SURFACE_TO_ENTRY.get(surface);
        if (!entry) return false;
        return !excludeSet.has(entry.term);
      });
      if (filtered.length === 0) {
        return [{ text }];
      }
      regex = new RegExp(filtered.map(buildSurfacePattern).join('|'), 'g');
    }
  } else {
    regex.lastIndex = 0;
  }

  const tokens: GlossaryToken[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    const matchedText = match[0];
    if (start > cursor) {
      tokens.push({ text: text.slice(cursor, start) });
    }
    const entry = SURFACE_TO_ENTRY.get(matchedText);
    tokens.push(entry ? { text: matchedText, entry } : { text: matchedText });
    cursor = start + matchedText.length;
  }

  if (cursor < text.length) {
    tokens.push({ text: text.slice(cursor) });
  }

  return tokens;
}

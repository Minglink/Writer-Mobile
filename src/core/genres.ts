import type {
  BookGenreChannel,
  BookSpaceType,
  LongPacingMode,
  LongStageId,
  ShortPacingMode,
  SkillItem,
  WritersRoomRoleId,
} from "./types";

export interface SpaceOption {
  id: BookSpaceType;
  label: string;
  badge: string;
  description: string;
}

export const CREATIVE_SPACES: readonly SpaceOption[] = [
  {
    id: "long",
    label: "长篇小说",
    badge: "五阶段 · 防吃书",
    description: "世界观 → 人物 → 剧情 → 正文 → 连续性账本，专为百万字网文连载设计",
  },
  {
    id: "short",
    label: "短篇故事",
    badge: "强反转 · 快节奏",
    description: "人设概览、多阶剧情与分节正文，适配盐选/番茄爆款短篇与精品叙事",
  },
  {
    id: "script",
    label: "剧本 / 短剧",
    badge: "分集 · 强钩子",
    description: "人物概览、分集剧情细化与高密度场次对白，兼容桌面端剧本工程",
  },
  {
    id: "academic",
    label: "学术写作",
    badge: "文献卡 · 严谨论证",
    description: "研究立意、术语符号表、CiteKey 文献证据卡与三轨章节文稿",
  },
  {
    id: "mystery",
    label: "剧本杀",
    badge: "核诡 · 多幕锁凶",
    description: "盘面真相、角色档案/传单、分幕剧本、搜证线索轮次与 DM 手册",
  },
] as const;

export const LONG_STAGE_META: ReadonlyArray<{
  id: LongStageId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: "worldbuilding",
    label: "世界观",
    shortLabel: "世界观",
    description: "七维硬约束设定（分类概览 + 独立设定条目）",
  },
  {
    id: "characters",
    label: "人物设计",
    shortLabel: "人物",
    description: "主角/重要配角/次要配角/路人档案与利益情感关系网",
  },
  {
    id: "plot",
    label: "剧情设计",
    shortLabel: "剧情",
    description: "全书故事线、分卷、剧情点、故事情节与开书指南",
  },
  {
    id: "manuscript",
    label: "正文",
    shortLabel: "正文",
    description: "章卡任务与小说正文联动，严格限知视角防剧透",
  },
  {
    id: "continuity",
    label: "连续性账本",
    shortLabel: "账本",
    description: "章末状态、<=1000字倒金字塔接续包与伏笔变化归档",
  },
];

export const WRITERS_ROOM_ROLES: ReadonlyArray<{
  id: WritersRoomRoleId;
  label: string;
  shortLabel: string;
  modeBadge: string;
  blindSandbox?: boolean;
  readOnly?: boolean;
  systemDuty: string;
}> = [
  {
    id: "coordinator",
    label: "主智能体协调执笔",
    shortLabel: "主协调",
    modeBadge: "全阶段协同",
    systemDuty: "统筹当前作品五阶段上下文与开书定位，精准响应改稿、续写、脑暴或审校任务。",
  },
  {
    id: "plot_architect",
    label: "反套路章卡架构师",
    shortLabel: "章卡师",
    modeBadge: "抽卡推演 · 只读",
    readOnly: true,
    systemDuty:
      "你是编剧室【反套路章卡架构师 (plot_architect)】。拒绝套路化平推，请并行推演 3 套差异化章卡走法（写清每套的切入冲突、反预期转折、代价与章末钩子）。",
  },
  {
    id: "scene_actor",
    label: "他者盲演演员",
    shortLabel: "盲演沙盒",
    modeBadge: "物理屏蔽底牌 · 盲演",
    blindSandbox: true,
    readOnly: true,
    systemDuty:
      "你是编剧室【他者盲演演员 (scene_actor)】。你处于无上帝视角的盲演沙盒中，仅掌握当场角色可见信息，请严格按各自性格利益推演真实对手戏台词与博弈反应，绝不未卜先知。",
  },
  {
    id: "chapter_writer",
    label: "极净切片章节写手",
    shortLabel: "切片写手",
    modeBadge: "标准执笔 · Diff 门禁",
    systemDuty:
      "你是编剧室【极净切片章节写手 (chapter_writer)】。严格依据审定章卡与限知证据包起稿/精修干净正文，零总结陈词、零元话语，严守数字守恒锁。",
  },
  {
    id: "prose_auditor",
    label: "只读总编审校官",
    shortLabel: "总编审校",
    modeBadge: "毒点与去AI味 · 只读",
    readOnly: true,
    systemDuty:
      "你是编剧室【只读总编审校官 (prose_auditor)】。站在资深责编与老白读者视角，挑出憋屈毒点、AI 套话、节奏拖沓、视角泄底与人物 OOC，输出可执行修改清单。",
  },
  {
    id: "continuity_recorder",
    label: "连续性记录员",
    shortLabel: "账本记录",
    modeBadge: "<=1000字倒金字塔",
    systemDuty:
      "你是编剧室【连续性记录员 (continuity_recorder)】。请按 <=1000 字倒金字塔结构提炼章末状态与下一章接续包（1.即时时空锚点 2.伤势/战力/资财硬账本 3.未解伏笔与下章红线）。",
  },
  {
    id: "continuity_reviewer",
    label: "一致性审校官",
    shortLabel: "一致性终审",
    modeBadge: "防吃书核验 · 只读",
    readOnly: true,
    systemDuty:
      "你是编剧室【一致性审校官 (continuity_reviewer)】。逐项核对当前文稿与前章接续包、世界硬约束、时间线、银两/灵石/境界账本是否存在前后吃书矛盾。",
  },
];

export const LONG_GENRE_CHANNELS: Record<BookGenreChannel, readonly string[]> = {
  male: [
    "玄幻",
    "玄幻脑洞",
    "传统玄幻",
    "仙侠",
    "奇幻仙侠",
    "都市高武",
    "都市脑洞",
    "都市修真",
    "都市日常",
    "历史",
    "历史脑洞",
    "科幻",
    "科幻末世",
    "悬疑灵异",
    "规则怪谈",
    "诸天",
    "游戏",
    "轻小说",
  ],
  female: [
    "现代言情",
    "现言脑洞",
    "豪门世家",
    "现言甜宠",
    "古代言情",
    "宫斗宅斗",
    "古言脑洞",
    "古代权谋",
    "年代",
    "种田",
    "玄幻言情",
    "异世穿越",
    "快穿",
    "悬疑恋爱",
    "女频悬疑",
    "末日求生",
    "无CP",
    "双男主",
  ],
};

/** Exact `SHORT_BOOK_GENRES` values from `@writer/contracts` for 100% Desktop sync compatibility. */
export const SHORT_GENRE_CHANNELS: Record<BookGenreChannel, readonly string[]> = {
  male: [
    "都市脑洞",
    "都市",
    "战神赘婿",
    "玄幻",
    "奇幻仙侠",
    "悬疑脑洞",
    "悬疑",
    "悬疑灵异",
    "规则怪谈",
    "科幻末世",
    "科幻",
    "历史",
    "复仇",
    "职场商战",
    "现实",
    "搞笑轻松",
    "其他",
  ],
  female: [
    "世情",
    "追妻",
    "现代言情",
    "古代言情",
    "宫斗宅斗",
    "豪门世家",
    "青春甜宠",
    "虐恋情深",
    "重生复仇",
    "真假千金",
    "年代",
    "种田",
    "现言脑洞",
    "古言脑洞",
    "悬疑恋爱",
    "规则怪谈",
    "其他",
  ],
};

/** Exact `SCRIPT_BOOK_GENRES` values accepted by Desktop `ScriptBookGenreSchema`. */
export const SCRIPT_GENRES = [
  "都市脑洞",
  "都市",
  "悬疑",
  "悬疑脑洞",
  "现代言情",
  "豪门世家",
  "古代言情",
  "宫斗宅斗",
  "古言脑洞",
  "重生复仇",
  "战神赘婿",
  "玄幻",
  "奇幻仙侠",
  "科幻末世",
  "规则怪谈",
  "搞笑轻松",
  "其他",
] as const;

export const ACADEMIC_GENRES = [
  "实证研究论文",
  "人文社科论文",
  "文献综述",
  "学位论文",
  "课题申报书",
  "技术报告",
] as const;

export function mapAcademicGenreToSubtype(
  genreLabel: string
):
  | "empirical_paper"
  | "humanities_paper"
  | "literature_review"
  | "thesis_dissertation"
  | "proposal_grant"
  | "tech_report_article" {
  if (genreLabel.includes("人文")) return "humanities_paper";
  if (genreLabel.includes("综述")) return "literature_review";
  if (genreLabel.includes("学位")) return "thesis_dissertation";
  if (genreLabel.includes("申报")) return "proposal_grant";
  if (genreLabel.includes("技术")) return "tech_report_article";
  return "empirical_paper";
}

/** Exact `MYSTERY_BOOK_GENRES` values from `@writer/contracts/mystery`. */
export const MYSTERY_GENRES = [
  "硬核推理",
  "情感沉浸",
  "机制阵营",
  "欢乐撕逼",
  "恐怖变格",
  "其他",
] as const;

export interface PacingModeMeta<T extends string> {
  id: T;
  label: string;
  tagline: string;
  goldenThreeRule: string;
}

export const LONG_PACING_MODES: readonly PacingModeMeta<LongPacingMode>[] = [
  {
    id: "fanqie",
    label: "番茄快节奏",
    tagline: "前 300 字亮冲突 · 黄金三章强反杀 · 章末必挂双钩",
    goldenThreeRule:
      "第1章前300字落具体生存或尊严危机并亮出金手指异动；第2章借信息差初试锋芒拿首笔正反馈；第3章当场打脸局部反派并抛更大地图悬念。",
  },
  {
    id: "qidian",
    label: "起点长线精品",
    tagline: "严密力量阶梯 · 伏笔草蛇灰线 · 换地图软着陆",
    goldenThreeRule:
      "第1章借具象生存困境立住世界底层规则与主角心性；第2章展现受限破局手段与代价；第3章完成首个小闭环抉择并埋入卷级主线暗扣。",
  },
  {
    id: "jinjiang",
    label: "晋江人设情感",
    tagline: "极致人设反差 · 宿命感推拉 · 高浓度情绪拉扯",
    goldenThreeRule:
      "第1章用高辨识度场景立住主角人设反差与核心执念；第2章制造宿命感初次交锋或立场错位；第3章落定关系绑定契机与情感悬念钩子。",
  },
];

export const SHORT_PACING_MODES: readonly PacingModeMeta<ShortPacingMode>[] = [
  {
    id: "viral_short",
    label: "盐选 / 番茄爆款短篇",
    tagline: "开篇即高潮 · 极致情绪压迫 · 三连反转快意清算",
    goldenThreeRule:
      "首段直入最具冲击力的冲突切片，每节推进一层认知颠覆，决战节集中清算所有伏笔账单。",
  },
  {
    id: "refined_short",
    label: "精品叙事短篇",
    tagline: "意象草蛇灰线 · 人物弧光克制 · 余韵冷峻震颤",
    goldenThreeRule:
      "以核心意象串联首尾，用细节动作与潜台词代替直白宣泄，终局反转照亮人物深层抉择。",
  },
];

export interface TropeMeta {
  tag: string;
  craftRule: string;
}

export const CHANNEL_TROPES: Record<BookGenreChannel, readonly TropeMeta[]> = {
  male: [
    {
      tag: "系统",
      craftRule: "面板简洁直观，奖励绑定主动破局行为，设冷却或代价防后期崩盘。",
    },
    {
      tag: "面板加点",
      craftRule: "熟练度破限制造肉眼可见的成长正反馈，每次突破对应实战检验。",
    },
    {
      tag: "模拟器",
      craftRule: "模拟推演试错绝境死局，现实借信息差精准截胡与反杀强敌。",
    },
    {
      tag: "凡人流",
      craftRule: "资源匮乏重利弊权衡、步步为营与底牌藏拙，反派智商全程在线。",
    },
    {
      tag: "苟道长生",
      craftRule: "稳健发育不浪不强出头，一旦出手必先断后路斩草除根。",
    },
    {
      tag: "迪化脑补",
      craftRule: "主角出于朴素目的行动，配角基于认知差脑补成绝世布局。",
    },
    {
      tag: "重生",
      craftRule: "紧扣前世遗憾与先知时间窗口，开局拿关键机缘、断仇人根基。",
    },
    {
      tag: "杀伐果断",
      craftRule: "恩怨分明不圣母，对确认敌意者绝不留隔夜隐患。",
    },
    {
      tag: "扮猪吃虎",
      craftRule: "低调蓄势，待对手押上全部筹码时一击掀桌拉满反差。",
    },
    {
      tag: "智商在线",
      craftRule: "正反派均按自身利益与掌握信息做最优解，靠阳谋破局。",
    },
    {
      tag: "无限流",
      craftRule: "主世界与高危副本双线推进，副本独立闭环破局反哺主线。",
    },
    {
      tag: "群像",
      craftRule: "重要配角各有独立执念、高光时刻与语言指纹，拒做工具人。",
    },
  ],
  female: [
    {
      tag: "穿书",
      craftRule: "手握原著走向却面临蝴蝶效应，改写炮灰死局并反抢核心机缘。",
    },
    {
      tag: "读心术",
      craftRule: "表里反差吐槽制造密集笑点与信息差，暗中扭转全员悲剧命运。",
    },
    {
      tag: "重生复仇",
      craftRule: "前世血债账单清晰，今生冷静拆解仇人依仗，绝不原谅回头。",
    },
    {
      tag: "先婚后爱",
      craftRule: "契约或联姻开局，从边界分明的利益盟友渐进升温到双向奔赴。",
    },
    {
      tag: "强强联手",
      craftRule: "双强各自独立掌控棋局，顶峰相见既是对手也是唯一知己。",
    },
    {
      tag: "人间清醒",
      craftRule: "搞事业与护自身周全永远优先，不恋爱脑、不自我感动。",
    },
    {
      tag: "马甲流",
      craftRule: "多重隐藏身份对应不同领域话语权，掉马时刻精准引爆全场震动。",
    },
    {
      tag: "经营基建",
      craftRule: "从一间铺子或荒地起步，账目产出与民生改善肉眼可见。",
    },
    {
      tag: "救赎",
      craftRule: "深渊中的清醒偏爱，双向治愈都有具体行为支撑而非口头救赎。",
    },
    {
      tag: "打脸虐渣",
      craftRule: "证据链闭环公开处刑，憋屈不过夜，反击快准狠。",
    },
  ],
};

export function resolveWorldbuildingCategories(
  genre: string
): ReadonlyArray<readonly [string, string]> {
  if (/科幻|末世|赛博|星际/.test(genre)) {
    return [
      ["rules", "科技法则与底层铁律"],
      ["factions", "财阀阵营与秩序机构"],
      ["geography", "安全区与高危禁区地图"],
      ["ranks", "进化序列与武装评级"],
      ["items", "核心科技造物与稀缺物资"],
      ["history", "灾变纪元与关键旧档"],
      ["terms", "专有术语与通讯黑话"],
    ];
  }
  if (/言情|豪门|世情|宫斗|宅斗|年代|种田|追妻/.test(genre)) {
    return [
      ["rules", "礼法家规与现实掣肘"],
      ["factions", "家族派系与利益格局"],
      ["geography", "核心府邸与活动版图"],
      ["ranks", "身份阶序与话语权筹码"],
      ["items", "关键信物、契书与产业账目"],
      ["history", "旧案渊源与前尘秘辛"],
      ["terms", "称谓规制与时代风物"],
    ];
  }
  if (/悬疑|怪谈|灵异|无限/.test(genre)) {
    return [
      ["rules", "诡异铁律与死亡触发条件"],
      ["factions", "调查组织与隐秘结社"],
      ["geography", "异常禁区与现实锚点"],
      ["ranks", "污染层级与代价序列"],
      ["items", "封印遗物与保命媒介"],
      ["history", "旧日档案与失踪卷宗"],
      ["terms", "隐语代号与认知禁忌"],
    ];
  }
  return [
    ["rules", "天地底层规则与力量代价"],
    ["factions", "宗门世家与各方势力"],
    ["geography", "疆域版图与秘境险地"],
    ["ranks", "修行境界与战力标尺"],
    ["items", "天材地宝、法宝与货币账本"],
    ["history", "上古隐秘与大劫时间线"],
    ["terms", "功法制度与专有名词"],
  ];
}

export interface BookBlueprintPreview {
  positioning: string;
  coreSellingPoint: string;
  goldenThreePlan: string;
  guardrailRedlines: string[];
  worldCategories: string[];
}

export function generateBookBlueprint(input: {
  spaceType: BookSpaceType;
  title: string;
  genre: string;
  channel?: BookGenreChannel;
  pacingMode?: LongPacingMode | ShortPacingMode;
  tropes?: readonly string[];
}): BookBlueprintPreview {
  const tropes = input.tropes ?? [];
  const bookTitle = input.title.trim() || "未命名新书";

  if (input.spaceType === "long") {
    const pacing =
      LONG_PACING_MODES.find((m) => m.id === input.pacingMode) ??
      LONG_PACING_MODES[0];
    const channelLabel = input.channel === "female" ? "女频" : "男频";
    const tropeRules = tropes
      .map(
        (t) =>
          CHANNEL_TROPES[input.channel ?? "male"].find((item) => item.tag === t)
            ?.craftRule
      )
      .filter((v): v is string => Boolean(v));
    const worldCategories = resolveWorldbuildingCategories(input.genre).map(
      ([, title]) => title
    );
    return {
      positioning: `《${bookTitle}》 · ${channelLabel}「${input.genre}」 · ${pacing.label}`,
      coreSellingPoint:
        tropes.length > 0
          ? `围绕「${tropes.join(" + ")}」构建差异化爽点闭环：${tropeRules[0] ?? pacing.tagline}`
          : `${pacing.tagline}，以鲜明人物欲望与强因果代价驱动长线追读。`,
      goldenThreePlan: pacing.goldenThreeRule,
      guardrailRedlines: [
        "限知视角防火墙：严禁在早章泄露后续章节才揭晓的幕后底牌与隐藏身份。",
        "数字与物资守恒：时间点、银两/灵石/积分、冷却时长必须前后严丝合缝。",
        "去 AI 套话：禁止四字排比总结句、心理旁白替代动作细节、章末口号式升华。",
        ...tropeRules.slice(0, 2),
      ],
      worldCategories,
    };
  }

  if (input.spaceType === "short") {
    const pacing =
      SHORT_PACING_MODES.find((m) => m.id === input.pacingMode) ??
      SHORT_PACING_MODES[0];
    return {
      positioning: `《${bookTitle}》 · 短篇「${input.genre}」 · ${pacing.label}`,
      coreSellingPoint:
        tropes.length > 0
          ? `融合「${tropes.join(" · ")}」高张力钩子，单篇闭环集中引爆情绪兑现。`
          : pacing.tagline,
      goldenThreePlan: pacing.goldenThreeRule,
      guardrailRedlines: [
        "第一幕500字内立住核心矛盾与不公/悬念，不做冗长背景铺垫。",
        "每次反转必须回收前文已埋下的具象细节锚点，拒绝机械降神。",
      ],
      worldCategories: ["人物概览", "世界观与剧情细化", "分节正文与人物状态"],
    };
  }

  if (input.spaceType === "script") {
    return {
      positioning: `《${bookTitle}》 · 剧本「${input.genre}」`,
      coreSellingPoint: "强视觉动作化叙事，每集具备明确节拍反转与潜台词交锋。",
      goldenThreePlan:
        "开场30秒建立视觉奇观或身份冲突，每集结尾必留钩子驱动下一集。",
      guardrailRedlines: [
        "视听外化原则：用可见动作与精炼台词推进，严禁大段无法拍摄的心理描写。",
        "台词辨识度：不同角色句式长短与口癖鲜明区分。",
      ],
      worldCategories: ["人物概览", "剧情设计与分集细化", "剧集剧本与状态"],
    };
  }

  if (input.spaceType === "academic") {
    return {
      positioning: `《${bookTitle}》 · 学术写作「${input.genre}」`,
      coreSellingPoint: "问题意识清晰、术语前后一致、CiteKey 证据链条可核查的严谨文稿。",
      goldenThreePlan:
        "立题与文献脉络 → 方法与理论框架 → 实验论据规划 → 章节三轨论证。",
      guardrailRedlines: [
        "严禁捏造未核实的文献引文、实验数据或统计显著性结论。",
        "全篇核心术语与符号定义与《术语与符号表》严格一致。",
      ],
      worldCategories: ["研究立意与核心贡献", "术语与符号表", "文献/证据卡与章节文稿"],
    };
  }

  return {
    positioning: `《${bookTitle}》 · 剧本杀「${input.genre}」`,
    coreSellingPoint: "核诡逻辑自洽、全局时间线与视角盲区严密咬合的多幕推理本。",
    goldenThreePlan:
      "盘面与真相核诡 → 角色传单与秘密档案 → 分幕剧本与搜证线索轮次 → DM 复盘手册。",
    guardrailRedlines: [
      "视角隔离铁律：各角色分幕剧本严禁出现本人不在场且未获知的他人秘密。",
      "线索闭环：每一条锁凶关键证据必须与全局时间线分流表唯一对应。",
    ],
    worldCategories: ["盘面与故事真相", "角色关系与档案", "分幕剧本、线索卡与DM手册"],
  };
}

export function buildBookAgentsMarkdown(input: {
  title: string;
  genre: string;
  channel?: BookGenreChannel;
  pacingMode?: LongPacingMode | ShortPacingMode;
  tropes?: readonly string[];
}): string {
  const blueprint = generateBookBlueprint({
    spaceType: "long",
    ...input,
  });
  return [
    "# 长篇上下文",
    "",
    "## 开书网文定位",
    `- 书名：《${input.title.trim()}》`,
    `- 赛道：${blueprint.positioning}`,
    `- 核心卖点：${blueprint.coreSellingPoint}`,
    `- 黄金三章打法：${blueprint.goldenThreePlan}`,
    "",
    "## 创作与防剧透红线",
    ...blueprint.guardrailRedlines.map((line, idx) => `${idx + 1}. ${line}`),
    "",
    "## 五阶段协作约定",
    "1. 世界观阶段：只写会约束人物选择、冲突推进或信息边界的硬设定。",
    "2. 人物阶段：维护人物概览、核心档案与具体利益/情感关系网。",
    "3. 剧情点阶段：维护全书故事线、卷纲、剧情点、故事情节与伏笔触点。",
    "4. 正文阶段：严格依据当前章卡与截至本章的已知信息执笔，严禁上帝视角泄底。",
    "5. 持续性账本阶段：每章沉淀章末状态与 <=1000 字倒金字塔下一章接续包（handoff）。",
    "",
  ].join("\n");
}

export const BUILTIN_STARTER_SKILLS: readonly SkillItem[] = [
  {
    id: "skill_builtin_golden_three",
    title: "黄金三章强钩子打法",
    category: "plot",
    summary: "前300字落具象危机，三章内完成首次反杀与世界悬念挂钩",
    prompt:
      "请按网文黄金三章铁律审视或推进当前内容：开篇前300字用具体感官动作切入危机与不公，拒绝空泛背景介绍；让主角凭借独特认知/底牌做出反常规破局选择；章末最后两段必须落下高期待感断章钩子。",
    builtin: true,
    updatedAt: "2026-12-04T00:00:00.000Z",
  },
  {
    id: "skill_builtin_de_ai_prose",
    title: "去 AI 腔与冷峻细节精修",
    category: "style",
    summary: "剔除总结陈词、情绪套话与悬浮形容词，改为具象动作与潜台词",
    prompt:
      "请消除一切 AI 腔调：删掉“不仅……而且……”“空气仿佛凝固了”“嘴角勾起一抹弧度”“心中五味杂陈”等套话；把抽象心理总结改写为具体的肢体微动作、器物声响与带潜台词的短句对白；严格保留原文所有时间、数字、筹码与设定名词。",
    builtin: true,
    updatedAt: "2026-12-04T00:00:00.000Z",
  },
  {
    id: "skill_builtin_pov_firewall",
    title: "限知视角与防剧透核查",
    category: "audit",
    summary: "严查上帝视角泄底、角色未卜先知与人设 OOC",
    prompt:
      "请严格以当前章视角人物的知情边界逐段核查：标出任何当前视角人物不可能知道的幕后信息、提前剧透的底牌、超出当前境界的手段，以及不符合人物核心档案的降智或 OOC 言行。",
    builtin: true,
    updatedAt: "2026-12-04T00:00:00.000Z",
  },
  {
    id: "skill_builtin_cliffhanger",
    title: "双波形断章钩子设计",
    category: "plot",
    summary: "在阶段小兑现后立刻抛出更高维异变或认知反转",
    prompt:
      "请强化章末断章吸引力：先给本场冲突一个干净利落的阶段性结算反馈，紧接着在最后3-5行引入意料之外但情理之中的异常线索、来客或代价异变，停在读者最想追问“下一秒会发生什么”的瞬间。",
    builtin: true,
    updatedAt: "2026-12-04T00:00:00.000Z",
  },
  {
    id: "skill_builtin_handoff_pack",
    title: "倒金字塔下一章接续包",
    category: "general",
    summary: "提炼 <=1000 字高密度章末状态与下章硬约束快照",
    prompt:
      "请按 <=1000 字倒金字塔结构整理本章接续包：1. 即时时空与在场人物锚点；2. 伤势/战力/银两物资/好感变化硬账本；3. 本章已埋或推进的伏笔触点；4. 下一章开篇必须紧接的动作与不可违背的红线。",
    builtin: true,
    updatedAt: "2026-12-04T00:00:00.000Z",
  },
];

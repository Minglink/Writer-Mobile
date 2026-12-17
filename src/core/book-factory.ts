import { createStableId, sha256Hex, storageKey } from "./crypto";
import { literalMatcher, manuscriptExcerpt } from "./manuscript-search";
import {
  buildBookAgentsMarkdown,
  mapAcademicGenreToSubtype,
  MYSTERY_GENRES,
  resolveWorldbuildingCategories,
  SHORT_GENRE_CHANNELS,
} from "./genres";
import type {
  BookGenreChannel,
  BookSearchHit,
  BookSpaceType,
  BookTreeNode,
  LongPacingMode,
  MaterialItem,
  MobileBookProject,
  ShortPacingMode,
  SkillItem,
} from "./types";

const EMPTY_LINKED_MATERIALS = {
  character: [] as string[],
  gimmick: [] as string[],
  plot: [] as string[],
  draft: [] as string[],
  other: [] as string[],
};

const EMPTY_LINKED_SKILLS = {
  general: [] as string[],
  plot: [] as string[],
  style: [] as string[],
  other: [] as string[],
};

/** Exact Desktop `DEFAULT_LONG_CHARACTER_TYPES` from `@writer/contracts`. */
export const DESKTOP_CHARACTER_TYPES = [
  { id: "protagonist", title: "主角", order: 1 },
  { id: "major_supporting", title: "主要配角", order: 2 },
  { id: "minor_supporting", title: "次要配角", order: 3 },
  { id: "passerby", title: "路人", order: 4 },
] as const;

export type DesktopCharacterGroupId =
  (typeof DESKTOP_CHARACTER_TYPES)[number]["id"];

const VALID_SHORT_SCRIPT_GENRES = new Set<string>([
  ...SHORT_GENRE_CHANNELS.male,
  ...SHORT_GENRE_CHANNELS.female,
  "都市",
  "青春甜宠",
  "虐恋情深",
  "古代言情",
  "古言脑洞",
  "科幻",
  "职场商战",
  "搞笑轻松",
  "其他",
]);

function coerceShortScriptGenre(raw: string): string {
  return VALID_SHORT_SCRIPT_GENRES.has(raw) ? raw : "其他";
}

function coerceMysteryGenre(raw: string): string {
  return (MYSTERY_GENRES as readonly string[]).includes(raw) ? raw : "硬核推理";
}

export interface CreateMobileBookInput {
  spaceType: BookSpaceType;
  title: string;
  genre: string;
  channel?: BookGenreChannel;
  pacingMode?: LongPacingMode | ShortPacingMode;
  tropes?: string[];
  initialSeedNote?: string;
}

function chineseNumeral(n: number): string {
  const digits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  if (n <= 10) return n === 10 ? "十" : digits[n];
  if (n < 20) return `十${digits[n % 10]}`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return `${digits[tens]}十${rem === 0 ? "" : digits[rem]}`;
  }
  return String(n);
}

export function countManuscriptWords(text: string): number {
  if (!text) return 0;
  const cjk = text.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g);
  const words = text
    .replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, " ")
    .match(/[A-Za-z0-9_]+/g);
  return (cjk?.length ?? 0) + (words?.length ?? 0);
}

const totalWordsByFilesCache = new WeakMap<
  MobileBookProject["files"],
  number
>();

export function countBookTotalWords(book: MobileBookProject): number {
  const cached = totalWordsByFilesCache.get(book.files);
  if (cached !== undefined) return cached;
  let total = 0;
  for (const [path, content] of Object.entries(book.files)) {
    if (
      (path.startsWith("long/chapters/") && path.endsWith("/body.md")) ||
      path.endsWith(".body.md")
    ) {
      total += countManuscriptWords(content);
    }
  }
  totalWordsByFilesCache.set(book.files, total);
  return total;
}

/**
 * Creates a 100% Desktop `@writer/contracts`-validated book project across all 5 creative spaces:
 * - `long` -> `LongProjectManifestSchema` + `LongWorkspaceIndexSnapshotSchema`
 * - `short` / `script` -> `CurrentBookProjectManifestSchema` (`schemaVersion: 4`) + `portableBookSchema`
 * - `academic` -> `CurrentAcademicBookProjectManifestSchema` (`schemaVersion: 4`, `bookType: "academic"`)
 * - `mystery` -> `MysteryBookManifestSchema` (`schemaVersion: 1`, `kind: "writer.mystery-book"`)
 */
export function createMobileBook(input: CreateMobileBookInput): MobileBookProject {
  const now = new Date().toISOString();
  const title = input.title.trim() || "未命名作品";
  const tropes = (input.tropes ?? []).slice(0, 6);

  if (input.spaceType === "long") {
    const bookId = createStableId("longbook");
    const volumeId = createStableId("volume");
    const arcId = createStableId("arc");
    const storyPlotId = createStableId("storyplot");
    const chapterId = createStableId("chapter");
    const chKey = storageKey(chapterId);
    const spKey = storageKey(storyPlotId);

    const worldbuilding = resolveWorldbuildingCategories(input.genre).map(
      ([, catTitle], idx) => {
        const catId = createStableId("world");
        const overviewPath = `long/worldbuilding/${catId}/overview.md`;
        return {
          id: catId,
          title: catTitle,
          order: idx + 1,
          format: "list" as const,
          contentAuthority: "files" as const,
          overview: {
            id: `file_${catId}:overview`,
            path: overviewPath,
            updatedAt: now,
          },
          items: [],
        };
      }
    );

    const bodyPath = `long/chapters/${chKey}/body.md`;
    const cardPath = `long/chapters/${chKey}/card.md`;
    const statePath = `long/chapters/${chKey}/character-state.md`;
    const handoffPath = `long/chapters/${chKey}/handoff.md`;
    const foreshadowPath = `long/continuity/chapters/${chapterId}/foreshadowing-changes.md`;
    const storyPlotPath = `long/story-plots/${spKey}/body.md`;

    const indexSnapshot = {
      schemaVersion: 1,
      bookId,
      updatedAt: now,
      bookLine: {
        id: "file_long-book-line",
        path: "long/plot/book-line.md",
        updatedAt: now,
      },
      featureSettings: {
        worldbuildingItemLayout: "right-list",
        characterAndContinuityItemLayout: "right-list",
        plotItemLayout: "right-list",
      },
      worldbuilding,
      characterOverview: {
        id: "file_characters:overview",
        path: "long/characters/overview.md",
        updatedAt: now,
      },
      characterTypes: DESKTOP_CHARACTER_TYPES.map((t) => ({ ...t })),
      characters: [],
      characterFiles: [],
      plot: {
        volumes: [{ id: volumeId, title: "第一卷", order: 1, summary: "" }],
        arcs: [
          {
            id: arcId,
            volumeId,
            title: "第一剧情点",
            order: 1,
            summary: "",
            outline: "",
          },
        ],
        chapterCards: [
          {
            id: chapterId,
            volumeId,
            primaryArcId: arcId,
            title: "第一章",
            narrativeOrder: 1,
          },
        ],
        storyEvents: [],
        storyPlots: [
          {
            id: storyPlotId,
            arcId,
            title: "开篇冲突节拍",
            order: 1,
            file: {
              id: `file_${storyPlotId}:body`,
              path: storyPlotPath,
              updatedAt: now,
            },
          },
        ],
        eventConnections: [],
        narrativePlacements: [],
        foreshadowing: [],
      },
      chapters: [
        {
          chapterCardId: chapterId,
          body: { id: `file_${chapterId}:body`, path: bodyPath, updatedAt: now },
          card: { id: `file_${chapterId}:card`, path: cardPath, updatedAt: now },
          characterState: {
            id: `file_${chapterId}:character-state`,
            path: statePath,
            updatedAt: now,
          },
          handoff: {
            id: `file_${chapterId}:handoff`,
            path: handoffPath,
            updatedAt: now,
          },
          foreshadowingChanges: {
            id: `file_${chapterId}:continuity:foreshadowing-changes`,
            path: foreshadowPath,
            updatedAt: now,
          },
          worldReveals: null,
          characterContinuity: [],
          bodyStatus: "empty",
          commitId: null,
        },
      ],
      ledger: {
        committedThroughChapterId: null,
        commits: [],
        projection: {
          throughCommitId: null,
          facts: [],
          knowledge: [],
          openLoops: [],
          latestHandoff: null,
        },
      },
    };

    const manifest = {
      schemaVersion: 1,
      kind: "writer.long-book",
      id: bookId,
      title,
      bookType: "long",
      genre: input.genre,
      ...(input.pacingMode
        ? { pacingMode: input.pacingMode as LongPacingMode }
        : {}),
      ...(tropes.length > 0 ? { tropes } : {}),
      status: "editing" as const,
      linkedMaterialIdsByKind: EMPTY_LINKED_MATERIALS,
      linkedSkillIdsByKind: EMPTY_LINKED_SKILLS,
      createdAt: now,
      updatedAt: now,
      workspaceIndexFile: {
        id: "file_long-workspace-index",
        path: "long/index.json",
        updatedAt: now,
      },
    };

    const files: Record<string, string> = {
      "writer.json": JSON.stringify(manifest, null, 2),
      "long/index.json": JSON.stringify(indexSnapshot, null, 2),
      "AGENTS.md": buildBookAgentsMarkdown({
        title,
        genre: input.genre,
        channel: input.channel,
        pacingMode: input.pacingMode,
        tropes,
      }),
      "long/plot/book-line.md": input.initialSeedNote?.trim()
        ? `# 全书故事线\n\n${input.initialSeedNote.trim()}\n`
        : `# 全书故事线\n\n- 核心命题：\n- 主角核心欲望与代价：\n- 第一卷起止冲突：\n`,
      [storyPlotPath]: "# 开篇冲突节拍\n\n- 场景链与信息投放顺序：\n",
      "long/characters/overview.md":
        "# 人物概览\n\n- 主角：\n- 核心羁绊/对手：\n",
      [cardPath]: [
        "# 第一章 章卡",
        "",
        "- 视角：主角第三人称限知",
        "- 禁止透露：幕后终局真相与后续章节未出场底牌",
        "- 本章目标：前300字切入具象冲突，立住主角处境与破局动机",
        "- 结尾钩子：",
        "",
      ].join("\n"),
      [bodyPath]: "",
      [statePath]: "",
      [handoffPath]: "",
      [foreshadowPath]: "",
    };

    for (const cat of worldbuilding) {
      files[cat.overview.path] = `# ${cat.title}\n\n- 核心硬约束：\n`;
    }

    return {
      id: bookId,
      syncKind: "long-book",
      spaceType: "long",
      title,
      genre: input.genre,
      channel: input.channel ?? "male",
      pacingMode: (input.pacingMode as LongPacingMode) ?? "fanqie",
      tropes,
      status: "editing",
      revision: 1,
      createdAt: now,
      updatedAt: now,
      files,
    };
  }

  if (input.spaceType === "short" || input.spaceType === "script") {
    const isShort = input.spaceType === "short";
    const bookId = createStableId(isShort ? "book" : "script");
    const sec1Id = createStableId("section");
    const safeGenre = coerceShortScriptGenre(input.genre);

    const plotStages = [
      {
        id: `stage_${bookId}_world`,
        title: "世界观",
        description: "建立服务于情节冲突的世界背景与关键约束。",
        enabled: false,
      },
      {
        id: `stage_${bookId}_plot`,
        title: "剧情设计",
        description: "设计核心命题、人物目标、因果链、转折与结局兑现。",
        enabled: true,
      },
      {
        id: `stage_${bookId}_intro`,
        title: "导语设计",
        description: "设计开篇导语与前十秒强悬念钩子。",
        enabled: true,
      },
      {
        id: `stage_${bookId}_refine`,
        title: "剧情细化",
        description: "拆解为可执行场景链、信息投放与情绪推进。",
        enabled: true,
      },
    ];

    const stagePaths: Record<string, string> = {
      [`stage_${bookId}_world`]: "stages/worldbuilding.md",
      [`stage_${bookId}_plot`]: "stages/plot-design.md",
      [`stage_${bookId}_intro`]: "stages/intro-design.md",
      [`stage_${bookId}_refine`]: "stages/plot-refine.md",
    };

    const bodyPath = isShort
      ? "stages/draft/section-1.body.md"
      : "stages/draft/episode-1.body.md";
    const statePath = isShort
      ? "stages/draft/section-1.state.md"
      : "stages/draft/episode-1.state.md";
    const unitTitle = isShort ? "第一节" : "第一集";

    const portableManifest = {
      schemaVersion: 4,
      revision: 1,
      kind: "writer.book",
      id: bookId,
      title,
      createdAt: now,
      updatedAt: now,
      bookType: input.spaceType,
      genre: safeGenre,
      ...(isShort && input.pacingMode
        ? { pacingMode: input.pacingMode as ShortPacingMode }
        : {}),
      ...(isShort && tropes.length > 0 ? { tropes } : {}),
      status: "editing" as const,
      linkedMaterialIdsByKind: EMPTY_LINKED_MATERIALS,
      linkedSkillIdsByKind: EMPTY_LINKED_SKILLS,
      characterStructure: { format: "text" as const },
      plotStages,
      documents: [
        {
          id: "character_design",
          title: "概览",
          path: "stages/character-design.md",
          createdAt: now,
          updatedAt: now,
        },
        ...plotStages.map((st) => ({
          id: st.id,
          title: st.title,
          path: stagePaths[st.id],
          createdAt: now,
          updatedAt: now,
        })),
      ],
      draft: {
        id: "draft",
        title: isShort ? "正文" : "剧集",
        sections: [
          {
            id: sec1Id,
            title: unitTitle,
            wordCountRequirement: "",
            body: {
              id: `draft-section:${sec1Id}:body`,
              title: unitTitle,
              path: bodyPath,
              createdAt: now,
              updatedAt: now,
            },
            characterState: {
              id: `draft-section:${sec1Id}:character-state`,
              title: `${unitTitle} · 人物状态`,
              path: statePath,
              createdAt: now,
              updatedAt: now,
            },
            createdAt: now,
            updatedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    };

    const files: Record<string, string> = {
      "writer.json": JSON.stringify(portableManifest, null, 2),
      "AGENTS.md": isShort
        ? "# 短篇上下文\n\n人物、剧情与正文统一维护，严守知情边界与伏笔闭环。\n"
        : "# 剧本上下文\n\n冲突通过可见动作、对白与视听调度推进，不用解释代替画面。\n",
      "stages/character-design.md": `# 人物概览\n\n${input.initialSeedNote?.trim() || "- 核心角色与欲望反差："}\n`,
      [bodyPath]: "",
      [statePath]: "",
    };
    for (const st of plotStages) {
      files[stagePaths[st.id]] = `# ${st.title}\n\n`;
    }

    return {
      id: bookId,
      syncKind: "book",
      spaceType: input.spaceType,
      title,
      genre: safeGenre,
      channel: input.channel,
      pacingMode: isShort
        ? ((input.pacingMode as ShortPacingMode) ?? "viral_short")
        : undefined,
      tropes: isShort ? tropes : [],
      status: "editing",
      revision: 1,
      createdAt: now,
      updatedAt: now,
      files,
    };
  }

  if (input.spaceType === "academic") {
    const bookId = createStableId("academic");
    const subtype = mapAcademicGenreToSubtype(input.genre);
    const citationStyle =
      subtype === "empirical_paper"
        ? "ieee"
        : subtype === "tech_report_article"
          ? "none"
          : "gbt7714";

    const frameworkStages = [
      {
        id: "problem_and_gap",
        title: "立题与文献脉络",
        description: "梳理学术演进流派与边界，导出本文聚焦的 Research Gap。",
        enabled: true,
      },
      {
        id: "method_framework",
        title: "方法与理论框架",
        description: "定义形式化符号、模型架构或理论维度与核心研究假设。",
        enabled: true,
      },
      {
        id: "evidence_plan",
        title: "实验与论据规划",
        description: "建立核心贡献与实验证据映射表、对比基线与局限性分析。",
        enabled: true,
      },
      {
        id: "argument_outline",
        title: "全文论证大纲",
        description: "切分具体章节结构、每节核心论点与文献 citeKey 分配。",
        enabled: true,
      },
    ];

    const secId = "sec_introduction";
    const manifest = {
      schemaVersion: 4,
      revision: 1,
      kind: "writer.book",
      id: bookId,
      title,
      createdAt: now,
      updatedAt: now,
      bookType: "academic" as const,
      subtype,
      citationStyle,
      status: "editing" as const,
      linkedMaterialIds: [] as string[],
      linkedSkillIds: [] as string[],
      foundation: {
        thesisOverview: {
          id: "thesis_overview",
          title: "研究立意与核心贡献",
          path: "foundation/thesis-overview.md",
          createdAt: now,
          updatedAt: now,
        },
        terminology: {
          id: "terminology",
          title: "术语与符号表",
          path: "foundation/terminology.md",
          createdAt: now,
          updatedAt: now,
        },
        cards: [],
      },
      frameworkStages,
      documents: frameworkStages.map((st) => ({
        id: st.id,
        title: st.title,
        path: `framework/${st.id}.md`,
        createdAt: now,
        updatedAt: now,
      })),
      manuscript: {
        chapters: [],
        sections: [
          {
            id: secId,
            title: "1. 引言与问题提出",
            wordCountRequirement: "",
            brief: {
              id: `academic-section:${secId}:brief`,
              title: "写作指引",
              path: `manuscript/${secId}.brief.md`,
              createdAt: now,
              updatedAt: now,
            },
            body: {
              id: `academic-section:${secId}:body`,
              title: "1. 引言与问题提出",
              path: `manuscript/${secId}.body.md`,
              createdAt: now,
              updatedAt: now,
            },
            state: {
              id: `academic-section:${secId}:state`,
              title: "节末状态",
              path: `manuscript/${secId}.state.md`,
              createdAt: now,
              updatedAt: now,
            },
            createdAt: now,
            updatedAt: now,
          },
        ],
      },
    };

    const files: Record<string, string> = {
      "writer.json": JSON.stringify(manifest, null, 2),
      "AGENTS.md": "# 学术写作上下文\n\n严守术语一致性与真实文献证据约束，绝不捏造引文或数据。\n",
      "foundation/thesis-overview.md": `# 研究立意与核心贡献\n\n${input.initialSeedNote?.trim() || "- 研究问题：\n- 核心贡献："}\n`,
      "foundation/terminology.md":
        "# 术语与符号表\n\n| 符号 / 术语 | 严格定义 |\n| --- | --- |\n",
      [`manuscript/${secId}.brief.md`]: "# 写作指引\n\n- 本节核心论点与拟引用文献：\n",
      [`manuscript/${secId}.body.md`]: "",
      [`manuscript/${secId}.state.md`]: "",
    };
    for (const st of frameworkStages) {
      files[`framework/${st.id}.md`] = `# ${st.title}\n\n`;
    }

    return {
      id: bookId,
      syncKind: "book",
      spaceType: "academic",
      title,
      genre: input.genre,
      tropes: [],
      status: "editing",
      revision: 1,
      createdAt: now,
      updatedAt: now,
      files,
    };
  }

  // Mystery (`MysteryBookManifestSchema`)
  const bookId = createStableId("mystery");
  const safeGenre = coerceMysteryGenre(input.genre);
  const role1Id = "role_1";
  const act1Id = "act_1";
  const round1Id = "round_1";

  const mysteryManifest = {
    kind: "writer.mystery-book",
    schemaVersion: 1,
    id: bookId,
    title,
    genre: safeGenre,
    status: "editing" as const,
    boardSpec: {
      playerCount: 6,
      actCountTarget: 3,
      narrativePerson: "second" as const,
      summary: input.initialSeedNote?.trim() ?? "",
    },
    linkedMaterialIds: [] as string[],
    linkedSkillIds: [] as string[],
    truthDocuments: [
      { id: "overview", title: "盘面与世界观", order: 1, builtin: true },
      {
        id: "core_truth",
        title: "故事真相与核心设计",
        order: 2,
        builtin: true,
      },
      {
        id: "timeline_dispatch",
        title: "全局时间线与信息分流表",
        order: 3,
        builtin: true,
      },
    ],
    roles: [{ id: role1Id, name: "一号位嫌疑人", tag: "核心视角", order: 1 }],
    acts: [{ id: act1Id, title: "第一幕", order: 1 }],
    clueRounds: [{ id: round1Id, title: "一轮搜证线索", order: 1 }],
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };

  return {
    id: bookId,
    syncKind: "mystery-local",
    spaceType: "mystery",
    title,
    genre: safeGenre,
    tropes: [],
    status: "editing",
    revision: 1,
    createdAt: now,
    updatedAt: now,
    files: {
      "writer.json": JSON.stringify(mysteryManifest, null, 2),
      "AGENTS.md":
        "# 剧本杀上下文\n\n严格隔离上帝真相与玩家分幕视角，严禁跨角色泄底。\n",
      "truth/overview.md": `# 盘面与世界观\n\n${input.initialSeedNote?.trim() || "- 时代背景与案件盘面："}\n`,
      "truth/core_truth.md": "# 故事真相与核心设计\n\n- 真凶与核心诡计：\n",
      "truth/timeline_dispatch.md":
        "# 全局时间线与信息分流表\n\n| 时间 | 真相事件 | 目击角色 | 对应线索 |\n| --- | --- | --- | --- |\n",
      "characters/relations.md": "# 人物关系网\n\n",
      [`characters/${role1Id}.profile.md`]: "# 一号位嫌疑人 · 真相档案（仅作者可见）\n\n",
      [`characters/${role1Id}.pitch.md`]: "# 一号位嫌疑人 · 选角传单（玩家可见）\n\n",
      [`scripts/${role1Id}/${act1Id}.brief.md`]:
        "# 第一幕 写作指引（本幕知情边界）\n\n",
      [`scripts/${role1Id}/${act1Id}.body.md`]: "",
      [`clues/${round1Id}.md`]: "# 一轮搜证线索卡\n\n",
      "clues/public-openings.md": "# 公共开场与破冰说明\n\n",
      "clues/endings.md": "# 结局分支判定\n\n",
      "dm/manual.md": "# DM 主持与复盘手册\n\n",
    },
  };
}

export function resolveEditorPosition(
  nodes: BookTreeNode[],
  position?: { nodeId: string; tabKey: string }
) {
  const saved = position && nodes.find((node) => node.id === position.nodeId);
  const node = saved ?? nodes.find((n) =>
    n.stage === "manuscript" || n.primaryPath.endsWith(".body.md")
  ) ?? nodes[0] ?? null;
  const tab = (saved && saved.tabs.find((t) => t.key === position?.tabKey)) ??
    node?.tabs[0] ?? null;
  return { node, tab };
}

export function resolveAdjacentTreeNode(
  nodes: BookTreeNode[],
  currentNodeId: string | undefined,
  spaceType: BookSpaceType,
  direction: -1 | 1
): BookTreeNode | null {
  if (!currentNodeId || nodes.length <= 1) return null;
  const current = nodes.find((node) => node.id === currentNodeId);
  if (!current) return null;
  const scoped =
    spaceType === "long"
      ? nodes.filter((node) => node.stage === current.stage)
      : nodes;
  const idx = scoped.findIndex((node) => node.id === currentNodeId);
  if (idx < 0) return null;
  return scoped[idx + direction] ?? null;
}

export function buildBookTreeNodes(book: MobileBookProject): BookTreeNode[] {
  if (book.spaceType === "long") {
    const nodes: BookTreeNode[] = [];
    let order = 1;
    let indexData: Record<string, any> | null = null;
    try {
      indexData = JSON.parse(book.files["long/index.json"] ?? "{}");
    } catch {
      indexData = null;
    }

    // 1. Worldbuilding (categories + items)
    for (const cat of indexData?.worldbuilding ?? []) {
      const catId = String(cat.id ?? "");
      const catTitle = String(cat.title ?? "世界设定");
      const path = String(
        cat.overview?.path ??
          cat.file?.path ??
          `long/worldbuilding/${catId}/overview.md`
      );
      const itemTabs = Array.isArray(cat.items)
        ? cat.items.map((it: any) => ({
            key: `item:${it.id}`,
            label: String(it.title ?? "条目"),
            path: String(
              it.file?.path ??
                `long/worldbuilding/${catId}/items/${it.id}.md`
            ),
          }))
        : [];
      nodes.push({
        id: `wb:${catId}`,
        entityId: catId,
        title: catTitle,
        subtitle: itemTabs.length > 0 ? `${itemTabs.length} 条目` : "概览",
        stage: "worldbuilding",
        groupLabel: "七维世界观",
        primaryPath: path,
        tabs: [{ key: "overview", label: "分类概览", path }, ...itemTabs],
        order: order++,
      });
    }

    // 2. Characters
    const charOverviewPath = String(
      indexData?.characterOverview?.path ?? "long/characters/overview.md"
    );
    nodes.push({
      id: "char:overview",
      title: "人物总览索引",
      stage: "characters",
      groupLabel: "人物档案",
      primaryPath: charOverviewPath,
      tabs: [{ key: "overview", label: "人物概览", path: charOverviewPath }],
      order: order++,
    });

    const charTypes = new Map<string, string>(
      (indexData?.characterTypes ?? []).map((t: any) => [
        String(t.id),
        String(t.title),
      ])
    );
    for (const ch of indexData?.characters ?? []) {
      const cid = String(ch.id ?? "");
      const name = String(ch.name ?? ch.title ?? "未命名人物");
      const groupTitle = charTypes.get(String(ch.group ?? "")) ?? "人物卡";
      const cf = (indexData?.characterFiles ?? []).find(
        (f: any) => f.characterId === cid
      );
      const profilePath = String(
        cf?.coreProfile?.path ??
          `long/characters/${storageKey(cid)}/core-profile.md`
      );
      const relPath = String(
        cf?.relationships?.path ??
          `long/characters/${storageKey(cid)}/relationships.md`
      );
      nodes.push({
        id: `char:${cid}`,
        entityId: cid,
        title: name,
        subtitle: groupTitle,
        stage: "characters",
        groupLabel: "人物档案",
        primaryPath: profilePath,
        tabs: [
          { key: "profile", label: "核心档案", path: profilePath },
          { key: "relationships", label: "人物关系", path: relPath },
        ],
        order: order++,
      });
    }

    // 3. Plot (Bookline + StoryPlots + AGENTS.md)
    const bookLinePath = String(
      indexData?.bookLine?.path ?? "long/plot/book-line.md"
    );
    nodes.push({
      id: "plot:bookline",
      title: "全书故事线",
      stage: "plot",
      groupLabel: "主线与指南",
      primaryPath: bookLinePath,
      tabs: [
        { key: "bookline", label: "全书故事线", path: bookLinePath },
        { key: "agents", label: "开书指南 (AGENTS.md)", path: "AGENTS.md" },
      ],
      order: order++,
    });

    for (const sp of indexData?.plot?.storyPlots ?? []) {
      const spId = String(sp.id ?? "");
      const spTitle = String(sp.title ?? "故事情节");
      const spPath = String(
        sp.file?.path ?? `long/story-plots/${storageKey(spId)}/body.md`
      );
      nodes.push({
        id: `storyplot:${spId}`,
        entityId: spId,
        title: spTitle,
        subtitle: "故事情节",
        stage: "plot",
        groupLabel: "剧情节拍",
        primaryPath: spPath,
        tabs: [{ key: "body", label: "场景链细纲", path: spPath }],
        order: order++,
      });
    }

    // 4. Manuscript & 5. Continuity
    const sortedCards = [...(indexData?.plot?.chapterCards ?? [])].sort(
      (a: any, b: any) =>
        Number(a.narrativeOrder ?? 0) - Number(b.narrativeOrder ?? 0)
    );
    const chapters = new Map<string, Record<string, { path?: string }>>();
    for (const chapter of indexData?.chapters ?? []) {
      chapters.set(chapter.chapterCardId, chapter);
    }
    for (const card of sortedCards) {
      const cid = String(card.id ?? "");
      const chTitle = String(card.title ?? "未命名章节");
      const entry = chapters.get(cid);
      const cKey = storageKey(cid);
      const bodyPath = String(
        entry?.body?.path ?? `long/chapters/${cKey}/body.md`
      );
      const cardPath = String(
        entry?.card?.path ?? `long/chapters/${cKey}/card.md`
      );
      const statePath = String(
        entry?.characterState?.path ??
          `long/chapters/${cKey}/character-state.md`
      );
      const handoffPath = String(
        entry?.handoff?.path ?? `long/chapters/${cKey}/handoff.md`
      );
      const foreshadowPath = String(
        entry?.foreshadowingChanges?.path ??
          `long/continuity/chapters/${cid}/foreshadowing-changes.md`
      );
      nodes.push({
        id: `chapter:${cid}`,
        entityId: cid,
        title: chTitle,
        get subtitle() {
          return `${countManuscriptWords(book.files[bodyPath] ?? "")} 字`;
        },
        stage: "manuscript",
        groupLabel: "章节正文",
        primaryPath: bodyPath,
        tabs: [
          { key: "body", label: "正文", path: bodyPath },
          { key: "card", label: "章卡", path: cardPath },
          { key: "state", label: "章末状态", path: statePath },
          { key: "handoff", label: "接续包", path: handoffPath },
        ],
        order: order++,
        canDelete: sortedCards.length > 1,
      });

      nodes.push({
        id: `ledger:${cid}`,
        entityId: cid,
        title: `${chTitle} · 账本`,
        subtitle: book.files[handoffPath]?.trim() ? "已备接续包" : "待整理",
        stage: "continuity",
        groupLabel: "连续性账本",
        primaryPath: handoffPath,
        tabs: [
          { key: "handoff", label: "下一章接续包", path: handoffPath },
          { key: "state", label: "章末人物状态", path: statePath },
          { key: "foreshadow", label: "伏笔变化", path: foreshadowPath },
        ],
        order: order++,
      });
    }
    return nodes;
  }

  if (book.spaceType === "short" || book.spaceType === "script") {
    const nodes: BookTreeNode[] = [];
    let order = 1;
    let manifest: Record<string, any> = {};
    try {
      manifest = JSON.parse(book.files["writer.json"] ?? "{}");
    } catch {
      manifest = {};
    }
    if (book.files["AGENTS.md"] !== undefined) {
      nodes.push({
        id: "doc:agents",
        title: "创作上下文 (AGENTS.md)",
        groupLabel: "创作准则",
        primaryPath: "AGENTS.md",
        tabs: [{ key: "agents", label: "AGENTS.md", path: "AGENTS.md" }],
        order: order++,
      });
    }
    for (const doc of manifest.documents ?? []) {
      const docId = String(doc.id ?? "");
      const docTitle =
        docId === "character_design"
          ? "人物概览"
          : String(doc.title ?? docId);
      const path = String(doc.path ?? `stages/${docId}.md`);
      nodes.push({
        id: `doc:${docId}`,
        title: docTitle,
        groupLabel: "人设与剧情阶段",
        primaryPath: path,
        tabs: [{ key: "doc", label: docTitle, path }],
        order: order++,
      });
    }

    const sections: Array<any> = manifest.draft?.sections ?? [];
    for (const sec of sections) {
      const secId = String(sec.id ?? "");
      const secTitle = String(sec.title ?? "分节");
      const bodyPath = String(sec.body?.path ?? `stages/draft/${secId}.body.md`);
      const statePath = String(
        sec.characterState?.path ?? `stages/draft/${secId}.state.md`
      );
      nodes.push({
        id: `sec:${secId}`,
        entityId: secId,
        title: secTitle,
        get subtitle() {
          return `${countManuscriptWords(book.files[bodyPath] ?? "")} 字`;
        },
        groupLabel: book.spaceType === "short" ? "分节正文" : "分集剧本",
        primaryPath: bodyPath,
        tabs: [
          { key: "body", label: "正文", path: bodyPath },
          { key: "state", label: "人物状态", path: statePath },
        ],
        order: order++,
        canDelete: sections.length > 1,
      });
    }
    return nodes;
  }

  if (book.spaceType === "academic") {
    const nodes: BookTreeNode[] = [];
    let order = 1;
    let manifest: Record<string, any> = {};
    try {
      manifest = JSON.parse(book.files["writer.json"] ?? "{}");
    } catch {
      manifest = {};
    }
    const thesisPath = String(
      manifest.foundation?.thesisOverview?.path ??
        "foundation/thesis-overview.md"
    );
    const termPath = String(
      manifest.foundation?.terminology?.path ?? "foundation/terminology.md"
    );
    nodes.push({
      id: "acad:foundation",
      title: "研究立意与术语表",
      groupLabel: "研究基石",
      primaryPath: thesisPath,
      tabs: [
        { key: "thesis", label: "研究立意", path: thesisPath },
        { key: "terms", label: "术语符号表", path: termPath },
      ],
      order: order++,
    });

    for (const card of manifest.foundation?.cards ?? []) {
      const cid = String(card.id ?? "");
      const cPath = String(card.document?.path ?? `cards/${cid}.md`);
      nodes.push({
        id: `acadcard:${cid}`,
        entityId: cid,
        title: `[${card.citeKey}] ${card.title}`,
        subtitle: card.cardType === "evidence" ? "证据卡" : "文献卡",
        groupLabel: "文献与证据卡",
        primaryPath: cPath,
        tabs: [{ key: "card", label: String(card.citeKey), path: cPath }],
        order: order++,
      });
    }

    for (const doc of manifest.documents ?? []) {
      const did = String(doc.id ?? "");
      const dPath = String(doc.path ?? `framework/${did}.md`);
      nodes.push({
        id: `acaddoc:${did}`,
        title: String(doc.title ?? did),
        groupLabel: "论证框架",
        primaryPath: dPath,
        tabs: [{ key: "doc", label: String(doc.title ?? did), path: dPath }],
        order: order++,
      });
    }

    const sections: Array<any> = manifest.manuscript?.sections ?? [];
    for (const sec of sections) {
      const sid = String(sec.id ?? "");
      const stitle = String(sec.title ?? sid);
      const briefPath = String(
        sec.brief?.path ?? `manuscript/${sid}.brief.md`
      );
      const bodyPath = String(sec.body?.path ?? `manuscript/${sid}.body.md`);
      const statePath = String(
        sec.state?.path ?? `manuscript/${sid}.state.md`
      );
      nodes.push({
        id: `acadsec:${sid}`,
        entityId: sid,
        title: stitle,
        get subtitle() {
          return `${countManuscriptWords(book.files[bodyPath] ?? "")} 字`;
        },
        groupLabel: "论文章节",
        primaryPath: bodyPath,
        tabs: [
          { key: "body", label: "正文", path: bodyPath },
          { key: "brief", label: "写作指引", path: briefPath },
          { key: "state", label: "节末状态", path: statePath },
        ],
        order: order++,
        canDelete: sections.length > 1,
      });
    }
    return nodes;
  }

  // Mystery (`MysteryBookManifestSchema`)
  const nodes: BookTreeNode[] = [];
  let order = 1;
  let manifest: Record<string, any> = {};
  try {
    manifest = JSON.parse(book.files["writer.json"] ?? "{}");
  } catch {
    manifest = {};
  }

  const truthTabs = (manifest.truthDocuments ?? []).map((td: any) => ({
    key: String(td.id),
    label: String(td.title),
    path: `truth/${td.id}.md`,
  }));
  nodes.push({
    id: "mys:truth",
    title: "盘面与故事真相",
    groupLabel: "上帝真相层",
    primaryPath: truthTabs[0]?.path ?? "truth/overview.md",
    tabs:
      truthTabs.length > 0
        ? truthTabs
        : [{ key: "overview", label: "盘面与世界观", path: "truth/overview.md" }],
    order: order++,
  });

  nodes.push({
    id: "mys:relations",
    title: "全局人物关系与 DM 手册",
    groupLabel: "上帝真相层",
    primaryPath: "characters/relations.md",
    tabs: [
      { key: "relations", label: "人物关系网", path: "characters/relations.md" },
      { key: "dm", label: "DM 复盘手册", path: "dm/manual.md" },
      { key: "openings", label: "公共开场", path: "clues/public-openings.md" },
      { key: "endings", label: "结局判定", path: "clues/endings.md" },
    ],
    order: order++,
  });

  const acts: Array<any> = manifest.acts ?? [{ id: "act_1", title: "第一幕" }];
  for (const role of manifest.roles ?? []) {
    const rid = String(role.id);
    const rname = String(role.name ?? rid);
    const actTabs = acts.flatMap((act: any) => [
      {
        key: `${act.id}:body`,
        label: `${act.title}·剧本`,
        path: `scripts/${rid}/${act.id}.body.md`,
      },
      {
        key: `${act.id}:brief`,
        label: `${act.title}·指引`,
        path: `scripts/${rid}/${act.id}.brief.md`,
      },
    ]);
    const primaryActBody = `scripts/${rid}/${acts[0]?.id ?? "act_1"}.body.md`;
    nodes.push({
      id: `mysrole:${rid}`,
      entityId: rid,
      title: rname,
      get subtitle() {
        return `${countManuscriptWords(book.files[primaryActBody] ?? "")} 字`;
      },
      groupLabel: "角色档案与分幕剧本",
      primaryPath: primaryActBody,
      tabs: [
        ...actTabs,
        {
          key: "profile",
          label: "真相档案",
          path: `characters/${rid}.profile.md`,
        },
        {
          key: "pitch",
          label: "选角传单",
          path: `characters/${rid}.pitch.md`,
        },
      ],
      order: order++,
    });
  }

  for (const round of manifest.clueRounds ?? []) {
    const cid = String(round.id);
    const cPath = `clues/${cid}.md`;
    nodes.push({
      id: `mysclue:${cid}`,
      entityId: cid,
      title: String(round.title ?? cid),
      subtitle: "搜证线索",
      groupLabel: "搜证线索卡",
      primaryPath: cPath,
      tabs: [{ key: "clue", label: "线索卡池", path: cPath }],
      order: order++,
    });
  }

  return nodes;
}

/** Appends a new chapter/section/role to an existing book while keeping all Desktop schemas strictly valid. */
export function appendBookUnit(
  book: MobileBookProject,
  customTitle?: string
): { nextBook: MobileBookProject; createdNodeId: string; primaryPath: string } {
  const now = new Date().toISOString();
  const nextFiles = { ...book.files };

  if (book.spaceType === "long") {
    const index = JSON.parse(nextFiles["long/index.json"] ?? "{}");
    const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");
    const volumeId = String(
      index.plot?.volumes?.[0]?.id ?? createStableId("volume")
    );
    const cardsInVol = (index.plot?.chapterCards ?? []).filter(
      (c: any) => c.volumeId === volumeId
    );
    const nextOrder = cardsInVol.length + 1;
    const chapterId = createStableId("chapter");
    const chKey = storageKey(chapterId);
    const chTitle =
      customTitle?.trim() || `第${chineseNumeral(nextOrder)}章`;
    const arcId =
      (index.plot?.arcs ?? []).find((a: any) => a.volumeId === volumeId)?.id ??
      null;

    const bodyPath = `long/chapters/${chKey}/body.md`;
    const cardPath = `long/chapters/${chKey}/card.md`;
    const statePath = `long/chapters/${chKey}/character-state.md`;
    const handoffPath = `long/chapters/${chKey}/handoff.md`;
    const foreshadowPath = `long/continuity/chapters/${chapterId}/foreshadowing-changes.md`;

    index.plot.chapterCards.push({
      id: chapterId,
      volumeId,
      primaryArcId: arcId,
      title: chTitle,
      narrativeOrder: nextOrder,
    });
    index.chapters.push({
      chapterCardId: chapterId,
      body: { id: `file_${chapterId}:body`, path: bodyPath, updatedAt: now },
      card: { id: `file_${chapterId}:card`, path: cardPath, updatedAt: now },
      characterState: {
        id: `file_${chapterId}:character-state`,
        path: statePath,
        updatedAt: now,
      },
      handoff: {
        id: `file_${chapterId}:handoff`,
        path: handoffPath,
        updatedAt: now,
      },
      foreshadowingChanges: {
        id: `file_${chapterId}:continuity:foreshadowing-changes`,
        path: foreshadowPath,
        updatedAt: now,
      },
      worldReveals: null,
      characterContinuity: [],
      bodyStatus: "empty",
      commitId: null,
    });
    index.updatedAt = now;
    manifest.updatedAt = now;
    if (manifest.workspaceIndexFile) {
      manifest.workspaceIndexFile.updatedAt = now;
    }

    nextFiles[cardPath] = `# ${chTitle} 章卡\n\n- 视角：\n- 禁止透露：\n- 本章目标：\n- 结尾钩子：\n`;
    nextFiles[bodyPath] = "";
    nextFiles[statePath] = "";
    nextFiles[handoffPath] = "";
    nextFiles[foreshadowPath] = "";
    nextFiles["long/index.json"] = JSON.stringify(index, null, 2);
    nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);

    return {
      nextBook: {
        ...book,
        revision: book.revision + 1,
        updatedAt: now,
        files: nextFiles,
      },
      createdNodeId: `chapter:${chapterId}`,
      primaryPath: bodyPath,
    };
  }

  if (book.spaceType === "short" || book.spaceType === "script") {
    const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");
    const sections: Array<any> = manifest.draft?.sections ?? [];
    const nextIdx = sections.length + 1;
    const secId = createStableId("section");
    const unitWord = book.spaceType === "short" ? "节" : "集";
    const secTitle =
      customTitle?.trim() || `第${chineseNumeral(nextIdx)}${unitWord}`;
    const bodyPath = `stages/draft/${secId}.body.md`;
    const statePath = `stages/draft/${secId}.state.md`;

    sections.push({
      id: secId,
      title: secTitle,
      wordCountRequirement: "",
      body: {
        id: `draft-section:${secId}:body`,
        title: secTitle,
        path: bodyPath,
        createdAt: now,
        updatedAt: now,
      },
      characterState: {
        id: `draft-section:${secId}:character-state`,
        title: `${secTitle} · 人物状态`,
        path: statePath,
        createdAt: now,
        updatedAt: now,
      },
      createdAt: now,
      updatedAt: now,
    });
    manifest.revision = Number(manifest.revision ?? 1) + 1;
    manifest.updatedAt = now;
    if (manifest.draft) manifest.draft.updatedAt = now;

    nextFiles[bodyPath] = "";
    nextFiles[statePath] = "";
    nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);

    return {
      nextBook: {
        ...book,
        revision: book.revision + 1,
        updatedAt: now,
        files: nextFiles,
      },
      createdNodeId: `sec:${secId}`,
      primaryPath: bodyPath,
    };
  }

  if (book.spaceType === "academic") {
    const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");
    const sections: Array<any> = manifest.manuscript?.sections ?? [];
    const nextIdx = sections.length + 1;
    const sid = createStableId("sec");
    const stitle = customTitle?.trim() || `${nextIdx}. 新增论证章节`;
    const briefPath = `manuscript/${sid}.brief.md`;
    const bodyPath = `manuscript/${sid}.body.md`;
    const statePath = `manuscript/${sid}.state.md`;

    sections.push({
      id: sid,
      title: stitle,
      wordCountRequirement: "",
      brief: {
        id: `academic-section:${sid}:brief`,
        title: "写作指引",
        path: briefPath,
        createdAt: now,
        updatedAt: now,
      },
      body: {
        id: `academic-section:${sid}:body`,
        title: stitle,
        path: bodyPath,
        createdAt: now,
        updatedAt: now,
      },
      state: {
        id: `academic-section:${sid}:state`,
        title: "节末状态",
        path: statePath,
        createdAt: now,
        updatedAt: now,
      },
      createdAt: now,
      updatedAt: now,
    });
    manifest.revision = Number(manifest.revision ?? 1) + 1;
    manifest.updatedAt = now;
    nextFiles[briefPath] = `# ${stitle} · 写作指引\n\n`;
    nextFiles[bodyPath] = "";
    nextFiles[statePath] = "";
    nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);

    return {
      nextBook: {
        ...book,
        revision: book.revision + 1,
        updatedAt: now,
        files: nextFiles,
      },
      createdNodeId: `acadsec:${sid}`,
      primaryPath: bodyPath,
    };
  }

  // Mystery: add new player Role
  const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");
  const roles: Array<any> = manifest.roles ?? [];
  const acts: Array<any> = manifest.acts ?? [{ id: "act_1", title: "第一幕", order: 1 }];
  const nextIdx = roles.length + 1;
  const rid = `role_${nextIdx}_${Date.now().toString(36)}`;
  const rname =
    customTitle?.trim() || `${chineseNumeral(nextIdx)}号位嫌疑人`;

  roles.push({
    id: rid,
    name: rname,
    tag: "玩家角色",
    order: nextIdx,
  });
  manifest.revision = Number(manifest.revision ?? 1) + 1;
  manifest.updatedAt = now;

  nextFiles[`characters/${rid}.profile.md`] = `# ${rname} · 真相档案\n\n`;
  nextFiles[`characters/${rid}.pitch.md`] = `# ${rname} · 选角传单\n\n`;
  for (const act of acts) {
    nextFiles[`scripts/${rid}/${act.id}.brief.md`] = `# ${act.title} 写作指引\n\n`;
    nextFiles[`scripts/${rid}/${act.id}.body.md`] = "";
  }
  nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);

  return {
    nextBook: {
      ...book,
      revision: book.revision + 1,
      updatedAt: now,
      files: nextFiles,
    },
    createdNodeId: `mysrole:${rid}`,
    primaryPath: `scripts/${rid}/${acts[0]?.id ?? "act_1"}.body.md`,
  };
}

/** Appends a Desktop-validated Character Card (`group` + `aliases: []` + `file_${id}:core-profile/relationships`). */
export function appendLongCharacterCard(
  book: MobileBookProject,
  characterName: string,
  group: DesktopCharacterGroupId = "protagonist"
): { nextBook: MobileBookProject; createdNodeId: string; primaryPath: string } {
  const now = new Date().toISOString();
  const nextFiles = { ...book.files };
  const index = JSON.parse(nextFiles["long/index.json"] ?? "{}");
  const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");

  const charId = createStableId("character");
  const cKey = storageKey(charId);
  const name = characterName.trim() || "新角色";
  const sameGroupCount = (index.characters ?? []).filter(
    (c: any) => c.group === group
  ).length;

  const profilePath = `long/characters/${cKey}/core-profile.md`;
  const relPath = `long/characters/${cKey}/relationships.md`;

  index.characters = [
    ...(index.characters ?? []),
    {
      id: charId,
      name,
      group,
      order: sameGroupCount + 1,
      aliases: [],
    },
  ];
  index.characterFiles = [
    ...(index.characterFiles ?? []),
    {
      characterId: charId,
      coreProfile: {
        id: `file_${charId}:core-profile`,
        path: profilePath,
        updatedAt: now,
      },
      relationships: {
        id: `file_${charId}:relationships`,
        path: relPath,
        updatedAt: now,
      },
    },
  ];
  index.updatedAt = now;
  manifest.updatedAt = now;
  if (manifest.workspaceIndexFile) {
    manifest.workspaceIndexFile.updatedAt = now;
  }

  nextFiles[profilePath] = [
    `# ${name} · 核心档案`,
    "",
    "- 身份与当前处境：",
    "- 核心欲望、恐惧与底线：",
    "- 语言与动作辨识度：",
    "- 人物弧起点（禁写未发生剧情）：",
    "",
  ].join("\n");
  nextFiles[relPath] = `# ${name} · 人物关系\n\n- 核心羁绊 / 利益冲突：\n`;
  nextFiles["long/index.json"] = JSON.stringify(index, null, 2);
  nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);

  return {
    nextBook: {
      ...book,
      revision: book.revision + 1,
      updatedAt: now,
      files: nextFiles,
    },
    createdNodeId: `char:${charId}`,
    primaryPath: profilePath,
  };
}

/** Appends a Worldbuilding Item (`worlditem_...`) under a Long-form Worldbuilding category. */
export function appendLongWorldbuildingItem(
  book: MobileBookProject,
  categoryId: string,
  itemTitle: string
): { nextBook: MobileBookProject; tabKey: string; path: string } {
  const now = new Date().toISOString();
  const nextFiles = { ...book.files };
  const index = JSON.parse(nextFiles["long/index.json"] ?? "{}");
  const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");

  const cat = (index.worldbuilding ?? []).find(
    (c: any) => c.id === categoryId
  );
  if (!cat || cat.format !== "list") {
    throw new Error("未找到可添加条目的列表型世界观分类。");
  }

  const itemId = createStableId("worlditem");
  const title = itemTitle.trim() || "新设定条目";
  const path = `long/worldbuilding/${categoryId}/items/${itemId}.md`;
  cat.items = [
    ...(cat.items ?? []),
    {
      id: itemId,
      title,
      order: (cat.items?.length ?? 0) + 1,
      file: {
        id: `file_${itemId}:content`,
        path,
        updatedAt: now,
      },
    },
  ];
  index.updatedAt = now;
  manifest.updatedAt = now;
  if (manifest.workspaceIndexFile) {
    manifest.workspaceIndexFile.updatedAt = now;
  }

  nextFiles[path] = `# ${title}\n\n- 设定硬约束：\n- 违反代价与冲突触发点：\n`;
  nextFiles["long/index.json"] = JSON.stringify(index, null, 2);
  nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);

  return {
    nextBook: {
      ...book,
      revision: book.revision + 1,
      updatedAt: now,
      files: nextFiles,
    },
    tabKey: `item:${itemId}`,
    path,
  };
}

/** Appends a Story Plot beat (`storyplot_...`) under the first Arc in Long-form Plot stage. */
export function appendLongStoryPlot(
  book: MobileBookProject,
  plotTitle: string
): { nextBook: MobileBookProject; createdNodeId: string; primaryPath: string } {
  const now = new Date().toISOString();
  const nextFiles = { ...book.files };
  const index = JSON.parse(nextFiles["long/index.json"] ?? "{}");
  const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");

  const arcId = String(index.plot?.arcs?.[0]?.id ?? "");
  if (!arcId) throw new Error("当前作品缺少剧情点容器。");
  const spId = createStableId("storyplot");
  const spKey = storageKey(spId);
  const title = plotTitle.trim() || "新故事情节节拍";
  const sameArcCount = (index.plot?.storyPlots ?? []).filter(
    (s: any) => s.arcId === arcId
  ).length;
  const path = `long/story-plots/${spKey}/body.md`;

  index.plot.storyPlots = [
    ...(index.plot.storyPlots ?? []),
    {
      id: spId,
      arcId,
      title,
      order: sameArcCount + 1,
      file: {
        id: `file_${spId}:body`,
        path,
        updatedAt: now,
      },
    },
  ];
  index.updatedAt = now;
  manifest.updatedAt = now;
  if (manifest.workspaceIndexFile) {
    manifest.workspaceIndexFile.updatedAt = now;
  }

  nextFiles[path] = `# ${title}\n\n- 触发动因：\n- 场景推进链：\n- 结尾转折钩子：\n`;
  nextFiles["long/index.json"] = JSON.stringify(index, null, 2);
  nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);

  return {
    nextBook: {
      ...book,
      revision: book.revision + 1,
      updatedAt: now,
      files: nextFiles,
    },
    createdNodeId: `storyplot:${spId}`,
    primaryPath: path,
  };
}

/** Appends an Academic Reference Card (`literature` or `evidence` with unique `citeKey`). */
export function appendAcademicReferenceCard(
  book: MobileBookProject,
  params: {
    citeKey: string;
    title: string;
    cardType?: "literature" | "evidence";
    content?: string;
  }
): { nextBook: MobileBookProject; createdNodeId: string; primaryPath: string } {
  const now = new Date().toISOString();
  const nextFiles = { ...book.files };
  const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");
  const cardId = createStableId("refcard");
  const cleanKey =
    params.citeKey.trim().replace(/[^A-Za-z0-9_:-]/g, "_") ||
    `ref_${Date.now().toString(36)}`;
  const cardTitle = params.title.trim() || cleanKey;
  const path = `cards/${cardId}.md`;

  manifest.foundation.cards = [
    ...(manifest.foundation?.cards ?? []),
    {
      id: cardId,
      citeKey: cleanKey,
      cardType: params.cardType ?? "literature",
      title: cardTitle,
      document: {
        id: `academic-card:${cardId}`,
        title: cardTitle,
        path,
        createdAt: now,
        updatedAt: now,
      },
      createdAt: now,
      updatedAt: now,
    },
  ];
  manifest.revision = Number(manifest.revision ?? 1) + 1;
  manifest.updatedAt = now;

  nextFiles[path] =
    params.content?.trim() ||
    `# [${cleanKey}] ${cardTitle}\n\n- 来源元数据 / DOI：\n- 核心结论与可引用论据：\n`;
  nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);

  return {
    nextBook: {
      ...book,
      revision: book.revision + 1,
      updatedAt: now,
      files: nextFiles,
    },
    createdNodeId: `acadcard:${cardId}`,
    primaryPath: path,
  };
}

/** Updates a file inside `book.files` with optimistic SHA-256 lock and keeps `bodyStatus` & timestamps coherent. */
export function updateBookFileAtomic(
  book: MobileBookProject,
  targetPath: string,
  nextContent: string,
  expectedBaseSha256?: string
): { ok: true; nextBook: MobileBookProject } | { ok: false; reason: "conflict" } {
  const currentContent = book.files[targetPath] ?? "";
  if (
    expectedBaseSha256 !== undefined &&
    sha256Hex(currentContent) !== expectedBaseSha256
  ) {
    return { ok: false, reason: "conflict" };
  }

  if (currentContent === nextContent) {
    return { ok: true, nextBook: book };
  }

  const now = new Date().toISOString();
  const nextFiles: Record<string, string> = {
    ...book.files,
    [targetPath]: nextContent,
  };

  try {
    const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");
    manifest.updatedAt = now;
    if (typeof manifest.revision === "number") {
      manifest.revision += 1;
    }
    if (book.spaceType === "long" && nextFiles["long/index.json"]) {
      const index = JSON.parse(nextFiles["long/index.json"]);
      index.updatedAt = now;
      for (const ch of index.chapters ?? []) {
        if (ch.body?.path === targetPath) {
          ch.body.updatedAt = now;
          ch.bodyStatus = nextContent.trim().length > 0 ? "written" : "empty";
        } else if (ch.card?.path === targetPath) {
          ch.card.updatedAt = now;
        } else if (ch.characterState?.path === targetPath) {
          ch.characterState.updatedAt = now;
        } else if (ch.handoff?.path === targetPath) {
          ch.handoff.updatedAt = now;
        } else if (ch.foreshadowingChanges?.path === targetPath) {
          ch.foreshadowingChanges.updatedAt = now;
        }
      }
      if (manifest.workspaceIndexFile) {
        manifest.workspaceIndexFile.updatedAt = now;
      }
      nextFiles["long/index.json"] = JSON.stringify(index, null, 2);
    }
    nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);
  } catch {
    // Preserve raw file update
  }

  return {
    ok: true,
    nextBook: {
      ...book,
      revision: book.revision + 1,
      updatedAt: now,
      files: nextFiles,
    },
  };
}

/** Full-book search across all Markdown documents in a book. */
export function searchAcrossBook(
  book: MobileBookProject,
  rawQuery: string
): BookSearchHit[] {
  const q = rawQuery.trim();
  if (!q) return [];
  const matcher = literalMatcher(q, false);
  const nodes = buildBookTreeNodes(book);
  const hits: BookSearchHit[] = [];
  const visitedPaths = new Set<string>();

  for (const node of nodes) {
    for (const tab of node.tabs) {
      if (visitedPaths.has(tab.path)) continue;
      visitedPaths.add(tab.path);
      const content = book.files[tab.path] ?? "";
      if (!content) continue;
      const matches = content.matchAll(matcher);
      const first = matches.next().value;
      if (!first) continue;

      let matchCount = 1;
      while (!matches.next().done) matchCount++;

      const start = first.index - 28;
      const end = first.index + first[0].length + 46;
      const snippet =
        (start > 0 ? "…" : "") +
        manuscriptExcerpt(content, start, end) +
        (end < content.length ? "…" : "");

      hits.push({
        nodeId: node.id,
        tabKey: tab.key,
        path: tab.path,
        title:
          node.tabs.length > 1 ? `${node.title} · ${tab.label}` : node.title,
        matchCount,
        snippet,
      });
    }
  }
  return hits;
}

/** Hydrates a Desktop WebDAV `SyncItem` (`long-book` or `book` [short/script/academic]) into `MobileBookProject`. */
export function hydrateBookFromSyncItem(item: {
  kind: "long-book" | "book";
  id: string;
  title: string;
  files: Record<string, string>;
}): MobileBookProject {
  const now = new Date().toISOString();
  let manifest: Record<string, any> = {};
  try {
    manifest = JSON.parse(item.files["writer.json"] ?? "{}");
  } catch {
    manifest = {};
  }

  let spaceType: BookSpaceType = "short";
  if (item.kind === "long-book" || manifest.bookType === "long") {
    spaceType = "long";
  } else if (manifest.bookType === "script") {
    spaceType = "script";
  } else if (manifest.bookType === "academic") {
    spaceType = "academic";
  } else if (manifest.kind === "writer.mystery-book") {
    spaceType = "mystery";
  }

  return {
    id: item.id,
    syncKind: item.kind,
    spaceType,
    title: String(manifest.title ?? item.title),
    genre: String(manifest.genre ?? manifest.subtype ?? "其他"),
    pacingMode: manifest.pacingMode as
      | LongPacingMode
      | ShortPacingMode
      | undefined,
    tropes: Array.isArray(manifest.tropes)
      ? manifest.tropes.map((v: unknown) => String(v))
      : [],
    status: manifest.status === "completed" ? "completed" : "editing",
    revision: Number(manifest.revision ?? 1),
    createdAt: String(manifest.createdAt ?? now),
    updatedAt: String(manifest.updatedAt ?? now),
    files: { ...item.files },
  };
}

const MOBILE_MATERIAL_LIB_ID = "matlib_mobile_default";
const MOBILE_SKILL_LIB_ID = "skilllib_mobile_custom";

/** Packages user materials into a Desktop-compatible `writer.material-library` SyncItem. */
export function buildMaterialLibrarySyncItem(materials: MaterialItem[]): {
  kind: "material-library";
  id: string;
  title: string;
  files: Record<string, string>;
} | null {
  if (materials.length === 0) return null;
  const now = materials[0]?.updatedAt ?? new Date().toISOString();
  const files: Record<string, string> = {};
  const entries = materials.map((m) => {
    const stageId =
      m.category === "character"
        ? "character"
        : m.category === "gimmick"
          ? "gimmick"
          : m.category === "plot"
            ? "plot_refine"
            : "other";
    const path = `entries/${m.id}.md`;
    files[path] = `# ${m.title}\n\n${m.content}\n`;
    return {
      id: m.id,
      stageId,
      title: m.title,
      path,
      createdAt: m.updatedAt || now,
      updatedAt: m.updatedAt || now,
    };
  });

  const manifest = {
    schemaVersion: 1,
    revision: materials.length,
    kind: "writer.material-library",
    id: MOBILE_MATERIAL_LIB_ID,
    title: "手机端随身素材库",
    createdAt: now,
    updatedAt: now,
    materialType: "long",
    materialKind: "mixed",
    parentGenre: "",
    subGenre: "",
    overview: "由 Writer Android 手机端同步的随身素材库",
    entries,
  };
  files["writer.json"] = JSON.stringify(manifest, null, 2);

  return {
    kind: "material-library",
    id: MOBILE_MATERIAL_LIB_ID,
    title: manifest.title,
    files,
  };
}

/** Extracts `MaterialItem[]` from a Desktop `writer.material-library` SyncItem. */
export function extractMaterialsFromSyncItem(item: {
  id: string;
  title: string;
  files: Record<string, string>;
}): MaterialItem[] {
  let manifest: Record<string, any> = {};
  try {
    manifest = JSON.parse(item.files["writer.json"] ?? "{}");
  } catch {
    return [];
  }
  const out: MaterialItem[] = [];
  for (const entry of manifest.entries ?? []) {
    const raw = item.files[String(entry.path ?? "")] ?? "";
    const cleaned = raw.replace(/^#\s+[^\n]+\n+/, "").trim();
    const cat =
      entry.stageId === "character"
        ? "character"
        : entry.stageId === "gimmick"
          ? "gimmick"
          : entry.stageId === "plot_refine" || entry.stageId === "pacing"
            ? "plot"
            : "other";
    out.push({
      id: String(entry.id),
      title: String(entry.title ?? "同步素材"),
      category: cat,
      content: cleaned || raw,
      tags: [item.title],
      updatedAt: String(entry.updatedAt ?? new Date().toISOString()),
    });
  }
  return out;
}

/** Packages custom (non-builtin) skills into a Desktop-compatible `writer.skill-library` SyncItem. */
export function buildSkillLibrarySyncItem(skills: SkillItem[]): {
  kind: "skill-library";
  id: string;
  title: string;
  files: Record<string, string>;
} | null {
  const custom = skills.filter((s) => !s.builtin);
  if (custom.length === 0) return null;
  const now = custom[0]?.updatedAt ?? new Date().toISOString();
  const files: Record<string, string> = {};
  const entries = custom.map((s) => {
    const stageId =
      s.category === "plot" ? "plot_design" : "draft";
    const path = `entries/${s.id}.md`;
    files[path] = `# ${s.title}\n\n> ${s.summary}\n\n${s.prompt}\n`;
    return {
      id: s.id,
      stageId,
      title: s.title,
      path,
      createdAt: s.updatedAt || now,
      updatedAt: s.updatedAt || now,
    };
  });

  const manifest = {
    schemaVersion: 1,
    revision: custom.length,
    kind: "writer.skill-library",
    id: MOBILE_SKILL_LIB_ID,
    title: "手机端自定义技能库",
    createdAt: now,
    updatedAt: now,
    skillType: "long",
    skillKind: "general",
    overview: "由 Writer Android 手机端沉淀同步的写作技能",
    isBuiltin: false,
    entries,
  };
  files["writer.json"] = JSON.stringify(manifest, null, 2);

  return {
    kind: "skill-library",
    id: MOBILE_SKILL_LIB_ID,
    title: manifest.title,
    files,
  };
}

/** Extracts `SkillItem[]` from a Desktop `writer.skill-library` SyncItem. */
export function extractSkillsFromSyncItem(item: {
  id: string;
  title: string;
  files: Record<string, string>;
}): SkillItem[] {
  let manifest: Record<string, any> = {};
  try {
    manifest = JSON.parse(item.files["writer.json"] ?? "{}");
  } catch {
    return [];
  }
  const out: SkillItem[] = [];
  for (const entry of manifest.entries ?? []) {
    const raw = item.files[String(entry.path ?? "")] ?? "";
    const cleaned = raw.replace(/^#\s+[^\n]+\n+/, "").trim();
    out.push({
      id: String(entry.id),
      title: String(entry.title ?? "同步技能"),
      category: entry.stageId === "plot_design" ? "plot" : "style",
      summary: `来自「${item.title}」`,
      prompt: cleaned || raw,
      builtin: false,
      updatedAt: String(entry.updatedAt ?? new Date().toISOString()),
    });
  }
  return out;
}

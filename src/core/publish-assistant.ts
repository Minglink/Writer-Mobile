import { buildBookTreeNodes } from "./book-factory";
import type { MobileBookProject } from "./types";

export type MobilePublishMode = "draft" | "scheduled";

export interface MobilePublishCleanOptions {
  stripMarkdown: boolean;
  indentParagraphs: boolean;
  collapseBlankLines: boolean;
  trimLines: boolean;
}

export const DEFAULT_MOBILE_CLEAN_OPTIONS: MobilePublishCleanOptions = {
  stripMarkdown: true,
  indentParagraphs: true,
  collapseBlankLines: true,
  trimLines: true,
};

export interface MobilePublishScheduleConfig {
  mode: MobilePublishMode;
  startDate: string;
  dailySlots: string[];
}

export interface MobilePublishPlatform {
  id: string;
  name: string;
  builtin: boolean;
  portalUrl: string;
  minWordCount: number;
  maxWordCount: number;
  notes: string;
}

export interface MobilePublishLedgerEntry {
  id: string;
  platformId: string;
  bookId: string;
  bookTitle: string;
  chapterId: string;
  chapterTitle: string;
  contentHash: string;
  wordCount: number;
  mode: MobilePublishMode;
  scheduledAt?: string;
  publishedAt: string;
}

export interface MobilePublishAssistantState {
  customPlatforms: MobilePublishPlatform[];
  ledgerEntries: MobilePublishLedgerEntry[];
}

export type MobilePublishWarningCode =
  | "empty_title"
  | "empty_body"
  | "below_min_words"
  | "above_max_words"
  | "unclosed_quotes"
  | "already_published";

export interface MobilePublishChapterItem {
  chapterId: string;
  title: string;
  path: string;
  rawContent: string;
  wordCount: number;
  contentHash: string;
  ledgerStatus: "unpublished" | "published" | "modified";
}

export interface MobilePublishPreflightItem {
  chapterId: string;
  title: string;
  cleanedBody: string;
  wordCount: number;
  contentHash: string;
  scheduledAt?: string;
  ledgerStatus: "unpublished" | "published" | "modified";
  warnings: MobilePublishWarningCode[];
}

export const BUILTIN_MOBILE_PUBLISH_PLATFORMS: MobilePublishPlatform[] = [
  {
    id: "fanqie",
    name: "番茄小说",
    builtin: true,
    portalUrl: "https://fanqienovel.com/main/writer/book-manage",
    minWordCount: 1000,
    maxWordCount: 20000,
    notes: "净化后一键复制标题/正文，跳转番茄作家后台粘贴存草稿或定时发布。",
  },
  {
    id: "qimao",
    name: "七猫中文网",
    builtin: true,
    portalUrl: "https://zuozhe.qimao.com/",
    minWordCount: 1000,
    maxWordCount: 20000,
    notes: "支持七猫作家专区移动端/网页端一键复制与发布台账追踪。",
  },
  {
    id: "qidian",
    name: "起点作家专区",
    builtin: true,
    portalUrl: "https://write.qq.com/",
    minWordCount: 1000,
    maxWordCount: 20000,
    notes: "适配起点/阅文作家助手排版习惯，自动做引号闭合与字数预检。",
  },
  {
    id: "jjwxc",
    name: "晋江文学城",
    builtin: true,
    portalUrl: "https://my.jjwxc.net/",
    minWordCount: 1000,
    maxWordCount: 30000,
    notes: "支持晋江存稿箱与定时排期计划生成，改稿后自动标红待更新。",
  },
  {
    id: "zongheng",
    name: "纵横中文网",
    builtin: true,
    portalUrl: "https://author.zongheng.com/",
    minWordCount: 1000,
    maxWordCount: 20000,
    notes: "支持纵横作家后台净化复制、排期规划与跨章节发布台账。",
  },
];

const FULL_WIDTH_INDENT = "\u3000\u3000";

export function validateMobilePortalUrl(rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("请输入有效的平台网址");
  }
  const isLocal =
    parsed.protocol === "http:" &&
    (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
  if (parsed.protocol !== "https:" && !isLocal) {
    throw new Error("平台网址必须使用 https://");
  }
}

export function mergeMobilePublishPlatforms(
  customPlatforms: MobilePublishPlatform[]
): MobilePublishPlatform[] {
  const byId = new Map<string, MobilePublishPlatform>();
  for (const item of BUILTIN_MOBILE_PUBLISH_PLATFORMS) {
    byId.set(item.id, { ...item, builtin: true });
  }
  for (const item of customPlatforms) {
    byId.set(item.id, { ...item, builtin: false });
  }
  return [...byId.values()];
}

function stripInlineMarkdown(line: string): string {
  return line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/(^|[^\w*])\*([^*]+)\*(?=[^\w*]|$)/g, "$1$2")
    .replace(/(^|[^\w_])_([^_]+)_(?=[^\w_]|$)/g, "$1$2");
}

export function cleanMobileChapterMarkdown(
  raw: string,
  options: MobilePublishCleanOptions
): string {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let inCodeFence = false;

  for (const originalLine of lines) {
    let line = originalLine;
    if (options.stripMarkdown) {
      if (/^\s*```/.test(line)) {
        inCodeFence = !inCodeFence;
        continue;
      }
      if (!inCodeFence) {
        if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
          continue;
        }
        line = line
          .replace(/^\s{0,3}#{1,6}\s+/, "")
          .replace(/^\s*>\s?/, "")
          .replace(/^\s*[-*+]\s+/, "")
          .replace(/^\s*\d+\.\s+/, "");
        line = stripInlineMarkdown(line);
      }
    }

    if (options.trimLines) {
      line = line.replace(/^[\t \u3000]+|[\t \u3000]+$/g, "");
    }

    if (line.length === 0) {
      if (options.collapseBlankLines) {
        if (out.length === 0 || out[out.length - 1] === "") continue;
      }
      out.push("");
      continue;
    }

    if (options.indentParagraphs) {
      out.push(`${FULL_WIDTH_INDENT}${line.replace(/^[\t \u3000]+/, "")}`);
    } else {
      out.push(line);
    }
  }

  while (out.length > 0 && out[out.length - 1] === "") {
    out.pop();
  }
  return out.join("\n");
}

export function countMobilePublishWords(text: string): number {
  return text.replace(/[\s\u3000]+/g, "").length;
}

export function hasMobileUnclosedQuotes(text: string): boolean {
  let doubleDepth = 0;
  let cornerDepth = 0;
  for (const ch of text) {
    if (ch === "\u201c") doubleDepth += 1;
    else if (ch === "\u201d") {
      if (doubleDepth === 0) return true;
      doubleDepth -= 1;
    } else if (ch === "\u300c") cornerDepth += 1;
    else if (ch === "\u300d") {
      if (cornerDepth === 0) return true;
      cornerDepth -= 1;
    }
  }
  return doubleDepth !== 0 || cornerDepth !== 0;
}

export function computePublishFingerprint(text: string): string {
  // Deterministic 64-bit FNV-1a pair for synchronous cross-platform change detection.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x01000193) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map((v) => Number.parseInt(v, 10));
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function normalizeMobileDailySlots(slots: string[]): string[] {
  const valid = new Map<number, string>();
  for (const raw of slots) {
    const t = raw.trim();
    const [hStr, mStr] = t.split(":");
    const h = Number.parseInt(hStr ?? "", 10);
    const m = Number.parseInt(mStr ?? "", 10);
    if (Number.isFinite(h) && Number.isFinite(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      valid.set(h * 60 + m, `${pad2(h)}:${pad2(m)}`);
    }
  }
  const sorted = [...valid.entries()]
    .sort((a, b) => a[0] - b[0])
    .map((e) => e[1]);
  return sorted.length > 0 ? sorted : ["08:00", "20:00"];
}

export function buildMobileScheduleTimestamps(
  count: number,
  config: MobilePublishScheduleConfig
): Array<string | undefined> {
  if (config.mode !== "scheduled" || count <= 0) {
    return Array.from({ length: Math.max(0, count) }, () => undefined);
  }
  const slots = normalizeMobileDailySlots(config.dailySlots);
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const dayOffset = Math.floor(i / slots.length);
    const slot = slots[i % slots.length]!;
    out.push(`${addDaysIso(config.startDate, dayOffset)} ${slot}`);
  }
  return out;
}

export function resolveMobileLedgerStatus(
  entries: MobilePublishLedgerEntry[],
  platformId: string,
  bookId: string,
  chapterId: string,
  contentHash: string
): "unpublished" | "published" | "modified" {
  const hit = entries.find(
    (e) =>
      e.platformId === platformId &&
      e.bookId === bookId &&
      e.chapterId === chapterId
  );
  if (!hit) return "unpublished";
  return hit.contentHash === contentHash ? "published" : "modified";
}

export function extractPublishableChapters(
  book: MobileBookProject,
  platformId: string,
  ledgerEntries: MobilePublishLedgerEntry[]
): MobilePublishChapterItem[] {
  const nodes = buildBookTreeNodes(book);
  const candidates = nodes.filter((node) => {
    if (book.spaceType === "long") {
      return node.stage === "manuscript" || node.primaryPath.endsWith("/body.md");
    }
    return (
      node.primaryPath.includes("draft") ||
      node.primaryPath.includes("chapter") ||
      node.primaryPath.includes("section") ||
      node.primaryPath.endsWith("body.md") ||
      node.primaryPath.endsWith("manuscript.md")
    );
  });

  const targetNodes = candidates.length > 0 ? candidates : nodes.slice(0, 20);
  return targetNodes.map((node) => {
    const rawContent = book.files[node.primaryPath] ?? "";
    const contentHash = computePublishFingerprint(rawContent);
    return {
      chapterId: node.id,
      title: node.title,
      path: node.primaryPath,
      rawContent,
      wordCount: countMobilePublishWords(rawContent),
      contentHash,
      ledgerStatus: resolveMobileLedgerStatus(
        ledgerEntries,
        platformId,
        book.id,
        node.id,
        contentHash
      ),
    };
  });
}

export function buildMobilePreflightPlan(input: {
  chapters: MobilePublishChapterItem[];
  selectedIds: string[];
  platform: MobilePublishPlatform;
  cleanOptions: MobilePublishCleanOptions;
  schedule: MobilePublishScheduleConfig;
}): MobilePublishPreflightItem[] {
  const byId = new Map(input.chapters.map((c) => [c.chapterId, c] as const));
  const selected = input.selectedIds
    .map((id) => byId.get(id))
    .filter((c): c is MobilePublishChapterItem => Boolean(c));
  const timestamps = buildMobileScheduleTimestamps(
    selected.length,
    input.schedule
  );

  return selected.map((chapter, idx) => {
    const cleanedBody = cleanMobileChapterMarkdown(
      chapter.rawContent,
      input.cleanOptions
    );
    const wordCount = countMobilePublishWords(cleanedBody);
    const warnings: MobilePublishWarningCode[] = [];
    if (!chapter.title.trim()) warnings.push("empty_title");
    if (!cleanedBody.trim()) {
      warnings.push("empty_body");
    } else {
      if (wordCount < input.platform.minWordCount) {
        warnings.push("below_min_words");
      }
      if (wordCount > input.platform.maxWordCount) {
        warnings.push("above_max_words");
      }
      if (hasMobileUnclosedQuotes(cleanedBody)) {
        warnings.push("unclosed_quotes");
      }
    }
    if (chapter.ledgerStatus === "published") {
      warnings.push("already_published");
    }
    return {
      chapterId: chapter.chapterId,
      title: chapter.title,
      cleanedBody,
      wordCount,
      contentHash: chapter.contentHash,
      scheduledAt: timestamps[idx],
      ledgerStatus: chapter.ledgerStatus,
      warnings,
    };
  });
}

export function buildBatchPublishExportText(
  bookTitle: string,
  platformName: string,
  items: MobilePublishPreflightItem[]
): string {
  return items
    .map((item, idx) => {
      const scheduleHeader = item.scheduledAt
        ? ` | 定时：${item.scheduledAt}`
        : " | 模式：存草稿箱";
      return [
        `=== [${idx + 1}/${items.length}] ${bookTitle} · ${platformName}${scheduleHeader} ===`,
        item.title,
        "",
        item.cleanedBody,
      ].join("\n");
    })
    .join("\n\n----------------------------------------\n\n");
}

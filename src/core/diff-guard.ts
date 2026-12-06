import { createStableId, sha256Hex } from "./crypto";
import type {
  DiffHunkLine,
  DiffProposal,
  GuardrailCheckResult,
} from "./types";

const EXEMPT_CHINESE_IDIOMS = [
  "千钧一发",
  "一步步",
  "一步一步",
  "三言两语",
  "一瞬间",
  "一刹那",
  "十有八九",
  "九死一生",
  "一清二楚",
  "五味杂陈",
  "三番五次",
  "一目了然",
  "四面八方",
  "七零八落",
  "百思不得其解",
  "万无一失",
  "独一无二",
  "一举两得",
];

const CN_DIGIT_MAP: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function parseSimpleChineseNumber(raw: string): number | null {
  if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
  let total = 0;
  let current = 0;
  for (const ch of raw) {
    if (ch in CN_DIGIT_MAP) {
      current = CN_DIGIT_MAP[ch];
    } else if (ch === "十") {
      total += (current || 1) * 10;
      current = 0;
    } else if (ch === "百") {
      total += (current || 1) * 100;
      current = 0;
    } else if (ch === "千") {
      total += (current || 1) * 1000;
      current = 0;
    } else if (ch === "万") {
      total = (total + (current || 1)) * 10000;
      current = 0;
    } else {
      return null;
    }
  }
  return total + current;
}

function scrubExemptIdioms(text: string): string {
  let out = text;
  for (const idiom of EXEMPT_CHINESE_IDIOMS) {
    out = out.split(idiom).join(" ");
  }
  return out;
}

interface ExtractedAnchor {
  raw: string;
  canonical: string;
}

/**
 * Extracts critical state anchors (timestamps like `22:35` / `二十二点三十五分`,
 * percentages `35%`, quantities with units `50两` / `500ml` / `三枚灵石` / `15分钟`)
 * so local rewrites never accidentally drop plot-critical numbers.
 */
export function extractNumericAnchors(text: string): ExtractedAnchor[] {
  const cleaned = scrubExemptIdioms(text);
  const anchors: ExtractedAnchor[] = [];
  const seen = new Set<string>();

  const pushAnchor = (raw: string, canonical: string) => {
    if (!seen.has(canonical)) {
      seen.add(canonical);
      anchors.push({ raw, canonical });
    }
  };

  // 1. Digital clock timestamps: 22:35 or 08:05
  for (const m of cleaned.matchAll(/\b(\d{1,2}):(\d{2})\b/g)) {
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    pushAnchor(m[0], `time:${hh}:${mm}`);
  }

  // 2. Chinese clock timestamps: 二十二点三十五分 / 八点半
  for (const m of cleaned.matchAll(
    /([零一二两三四五六七八九十\d]{1,3})点(?:([零一二三四五六七八九十\d]{1,3})分|(半))/g
  )) {
    const hh = parseSimpleChineseNumber(m[1]);
    const mm = m[3] === "半" ? 30 : m[2] ? parseSimpleChineseNumber(m[2]) : 0;
    if (hh !== null && mm !== null) {
      pushAnchor(m[0], `time:${hh}:${mm}`);
    }
  }

  // 3. Percentages: 30% or 百分之三十
  for (const m of cleaned.matchAll(/(\d+(?:\.\d+)?)%/g)) {
    pushAnchor(m[0], `pct:${Number(m[1])}`);
  }
  for (const m of cleaned.matchAll(
    /百分之([零一二两三四五六七八九十百\d.]+)/g
  )) {
    const n = parseSimpleChineseNumber(m[1]);
    if (n !== null) pushAnchor(m[0], `pct:${n}`);
  }

  // 4. Quantities with story units (silver, spirit stones, durations, volumes, distances)
  const unitRegex =
    /(\d+(?:\.\d+)?|[一二两三四五六七八九十百千万]+)\s*(两银子|两黄金|两|文钱|枚灵石|块灵石|灵石|积分|功勋|ml|ML|毫升|米|公里|里|分钟|小时|息|炷香|天|日|月|年|层|重|阶)/g;
  for (const m of cleaned.matchAll(unitRegex)) {
    const num = parseSimpleChineseNumber(m[1]);
    if (num !== null) {
      const normalizedUnit = m[2]
        .replace("两银子", "两")
        .replace("ML", "ml")
        .replace("毫升", "ml")
        .replace("日", "天");
      pushAnchor(m[0], `qty:${num}:${normalizedUnit}`);
    }
  }

  return anchors;
}

function checkQuoteBalance(text: string): boolean {
  const paragraphs = text.split(/\n\s*\n/);
  for (const p of paragraphs) {
    const openCurly = (p.match(/“/g) ?? []).length;
    const closeCurly = (p.match(/”/g) ?? []).length;
    if (openCurly !== closeCurly) return false;
  }
  return true;
}

function checkMetaCommentaryLeak(text: string): boolean {
  const metaPatterns = [
    /^(?:好的|当然|没问题)[，,！!].{0,24}(?:修改|润色|续写|版本)/m,
    /^以下是(?:为您)?(?:修改|润色|续写|调整)后的正文/m,
    /【(?:修改说明|润色说明|AI备注)】/,
    /希望这(?:段|次)(?:修改|续写)符合您的要求/,
  ];
  return !metaPatterns.some((re) => re.test(text));
}

/** Computes line-level LCS diff hunks between `originalText` and `proposedText`. */
export function computeLineDiff(
  originalText: string,
  proposedText: string
): {
  hunks: DiffHunkLine[];
  additions: number;
  deletions: number;
} {
  const a = originalText.length === 0 ? [] : originalText.split("\n");
  const b = proposedText.length === 0 ? [] : proposedText.split("\n");

  const n = a.length;
  const m = b.length;

  // Guard against huge DP matrices on massive chapters by falling back to prefix/suffix trim + LCS window
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < n - prefix &&
    suffix < m - prefix &&
    a[n - 1 - suffix] === b[m - 1 - suffix]
  ) {
    suffix++;
  }

  const aMid = a.slice(prefix, n - suffix);
  const bMid = b.slice(prefix, m - suffix);

  const midHunks: DiffHunkLine[] = [];
  let additions = 0;
  let deletions = 0;

  if (aMid.length * bMid.length <= 250_000) {
    const dp = Array.from({ length: aMid.length + 1 }, () =>
      new Int32Array(bMid.length + 1)
    );
    for (let i = aMid.length - 1; i >= 0; i--) {
      for (let j = bMid.length - 1; j >= 0; j--) {
        if (aMid[i] === bMid[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }
    let i = 0;
    let j = 0;
    while (i < aMid.length && j < bMid.length) {
      if (aMid[i] === bMid[j]) {
        midHunks.push({
          type: "context",
          text: aMid[i],
          lineNumberOld: prefix + i + 1,
          lineNumberNew: prefix + j + 1,
        });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        midHunks.push({
          type: "remove",
          text: aMid[i],
          lineNumberOld: prefix + i + 1,
        });
        deletions++;
        i++;
      } else {
        midHunks.push({
          type: "add",
          text: bMid[j],
          lineNumberNew: prefix + j + 1,
        });
        additions++;
        j++;
      }
    }
    while (i < aMid.length) {
      midHunks.push({
        type: "remove",
        text: aMid[i],
        lineNumberOld: prefix + i + 1,
      });
      deletions++;
      i++;
    }
    while (j < bMid.length) {
      midHunks.push({
        type: "add",
        text: bMid[j],
        lineNumberNew: prefix + j + 1,
      });
      additions++;
      j++;
    }
  } else {
    aMid.forEach((line, idx) => {
      midHunks.push({
        type: "remove",
        text: line,
        lineNumberOld: prefix + idx + 1,
      });
      deletions++;
    });
    bMid.forEach((line, idx) => {
      midHunks.push({
        type: "add",
        text: line,
        lineNumberNew: prefix + idx + 1,
      });
      additions++;
    });
  }

  // Keep up to 2 context lines around changes for clean mobile Diff cards
  const preContextStart = Math.max(0, prefix - 2);
  const hunks: DiffHunkLine[] = [];
  for (let k = preContextStart; k < prefix; k++) {
    hunks.push({
      type: "context",
      text: a[k],
      lineNumberOld: k + 1,
      lineNumberNew: k + 1,
    });
  }
  hunks.push(...midHunks);
  const postContextCount = Math.min(2, suffix);
  for (let k = 0; k < postContextCount; k++) {
    const oldIdx = n - suffix + k;
    const newIdx = m - suffix + k;
    hunks.push({
      type: "context",
      text: a[oldIdx],
      lineNumberOld: oldIdx + 1,
      lineNumberNew: newIdx + 1,
    });
  }

  return { hunks, additions, deletions };
}

/** Evaluates 0-Token Numeric Conservation Lock, quote balance, and meta-leak guardrails. */
export function evaluateProseGuardrails(
  originalText: string,
  proposedText: string,
  isRewrite: boolean
): GuardrailCheckResult {
  const warnings: string[] = [];
  const missingAnchors: string[] = [];

  if (isRewrite && originalText.trim().length > 0) {
    const origAnchors = extractNumericAnchors(originalText);
    const propCanonicals = new Set(
      extractNumericAnchors(proposedText).map((a) => a.canonical)
    );
    for (const anchor of origAnchors) {
      if (!propCanonicals.has(anchor.canonical)) {
        missingAnchors.push(anchor.raw);
      }
    }
    if (missingAnchors.length > 0) {
      warnings.push(
        `数字守恒锁提醒：改稿中疑似遗漏了原文锚点「${missingAnchors.join("、")}」，请核对后再接受。`
      );
    }
  }

  const quoteBalancePassed = checkQuoteBalance(proposedText);
  if (!quoteBalancePassed) {
    warnings.push("标点门禁提醒：存在跨段未闭合的中文引号（“……”），请留意对白边界。");
  }

  const metaLeakPassed = checkMetaCommentaryLeak(proposedText);
  if (!metaLeakPassed) {
    warnings.push("元话语门禁提醒：提案中包含疑似 AI 客套说明语句，建议检查首尾行。");
  }

  const numericConservationPassed = missingAnchors.length === 0;
  return {
    passed:
      numericConservationPassed && quoteBalancePassed && metaLeakPassed,
    numericConservationPassed,
    missingAnchors,
    quoteBalancePassed,
    metaLeakPassed,
    warnings,
  };
}

export function createDiffProposal(params: {
  bookId: string;
  targetPath: string;
  targetTitle: string;
  summary: string;
  originalText: string;
  proposedText: string;
  isRewrite: boolean;
}): DiffProposal {
  const { hunks, additions, deletions } = computeLineDiff(
    params.originalText,
    params.proposedText
  );
  const guardrail = evaluateProseGuardrails(
    params.originalText,
    params.proposedText,
    params.isRewrite
  );
  return {
    id: createStableId("proposal"),
    bookId: params.bookId,
    targetPath: params.targetPath,
    targetTitle: params.targetTitle,
    summary: params.summary,
    baseSha256: sha256Hex(params.originalText),
    originalText: params.originalText,
    proposedText: params.proposedText,
    additions,
    deletions,
    hunks,
    guardrail,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
}

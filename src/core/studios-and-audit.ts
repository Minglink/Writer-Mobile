// Deterministic 0-Token Manuscript Audit (去 AI 味成稿体检), 4-gram Imitation Overlap Check (仿写查重),
// and Creative Studios engines (脑洞工坊 / 仿写工坊 / 人物剧场 / 拆书炼技 / 书名简介定位) matching Desktop Writer v0.2.0.

import { countManuscriptWords } from "./book-factory";
import { createStableId } from "./crypto";
import type {
  ManuscriptAuditIssue,
  ManuscriptAuditReport,
  MobileBookProject,
} from "./types";

const AI_CLICHE_DICTIONARY: ReadonlyArray<{
  phrase: string;
  suggestion: string;
  replacement?: string;
}> = [
  {
    phrase: "嘴角勾起一抹",
    suggestion: "改为具体神态或动作细节（如“偏过头没应声”“指尖轻叩桌面”）",
  },
  {
    phrase: "空气仿佛凝固",
    suggestion: "改写为环境器物声响（如“只剩灯芯爆开一粒轻响”）",
  },
  {
    phrase: "心中五味杂陈",
    suggestion: "删去抽象情绪词，用生理微反应或停顿表现",
  },
  {
    phrase: "眼神中闪过一丝",
    suggestion: "避免高频套话“闪过一丝”，改写为视线落点或动作变化",
  },
  {
    phrase: "倒吸一口凉气",
    suggestion: "网文老套反应词，建议改为具体退步、失手或沉默",
  },
  {
    phrase: "不仅如此，而且",
    suggestion: "议论文连接词偏重 AI 腔，建议拆为干净利落的短句",
  },
  {
    phrase: "总而言之",
    suggestion: "小说叙事忌用总结性过渡词，建议直接删去",
    replacement: "",
  },
  {
    phrase: "在这一刻",
    suggestion: "高频悬浮转折词，直接写当下发生的动作更有冲击力",
  },
  {
    phrase: "不可思议的光芒",
    suggestion: "形容词堆砌感较重，建议改为具象视觉细节",
  },
  {
    phrase: "命运的齿轮开始转动",
    suggestion: "典型网文总结套话，建议用一枚具体信物或后果收尾",
  },
];

/** Runs 0-Token deterministic prose health & de-AI-flavor audit on a manuscript. */
export function runManuscriptAudit(content: string): ManuscriptAuditReport {
  const issues: ManuscriptAuditIssue[] = [];
  const wordCount = countManuscriptWords(content);
  const paragraphs = content
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  // 1. Scan AI clichés
  for (const item of AI_CLICHE_DICTIONARY) {
    if (content.includes(item.phrase)) {
      issues.push({
        id: createStableId("audit"),
        category: "ai_cliche",
        severity: "warning",
        title: `检测到高频 AI / 套话词：「${item.phrase}」`,
        excerpt: item.phrase,
        suggestion: item.suggestion,
        ...(item.replacement !== undefined
          ? { replaceFrom: item.phrase, replaceTo: item.replacement }
          : {}),
      });
    }
  }

  // 2. Unclosed quotes per paragraph
  paragraphs.forEach((p, idx) => {
    const openCount = (p.match(/“/g) ?? []).length;
    const closeCount = (p.match(/”/g) ?? []).length;
    if (openCount !== closeCount) {
      issues.push({
        id: createStableId("audit"),
        category: "quote_unclosed",
        severity: "warning",
        title: `第 ${idx + 1} 段存在未闭合中文引号（“=${openCount}, ”=${closeCount}）`,
        excerpt: p.slice(0, 52),
        suggestion: "核对该段对白起止引号，避免跨段串台。",
      });
    }
  });

  // 3. Overly dense mobile-unfriendly paragraphs (> 220 words without break)
  paragraphs.forEach((p, idx) => {
    const pw = countManuscriptWords(p);
    if (pw > 220) {
      issues.push({
        id: createStableId("audit"),
        category: "dense_paragraph",
        severity: "info",
        title: `第 ${idx + 1} 段篇幅过密（${pw} 字）`,
        excerpt: `${p.slice(0, 48)}……`,
        suggestion:
          "手机阅读节奏宜在 60–140 字间自然换段，建议在动作转折或对白处拆段。",
      });
    }
  });

  // 4. Consecutive paragraphs starting with identical 2-char opener (>= 3 in a row)
  for (let i = 0; i + 2 < paragraphs.length; i++) {
    const o1 = paragraphs[i].replace(/^[“"'\s]+/, "").slice(0, 2);
    const o2 = paragraphs[i + 1].replace(/^[“"'\s]+/, "").slice(0, 2);
    const o3 = paragraphs[i + 2].replace(/^[“"'\s]+/, "").slice(0, 2);
    if (o1.length === 2 && o1 === o2 && o2 === o3) {
      issues.push({
        id: createStableId("audit"),
        category: "repeated_opener",
        severity: "info",
        title: `连续三段句首重复以「${o1}」起笔`,
        excerpt: `${paragraphs[i].slice(0, 28)} / ${paragraphs[i + 1].slice(0, 28)}`,
        suggestion: "穿插环境声效、对手反应或倒装动作起句，打破主语复读感。",
      });
      break;
    }
  }

  const penalty = issues.reduce(
    (sum, it) => sum + (it.severity === "warning" ? 9 : 4),
    0
  );
  const score = wordCount === 0 ? 100 : Math.max(45, 100 - penalty);

  return {
    score,
    wordCount,
    paragraphCount: paragraphs.length,
    issues,
  };
}

/**
 * Character 4-gram overlap ratio (`0..1`) matching Desktop `imitation-dedupe` principle
 * so imitated prose never plagiarizes source sample wording.
 */
export function computeImitationOverlapRatio(
  sourceText: string,
  candidateText: string
): {
  ratio: number;
  percent: number;
  matchedShingles: string[];
} {
  const normalize = (s: string) =>
    s.replace(/[\s\p{P}\p{S}]/gu, "").toLowerCase();
  const srcClean = normalize(sourceText);
  const candClean = normalize(candidateText);
  if (srcClean.length < 4 || candClean.length < 4) {
    return { ratio: 0, percent: 0, matchedShingles: [] };
  }

  const srcGrams = new Set<string>();
  for (let i = 0; i <= srcClean.length - 4; i++) {
    srcGrams.add(srcClean.slice(i, i + 4));
  }

  let hitCount = 0;
  let total = 0;
  const matched = new Set<string>();
  for (let i = 0; i <= candClean.length - 4; i++) {
    const gram = candClean.slice(i, i + 4);
    total++;
    if (srcGrams.has(gram)) {
      hitCount++;
      if (matched.size < 6) matched.add(gram);
    }
  }

  const ratio = total === 0 ? 0 : hitCount / total;
  return {
    ratio,
    percent: Math.round(ratio * 1000) / 10,
    matchedShingles: [...matched],
  };
}

export interface BrainholeCard {
  id: string;
  title: string;
  hook: string;
  costRule: string;
  twist: string;
  genre: string;
}

export function generateStructuredBrainholes(
  seedTopic: string,
  genre: string
): BrainholeCard[] {
  const seed = seedTopic.trim() || "底层小人物意外拾得禁忌旧物";
  return [
    {
      id: createStableId("bh"),
      title: `《残账问鼎：从${seed.slice(0, 8)}开始》`,
      genre,
      hook: `开篇前300字：围绕「${seed}」落入必死盘剥局，主角发现每次替死局记下一笔“因果欠条”，债主越强，反哺的破限神通越狠。`,
      costRule:
        "代价硬约束：每张欠条必须在七日内完成一次等价清算，逾期反噬自身五感之一。",
      twist:
        "首卷大反转：高高在上的巡察上使，实则是上一任没能还清欠条而沦为器傀的开派祖师。",
    },
    {
      id: createStableId("bh"),
      title: `《全员剧本杀，唯我手握验尸旧档》`,
      genre,
      hook: `认知差切入：在「${seed}」现场，所有人都在争夺表面机缘，唯独主角看见每件宝物背后标注的历任持有者死因倒计时。`,
      costRule:
        "代价硬约束：每改写他人一次死劫，自身在幕后黑手罗盘上的曝光权重上升一成。",
      twist:
        "中盘掀桌：主角故意把带有三日必死诅咒的伪造至宝让给宿敌，兵不血刃接管整座分舵。",
    },
    {
      id: createStableId("bh"),
      title: `《长生从替宗门守废脉开始》`,
      genre,
      hook: `反套路苟道：面对「${seed}」，主角主动申请调往人人避之不及的枯竭矿脉，暗中以枯荣敛息术吞吐地底古仙遗蜕。`,
      costRule:
        "代价硬约束：绝对不显露高于炼气三层的表面灵压，任何出手必须伪装成场地意外或敌方内讧。",
      twist:
        "黄金三章钩子：矿洞最深处镇压的并非凶兽，而是写有当世三大圣地献祭名单的青铜界碑。",
    },
  ];
}

export function extractCharactersFromBook(
  book: MobileBookProject | null
): Array<{ id: string; name: string; profile: string }> {
  if (!book) return [];
  if (book.spaceType === "long" && book.files["long/index.json"]) {
    try {
      const idx = JSON.parse(book.files["long/index.json"]);
      const out: Array<{ id: string; name: string; profile: string }> = [];
      for (const ch of idx.characters ?? []) {
        const cf = (idx.characterFiles ?? []).find(
          (f: any) => f.characterId === ch.id
        );
        const path = cf?.coreProfile?.path ?? "";
        out.push({
          id: String(ch.id),
          name: String(ch.name ?? "角色"),
          profile: (book.files[path] ?? "").trim(),
        });
      }
      if (out.length > 0) return out;
    } catch {
      // Fall through
    }
  }
  return [
    {
      id: "char_default_1",
      name: "主角",
      profile: "心思缜密、利益边界清晰，绝境中永远先留后手。",
    },
    {
      id: "char_default_2",
      name: "宿敌 / 掌局者",
      profile: "表面温润守礼，实则以大局为名行收割之实。",
    },
  ];
}

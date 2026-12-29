import { storageKey } from "./crypto";
import { createDiffProposal } from "./diff-guard";
import { WRITERS_ROOM_ROLES } from "./genres";
import type {
  CoWriteMode,
  CustomModelConfig,
  DiffProposal,
  MaterialItem,
  MobileBookProject,
  SkillItem,
  WritersRoomRoleId,
} from "./types";

export const CO_WRITE_MODES: ReadonlyArray<{
  id: CoWriteMode;
  label: string;
  badge: string;
  readOnly: boolean;
  placeholder: string;
}> = [
  {
    id: "rewrite",
    label: "精修改稿",
    badge: "Diff 提案 + 数字守恒锁",
    readOnly: false,
    placeholder: "输入精修意图，例如：节奏收紧、去掉AI腔、强化管事压迫感……",
  },
  {
    id: "continue",
    label: "续写正文",
    badge: "Diff 提案 + 防剧透裁剪",
    readOnly: false,
    placeholder: "输入续写走向，例如：陆沉借看风向拖延半刻钟，顺势试探陈老汉……",
  },
  {
    id: "brainstorm",
    label: "卡文脑暴",
    badge: "只读护栏 · 绝不动稿",
    readOnly: true,
    placeholder: "卡在剧情转折？让智能体结合已有设定推演 3 套反套路破局方案……",
  },
  {
    id: "audit",
    label: "毒点审稿",
    badge: "只读护栏 · 老白视角",
    readOnly: true,
    placeholder: "检查本章是否有憋屈毒点、人设 OOC、战力崩坏、信息泄底或断章无力……",
  },
];

function stripSecretLinesForBlindSandbox(text: string): string {
  return text
    .split("\n")
    .filter(
      (line) =>
        !/禁止透露|不能写破|隐藏真相|幕后真凶|终局底牌|隐藏任务/.test(line)
    )
    .join("\n");
}

/**
 * Continuity & Limited-POV Firewall Context Assembler:
 * - Strictly truncates chapter context to `narrativeOrder <= K` so future chapters (`> K`) NEVER leak spoilers.
 * - When `agentRole === "scene_actor"` (他者盲演演员), activates Blind Sandbox: strips `AGENTS.md`, `book-line.md`,
 *   `truth/*`, and secret lines so roleplay reactions remain 100% bounded to in-scene character perception!
 */
export function assembleCoWriteContext(params: {
  book: MobileBookProject;
  targetPath: string;
  mountedSkills: SkillItem[];
  mountedMaterials: MaterialItem[];
  agentRole?: WritersRoomRoleId;
}): string {
  const { book, targetPath, mountedSkills, mountedMaterials } = params;
  const roleMeta = WRITERS_ROOM_ROLES.find((r) => r.id === params.agentRole);
  const isBlindSandbox = Boolean(roleMeta?.blindSandbox);

  const blocks: string[] = [
    `【当前作品】《${book.title}》（类型：${book.spaceType} · 题材：${book.genre}）`,
  ];

  if (isBlindSandbox) {
    blocks.push(
      "【他者盲演沙盒已激活】全局主线大纲、真相底牌与未公开伏笔已物理隔离，请仅凭角色当场可见处境推演真实反应。"
    );
  } else if (book.files["AGENTS.md"]) {
    blocks.push(
      `【开书指南与红线 (AGENTS.md)】\n${book.files["AGENTS.md"].slice(0, 2400)}`
    );
  }

  if (book.spaceType === "long" && book.files["long/index.json"]) {
    try {
      const index = JSON.parse(book.files["long/index.json"]);
      if (!isBlindSandbox) {
        const bookLine = book.files["long/plot/book-line.md"]?.trim();
        if (bookLine) {
          blocks.push(`【全书故事线】\n${bookLine.slice(0, 1500)}`);
        }
      }
      const charOverview = book.files["long/characters/overview.md"]?.trim();
      if (charOverview) {
        blocks.push(
          `【人物总览】\n${(isBlindSandbox
            ? stripSecretLinesForBlindSandbox(charOverview)
            : charOverview
          ).slice(0, 1200)}`
        );
      }

      const wbSnippets: string[] = [];
      for (const wb of index.worldbuilding ?? []) {
        const p = wb.overview?.path;
        const text = p ? book.files[p]?.trim() : "";
        if (text) wbSnippets.push(text.slice(0, 350));
      }
      if (wbSnippets.length > 0 && !isBlindSandbox) {
        blocks.push(
          `【世界观硬约束摘要】\n${wbSnippets.slice(0, 4).join("\n\n")}`
        );
      }

      const cards: Array<{ id: string; title: string; narrativeOrder: number }> =
        [...(index.plot?.chapterCards ?? [])].sort(
          (a, b) => a.narrativeOrder - b.narrativeOrder
        );
      const currentIdx = cards.findIndex(
        (c) =>
          targetPath.includes(storageKey(c.id)) || targetPath.includes(c.id)
      );

      if (currentIdx >= 0) {
        const curCard = cards[currentIdx];
        const curKey = storageKey(curCard.id);
        const rawCardMd =
          book.files[`long/chapters/${curKey}/card.md`]?.trim() ?? "";
        if (rawCardMd && !isBlindSandbox) {
          blocks.push(
            `【当前锁定章卡（第 ${curCard.narrativeOrder} 顺位：${curCard.title}）— 严守视角与禁透边界】\n${rawCardMd}`
          );
        }
        if (currentIdx > 0) {
          const prevCard = cards[currentIdx - 1];
          const prevKey = storageKey(prevCard.id);
          const prevHandoff =
            book.files[`long/chapters/${prevKey}/handoff.md`]?.trim() ?? "";
          const prevBody =
            book.files[`long/chapters/${prevKey}/body.md`]?.trim() ?? "";
          if (prevHandoff && !isBlindSandbox) {
            blocks.push(
              `【上一章接续包（${prevCard.title}）】\n${prevHandoff.slice(0, 1200)}`
            );
          } else if (prevBody) {
            blocks.push(
              `【上一章结尾片段（${prevCard.title}）】\n${prevBody.slice(-800)}`
            );
          }
        }
        blocks.push(
          `【时间线防剧透裁剪声明】当前处于第 ${curCard.narrativeOrder} 章时间点，后续第 ${curCard.narrativeOrder + 1} 章及之后的未来剧情已物理屏蔽，严禁提前泄底。`
        );
      }
    } catch {
      // Ignore malformed index
    }
  } else if (book.spaceType === "mystery") {
    if (!isBlindSandbox && !targetPath.startsWith("scripts/")) {
      const truth = book.files["truth/core_truth.md"]?.trim();
      if (truth) blocks.push(`【真相层参考】\n${truth.slice(0, 1200)}`);
    } else {
      blocks.push(
        "【剧本杀玩家视角隔离锁】当前为玩家可见剧本或盲演模式，上帝真相层 (truth/*) 已物理屏蔽。"
      );
    }
  } else {
    const charDoc =
      book.files["stages/character-design.md"]?.trim() ??
      book.files["foundation/thesis-overview.md"]?.trim();
    if (charDoc && !isBlindSandbox) {
      blocks.push(`【核心设定基石】\n${charDoc.slice(0, 1500)}`);
    }
  }

  if (mountedMaterials.length > 0 && !isBlindSandbox) {
    blocks.push(
      `【用户挂载参考素材 (@)】\n${mountedMaterials
        .map((m) => `- 《${m.title}》：${m.content}`)
        .join("\n")}`
    );
  }

  if (mountedSkills.length > 0 && !isBlindSandbox) {
    blocks.push(
      `【用户挂载写作技法 (/)】\n${mountedSkills
        .map((s) => `- 【${s.title}】${s.prompt}`)
        .join("\n")}`
    );
  }

  return blocks.join("\n\n");
}

function buildSystemPrompt(
  mode: CoWriteMode,
  agentRole: WritersRoomRoleId = "coordinator"
): string {
  const roleMeta =
    WRITERS_ROOM_ROLES.find((r) => r.id === agentRole) ?? WRITERS_ROOM_ROLES[0];
  const effectiveReadOnly =
    mode === "brainstorm" || mode === "audit" || Boolean(roleMeta.readOnly);

  if (effectiveReadOnly) {
    return [
      `你是《作家 · Writer》专业智能体，当前角色：【${roleMeta.label}】。`,
      roleMeta.systemDuty,
      "【只读护栏运行边界】本次仅输出推演方案、对手戏盲演或审校诊断清单，严禁直接覆盖原稿。",
    ].join("\n");
  }

  if (mode === "rewrite") {
    return [
      `你是《作家 · Writer》执笔智能体，当前角色：【${roleMeta.label}】，处于【精修改稿 · Diff 审阅门】模式。`,
      roleMeta.systemDuty,
      "铁律要求：",
      "1. 严守数字与状态守恒锁：原文中出现的所有具体时刻、数量金额、冷却时长与关键专有名词必须精准保留。",
      "2. 彻底剔除 AI 套话，确保每段中文引号“”成对闭合，正文内严禁夹带客套话或【修改说明】。",
      "3. 输出格式必须严格包含以下两个标签块：",
      "<proposal_summary>用一句话简述本次改稿重点</proposal_summary>",
      "<proposal_content>",
      "（这里输出完整的新版文稿全文，不要包含代码围栏）",
      "</proposal_content>",
    ].join("\n");
  }

  return [
    `你是《作家 · Writer》执笔智能体，当前角色：【${roleMeta.label}】，处于【续写/起稿 · Diff 审阅门】模式。`,
    roleMeta.systemDuty,
    "铁律要求：",
    "1. 严格遵循当前章卡、前章接续包与限知视角边界，绝不泄露未来底牌，确保每段引号“”成对闭合。",
    "2. 输出格式必须严格包含以下两个标签块：",
    "<proposal_summary>用一句话简述本次续写推进重点</proposal_summary>",
    "<proposal_content>",
    "（这里只输出紧接原文之后的【新增段落】，不要重复抄写已有前文）",
    "</proposal_content>",
  ].join("\n");
}

function normalizeEndpoint(baseUrl: string, defaultBase: string): string {
  return (baseUrl.trim() || defaultBase).replace(/\/+$/, "");
}

const DEFAULT_MODEL_TIMEOUT_MS = 90_000;

function createScopedAbortController(
  callerSignal?: AbortSignal,
  timeoutMs = DEFAULT_MODEL_TIMEOUT_MS
): {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    controller.abort();
  };
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener("abort", onCallerAbort, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onCallerAbort);
    },
  };
}

export async function callCustomModelText(params: {
  model: CustomModelConfig;
  apiKey: string;
  extraHeaders?: Record<string, string>;
  systemPrompt: string;
  userPrompt: string;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<string> {
  const { model, apiKey, extraHeaders, systemPrompt, userPrompt } = params;
  const doFetch = params.fetcher ?? fetch;

  if (!apiKey.trim()) {
    throw new Error(`模型「${model.label}」尚未填写 API Key，请前往设置页配置。`);
  }

  const scoped = createScopedAbortController(params.signal, params.timeoutMs);
  try {
    if (scoped.signal.aborted) {
      throw new Error("已停止生成");
    }

    if (model.api === "anthropic-messages" || model.api === "anthropic-oauth") {
      const base = normalizeEndpoint(model.baseUrl, "https://api.anthropic.com");
      const url = base.endsWith("/v1/messages")
        ? base
        : base.endsWith("/v1")
          ? `${base}/messages`
          : `${base}/v1/messages`;
      const authHeaders: Record<string, string> =
        model.api === "anthropic-oauth"
          ? {
              Authorization: `Bearer ${apiKey.trim()}`,
              "anthropic-beta": "oauth-2025-04-20",
            }
          : {
              "x-api-key": apiKey.trim(),
            };
      const res = await doFetch(url, {
        method: "POST",
        signal: scoped.signal,
        headers: {
          "Content-Type": "application/json",
          "anthropic-version": "2023-06-01",
          ...authHeaders,
          ...extraHeaders,
        },
        body: JSON.stringify({
          model: model.modelId.trim(),
          max_tokens: model.maxTokens || 4096,
          temperature: model.temperature,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok) {
        throw new Error(
          json?.error?.message || `Anthropic 接口返回错误（HTTP ${res.status}）`
        );
      }
      const textBlocks = Array.isArray(json.content)
        ? json.content
            .filter((b: any) => b.type === "text")
            .map((b: any) => String(b.text ?? ""))
        : [];
      return textBlocks.join("").trim();
    }

    if (model.api === "google-cloud-code-assist") {
      const endpoints = [
        normalizeEndpoint(
          model.baseUrl,
          "https://daily-cloudcode-pa.googleapis.com"
        ),
        "https://cloudcode-pa.googleapis.com",
      ];
      let lastErr: Error | null = null;
      for (const ep of Array.from(new Set(endpoints))) {
        const res = await doFetch(`${ep}/v1internal:generateContent`, {
          method: "POST",
          signal: scoped.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey.trim()}`,
            "User-Agent": "google-cloud-sdk vscode_cloudshelleditor/0.1",
            ...extraHeaders,
          },
          body: JSON.stringify({
            model: model.modelId.trim(),
            request: {
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: userPrompt }] }],
              generationConfig: {
                temperature: model.temperature,
                maxOutputTokens: model.maxTokens || 4096,
              },
            },
          }),
        });
        const json = (await res.json().catch(() => ({}))) as Record<string, any>;
        if (!res.ok) {
          lastErr = new Error(
            json?.error?.message || `Google 订阅接口返回错误（HTTP ${res.status}）`
          );
          if (res.status === 401 || res.status === 403) break;
          continue;
        }
        const payload = json.response ?? json;
        const parts = payload?.candidates?.[0]?.content?.parts ?? [];
        const text = parts.map((p: any) => String(p?.text ?? "")).join("").trim();
        if (text) return text;
      }
      throw lastErr ?? new Error("Google 订阅接口未返回有效文本内容。");
    }

    if (model.api === "openai-codex-responses") {
      const base = normalizeEndpoint(
        model.baseUrl,
        "https://chatgpt.com/backend-api"
      );
      const url = base.endsWith("/codex/responses")
        ? base
        : `${base}/codex/responses`;
      const res = await doFetch(url, {
        method: "POST",
        signal: scoped.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
          "OpenAI-Beta": "responses=experimental",
          originator: "codex_cli_rs",
          ...extraHeaders,
        },
        body: JSON.stringify({
          model: model.modelId.trim(),
          instructions: systemPrompt,
          input: [
            {
              role: "user",
              content: [{ type: "input_text", text: userPrompt }],
            },
          ],
          store: false,
          stream: true,
        }),
      });
      const rawText = await res.text();
      if (!res.ok) {
        let msg = `ChatGPT / Codex 订阅接口返回错误（HTTP ${res.status}）`;
        try {
          const j = JSON.parse(rawText);
          if (j?.error?.message) msg = j.error.message;
        } catch {
          // Keep HTTP message.
        }
        throw new Error(msg);
      }
      const deltas: string[] = [];
      for (const line of rawText.split(/\r?\n/)) {
        if (!line.startsWith("data:")) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === "[DONE]") continue;
        try {
          const evt = JSON.parse(dataStr) as Record<string, any>;
          if (
            evt.type === "response.output_text.delta" &&
            typeof evt.delta === "string"
          ) {
            deltas.push(evt.delta);
          } else if (typeof evt.output_text === "string" && deltas.length === 0) {
            deltas.push(evt.output_text);
          }
        } catch {
          // Skip non-JSON SSE lines.
        }
      }
      if (deltas.length > 0) return deltas.join("").trim();
      try {
        const j = JSON.parse(rawText) as Record<string, any>;
        if (typeof j.output_text === "string") return j.output_text.trim();
      } catch {
        // Ignore.
      }
      throw new Error("ChatGPT / Codex 订阅未返回有效文本内容。");
    }

    if (model.api === "github-copilot") {
      const base = normalizeEndpoint(
        model.baseUrl,
        "https://api.individual.githubcopilot.com"
      );
      const url = base.endsWith("/chat/completions")
        ? base
        : `${base}/chat/completions`;
      const res = await doFetch(url, {
        method: "POST",
        signal: scoped.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
          "User-Agent": "GitHubCopilotChat/0.35.0",
          "Editor-Version": "vscode/1.107.0",
          "Editor-Plugin-Version": "copilot-chat/0.35.0",
          "Copilot-Integration-Id": "vscode-chat",
          ...extraHeaders,
        },
        body: JSON.stringify({
          model: model.modelId.trim(),
          temperature: model.temperature,
          max_tokens: model.maxTokens || 4096,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok) {
        throw new Error(
          json?.error?.message || `GitHub Copilot 接口返回错误（HTTP ${res.status}）`
        );
      }
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content === "string") return content.trim();
      throw new Error("GitHub Copilot 未返回有效文本内容。");
    }

    if (model.api === "google-generative-ai") {
      const base = normalizeEndpoint(
        model.baseUrl,
        "https://generativelanguage.googleapis.com/v1beta"
      );
      const url = `${base}/models/${encodeURIComponent(model.modelId.trim())}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
      const res = await doFetch(url, {
        method: "POST",
        signal: scoped.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: model.temperature,
            maxOutputTokens: model.maxTokens || 4096,
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok) {
        throw new Error(
          json?.error?.message || `Gemini 接口返回错误（HTTP ${res.status}）`
        );
      }
      const parts = json?.candidates?.[0]?.content?.parts ?? [];
      return parts.map((p: any) => String(p.text ?? "")).join("").trim();
    }

    if (model.api === "openai-responses") {
      const base = normalizeEndpoint(model.baseUrl, "https://api.openai.com/v1");
      const url = base.endsWith("/responses") ? base : `${base}/responses`;
      const res = await doFetch(url, {
        method: "POST",
        signal: scoped.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: model.modelId.trim(),
          instructions: systemPrompt,
          input: userPrompt,
          temperature: model.temperature,
          max_output_tokens: model.maxTokens || 4096,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok) {
        throw new Error(
          json?.error?.message || `Responses 接口返回错误（HTTP ${res.status}）`
        );
      }
      if (typeof json.output_text === "string" && json.output_text.trim()) {
        return json.output_text.trim();
      }
      const outputs = Array.isArray(json.output) ? json.output : [];
      const collected: string[] = [];
      for (const item of outputs) {
        for (const c of item?.content ?? []) {
          if (typeof c?.text === "string") collected.push(c.text);
        }
      }
      return collected.join("").trim();
    }

    const base = normalizeEndpoint(model.baseUrl, "https://api.deepseek.com/v1");
    const url = base.endsWith("/chat/completions")
      ? base
      : `${base}/chat/completions`;
    const res = await doFetch(url, {
      method: "POST",
      signal: scoped.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: model.modelId.trim(),
        temperature: model.temperature,
        max_tokens: model.maxTokens || 4096,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok) {
      throw new Error(
        json?.error?.message || `模型接口请求失败（HTTP ${res.status}）`
      );
    }
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content === "string") return content.trim();
    if (Array.isArray(content)) {
      return content.map((c: any) => String(c?.text ?? "")).join("").trim();
    }
    throw new Error("模型未返回有效文本内容。");
  } catch (err) {
    if (scoped.didTimeout()) {
      throw new Error("模型响应超时，请检查网络连接或稍后重试。");
    }
    if (params.signal?.aborted) {
      throw new Error("已停止生成");
    }
    throw err;
  } finally {
    scoped.cleanup();
  }
}

export async function testCustomModelConnection(
  model: CustomModelConfig,
  apiKey: string,
  fetcher?: typeof fetch,
  extraHeaders?: Record<string, string>
): Promise<string> {
  const reply = await callCustomModelText({
    model: { ...model, maxTokens: 64 },
    apiKey,
    ...(extraHeaders ? { extraHeaders } : {}),
    systemPrompt: "You are a connectivity check endpoint.",
    userPrompt: "请仅回复“连接正常”四个字。",
    fetcher,
    timeoutMs: 25_000,
  });
  return reply.slice(0, 80) || "连接响应成功";
}

export function parseStructuredProposalOutput(rawOutput: string): {
  summary: string;
  proposedSegment: string | null;
  displayReply: string;
} {
  const summaryMatch = rawOutput.match(
    /<proposal_summary>([\s\S]*?)<\/proposal_summary>/i
  );
  const contentMatch = rawOutput.match(
    /<proposal_content>([\s\S]*?)<\/proposal_content>/i
  );

  if (contentMatch) {
    const summary = summaryMatch?.[1]?.trim() || "智能体已生成可审阅文稿提案";
    const proposedSegment = contentMatch[1]
      .replace(/^```(?:markdown|md|text)?\s*\n?/i, "")
      .replace(/\n?```\s*$/i, "")
      .trim();
    return {
      summary,
      proposedSegment,
      displayReply: `已为您生成改稿提案：**${summary}**\n\n请在下方红绿差异审阅卡中核对增删明细与数字守恒状态，点击「接受并落盘」才会写入当前文稿。`,
    };
  }

  return {
    summary: "",
    proposedSegment: null,
    displayReply: rawOutput.trim(),
  };
}

export async function executeCoWriteTurn(params: {
  mode: CoWriteMode;
  agentRole?: WritersRoomRoleId;
  userInstruction: string;
  book: MobileBookProject;
  targetPath: string;
  targetTitle: string;
  mountedSkills: SkillItem[];
  mountedMaterials: MaterialItem[];
  webSearchContext?: string;
  model: CustomModelConfig;
  apiKey: string;
  extraHeaders?: Record<string, string>;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<{
  replyText: string;
  proposal?: DiffProposal;
}> {
  const agentRole = params.agentRole ?? "coordinator";
  const roleMeta = WRITERS_ROOM_ROLES.find((r) => r.id === agentRole);
  const isReadOnly =
    params.mode === "brainstorm" ||
    params.mode === "audit" ||
    Boolean(roleMeta?.readOnly);

  const currentContent = params.book.files[params.targetPath] ?? "";
  const contextPack = assembleCoWriteContext({
    book: params.book,
    targetPath: params.targetPath,
    mountedSkills: params.mountedSkills,
    mountedMaterials: params.mountedMaterials,
    agentRole,
  });

  const userPrompt = [
    contextPack,
    ...(params.webSearchContext?.trim() ? [params.webSearchContext.trim()] : []),
    `【当前打开文稿：${params.targetTitle} (${params.targetPath})】`,
    currentContent.trim() ? currentContent : "（当前文稿为空白待写状态）",
    `【作者本轮指令】\n${params.userInstruction.trim()}`,
  ].join("\n\n");

  const rawOutput = await callCustomModelText({
    model: params.model,
    apiKey: params.apiKey,
    ...(params.extraHeaders ? { extraHeaders: params.extraHeaders } : {}),
    systemPrompt: buildSystemPrompt(params.mode, agentRole),
    userPrompt,
    fetcher: params.fetcher,
    signal: params.signal,
    timeoutMs: params.timeoutMs,
  });

  if (isReadOnly) {
    return { replyText: rawOutput };
  }

  const parsed = parseStructuredProposalOutput(rawOutput);
  const nextSegment = parsed.proposedSegment ?? rawOutput.trim();
  const nextFullText =
    params.mode === "continue" && currentContent.trim().length > 0
      ? `${currentContent.replace(/\s+$/, "")}\n\n${nextSegment}`
      : nextSegment;

  const proposal = createDiffProposal({
    bookId: params.book.id,
    targetPath: params.targetPath,
    targetTitle: params.targetTitle,
    summary:
      parsed.summary ||
      (params.mode === "continue" ? "续写当前文稿段落" : "精修当前文稿内容"),
    originalText: currentContent,
    proposedText: nextFullText,
    isRewrite: params.mode === "rewrite",
  });

  return {
    replyText: parsed.displayReply,
    proposal,
  };
}

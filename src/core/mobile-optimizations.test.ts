import { describe, expect, it } from "vitest";
import { callCustomModelText, executeCoWriteTurn } from "./ai-client";
import {
  appendBookUnit,
  buildBookTreeNodes,
  countBookTotalWords,
  createMobileBook,
  resolveAdjacentTreeNode,
  updateBookFileAtomic,
} from "./book-factory";
import { applyQuickPunctuation } from "./manuscript-input";
import type { CustomModelConfig } from "./types";

const TEST_MODEL: CustomModelConfig = {
  id: "mdl_test",
  label: "测试模型",
  provider: "DeepSeek",
  modelId: "deepseek-chat",
  api: "openai-completions",
  baseUrl: "https://example.test/v1",
  temperature: 0.7,
  maxTokens: 1024,
  hasApiKey: true,
  status: "active",
  updatedAt: "2026-12-17T00:00:00.000Z",
};

describe("mobile writing ergonomics & performance optimizations", () => {
  it("indents current paragraph or starts a new indented paragraph smartly", () => {
    const first = applyQuickPunctuation(
      "夜雨落在船板上。",
      { start: 2, end: 2 },
      "indent"
    );
    expect(first.text).toBe("　　夜雨落在船板上。");
    expect(first.selection).toEqual({ start: 4, end: 4 });

    const second = applyQuickPunctuation(
      first.text,
      { start: first.text.length, end: first.text.length },
      "indent"
    );
    expect(second.text).toBe("　　夜雨落在船板上。\n　　");
    expect(second.selection).toEqual({
      start: second.text.length,
      end: second.text.length,
    });
  });

  it("places cursor inside paired Chinese quotes/guillemets or wraps selected text", () => {
    const emptyQuote = applyQuickPunctuation(
      "陆沉沉声道：",
      { start: 6, end: 6 },
      "quote"
    );
    expect(emptyQuote.text).toBe("陆沉沉声道：“”");
    expect(emptyQuote.selection).toEqual({ start: 7, end: 7 });

    const wrappedBook = applyQuickPunctuation(
      "他翻开归墟残账第一页",
      { start: 3, end: 7 },
      "book"
    );
    expect(wrappedBook.text).toBe("他翻开《归墟残账》第一页");
    expect(wrappedBook.selection).toEqual({ start: 9, end: 9 });

    const dash = applyQuickPunctuation(
      "风停了",
      { start: 3, end: 3 },
      "dash"
    );
    expect(dash.text).toBe("风停了——");
    expect(dash.selection).toEqual({ start: 5, end: 5 });
  });

  it("memoizes total word count across unchanged book snapshots and navigates adjacent chapters within stage", () => {
    let book = createMobileBook({
      spaceType: "long",
      title: "百章压测录",
      genre: "仙侠",
    });
    for (let i = 2; i <= 40; i += 1) {
      book = appendBookUnit(book, `第${i}章`).nextBook;
    }

    const nodes = buildBookTreeNodes(book);
    const manuscriptNodes = nodes.filter((n) => n.stage === "manuscript");
    expect(manuscriptNodes.length).toBe(40);

    const bodyPath = manuscriptNodes[0]!.primaryPath;
    const updated = updateBookFileAtomic(book, bodyPath, "黑潮暴涨三尺，夜雨如刀。");
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    book = updated.nextBook;

    const firstCount = countBookTotalWords(book);
    expect(firstCount).toBe(10);

    const t0 = performance.now();
    for (let i = 0; i < 500; i += 1) {
      expect(countBookTotalWords(book)).toBe(10);
    }
    expect(performance.now() - t0).toBeLessThan(25);

    const mutated = updateBookFileAtomic(
      book,
      manuscriptNodes[1]!.primaryPath,
      "第二章新增五个字"
    );
    expect(mutated.ok).toBe(true);
    if (mutated.ok) {
      expect(countBookTotalWords(mutated.nextBook)).toBe(18);
    }

    expect(
      resolveAdjacentTreeNode(nodes, manuscriptNodes[0]!.id, "long", -1)
    ).toBeNull();
    expect(
      resolveAdjacentTreeNode(nodes, manuscriptNodes[0]!.id, "long", 1)?.id
    ).toBe(manuscriptNodes[1]!.id);
    expect(
      resolveAdjacentTreeNode(nodes, manuscriptNodes[39]!.id, "long", 1)
    ).toBeNull();
    expect(
      resolveAdjacentTreeNode(nodes, manuscriptNodes[39]!.id, "long", -1)?.id
    ).toBe(manuscriptNodes[38]!.id);
  });

  it("aborts in-flight model generation cleanly on user stop or request timeout", async () => {
    const hungFetcher: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          },
          { once: true }
        );
      });

    const controller = new AbortController();
    const stopPromise = callCustomModelText({
      model: TEST_MODEL,
      apiKey: "sk-placeholder-invalid",
      systemPrompt: "sys",
      userPrompt: "hello",
      fetcher: hungFetcher,
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 15);
    await expect(stopPromise).rejects.toThrow("已停止生成");

    const book = createMobileBook({
      spaceType: "short",
      title: "超时测试",
      genre: "悬疑脑洞",
    });
    await expect(
      executeCoWriteTurn({
        mode: "brainstorm",
        userInstruction: "推演三套反转",
        book,
        targetPath: "stages/draft/section-1.body.md",
        targetTitle: "第一节",
        mountedSkills: [],
        mountedMaterials: [],
        model: TEST_MODEL,
        apiKey: "sk-placeholder-invalid",
        fetcher: hungFetcher,
        timeoutMs: 25,
      })
    ).rejects.toThrow("模型响应超时");
  });
});

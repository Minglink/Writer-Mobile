import { describe, expect, it } from "vitest";
import { createMobileBook, updateBookFileAtomic } from "./book-factory";
import {
  BUILTIN_MOBILE_PUBLISH_PLATFORMS,
  DEFAULT_MOBILE_CLEAN_OPTIONS,
  buildBatchPublishExportText,
  buildMobilePreflightPlan,
  buildMobileScheduleTimestamps,
  cleanMobileChapterMarkdown,
  computePublishFingerprint,
  extractPublishableChapters,
  hasMobileUnclosedQuotes,
  mergeMobilePublishPlatforms,
  validateMobilePortalUrl,
} from "./publish-assistant";

describe("mobile publish-assistant core", () => {
  it("cleans Markdown, indents paragraphs, and detects unclosed quotes", () => {
    const cleaned = cleanMobileChapterMarkdown(
      "## 第一章\r\n\r\n> **加粗**测试与[链接](https://example.test)\r\n\r\n\r\n他说：“忘记关引号了。",
      DEFAULT_MOBILE_CLEAN_OPTIONS
    );
    expect(cleaned).toBe(
      "\u3000\u3000第一章\n\n\u3000\u3000加粗测试与链接\n\n\u3000\u3000他说：“忘记关引号了。"
    );
    expect(hasMobileUnclosedQuotes(cleaned)).toBe(true);
    expect(hasMobileUnclosedQuotes("他说：“正常闭合。”")).toBe(false);
  });

  it("plans multi-slot daily schedules across date boundaries", () => {
    const plan = buildMobileScheduleTimestamps(4, {
      mode: "scheduled",
      startDate: "2026-12-31",
      dailySlots: ["20:00", "08:00"],
    });
    expect(plan).toEqual([
      "2026-12-31 08:00",
      "2026-12-31 20:00",
      "2027-01-01 08:00",
      "2027-01-01 20:00",
    ]);
  });

  it("extracts chapters from MobileBookProject and tracks ledger modifications", () => {
    let book = createMobileBook({
      spaceType: "long",
      title: "归墟测试书",
      genre: "仙侠",
      channel: "male",
      pacingMode: "fanqie",
      tropes: ["凡人流"],
    });
    const bodyPath = Object.keys(book.files).find((p) => p.endsWith("/body.md"))!;
    const updated = updateBookFileAtomic(book, bodyPath, "测试正文内容第一版。");
    if (updated.ok) book = updated.nextBook;

    const firstExtract = extractPublishableChapters(book, "fanqie", []);
    expect(firstExtract.length).toBeGreaterThan(0);
    const ch = firstExtract[0]!;
    expect(ch.ledgerStatus).toBe("unpublished");

    const ledger = [
      {
        id: "l-1",
        platformId: "fanqie",
        bookId: book.id,
        bookTitle: book.title,
        chapterId: ch.chapterId,
        chapterTitle: ch.title,
        contentHash: computePublishFingerprint(ch.rawContent),
        wordCount: ch.wordCount,
        mode: "draft" as const,
        publishedAt: "2026-12-18T00:00:00.000Z",
      },
    ];
    const publishedExtract = extractPublishableChapters(book, "fanqie", ledger);
    expect(publishedExtract[0]!.ledgerStatus).toBe("published");

    const edited = updateBookFileAtomic(book, bodyPath, "测试正文内容第二版，已改动。");
    if (edited.ok) book = edited.nextBook;
    const modifiedExtract = extractPublishableChapters(book, "fanqie", ledger);
    expect(modifiedExtract[0]!.ledgerStatus).toBe("modified");

    const preflight = buildMobilePreflightPlan({
      chapters: modifiedExtract,
      selectedIds: [ch.chapterId],
      platform: BUILTIN_MOBILE_PUBLISH_PLATFORMS[0]!,
      cleanOptions: DEFAULT_MOBILE_CLEAN_OPTIONS,
      schedule: { mode: "scheduled", startDate: "2026-12-19", dailySlots: ["08:00"] },
    });
    expect(preflight[0]!.warnings).toContain("below_min_words");
    expect(preflight[0]!.scheduledAt).toBe("2026-12-19 08:00");
    expect(
      buildBatchPublishExportText(book.title, "番茄小说", preflight)
    ).toContain("定时：2026-12-19 08:00");
  });

  it("validates custom platform URLs and merges with builtins", () => {
    expect(() => validateMobilePortalUrl("javascript:alert(1)")).toThrow();
    expect(() => validateMobilePortalUrl("http://example.test")).toThrow();
    expect(() => validateMobilePortalUrl("https://author.example.test")).not.toThrow();

    const merged = mergeMobilePublishPlatforms([
      {
        id: "custom-site",
        name: "自定义站",
        builtin: false,
        portalUrl: "https://author.example.test",
        minWordCount: 800,
        maxWordCount: 12000,
        notes: "",
      },
    ]);
    expect(merged.length).toBe(BUILTIN_MOBILE_PUBLISH_PLATFORMS.length + 1);
  });
});

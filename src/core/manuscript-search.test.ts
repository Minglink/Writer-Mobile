import { describe, expect, it } from "vitest";
import {
  findManuscriptMatches,
  manuscriptExcerpt,
  replaceManuscriptMatches,
} from "./manuscript-search";
import {
  createMobileBook,
  buildBookTreeNodes,
  resolveEditorPosition,
  searchAcrossBook,
} from "./book-factory";

describe("文稿查找和替换", () => {
  it("预览片段两端都不截断表情或扩展汉字", () => {
    expect(manuscriptExcerpt("🌙夜\n𠮷日", 1, 5)).toBe("🌙夜 𠮷");
  });
  it("按原文位置选中表情和扩展汉字后的匹配，忽略大小写不改变下标", () => {
    const text = "İ🌙初雪，𠮷日初雪";
    const hits = findManuscriptMatches(text, "初雪", false);
    expect(hits).toEqual([
      { start: 3, end: 5 },
      { start: 9, end: 11 },
    ]);
    expect(hits.map(({ start, end }) => text.slice(start, end))).toEqual([
      "初雪",
      "初雪",
    ]);
  });
  it("按字面量匹配和替换，保留空格和美元符号", () => {
    const source = "山.*山.*山";
    const hits = findManuscriptMatches(source, ".*", true);
    expect(replaceManuscriptMatches(source, hits, "$& ")).toBe("山$& 山$& 山");
    expect(findManuscriptMatches("a A a", "a", true)).toHaveLength(2);
    expect(findManuscriptMatches("a A a", "a", false)).toHaveLength(3);
    expect(findManuscriptMatches("    ", " ", true)).toHaveLength(4);
    expect(findManuscriptMatches("🌙", "", true)).toEqual([]);
  });
  it("单处替换跳过刚插入的同名词，允许删除，末尾停止", () => {
    const source = "李白去找李白";
    const hits = findManuscriptMatches(source, "李白", true);
    expect(replaceManuscriptMatches(source, [hits[0]], "李白先生")).toBe(
      "李白先生去找李白"
    );
    expect(replaceManuscriptMatches(source, hits, "")).toBe("去找");
    expect(
      replaceManuscriptMatches(
        "aa",
        findManuscriptMatches("aa", "a", true),
        "aa"
      )
    ).toBe("aaaa");
  });
  it("全书检索与逐处查找使用同一匹配规则并保持片段原文", () => {
    const book = createMobileBook({
      spaceType: "long",
      title: "驿站",
      genre: "仙侠",
    });
    const path = resolveEditorPosition(buildBookTreeNodes(book)).tab!.path;
    book.files[path] = "İ".repeat(90) + "🌙Sky.*漫天。SKY.*";
    const hit = searchAcrossBook(book, "sky.*").find(
      (item) => item.path === path
    );
    expect(hit?.matchCount).toBe(2);
    expect(hit?.snippet).toContain("🌙Sky.*漫天。SKY.*");
    expect(searchAcrossBook(book, " ")).toEqual([]);
  });
});

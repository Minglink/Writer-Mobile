import { describe, expect, it } from "vitest";
import {
  buildBookTreeNodes,
  createMobileBook,
  resolveEditorPosition,
} from "../core/book-factory";
import type { DocumentVersionSnapshot } from "../core/types";
import { historyAfterSync, restoreDocumentSnapshot } from "./document-history";

function fixture() {
  const book = createMobileBook({
    spaceType: "long",
    title: "渡口",
    genre: "仙侠",
  });
  const { node, tab } = resolveEditorPosition(buildBookTreeNodes(book));
  const path = tab!.path;
  const content = "渡口又落了一场雨。";
  book.files[path] = content;
  const snapshot: DocumentVersionSnapshot = {
    id: "original",
    bookId: book.id,
    path,
    content: "天晴了。",
    label: "初稿",
    createdAt: book.createdAt,
    wordCount: 4,
  };
  const state = {
    books: [book],
    activeBookId: book.id,
    versionsByBookId: { [book.id]: [snapshot] },
    editorByBookId: { [book.id]: { nodeId: node!.id, tabKey: tab!.key } },
  };
  const target = { bookId: book.id, path, content, snapshotId: snapshot.id };
  return { state, target, book, snapshot, node: node! };
}

describe("恢复历史快照", () => {
  it("将恢复前的现稿和恢复结果一起保存，重开后可取回现稿", () => {
    const { state, target, book, snapshot } = fixture();
    const result = restoreDocumentSnapshot(state, target);
    expect(result.status).toBe("restored");
    if (result.status !== "restored") throw new Error("未恢复");
    expect(result.book.files[target.path]).toBe(snapshot.content);
    expect(result.book.revision).toBe(book.revision + 1);
    expect(book.files[target.path]).toBe(target.content);
    const [backup, original] = result.versions;
    expect(original).toEqual(snapshot);
    expect(backup).toMatchObject({
      bookId: book.id,
      path: target.path,
      content: target.content,
      label: "恢复前自动备份",
    });
    const reopened = JSON.parse(
      JSON.stringify({
        ...state,
        books: [result.book],
        versionsByBookId: { [book.id]: result.versions },
      })
    );
    const reverted = restoreDocumentSnapshot(reopened, {
      ...target,
      content: snapshot.content,
      snapshotId: backup.id,
    });
    expect(
      reverted.status === "restored" && reverted.book.files[target.path]
    ).toBe(target.content);
  });

  it("在 50 条上限也保留所选的最早版本，重复恢复不再生成备份", () => {
    const { state, target, book, snapshot } = fixture();
    const recent = Array.from({ length: 49 }, (_, i) => ({
      ...snapshot,
      id: String(i),
    }));
    state.versionsByBookId[book.id] = [...recent, snapshot];
    const result = restoreDocumentSnapshot(state, target);
    if (result.status !== "restored") throw new Error("未恢复");
    expect(result.versions).toHaveLength(50);
    expect(result.versions[0].content).toBe(target.content);
    expect(result.versions[49]).toBe(snapshot);
    expect(
      restoreDocumentSnapshot(
        { ...state, books: [result.book] },
        { ...target, content: snapshot.content }
      ).status
    ).toBe("unchanged");
  });

  it("切书、切页签、新编辑、文件缺失或快照不属于当前文稿时拒绝恢复", () => {
    const { state, target, snapshot, book, node } = fixture();
    expect(
      restoreDocumentSnapshot({ ...state, activeBookId: "other" }, target)
        .status
    ).toBe("conflict");
    expect(
      restoreDocumentSnapshot(
        {
          ...state,
          editorByBookId: { [book.id]: { nodeId: node.id, tabKey: "card" } },
        },
        target
      ).status
    ).toBe("conflict");
    expect(
      restoreDocumentSnapshot(state, { ...target, content: "刚才的旧内容" })
        .status
    ).toBe("conflict");
    for (const patch of [
      { bookId: "other" },
      { path: "other.md" },
      { id: "gone" },
    ]) {
      state.versionsByBookId[book.id] = [{ ...snapshot, ...patch }];
      expect(restoreDocumentSnapshot(state, target).status).toBe("conflict");
    }
    state.versionsByBookId[book.id] = [snapshot];
    delete book.files[target.path];
    expect(
      restoreDocumentSnapshot(state, { ...target, content: "" }).status
    ).toBe("conflict");
  });
});

it("同步换稿后移除变更、删除文件的旧撤销重做，保留其余文稿及其他书", () => {
  const { book, target, node } = fixture();
  const other = { ...book, id: "another-book", files: { ...book.files } };
  const card = node.tabs.find((tab) => tab.key === "card")!.path;
  const removed = "removed.md";
  book.files[removed] = "原稿";
  const changed = {
    ...book,
    files: { ...book.files, [target.path]: "同步后的正文" },
  };
  delete changed.files[removed];
  const stack = { past: ["原稿"], future: ["手动输入"] };
  const history = new Map([
    [`${book.id}:${target.path}`, stack],
    [`${book.id}:${card}`, stack],
    [`${book.id}:${removed}`, stack],
    [`${other.id}:${target.path}`, stack],
  ]);
  const next = historyAfterSync(history, [book, other], [other, changed]);
  expect([...next.keys()].sort()).toEqual(
    [`${book.id}:${card}`, `${other.id}:${target.path}`].sort()
  );
  expect(history.size).toBe(4);
});

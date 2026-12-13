import {
  buildBookTreeNodes,
  countManuscriptWords,
  resolveEditorPosition,
  updateBookFileAtomic,
} from "../core/book-factory";
import { createStableId } from "../core/crypto";
import type {
  DocumentVersionSnapshot,
  MobileBookProject,
  PersistedAppState,
} from "../core/types";

type VersionState = Pick<
  PersistedAppState,
  "books" | "activeBookId" | "editorByBookId" | "versionsByBookId"
>;
type History = Map<string, { past: string[]; future: string[] }>;

export function restoreDocumentSnapshot(
  state: VersionState,
  target: { bookId: string; path: string; content: string; snapshotId: string }
) {
  const { bookId, path, content } = target;
  const book = state.books.find((item) => item.id === bookId);
  const versions = state.versionsByBookId[bookId] ?? [];
  const snapshot = versions.find((item) => item.id === target.snapshotId);
  if (
    !book ||
    state.activeBookId !== bookId ||
    book.files[path] !== content ||
    !snapshot ||
    snapshot.bookId !== bookId ||
    snapshot.path !== path ||
    typeof snapshot.content !== "string"
  )
    return { status: "conflict" } as const;
  const { tab } = resolveEditorPosition(
    buildBookTreeNodes(book),
    state.editorByBookId?.[bookId]
  );
  if (tab?.path !== path || tab.readonly)
    return { status: "conflict" } as const;
  if (snapshot.content === content) return { status: "unchanged" } as const;

  const result = updateBookFileAtomic(book, path, snapshot.content);
  if (!result.ok) return { status: "conflict" } as const;
  const backup: DocumentVersionSnapshot = {
    id: createStableId("ver"),
    bookId,
    path,
    content,
    label: "恢复前自动备份",
    wordCount: countManuscriptWords(content),
    createdAt: result.nextBook.updatedAt,
  };
  const retained = versions.slice(0, 49);
  if (!retained.includes(snapshot)) retained[48] = snapshot;
  return {
    status: "restored" as const,
    book: result.nextBook,
    versions: [backup, ...retained],
  };
}

export function historyAfterSync(
  history: History,
  previousBooks: MobileBookProject[],
  nextBooks: MobileBookProject[]
) {
  if (!history.size) return history;
  const previous = new Map(previousBooks.map((book) => [book.id, book.files]));
  const retained: History = new Map();
  for (const book of nextBooks) {
    const files = previous.get(book.id);
    if (!files) continue;
    for (const path of Object.keys(book.files)) {
      const key = `${book.id}:${path}`;
      const stack = history.get(key);
      if (stack && files[path] === book.files[path]) retained.set(key, stack);
    }
  }
  return retained;
}

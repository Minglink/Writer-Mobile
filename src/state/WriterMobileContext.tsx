import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useColorScheme } from "react-native";
import {
  callCustomModelText,
  executeCoWriteTurn,
  testCustomModelConnection,
} from "../core/ai-client";
import {
  appendAcademicReferenceCard,
  appendBookUnit,
  appendLongCharacterCard,
  appendLongStoryPlot,
  appendLongWorldbuildingItem,
  buildBookTreeNodes,
  countManuscriptWords,
  createMobileBook,
  type CreateMobileBookInput,
  type DesktopCharacterGroupId,
  searchAcrossBook,
  updateBookFileAtomic,
} from "../core/book-factory";
import { createStableId, sha256Hex } from "../core/crypto";
import { createDiffProposal } from "../core/diff-guard";
import { buildBookAgentsMarkdown, WRITERS_ROOM_ROLES } from "../core/genres";
import {
  deleteSecretSecurely,
  exportBookMarkdownAndShare,
  loadPersistedState,
  readSecretSecurely,
  savePersistedStateAtomic,
  saveSecretSecurely,
} from "../core/storage";
import {
  type AppearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
  resolveThemeTokens,
  type WriterThemeTokens,
} from "../core/theme";
import type {
  BookGenreChannel,
  BookSearchHit,
  BookTreeNode,
  CoWriteMode,
  ConversationMessage,
  CustomModelConfig,
  DocumentVersionSnapshot,
  LongPacingMode,
  LongStageId,
  MaterialCategory,
  MaterialItem,
  MobileBookProject,
  PersistedAppState,
  ShortPacingMode,
  SkillCategory,
  SkillItem,
  WebDavSyncConfig,
  WritersRoomRoleId,
} from "../core/types";
import {
  createRemoteSyncSpace,
  listRemoteSyncSpaces,
  MobileWebDavClient,
  runBidirectionalWebDavSync,
  type SyncSpaceWire,
} from "../core/webdav-sync";

export type ActiveTabId =
  | "bookshelf"
  | "editor"
  | "studios"
  | "library"
  | "sync"
  | "settings";

export interface ToastMessage {
  id: string;
  text: string;
  tone: "info" | "success" | "warning" | "danger";
}

interface WriterMobileContextValue {
  ready: boolean;
  state: PersistedAppState;
  tokens: WriterThemeTokens;
  activeTab: ActiveTabId;
  setActiveTab: (tab: ActiveTabId) => void;
  activeBook: MobileBookProject | null;
  treeNodes: BookTreeNode[];
  selectedStage: LongStageId;
  setSelectedStage: (stage: LongStageId) => void;
  selectedNode: BookTreeNode | null;
  selectNode: (nodeId: string) => void;
  selectedTabKey: string;
  setSelectedTabKey: (tabKey: string) => void;
  jumpToFile: (nodeId: string, tabKey: string) => void;
  activeFilePath: string;
  activeFileTitle: string;
  activeFileContent: string;
  saveStatus: "saved" | "saving";
  canUndo: boolean;
  canRedo: boolean;
  undoEdit: () => void;
  redoEdit: () => void;
  editActiveFile: (nextContent: string) => void;
  editBookFileByPath: (path: string, nextContent: string) => void;
  createBook: (input: CreateMobileBookInput) => MobileBookProject;
  openBook: (bookId: string) => void;
  deleteBook: (bookId: string) => void;
  renameActiveBook: (newTitle: string) => void;
  updateBookPositioning: (params: {
    bookId: string;
    genre: string;
    channel?: BookGenreChannel;
    pacingMode?: LongPacingMode | ShortPacingMode;
    tropes: string[];
    smoothTransitionNote?: string;
  }) => void;
  addChapterOrUnit: (customTitle?: string) => void;
  addCharacterCard: (name: string, group?: DesktopCharacterGroupId) => void;
  addWorldbuildingItem: (categoryId: string, title: string) => void;
  addStoryPlot: (title: string) => void;
  addAcademicRefCard: (params: {
    citeKey: string;
    title: string;
    cardType?: "literature" | "evidence";
  }) => void;
  searchCurrentBook: (query: string) => BookSearchHit[];
  activeFileVersions: DocumentVersionSnapshot[];
  saveVersionSnapshot: (label?: string) => void;
  restoreVersionSnapshot: (snapshotId: string) => void;
  exportActiveBook: () => Promise<void>;
  updateAppearance: (patch: Partial<AppearanceSettings>) => void;
  addMaterial: (item: {
    title: string;
    category: MaterialCategory;
    content: string;
    tags: string[];
  }) => void;
  deleteMaterial: (id: string) => void;
  addSkill: (item: {
    title: string;
    category: SkillCategory;
    summary: string;
    prompt: string;
  }) => void;
  deleteSkill: (id: string) => void;
  saveCustomModel: (
    config: Omit<CustomModelConfig, "id" | "hasApiKey" | "updatedAt"> & {
      id?: string;
      apiKey?: string;
    }
  ) => Promise<void>;
  removeCustomModel: (id: string) => Promise<void>;
  setDefaultModel: (id: string) => void;
  testModel: (id: string) => Promise<void>;
  askActiveModelRaw: (
    systemPrompt: string,
    userPrompt: string
  ) => Promise<string | null>;
  sendCoWritePrompt: (params: {
    mode: CoWriteMode;
    agentRole?: WritersRoomRoleId;
    instruction: string;
    mountedSkillIds: string[];
    mountedMaterialIds: string[];
    modelId?: string;
  }) => Promise<void>;
  generateOfflineDemoProposal: (
    mode: CoWriteMode,
    agentRole?: WritersRoomRoleId
  ) => void;
  acceptProposal: (messageId: string) => void;
  rejectProposal: (messageId: string) => void;
  clearBookConversation: (bookId: string) => void;
  saveSyncConfig: (
    config: WebDavSyncConfig,
    password?: string
  ) => Promise<void>;
  testWebDav: () => Promise<SyncSpaceWire[]>;
  createWebDavSpace: (name: string) => Promise<SyncSpaceWire>;
  syncNow: () => Promise<void>;
  toast: ToastMessage | null;
  notify: (
    text: string,
    tone?: "info" | "success" | "warning" | "danger"
  ) => void;
}

const WriterMobileContext = createContext<WriterMobileContextValue | null>(null);

const WEBDAV_PASSWORD_SECRET_KEY = "webdav_sync_password";
const modelSecretKey = (modelId: string) => `model_apikey_${modelId}`;

export const WriterMobileProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const systemColorScheme = useColorScheme();
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTabId>("bookshelf");
  const [selectedStage, setSelectedStage] = useState<LongStageId>("manuscript");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedTabKey, setSelectedTabKey] = useState<string>("body");
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving">("saved");
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [state, setState] = useState<PersistedAppState>({
    schemaVersion: 1,
    appearance: DEFAULT_APPEARANCE_SETTINGS,
    books: [],
    activeBookId: null,
    materials: [],
    skills: [],
    models: [],
    defaultModelId: null,
    conversationsByBookId: {},
    versionsByBookId: {},
    sync: {
      deviceId: "android_init",
      config: null,
      hasPassword: false,
      sequence: 0,
      lastSyncedAt: null,
      baselines: {},
      logs: [],
    },
  });

  const historyRef = useRef<
    Map<string, { past: string[]; future: string[] }>
  >(new Map());
  const [, bumpHistoryTick] = useState(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback(
    (
      text: string,
      tone: "info" | "success" | "warning" | "danger" = "info"
    ) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ id: createStableId("toast"), text, tone });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    void loadPersistedState().then(async (loaded) => {
      const pw = await readSecretSecurely(WEBDAV_PASSWORD_SECRET_KEY);
      if (!mounted) return;
      setState({
        ...loaded,
        sync: {
          ...loaded.sync,
          hasPassword: Boolean(pw),
        },
      });
      setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const schedulePersist = useCallback((nextState: PersistedAppState) => {
    setSaveStatus("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void savePersistedStateAtomic(nextState).finally(() => {
        setSaveStatus("saved");
      });
    }, 220);
  }, []);

  const mutateState = useCallback(
    (updater: (prev: PersistedAppState) => PersistedAppState) => {
      setState((prev) => {
        const next = updater(prev);
        schedulePersist(next);
        return next;
      });
    },
    [schedulePersist]
  );

  const tokens = useMemo(
    () =>
      resolveThemeTokens(
        state.appearance,
        systemColorScheme === "dark" ? "dark" : "light"
      ),
    [state.appearance, systemColorScheme]
  );

  const activeBook = useMemo(
    () =>
      state.books.find((b) => b.id === state.activeBookId) ??
      state.books[0] ??
      null,
    [state.books, state.activeBookId]
  );

  const treeNodes = useMemo(
    () => (activeBook ? buildBookTreeNodes(activeBook) : []),
    [activeBook]
  );

  const selectedNode = useMemo(() => {
    if (treeNodes.length === 0) return null;
    if (selectedNodeId) {
      const exact = treeNodes.find((n) => n.id === selectedNodeId);
      if (exact) return exact;
    }
    if (activeBook?.spaceType === "long") {
      const inStage = treeNodes.find((n) => n.stage === selectedStage);
      if (inStage) return inStage;
    }
    return (
      treeNodes.find(
        (n) =>
          n.primaryPath.endsWith("/body.md") ||
          n.primaryPath.endsWith(".body.md")
      ) ?? treeNodes[0]
    );
  }, [treeNodes, selectedNodeId, activeBook?.spaceType, selectedStage]);

  const activeTabObj = useMemo(() => {
    if (!selectedNode) return null;
    return (
      selectedNode.tabs.find((t) => t.key === selectedTabKey) ??
      selectedNode.tabs[0] ??
      null
    );
  }, [selectedNode, selectedTabKey]);

  const activeFilePath = activeTabObj?.path ?? "";
  const activeFileTitle = selectedNode
    ? selectedNode.tabs.length > 1 && activeTabObj
      ? `${selectedNode.title} · ${activeTabObj.label}`
      : selectedNode.title
    : "";
  const activeFileContent =
    activeBook && activeFilePath
      ? (activeBook.files[activeFilePath] ?? "")
      : "";

  const activeFileVersions = useMemo(() => {
    if (!activeBook || !activeFilePath) return [];
    return (state.versionsByBookId[activeBook.id] ?? []).filter(
      (v) => v.path === activeFilePath
    );
  }, [activeBook, activeFilePath, state.versionsByBookId]);

  const historyKey =
    activeBook && activeFilePath ? `${activeBook.id}:${activeFilePath}` : "";
  const fileHistory = historyKey
    ? historyRef.current.get(historyKey)
    : undefined;
  const canUndo = Boolean(fileHistory && fileHistory.past.length > 0);
  const canRedo = Boolean(fileHistory && fileHistory.future.length > 0);

  const selectNode = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(nodeId);
      const target = treeNodes.find((n) => n.id === nodeId);
      if (target) {
        if (target.stage) setSelectedStage(target.stage);
        setSelectedTabKey(target.tabs[0]?.key ?? "body");
      }
    },
    [treeNodes]
  );

  const jumpToFile = useCallback(
    (nodeId: string, tabKey: string) => {
      const target = treeNodes.find((n) => n.id === nodeId);
      if (target?.stage) setSelectedStage(target.stage);
      setSelectedNodeId(nodeId);
      setSelectedTabKey(tabKey);
      setActiveTab("editor");
    },
    [treeNodes]
  );

  const editBookFileByPath = useCallback(
    (path: string, nextContent: string) => {
      if (!activeBook || !path) return;
      const current = activeBook.files[path] ?? "";
      if (current === nextContent) return;

      const key = `${activeBook.id}:${path}`;
      const stack = historyRef.current.get(key) ?? { past: [], future: [] };
      if (stack.past[stack.past.length - 1] !== current) {
        stack.past = [...stack.past.slice(-39), current];
      }
      stack.future = [];
      historyRef.current.set(key, stack);
      bumpHistoryTick((v) => v + 1);

      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((b) => {
          if (b.id !== activeBook.id) return b;
          const res = updateBookFileAtomic(b, path, nextContent);
          return res.ok ? res.nextBook : b;
        }),
      }));
    },
    [activeBook, mutateState]
  );

  const editActiveFile = useCallback(
    (nextContent: string) => {
      if (!activeFilePath) return;
      editBookFileByPath(activeFilePath, nextContent);
    },
    [activeFilePath, editBookFileByPath]
  );

  const undoEdit = useCallback(() => {
    if (!activeBook || !activeFilePath) return;
    const key = `${activeBook.id}:${activeFilePath}`;
    const stack = historyRef.current.get(key);
    if (!stack || stack.past.length === 0) return;
    const previous = stack.past[stack.past.length - 1];
    const current = activeBook.files[activeFilePath] ?? "";
    stack.past = stack.past.slice(0, -1);
    stack.future = [current, ...stack.future.slice(0, 39)];
    historyRef.current.set(key, stack);
    bumpHistoryTick((v) => v + 1);

    mutateState((prev) => ({
      ...prev,
      books: prev.books.map((b) => {
        if (b.id !== activeBook.id) return b;
        const res = updateBookFileAtomic(b, activeFilePath, previous);
        return res.ok ? res.nextBook : b;
      }),
    }));
  }, [activeBook, activeFilePath, mutateState]);

  const redoEdit = useCallback(() => {
    if (!activeBook || !activeFilePath) return;
    const key = `${activeBook.id}:${activeFilePath}`;
    const stack = historyRef.current.get(key);
    if (!stack || stack.future.length === 0) return;
    const nextVal = stack.future[0];
    const current = activeBook.files[activeFilePath] ?? "";
    stack.future = stack.future.slice(1);
    stack.past = [...stack.past.slice(-39), current];
    historyRef.current.set(key, stack);
    bumpHistoryTick((v) => v + 1);

    mutateState((prev) => ({
      ...prev,
      books: prev.books.map((b) => {
        if (b.id !== activeBook.id) return b;
        const res = updateBookFileAtomic(b, activeFilePath, nextVal);
        return res.ok ? res.nextBook : b;
      }),
    }));
  }, [activeBook, activeFilePath, mutateState]);

  const saveVersionSnapshot = useCallback(
    (label?: string) => {
      if (!activeBook || !activeFilePath) return;
      const snap: DocumentVersionSnapshot = {
        id: createStableId("ver"),
        bookId: activeBook.id,
        path: activeFilePath,
        label: label?.trim() || "手动历史快照",
        content: activeFileContent,
        wordCount: countManuscriptWords(activeFileContent),
        createdAt: new Date().toISOString(),
      };
      mutateState((prev) => ({
        ...prev,
        versionsByBookId: {
          ...prev.versionsByBookId,
          [activeBook.id]: [
            snap,
            ...(prev.versionsByBookId[activeBook.id] ?? []),
          ].slice(0, 50),
        },
      }));
      notify("已保存当前文稿历史版本快照", "success");
    },
    [activeBook, activeFilePath, activeFileContent, mutateState, notify]
  );

  const restoreVersionSnapshot = useCallback(
    (snapshotId: string) => {
      if (!activeBook) return;
      const snap = (state.versionsByBookId[activeBook.id] ?? []).find(
        (v) => v.id === snapshotId
      );
      if (!snap) return;
      editBookFileByPath(snap.path, snap.content);
      notify(`已无损恢复至历史快照「${snap.label}」`, "success");
    },
    [activeBook, state.versionsByBookId, editBookFileByPath, notify]
  );

  const createBook = useCallback(
    (input: CreateMobileBookInput): MobileBookProject => {
      const book = createMobileBook(input);
      mutateState((prev) => ({
        ...prev,
        books: [book, ...prev.books],
        activeBookId: book.id,
      }));
      setSelectedStage("manuscript");
      setSelectedNodeId(null);
      setSelectedTabKey("body");
      setActiveTab("editor");
      notify(`已创建《${book.title}》并生成标准工程目录`, "success");
      return book;
    },
    [mutateState, notify]
  );

  const openBook = useCallback((bookId: string) => {
    setState((prev) => {
      const next = { ...prev, activeBookId: bookId };
      void savePersistedStateAtomic(next);
      return next;
    });
    setSelectedStage("manuscript");
    setSelectedNodeId(null);
    setSelectedTabKey("body");
    setActiveTab("editor");
  }, []);

  const deleteBook = useCallback(
    (bookId: string) => {
      mutateState((prev) => {
        const remaining = prev.books.filter((b) => b.id !== bookId);
        const nextConversations = { ...prev.conversationsByBookId };
        delete nextConversations[bookId];
        return {
          ...prev,
          books: remaining,
          activeBookId:
            prev.activeBookId === bookId
              ? (remaining[0]?.id ?? null)
              : prev.activeBookId,
          conversationsByBookId: nextConversations,
        };
      });
      notify("作品已从本地移除", "info");
    },
    [mutateState, notify]
  );

  const renameActiveBook = useCallback(
    (newTitle: string) => {
      if (!activeBook || !newTitle.trim()) return;
      const trimmed = newTitle.trim();
      const now = new Date().toISOString();
      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((b) => {
          if (b.id !== activeBook.id) return b;
          const nextFiles = { ...b.files };
          try {
            const mf = JSON.parse(nextFiles["writer.json"] ?? "{}");
            mf.title = trimmed;
            mf.updatedAt = now;
            if (typeof mf.revision === "number") mf.revision += 1;
            if (b.spaceType === "long" && nextFiles["long/index.json"]) {
              const idx = JSON.parse(nextFiles["long/index.json"]);
              idx.updatedAt = now;
              if (mf.workspaceIndexFile) mf.workspaceIndexFile.updatedAt = now;
              nextFiles["long/index.json"] = JSON.stringify(idx, null, 2);
            }
            nextFiles["writer.json"] = JSON.stringify(mf, null, 2);
          } catch {
            // Keep raw
          }
          return {
            ...b,
            title: trimmed,
            revision: b.revision + 1,
            updatedAt: now,
            files: nextFiles,
          };
        }),
      }));
      notify(`已采纳新书名《${trimmed}》`, "success");
    },
    [activeBook, mutateState, notify]
  );

  const updateBookPositioning = useCallback(
    (params: {
      bookId: string;
      genre: string;
      channel?: BookGenreChannel;
      pacingMode?: LongPacingMode | ShortPacingMode;
      tropes: string[];
      smoothTransitionNote?: string;
    }) => {
      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((book) => {
          if (book.id !== params.bookId) return book;
          const now = new Date().toISOString();
          const nextFiles = { ...book.files };
          try {
            const manifest = JSON.parse(nextFiles["writer.json"] ?? "{}");
            manifest.genre = params.genre;
            if (params.pacingMode) manifest.pacingMode = params.pacingMode;
            manifest.tropes = params.tropes;
            manifest.updatedAt = now;
            if (book.spaceType === "long" && nextFiles["long/index.json"]) {
              const idx = JSON.parse(nextFiles["long/index.json"]);
              idx.updatedAt = now;
              if (manifest.workspaceIndexFile) {
                manifest.workspaceIndexFile.updatedAt = now;
              }
              nextFiles["long/index.json"] = JSON.stringify(idx, null, 2);
            }
            nextFiles["writer.json"] = JSON.stringify(manifest, null, 2);
          } catch {
            // Keep manifest untouched
          }

          if (book.spaceType === "long") {
            const updatedAgents = buildBookAgentsMarkdown({
              title: book.title,
              genre: params.genre,
              channel: params.channel ?? book.channel,
              pacingMode: params.pacingMode,
              tropes: params.tropes,
            });
            nextFiles["AGENTS.md"] = params.smoothTransitionNote?.trim()
              ? `${updatedAgents}\n## 连载平滑变轨备忘（${now.slice(0, 10)}）\n- 已写前文一字不改；后续章节过渡方向：${params.smoothTransitionNote.trim()}\n`
              : updatedAgents;
          }

          return {
            ...book,
            genre: params.genre,
            channel: params.channel ?? book.channel,
            pacingMode: params.pacingMode ?? book.pacingMode,
            tropes: params.tropes,
            revision: book.revision + 1,
            updatedAt: now,
            files: nextFiles,
          };
        }),
      }));
      notify("已更新书籍定位与 AGENTS.md 护栏（保留既有正文不变）", "success");
    },
    [mutateState, notify]
  );

  const addChapterOrUnit = useCallback(
    (customTitle?: string) => {
      if (!activeBook) return;
      const { nextBook, createdNodeId } = appendBookUnit(
        activeBook,
        customTitle
      );
      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === activeBook.id ? nextBook : b)),
      }));
      if (activeBook.spaceType === "long") setSelectedStage("manuscript");
      setSelectedNodeId(createdNodeId);
      setSelectedTabKey("body");
      notify("已新建目录单元", "success");
    },
    [activeBook, mutateState, notify]
  );

  const addCharacterCard = useCallback(
    (name: string, group: DesktopCharacterGroupId = "protagonist") => {
      if (!activeBook || activeBook.spaceType !== "long") return;
      const { nextBook, createdNodeId } = appendLongCharacterCard(
        activeBook,
        name,
        group
      );
      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === activeBook.id ? nextBook : b)),
      }));
      setSelectedStage("characters");
      setSelectedNodeId(createdNodeId);
      setSelectedTabKey("profile");
      notify(`已创建人物卡「${name.trim() || "新角色"}」`, "success");
    },
    [activeBook, mutateState, notify]
  );

  const addWorldbuildingItem = useCallback(
    (categoryId: string, title: string) => {
      if (!activeBook || activeBook.spaceType !== "long") return;
      const { nextBook, tabKey } = appendLongWorldbuildingItem(
        activeBook,
        categoryId,
        title
      );
      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === activeBook.id ? nextBook : b)),
      }));
      setSelectedStage("worldbuilding");
      setSelectedNodeId(`wb:${categoryId}`);
      setSelectedTabKey(tabKey);
      notify(`已新增世界观条目「${title.trim() || "新设定"}」`, "success");
    },
    [activeBook, mutateState, notify]
  );

  const addStoryPlot = useCallback(
    (title: string) => {
      if (!activeBook || activeBook.spaceType !== "long") return;
      const { nextBook, createdNodeId } = appendLongStoryPlot(
        activeBook,
        title
      );
      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === activeBook.id ? nextBook : b)),
      }));
      setSelectedStage("plot");
      setSelectedNodeId(createdNodeId);
      setSelectedTabKey("body");
      notify(`已新增故事情节「${title.trim() || "新情节"}」`, "success");
    },
    [activeBook, mutateState, notify]
  );

  const addAcademicRefCard = useCallback(
    (params: {
      citeKey: string;
      title: string;
      cardType?: "literature" | "evidence";
    }) => {
      if (!activeBook || activeBook.spaceType !== "academic") return;
      const { nextBook, createdNodeId } = appendAcademicReferenceCard(
        activeBook,
        params
      );
      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === activeBook.id ? nextBook : b)),
      }));
      setSelectedNodeId(createdNodeId);
      setSelectedTabKey("card");
      notify(`已新增文献/证据卡 [${params.citeKey}]`, "success");
    },
    [activeBook, mutateState, notify]
  );

  const searchCurrentBook = useCallback(
    (query: string): BookSearchHit[] => {
      if (!activeBook) return [];
      return searchAcrossBook(activeBook, query);
    },
    [activeBook]
  );

  const exportActiveBook = useCallback(async () => {
    if (!activeBook) return;
    try {
      await exportBookMarkdownAndShare(activeBook);
      notify(`《${activeBook.title}》Markdown 文稿已准备好`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "导出分享失败", "danger");
    }
  }, [activeBook, notify]);

  const updateAppearance = useCallback(
    (patch: Partial<AppearanceSettings>) => {
      mutateState((prev) => ({
        ...prev,
        appearance: { ...prev.appearance, ...patch },
      }));
    },
    [mutateState]
  );

  const addMaterial = useCallback(
    (item: {
      title: string;
      category: MaterialCategory;
      content: string;
      tags: string[];
    }) => {
      const created: MaterialItem = {
        id: createStableId("mat"),
        title: item.title.trim(),
        category: item.category,
        content: item.content.trim(),
        tags: item.tags,
        updatedAt: new Date().toISOString(),
      };
      mutateState((prev) => ({
        ...prev,
        materials: [created, ...prev.materials],
      }));
      notify(`已收入素材「${created.title}」`, "success");
    },
    [mutateState, notify]
  );

  const deleteMaterial = useCallback(
    (id: string) => {
      mutateState((prev) => ({
        ...prev,
        materials: prev.materials.filter((m) => m.id !== id),
      }));
      notify("素材已移除", "info");
    },
    [mutateState, notify]
  );

  const addSkill = useCallback(
    (item: {
      title: string;
      category: SkillCategory;
      summary: string;
      prompt: string;
    }) => {
      const created: SkillItem = {
        id: createStableId("skill"),
        title: item.title.trim(),
        category: item.category,
        summary: item.summary.trim(),
        prompt: item.prompt.trim(),
        updatedAt: new Date().toISOString(),
      };
      mutateState((prev) => ({
        ...prev,
        skills: [...prev.skills, created],
      }));
      notify(`已保存技能「${created.title}」`, "success");
    },
    [mutateState, notify]
  );

  const deleteSkill = useCallback(
    (id: string) => {
      mutateState((prev) => ({
        ...prev,
        skills: prev.skills.filter((s) => s.id !== id || s.builtin),
      }));
      notify("自定义技能已移除", "info");
    },
    [mutateState, notify]
  );

  const saveCustomModel = useCallback(
    async (
      config: Omit<CustomModelConfig, "id" | "hasApiKey" | "updatedAt"> & {
        id?: string;
        apiKey?: string;
      }
    ) => {
      const id = config.id ?? createStableId("model");
      let hasApiKey = false;
      if (config.apiKey && config.apiKey.trim()) {
        await saveSecretSecurely(modelSecretKey(id), config.apiKey.trim());
        hasApiKey = true;
      } else {
        const existingKey = await readSecretSecurely(modelSecretKey(id));
        hasApiKey = Boolean(existingKey);
      }

      const record: CustomModelConfig = {
        id,
        label: config.label.trim(),
        provider: config.provider.trim() || "Custom",
        modelId: config.modelId.trim(),
        api: config.api,
        baseUrl: config.baseUrl.trim(),
        temperature: config.temperature,
        maxTokens: config.maxTokens,
        hasApiKey,
        updatedAt: new Date().toISOString(),
      };

      mutateState((prev) => {
        const exists = prev.models.some((m) => m.id === id);
        const nextModels = exists
          ? prev.models.map((m) => (m.id === id ? record : m))
          : [...prev.models, record];
        return {
          ...prev,
          models: nextModels,
          defaultModelId: prev.defaultModelId ?? id,
        };
      });
      notify(`模型「${record.label}」已加密保存`, "success");
    },
    [mutateState, notify]
  );

  const removeCustomModel = useCallback(
    async (id: string) => {
      await deleteSecretSecurely(modelSecretKey(id));
      mutateState((prev) => {
        const remaining = prev.models.filter((m) => m.id !== id);
        return {
          ...prev,
          models: remaining,
          defaultModelId:
            prev.defaultModelId === id
              ? (remaining[0]?.id ?? null)
              : prev.defaultModelId,
        };
      });
      notify("模型配置与本机加密密钥已移除", "info");
    },
    [mutateState, notify]
  );

  const setDefaultModel = useCallback(
    (id: string) => {
      mutateState((prev) => ({ ...prev, defaultModelId: id }));
      notify("已设为全局默认模型", "success");
    },
    [mutateState, notify]
  );

  const testModel = useCallback(
    async (id: string) => {
      const target = state.models.find((m) => m.id === id);
      if (!target) return;
      const apiKey = await readSecretSecurely(modelSecretKey(id));
      if (!apiKey) {
        notify("未读取到 API Key，请重新填写并保存", "warning");
        return;
      }
      const reply = await testCustomModelConnection(target, apiKey);
      notify(`连通性校验通过：${reply}`, "success");
    },
    [state.models, notify]
  );

  const askActiveModelRaw = useCallback(
    async (systemPrompt: string, userPrompt: string): Promise<string | null> => {
      const chosenModel =
        state.models.find((m) => m.id === state.defaultModelId) ??
        state.models[0];
      if (!chosenModel) return null;
      const apiKey = await readSecretSecurely(modelSecretKey(chosenModel.id));
      if (!apiKey) return null;
      return await callCustomModelText({
        model: chosenModel,
        apiKey,
        systemPrompt,
        userPrompt,
      });
    },
    [state.models, state.defaultModelId]
  );

  const sendCoWritePrompt = useCallback(
    async (params: {
      mode: CoWriteMode;
      agentRole?: WritersRoomRoleId;
      instruction: string;
      mountedSkillIds: string[];
      mountedMaterialIds: string[];
      modelId?: string;
    }) => {
      if (!activeBook || !activeFilePath) return;
      const chosenModel =
        state.models.find(
          (m) => m.id === (params.modelId ?? state.defaultModelId)
        ) ?? state.models[0];

      if (!chosenModel) {
        notify("请先在「设置 → 自定义模型」接入至少一个模型", "warning");
        return;
      }
      const apiKey = await readSecretSecurely(modelSecretKey(chosenModel.id));
      if (!apiKey) {
        notify(`模型「${chosenModel.label}」缺少 API Key`, "warning");
        return;
      }

      const mountedSkills = state.skills.filter((s) =>
        params.mountedSkillIds.includes(s.id)
      );
      const mountedMaterials = state.materials.filter((m) =>
        params.mountedMaterialIds.includes(m.id)
      );

      const userMsg: ConversationMessage = {
        id: createStableId("msg"),
        role: "user",
        mode: params.mode,
        agentRole: params.agentRole ?? "coordinator",
        content: params.instruction.trim(),
        mountedSkillTitles: mountedSkills.map((s) => s.title),
        mountedMaterialTitles: mountedMaterials.map((m) => m.title),
        createdAt: new Date().toISOString(),
      };

      const targetBookId = activeBook.id;
      const targetPathSnapshot = activeFilePath;
      const targetTitleSnapshot = activeFileTitle;
      const bookSnapshot = activeBook;

      mutateState((prev) => ({
        ...prev,
        conversationsByBookId: {
          ...prev.conversationsByBookId,
          [targetBookId]: [
            ...(prev.conversationsByBookId[targetBookId] ?? []),
            userMsg,
          ],
        },
      }));

      try {
        const result = await executeCoWriteTurn({
          mode: params.mode,
          agentRole: params.agentRole,
          userInstruction: params.instruction,
          book: bookSnapshot,
          targetPath: targetPathSnapshot,
          targetTitle: targetTitleSnapshot,
          mountedSkills,
          mountedMaterials,
          model: chosenModel,
          apiKey,
        });

        const assistantMsg: ConversationMessage = {
          id: createStableId("msg"),
          role: "assistant",
          mode: params.mode,
          agentRole: params.agentRole ?? "coordinator",
          content: result.replyText,
          proposal: result.proposal,
          modelLabel: chosenModel.label,
          createdAt: new Date().toISOString(),
        };

        mutateState((prev) => ({
          ...prev,
          conversationsByBookId: {
            ...prev.conversationsByBookId,
            [targetBookId]: [
              ...(prev.conversationsByBookId[targetBookId] ?? []),
              assistantMsg,
            ],
          },
        }));
      } catch (err) {
        const errMsg: ConversationMessage = {
          id: createStableId("msg"),
          role: "assistant",
          mode: params.mode,
          agentRole: params.agentRole ?? "coordinator",
          content:
            err instanceof Error
              ? `请求未完成：${err.message}`
              : "模型请求失败，请检查网络连接或 API 配置。",
          modelLabel: chosenModel.label,
          error: true,
          createdAt: new Date().toISOString(),
        };
        mutateState((prev) => ({
          ...prev,
          conversationsByBookId: {
            ...prev.conversationsByBookId,
            [targetBookId]: [
              ...(prev.conversationsByBookId[targetBookId] ?? []),
              errMsg,
            ],
          },
        }));
      }
    },
    [
      activeBook,
      activeFilePath,
      activeFileTitle,
      state.models,
      state.defaultModelId,
      state.skills,
      state.materials,
      mutateState,
      notify,
    ]
  );

  const generateOfflineDemoProposal = useCallback(
    (mode: CoWriteMode, agentRole: WritersRoomRoleId = "coordinator") => {
      if (!activeBook || !activeFilePath) return;
      const current = activeBook.files[activeFilePath] ?? "";
      const now = new Date().toISOString();
      const roleMeta =
        WRITERS_ROOM_ROLES.find((r) => r.id === agentRole) ??
        WRITERS_ROOM_ROLES[0];

      if (mode === "brainstorm" || mode === "audit" || roleMeta.readOnly) {
        const roleDemoText =
          agentRole === "scene_actor"
            ? [
                "【他者盲演沙盒 · 零上帝视角对手戏推演】",
                "- **赵德柱**（算盘往怀里一收，冷笑打量陆沉空着的两手）：“替全船立字据？你爹死在黑潮里那年也是这么硬气——丑时之前见不到珠子，先把你家那条破舢板抵给船行。”",
                "- **陈老汉**（暗中拽陆沉衣角，压低嗓音）：“沉哥儿别应！他腰上那枚避水钱早裂了纹，是在拿咱们填水鬼的账！”",
              ].join("\n")
            : agentRole === "plot_architect"
              ? [
                  "【反套路章卡架构师 · 三套抽卡方案】",
                  "1. **方案 A（借契反杀）**：陆沉当众按血指印借走避水铜钱，水下借噬魂海妖惊退赵德柱私兵，独取筑基断剑残锋。",
                  "2. **方案 B（真假赤珠）**：以青铜残片温养普通老蚌伪造灵光，诱管事亲自下舱查验，反锁底舱逼出船行假账。",
                  "3. **方案 C（大劫破局）**：丑时仙门执法舟突临征调采珠船探禁地，将管事压迫瞬间转化为全船生死大逃杀。",
                ].join("\n")
              : mode === "brainstorm"
                ? [
                    "【只读脑暴 · 3 套反套路破局方案（不动原稿一字）】",
                    "1. **借刀试水法**：陆沉主动提议探查母贝，将管事心腹引向海妖外围，趁乱取走筑基断剑（代价：左臂受寒毒侵蚀，三日内需寻火灵草）。",
                    "2. **账册反制法**：借陈老汉之口点破前两任采珠手暴毙与税银亏空的关联，逼赵德柱押上避水符作保。",
                    "3. **黑潮异变钩子**：海面浮起刻有仙门徽记的碎裂法舟残木，升级为宗门清场悬念。",
                  ].join("\n")
                : [
                    `【${roleMeta.label} · 只读诊断清单（不动原稿一字）】`,
                    "- **开篇钩子**：首句“亥时三刻，黑潮涨高三尺”具象感扎实，前300字内立住五十两税银压迫与金手指异动。",
                    "- **限知视角核验**：严格停留在陆沉感官与残片血字提示，未提前泄露水下筑基修士生前宗门底牌。",
                    "- **精修建议**：管事敲算盘动作可再压紧半拍，章末停在船底异响处断章张力更强。",
                  ].join("\n");

        const demoMsg: ConversationMessage = {
          id: createStableId("msg"),
          role: "assistant",
          mode,
          agentRole,
          content: roleDemoText,
          modelLabel: `${roleMeta.shortLabel} · 演示`,
          createdAt: now,
        };
        mutateState((prev) => ({
          ...prev,
          conversationsByBookId: {
            ...prev.conversationsByBookId,
            [activeBook.id]: [
              ...(prev.conversationsByBookId[activeBook.id] ?? []),
              demoMsg,
            ],
          },
        }));
        return;
      }

      const proposedText =
        agentRole === "continuity_recorder"
          ? [
              "# 倒金字塔下一章接续包（<=1000字）",
              "",
              "1. **即时时空锚点**：亥时三刻，归墟外海采珠船甲板，黑潮暴涨三尺，距丑时交珠大限仅剩两个时辰。",
              "2. **五维硬账本快照**：",
              "   - 资财/债务：五十两寒冬税银（违期翻倍）；",
              "   - 底牌状态：胸口青铜残片已触发一次三十丈吉凶提示；",
              "   - 环境威胁：水下三十丈并存筑基断剑与噬魂海妖。",
              "3. **下章必圆红线**：凡人肉身严禁硬抗海妖，必须先借赵德柱避水器物再入水。",
            ].join("\n")
          : mode === "continue"
            ? [
                current.trim(),
                "船底忽然传来“叩、叩”两声闷响，像是有什么东西贴着浸透海水的樟木龙骨缓缓擦过。",
                "",
                "“赵管事，丑时潮眼偏东，空手下去十死无生。”陆沉抬起眼，把腕上麻绳活扣轻轻一收，“借你腰间那枚避水铜钱一用——若捞出赤纹珠，今年这五十两税银，我替全船立字据。”",
              ]
                .filter(Boolean)
                .join("\n\n")
            : current.trim()
              ? current.replace(
                  "管事赵德柱眯着眼敲了敲算盘：",
                  "管事赵德柱拇指重重拨落两颗算盘珠，冷声道："
                ) +
                "\n\n风浪卷着碎冰砸上船舷，船板下隐约浮起一缕极淡的血腥气。"
              : "夜雨顺着破庙檐角砸在青石板上，沈砚摩挲着袖中仅剩的三枚铜钱，目光落在供桌下那柄半出鞘的断刀上。";

      const proposal = createDiffProposal({
        bookId: activeBook.id,
        targetPath: activeFilePath,
        targetTitle: activeFileTitle,
        summary:
          agentRole === "continuity_recorder"
            ? "按 <=1000 字倒金字塔结构沉淀本章接续包"
            : mode === "continue"
              ? "续写船底异响与陆沉借避水铜钱做局，挂紧章末悬念钩子"
              : "收紧动作质感并强化船舷风浪氛围，完整守恒全部时刻与五十两银锚点",
        originalText: current,
        proposedText,
        isRewrite: mode === "rewrite" && agentRole !== "continuity_recorder",
      });

      const demoMsg: ConversationMessage = {
        id: createStableId("msg"),
        role: "assistant",
        mode,
        agentRole,
        content: `已由【${roleMeta.label}】生成提案：**${proposal.summary}**\n\n下方展示红绿增删对照与 **0-Token 数字守恒锁** 校验结果，点击「接受并落盘」即可带版本锁写入当前文稿。`,
        proposal,
        modelLabel: `${roleMeta.shortLabel} · 演示`,
        createdAt: now,
      };

      mutateState((prev) => ({
        ...prev,
        conversationsByBookId: {
          ...prev.conversationsByBookId,
          [activeBook.id]: [
            ...(prev.conversationsByBookId[activeBook.id] ?? []),
            demoMsg,
          ],
        },
      }));
    },
    [activeBook, activeFilePath, activeFileTitle, mutateState]
  );

  const acceptProposal = useCallback(
    (messageId: string) => {
      if (!activeBook) return;
      const msgs = state.conversationsByBookId[activeBook.id] ?? [];
      const targetMsg = msgs.find((m) => m.id === messageId);
      const proposal = targetMsg?.proposal;
      if (!proposal || proposal.status !== "pending") return;

      const currentDiskText = activeBook.files[proposal.targetPath] ?? "";
      if (sha256Hex(currentDiskText) !== proposal.baseSha256) {
        mutateState((prev) => ({
          ...prev,
          conversationsByBookId: {
            ...prev.conversationsByBookId,
            [activeBook.id]: (
              prev.conversationsByBookId[activeBook.id] ?? []
            ).map((m) =>
              m.id === messageId && m.proposal
                ? { ...m, proposal: { ...m.proposal, status: "conflict" } }
                : m
            ),
          },
        }));
        notify(
          "检测到文稿在提案生成后已被手动修改，已自动拦截冲突以保护原稿",
          "warning"
        );
        return;
      }

      const hKey = `${activeBook.id}:${proposal.targetPath}`;
      const stack = historyRef.current.get(hKey) ?? { past: [], future: [] };
      stack.past = [...stack.past.slice(-39), currentDiskText];
      stack.future = [];
      historyRef.current.set(hKey, stack);
      bumpHistoryTick((v) => v + 1);

      const preSnapshot: DocumentVersionSnapshot = {
        id: createStableId("ver"),
        bookId: activeBook.id,
        path: proposal.targetPath,
        label: `接受提案前备份 · ${proposal.summary.slice(0, 14)}`,
        content: currentDiskText,
        wordCount: countManuscriptWords(currentDiskText),
        createdAt: new Date().toISOString(),
      };

      mutateState((prev) => ({
        ...prev,
        books: prev.books.map((b) => {
          if (b.id !== activeBook.id) return b;
          const res = updateBookFileAtomic(
            b,
            proposal.targetPath,
            proposal.proposedText,
            proposal.baseSha256
          );
          return res.ok ? res.nextBook : b;
        }),
        versionsByBookId: {
          ...prev.versionsByBookId,
          [activeBook.id]: [
            preSnapshot,
            ...(prev.versionsByBookId[activeBook.id] ?? []),
          ].slice(0, 50),
        },
        conversationsByBookId: {
          ...prev.conversationsByBookId,
          [activeBook.id]: (
            prev.conversationsByBookId[activeBook.id] ?? []
          ).map((m) =>
            m.id === messageId && m.proposal
              ? { ...m, proposal: { ...m.proposal, status: "accepted" } }
              : m
          ),
        },
      }));
      notify("已通过审阅并原子落盘（原稿已自动留存历史快照）", "success");
    },
    [activeBook, state.conversationsByBookId, mutateState, notify]
  );

  const rejectProposal = useCallback(
    (messageId: string) => {
      if (!activeBook) return;
      mutateState((prev) => ({
        ...prev,
        conversationsByBookId: {
          ...prev.conversationsByBookId,
          [activeBook.id]: (
            prev.conversationsByBookId[activeBook.id] ?? []
          ).map((m) =>
            m.id === messageId && m.proposal
              ? { ...m, proposal: { ...m.proposal, status: "rejected" } }
              : m
          ),
        },
      }));
      notify("已拒绝该提案，原稿保持不变", "info");
    },
    [activeBook, mutateState, notify]
  );

  const clearBookConversation = useCallback(
    (bookId: string) => {
      mutateState((prev) => ({
        ...prev,
        conversationsByBookId: {
          ...prev.conversationsByBookId,
          [bookId]: [],
        },
      }));
      notify("已清空本书对话记录", "info");
    },
    [mutateState, notify]
  );

  const saveSyncConfig = useCallback(
    async (config: WebDavSyncConfig, password?: string) => {
      let hasPw = state.sync.hasPassword;
      if (password !== undefined && password.trim().length > 0) {
        await saveSecretSecurely(WEBDAV_PASSWORD_SECRET_KEY, password.trim());
        hasPw = true;
      }
      mutateState((prev) => ({
        ...prev,
        sync: {
          ...prev.sync,
          config: {
            ...config,
            endpoint: config.endpoint.trim().replace(/\/+$/, ""),
            username: config.username.trim(),
            directory: config.directory.trim() || "WriterSync",
            deviceName: config.deviceName.trim() || "Writer Android",
          },
          hasPassword: hasPw,
        },
      }));
      notify("WebDAV 同步配置已安全保存", "success");
    },
    [state.sync.hasPassword, mutateState, notify]
  );

  const testWebDav = useCallback(async (): Promise<SyncSpaceWire[]> => {
    const cfg = state.sync.config;
    if (!cfg) throw new Error("请先填写并保存 WebDAV 连接配置。");
    const pw = await readSecretSecurely(WEBDAV_PASSWORD_SECRET_KEY);
    if (!pw) throw new Error("请填写 WebDAV 应用密码并保存。");
    const client = new MobileWebDavClient(cfg, pw);
    await client.testConnection();
    const spaces = await listRemoteSyncSpaces(client);
    notify(`WebDAV 连接正常，发现 ${spaces.length} 个同步空间`, "success");
    return spaces;
  }, [state.sync.config, notify]);

  const createWebDavSpace = useCallback(
    async (name: string): Promise<SyncSpaceWire> => {
      const cfg = state.sync.config;
      if (!cfg) throw new Error("请先保存 WebDAV 连接配置。");
      const pw = await readSecretSecurely(WEBDAV_PASSWORD_SECRET_KEY);
      if (!pw) throw new Error("请先保存 WebDAV 应用密码。");
      const client = new MobileWebDavClient(cfg, pw);
      const created = await createRemoteSyncSpace(client, name);
      mutateState((prev) => ({
        ...prev,
        sync: {
          ...prev.sync,
          config: prev.sync.config
            ? { ...prev.sync.config, spaceId: created.id }
            : null,
        },
      }));
      notify(`已创建并绑定同步空间「${created.name}」`, "success");
      return created;
    },
    [state.sync.config, mutateState, notify]
  );

  const syncNow = useCallback(async () => {
    const cfg = state.sync.config;
    if (!cfg || !cfg.spaceId) {
      throw new Error("请先选择或创建一个同步空间。");
    }
    const pw = await readSecretSecurely(WEBDAV_PASSWORD_SECRET_KEY);
    if (!pw) {
      throw new Error("缺少 WebDAV 密码，请重新输入应用密码并保存。");
    }
    const client = new MobileWebDavClient(cfg, pw);
    const result = await runBidirectionalWebDavSync({
      client,
      books: state.books,
      materials: state.materials,
      skills: state.skills,
      syncState: state.sync,
      passwordAvailable: true,
    });
    mutateState((prev) => ({
      ...prev,
      books: result.nextBooks,
      materials: result.nextMaterials,
      skills: result.nextSkills,
      activeBookId: prev.activeBookId ?? result.nextBooks[0]?.id ?? null,
      sync: result.nextSyncState,
    }));
    notify(`同步完成：${result.logEntry.summary}`, "success");
  }, [state.sync, state.books, state.materials, state.skills, mutateState, notify]);

  const contextValue = useMemo<WriterMobileContextValue>(
    () => ({
      ready,
      state,
      tokens,
      activeTab,
      setActiveTab,
      activeBook,
      treeNodes,
      selectedStage,
      setSelectedStage,
      selectedNode,
      selectNode,
      selectedTabKey,
      setSelectedTabKey,
      jumpToFile,
      activeFilePath,
      activeFileTitle,
      activeFileContent,
      saveStatus,
      canUndo,
      canRedo,
      undoEdit,
      redoEdit,
      editActiveFile,
      editBookFileByPath,
      createBook,
      openBook,
      deleteBook,
      renameActiveBook,
      updateBookPositioning,
      addChapterOrUnit,
      addCharacterCard,
      addWorldbuildingItem,
      addStoryPlot,
      addAcademicRefCard,
      searchCurrentBook,
      activeFileVersions,
      saveVersionSnapshot,
      restoreVersionSnapshot,
      exportActiveBook,
      updateAppearance,
      addMaterial,
      deleteMaterial,
      addSkill,
      deleteSkill,
      saveCustomModel,
      removeCustomModel,
      setDefaultModel,
      testModel,
      askActiveModelRaw,
      sendCoWritePrompt,
      generateOfflineDemoProposal,
      acceptProposal,
      rejectProposal,
      clearBookConversation,
      saveSyncConfig,
      testWebDav,
      createWebDavSpace,
      syncNow,
      toast,
      notify,
    }),
    [
      ready,
      state,
      tokens,
      activeTab,
      activeBook,
      treeNodes,
      selectedStage,
      selectedNode,
      selectNode,
      selectedTabKey,
      jumpToFile,
      activeFilePath,
      activeFileTitle,
      activeFileContent,
      saveStatus,
      canUndo,
      canRedo,
      undoEdit,
      redoEdit,
      editActiveFile,
      editBookFileByPath,
      createBook,
      openBook,
      deleteBook,
      renameActiveBook,
      updateBookPositioning,
      addChapterOrUnit,
      addCharacterCard,
      addWorldbuildingItem,
      addStoryPlot,
      addAcademicRefCard,
      searchCurrentBook,
      activeFileVersions,
      saveVersionSnapshot,
      restoreVersionSnapshot,
      exportActiveBook,
      updateAppearance,
      addMaterial,
      deleteMaterial,
      addSkill,
      deleteSkill,
      saveCustomModel,
      removeCustomModel,
      setDefaultModel,
      testModel,
      askActiveModelRaw,
      sendCoWritePrompt,
      generateOfflineDemoProposal,
      acceptProposal,
      rejectProposal,
      clearBookConversation,
      saveSyncConfig,
      testWebDav,
      createWebDavSpace,
      syncNow,
      toast,
      notify,
    ]
  );

  return (
    <WriterMobileContext.Provider value={contextValue}>
      {children}
    </WriterMobileContext.Provider>
  );
};

export function useWriterMobile(): WriterMobileContextValue {
  const ctx = useContext(WriterMobileContext);
  if (!ctx) {
    throw new Error("useWriterMobile must be used inside WriterMobileProvider");
  }
  return ctx;
}

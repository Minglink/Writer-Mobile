import { Platform } from "react-native";
import {
  appendLongCharacterCard,
  createMobileBook,
  updateBookFileAtomic,
} from "./book-factory";
import { createStableId, randomHex } from "./crypto";
import { BUILTIN_STARTER_SKILLS } from "./genres";
import { DEFAULT_APPEARANCE_SETTINGS } from "./theme";
import type { MobileBookProject, PersistedAppState } from "./types";

const STATE_FILE_NAME = "writer-mobile-state-v2.json";
const BACKUP_FILE_NAME = `${STATE_FILE_NAME}.bak`;
const WEB_STORAGE_KEY = "writer_mobile_state_v2";
const SECRET_PREFIX = "writer_secret_v1_";

const memoryFallbackStore = new Map<string, string>();

function createInitialSampleState(): PersistedAppState {
  let sampleBook: MobileBookProject = createMobileBook({
    spaceType: "long",
    title: "烬海问仙录",
    genre: "仙侠",
    channel: "male",
    pacingMode: "qidian",
    tropes: ["凡人流", "智商在线", "杀伐果断"],
    initialSeedNote:
      "大劫将至的东海归墟，底层采珠少年陆沉凭一枚需付寿元代价的古铜残片步步问鼎，揭开仙门收割凡俗灵脉的千年骗局。",
  });

  // Seed protagonist character card with Desktop-compatible `protagonist` group
  const withProtagonist = appendLongCharacterCard(
    sampleBook,
    "陆沉",
    "protagonist"
  );
  sampleBook = withProtagonist.nextBook;
  const profileUpdated = updateBookFileAtomic(
    sampleBook,
    withProtagonist.primaryPath,
    [
      "# 陆沉 · 核心档案",
      "",
      "- 身份与当前处境：归墟外海底层采珠少年，背负五十两寒冬重税",
      "- 核心欲望、恐惧与底线：活着赎清船户死契，绝不把性命交在上位者仁慈上",
      "- 语言与动作辨识度：左手腕常缠浸桐油麻绳，话少短促，发难前必先退半步探退路",
      "- 人物弧起点：从只求自保的采珠散户，走向掀翻仙门灵脉血祭棋盘的执刀人",
    ].join("\n")
  );
  if (profileUpdated.ok) sampleBook = profileUpdated.nextBook;

  const bodyPath = Object.keys(sampleBook.files).find(
    (p) => p.startsWith("long/chapters/") && p.endsWith("/body.md")
  );
  const handoffPath = Object.keys(sampleBook.files).find(
    (p) => p.startsWith("long/chapters/") && p.endsWith("/handoff.md")
  );

  if (bodyPath) {
    const sampleProse = [
      "亥时三刻，归墟外海的黑潮比往日涨高了三尺。",
      "",
      "陆沉把浸了桐油的麻绳在左手腕上死死缠了两道，指节因用力而泛白。甲板尽头的铜灯在咸腥海风里摇晃，管事赵德柱眯着眼敲了敲算盘：“丑时前交不出三枚赤纹珠，你们这一船采珠户今年冬天的五十两税银翻倍。”",
      "",
      "“海水底下起了暗流，刚下去的两个老手都没上来。”旁边的陈老汉声音发颤。",
      "",
      "陆沉没有接话，只是低头按住胸口贴肉藏着的那枚青铜残片。就在一刻钟前，残片表面浮起一行细若蚊足的血字——水下三十丈，有筑基修士遗落的断剑，亦有噬魂海妖蛰伏。",
    ].join("\n");
    const updated = updateBookFileAtomic(sampleBook, bodyPath, sampleProse);
    if (updated.ok) sampleBook = updated.nextBook;
  }

  if (handoffPath) {
    const sampleHandoff = [
      "# 第一章 下一章接续包（倒金字塔 <=1000字）",
      "",
      "1. **即时时空锚点**：亥时三刻，归墟外海采珠船甲板，黑潮暴涨三尺，管事赵德柱逼迫丑时前交齐三枚赤纹珠。",
      "2. **硬账本快照**：欠税基准 50两银子（逾期翻倍）；底牌青铜残片提示水下三十丈有断剑与噬魂海妖。",
      "3. **下章不可违背红线**：陆沉当前仅为凡人肉身，下水必须借海妖与管事私心做局，严禁强行正面硬撼妖物。",
    ].join("\n");
    const updated = updateBookFileAtomic(sampleBook, handoffPath, sampleHandoff);
    if (updated.ok) sampleBook = updated.nextBook;
  }

  return {
    schemaVersion: 1,
    appearance: { ...DEFAULT_APPEARANCE_SETTINGS },
    books: [sampleBook],
    activeBookId: sampleBook.id,
    materials: [
      {
        id: "mat_sample_1",
        title: "青铜残片（代价型金手指）",
        category: "gimmick",
        content:
          "每次窥探三十丈内吉凶需消耗半日气血，强行推演高阶修士底牌会引发瞳孔渗血，冷却时间十二个时辰。",
        tags: ["金手指", "代价约束"],
        updatedAt: sampleBook.updatedAt,
      },
      {
        id: "mat_sample_2",
        title: "陆沉（微末主角档案）",
        category: "character",
        content:
          "十七岁归墟采珠户，寡言冷静，做事必先留一条退路；左手腕常年缠桐油麻绳，说话短促不露底。",
        tags: ["主角", "凡人流"],
        updatedAt: sampleBook.updatedAt,
      },
    ],
    skills: [...BUILTIN_STARTER_SKILLS],
    models: [],
    defaultModelId: null,
    conversationsByBookId: {},
    versionsByBookId: {},
    sync: {
      deviceId: createStableId("android"),
      config: null,
      hasPassword: false,
      sequence: 0,
      lastSyncedAt: null,
      baselines: {},
      logs: [],
    },
  };
}

function isNativeMobile(): boolean {
  return Platform.OS === "android" || Platform.OS === "ios";
}

function normalizeLoadedState(parsed: Partial<PersistedAppState>): PersistedAppState {
  if (
    parsed?.schemaVersion !== 1 ||
    !Array.isArray(parsed.books) ||
    !parsed.books.every((book) =>
      typeof book?.id === "string" && typeof book.title === "string" &&
      typeof book.files?.["writer.json"] === "string"
    )
  ) {
    throw new Error("本地书案格式不兼容");
  }
  const existingIds = new Set((parsed.skills ?? []).map((s) => s.id));
  const missingBuiltins = BUILTIN_STARTER_SKILLS.filter(
    (b) => !existingIds.has(b.id)
  );
  return {
    schemaVersion: 1,
    appearance: parsed.appearance ?? { ...DEFAULT_APPEARANCE_SETTINGS },
    books: parsed.books,
    activeBookId: parsed.books.find((b) => b.id === parsed.activeBookId)?.id ??
      parsed.books[0]?.id ?? null,
    editorByBookId: parsed.editorByBookId ?? {},
    materials: parsed.materials ?? [],
    skills: [...missingBuiltins, ...(parsed.skills ?? [])],
    models: parsed.models ?? [],
    defaultModelId: parsed.defaultModelId ?? null,
    conversationsByBookId: parsed.conversationsByBookId ?? {},
    versionsByBookId: parsed.versionsByBookId ?? {},
    sync: parsed.sync ?? {
      deviceId: createStableId("android"),
      config: null,
      hasPassword: false,
      sequence: 0,
      lastSyncedAt: null,
      baselines: {},
      logs: [],
    },
  };
}

export async function loadPersistedState(): Promise<PersistedAppState> {
  let raw: string | null = null;
  if (isNativeMobile()) {
    const { Directory, File, Paths } = await import("expo-file-system");
    const rootDir = new Directory(Paths.document, "writer-workspace");
    const stateFile = new File(rootDir, STATE_FILE_NAME);
    const backup = new File(rootDir, BACKUP_FILE_NAME);
    if (stateFile.exists) raw = await stateFile.text();
    else if (backup.exists) raw = await backup.text();
  } else if (typeof globalThis.localStorage !== "undefined") {
    raw = globalThis.localStorage.getItem(WEB_STORAGE_KEY);
  } else {
    raw = memoryFallbackStore.get(WEB_STORAGE_KEY) ?? null;
  }
  if (raw !== null) return normalizeLoadedState(JSON.parse(raw));

  const initial = createInitialSampleState();
  await savePersistedStateAtomic(initial);
  return initial;
}

let writeQueue: Promise<void> = Promise.resolve();

export function savePersistedStateAtomic(
  state: PersistedAppState
): Promise<void> {
  const serialized = JSON.stringify(state);
  const next = writeQueue.then(async () => {
    if (isNativeMobile()) {
      const { Directory, File, Paths } = await import("expo-file-system");
      const rootDir = new Directory(Paths.document, "writer-workspace");
      if (!rootDir.exists) {
        rootDir.create({ idempotent: true });
      }
      const tmpFile = new File(
        rootDir,
        `${STATE_FILE_NAME}.tmp-${randomHex(8)}`
      );
      try {
        await tmpFile.write(serialized);
        const current = new File(rootDir, STATE_FILE_NAME);
        if (current.exists) {
          await current.move(new File(rootDir, BACKUP_FILE_NAME), { overwrite: true });
        }
        // Expo move 会改变源对象的 URI，发布时重新构造目标路径。
        await tmpFile.move(new File(rootDir, STATE_FILE_NAME));
      } catch (error) {
        if (tmpFile.exists) tmpFile.delete();
        throw error;
      }
      return;
    }

    if (typeof globalThis.localStorage !== "undefined") {
      globalThis.localStorage.setItem(WEB_STORAGE_KEY, serialized);
      return;
    }
    memoryFallbackStore.set(WEB_STORAGE_KEY, serialized);
  });
  writeQueue = next.catch(() => undefined);
  return next;
}

export async function exportBookMarkdownAndShare(
  book: MobileBookProject
): Promise<{ exportedPath: string; content: string }> {
  const sections: string[] = [`# 《${book.title}》`, `> 题材：${book.genre}`, ""];
  const sortedPaths = Object.keys(book.files)
    .filter((p) => p.endsWith("/body.md") || p.endsWith(".body.md"))
    .sort();

  for (const path of sortedPaths) {
    const body = book.files[path]?.trim();
    if (body) {
      sections.push(body, "", "---", "");
    }
  }
  const compiled = sections.join("\n");

  if (isNativeMobile()) {
    const { Directory, File, Paths } = await import("expo-file-system");
    const Sharing = await import("expo-sharing");
    const exportDir = new Directory(Paths.cache, "writer-exports");
    if (!exportDir.exists) {
      exportDir.create({ idempotent: true });
    }
    const safeTitle = book.title.replace(/[\\/:*?"<>|]/g, "_");
    const outFile = new File(exportDir, `${safeTitle}.md`);
    if (outFile.exists) outFile.delete();
    await outFile.write(compiled);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(outFile.uri, {
        mimeType: "text/markdown",
        dialogTitle: `导出《${book.title}》文稿`,
      });
    }
    return { exportedPath: outFile.uri, content: compiled };
  }

  return { exportedPath: `${book.title}.md`, content: compiled };
}

function normalizeSecureKey(rawKey: string): string {
  return `${SECRET_PREFIX}${rawKey.replace(/[^A-Za-z0-9._-]/g, "_")}`;
}

export async function saveSecretSecurely(
  key: string,
  secret: string
): Promise<void> {
  const safeKey = normalizeSecureKey(key);
  if (isNativeMobile()) {
    const SecureStore = await import("expo-secure-store");
    await SecureStore.setItemAsync(safeKey, secret, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
    return;
  }
  memoryFallbackStore.set(safeKey, secret);
}

export async function readSecretSecurely(key: string): Promise<string | null> {
  const safeKey = normalizeSecureKey(key);
  if (isNativeMobile()) {
    const SecureStore = await import("expo-secure-store");
    return await SecureStore.getItemAsync(safeKey);
  }
  return memoryFallbackStore.get(safeKey) ?? null;
}

export async function deleteSecretSecurely(key: string): Promise<void> {
  const safeKey = normalizeSecureKey(key);
  if (isNativeMobile()) {
    const SecureStore = await import("expo-secure-store");
    await SecureStore.deleteItemAsync(safeKey);
    return;
  }
  memoryFallbackStore.delete(safeKey);
}

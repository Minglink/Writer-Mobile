// Desktop-compatible WebDAV `device-sync` engine (`spaces/<spaceId>/objects/...` + `devices/<deviceId>/commits/...`).
// Syncs `long-book`, `book` (short/script/academic), `material-library`, and `skill-library`, while preserving
// Desktop `material-group`, `skill-group`, and `model-config` revisions untouched.

import {
  buildMaterialLibrarySyncItem,
  buildSkillLibrarySyncItem,
  extractMaterialsFromSyncItem,
  extractSkillsFromSyncItem,
  hydrateBookFromSyncItem,
} from "./book-factory";
import {
  createStableId,
  encodeBase64Utf8,
  sha256Hex,
  stableSyncJson,
} from "./crypto";
import type {
  MaterialItem,
  MobileBookProject,
  SkillItem,
  SyncClock,
  SyncLogEntry,
  SyncStateSnapshot,
  WebDavSyncConfig,
} from "./types";

export interface SyncFileRef {
  hash: string;
  pack: string;
}

export interface SyncRevisionWire {
  kind: string;
  id: string;
  title: string;
  clock: SyncClock;
  files: Record<string, SyncFileRef> | null;
}

export interface SyncCommitWire {
  schemaVersion: 1;
  spaceId: string;
  deviceId: string;
  deviceName: string;
  sequence: number;
  createdAt: string;
  items: Record<string, SyncRevisionWire>;
  receipts: Record<string, string>;
}

export interface SyncSpaceWire {
  schemaVersion: 1;
  id: string;
  name: string;
  createdAt: string;
  itemCount?: number;
  lastUpdatedAt?: string | null;
}

export function bindSyncSpace(
  sync: SyncStateSnapshot,
  config: WebDavSyncConfig
): SyncStateSnapshot {
  const old = sync.config;
  if (
    old?.endpoint === config.endpoint &&
    old.username === config.username &&
    old.directory === config.directory &&
    old.spaceId === config.spaceId
  ) return { ...sync, config };
  return {
    ...sync,
    config,
    sequence: 0,
    baselines: {},
    lastSyncedAt: null,
    logs: [],
  };
}

export type DavFetchFn = typeof fetch;

function decodeXmlEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (_, entity: string) => {
      const lower = entity.toLowerCase();
      if (lower === "amp") return "&";
      if (lower === "lt") return "<";
      if (lower === "gt") return ">";
      if (lower === "quot") return '"';
      if (lower === "apos") return "'";
      const code = lower.startsWith("#x")
        ? Number.parseInt(lower.slice(2), 16)
        : Number.parseInt(lower.slice(1), 10);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    }
  );
}

export function parseDavMultistatusNames(
  xml: string,
  requestedUrl: URL
): string[] {
  if (
    /<!DOCTYPE|<!ENTITY/i.test(xml) ||
    !/<(?:[\w.-]+:)?multistatus[\s>]/i.test(xml)
  ) {
    throw new Error("服务器未返回有效的 WebDAV 目录响应。");
  }
  const names: string[] = [];
  const parent = decodeURIComponent(requestedUrl.pathname).replace(/\/$/, "");

  for (const block of xml.matchAll(
    /<(?:[\w.-]+:)?response[\s>][\s\S]*?<\/(?:[\w.-]+:)?response\s*>/gi
  )) {
    if (/<(?:[\w.-]+:)?status[^>]*>HTTP\/\S+ (?:4|5)\d\d/i.test(block[0])) {
      continue;
    }
    const href = block[0].match(
      /<(?:[\w.-]+:)?href\s*>([\s\S]*?)<\/(?:[\w.-]+:)?href\s*>/i
    )?.[1];
    if (!href) continue;
    const target = new URL(decodeXmlEntities(href.trim()), requestedUrl);
    const path = decodeURIComponent(target.pathname).replace(/\/$/, "");
    if (path === parent) continue;
    if (!path.startsWith(`${parent}/`)) continue;
    const name = path.slice(parent.length + 1);
    if (!name || name.includes("/")) continue;
    names.push(name);
  }

  return [...new Set(names)].sort();
}

export function parseDesktopJoinCode(raw: string): Partial<WebDavSyncConfig> {
  const trimmed = raw.trim();
  const parsed = JSON.parse(trimmed) as {
    schemaVersion?: number;
    kind?: string;
    config?: Partial<WebDavSyncConfig>;
  };
  if (parsed.kind !== "writer.sync.join" || !parsed.config) {
    throw new Error("无效的 Writer 同步连接码（需为 writer.sync.join 格式）。");
  }
  return {
    provider: parsed.config.provider === "jianguoyun" ? "jianguoyun" : "webdav",
    endpoint: String(parsed.config.endpoint ?? ""),
    username: String(parsed.config.username ?? ""),
    directory: String(parsed.config.directory ?? "WriterSync"),
    spaceId: parsed.config.spaceId ?? null,
  };
}

export function buildDesktopJoinCode(config: WebDavSyncConfig): string {
  return JSON.stringify({
    schemaVersion: 1,
    kind: "writer.sync.join",
    config: {
      provider: config.provider,
      endpoint: config.endpoint.trim().replace(/\/+$/, ""),
      username: config.username.trim(),
      directory: config.directory.trim() || "WriterSync",
      spaceId: config.spaceId,
    },
  });
}

export class MobileWebDavClient {
  private readonly endpointUrl: URL;
  private readonly baseUrl: URL;
  private readonly authHeader: string;
  private readonly knownFolders = new Set<string>();

  constructor(
    config: WebDavSyncConfig,
    password: string,
    private readonly fetcher: DavFetchFn = fetch.bind(globalThis)
  ) {
    const cleanEndpoint = config.endpoint.trim().replace(/\/+$/, "");
    const parsedUrl = new URL(`${cleanEndpoint}/`);
    if (parsedUrl.protocol !== "https:") {
      throw new Error("为保护账号与文稿安全，WebDAV 地址必须使用 https:// 协议。");
    }
    this.endpointUrl = parsedUrl;
    const cleanDir = (config.directory.trim() || "WriterSync")
      .replace(/^\/+|\/+$/g, "")
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    this.baseUrl = new URL(`${cleanEndpoint}/${cleanDir}/`);
    this.authHeader = `Basic ${encodeBase64Utf8(`${config.username.trim()}:${password}`)}`;
  }

  private resolveUrl(relPath: string): URL {
    if (!relPath) return new URL(this.baseUrl.href);
    const encoded = relPath
      .split("/")
      .filter(Boolean)
      .map(encodeURIComponent)
      .join("/");
    return new URL(encoded, this.baseUrl);
  }

  private async request(
    url: URL,
    method: string,
    body?: string,
    extraHeaders?: Record<string, string>
  ): Promise<{ status: number; text: string }> {
    const headers: Record<string, string> = {
      Authorization: this.authHeader,
      ...extraHeaders,
    };
    if (body !== undefined && !headers["Content-Type"]) {
      headers["Content-Type"] =
        method === "PROPFIND"
          ? "application/xml; charset=utf-8"
          : "application/json; charset=utf-8";
    }
    const res = await this.fetcher(url.href, {
      method,
      headers,
      body,
    });
    const text = await res.text();
    return { status: res.status, text };
  }

  async get(relPath: string): Promise<string | null> {
    const res = await this.request(this.resolveUrl(relPath), "GET");
    if (res.status === 404) return null;
    if (res.status === 401 || res.status === 403) {
      throw new Error("WebDAV 认证失败（401/403），请检查账号与应用专用密码。");
    }
    if (res.status !== 200) {
      throw new Error(`WebDAV 读取失败（HTTP ${res.status}）。`);
    }
    return res.text;
  }

  async put(relPath: string, content: string): Promise<void> {
    const res = await this.request(this.resolveUrl(relPath), "PUT", content);
    if (![200, 201, 204].includes(res.status)) {
      throw new Error(`WebDAV 写入失败（HTTP ${res.status}）。`);
    }
  }

  async remove(relPath: string): Promise<void> {
    const res = await this.request(this.resolveUrl(relPath), "DELETE");
    if (![200, 204, 404].includes(res.status)) {
      throw new Error(`WebDAV 删除失败（HTTP ${res.status}）。`);
    }
  }

  async mkdir(relPath: string): Promise<void> {
    const rootSegments = this.baseUrl.pathname
      .slice(this.endpointUrl.pathname.length)
      .replace(/\/$/, "")
      .split("/")
      .filter(Boolean);

    for (let depth = 1; depth <= rootSegments.length; depth++) {
      const folderKey = `__root__:${depth}`;
      if (this.knownFolders.has(folderKey)) continue;
      const parentUrl = new URL(
        `${rootSegments.slice(0, depth).join("/")}/`,
        this.endpointUrl
      );
      const res = await this.request(parentUrl, "MKCOL");
      if (![200, 201, 204, 405].includes(res.status)) {
        if (res.status === 401 || res.status === 403) {
          throw new Error("WebDAV 认证失败，请核对用户名与应用密码。");
        }
        throw new Error(`WebDAV 创建根目录失败（HTTP ${res.status}）。`);
      }
      this.knownFolders.add(folderKey);
    }

    const parts = relPath ? relPath.split("/").filter(Boolean) : [];
    for (let depth = 1; depth <= parts.length; depth++) {
      const current = parts.slice(0, depth).join("/");
      if (this.knownFolders.has(current)) continue;
      const targetUrl = this.resolveUrl(current);
      targetUrl.pathname = `${targetUrl.pathname.replace(/\/$/, "")}/`;
      const res = await this.request(targetUrl, "MKCOL");
      if (![200, 201, 204, 405].includes(res.status)) {
        throw new Error(`WebDAV 创建目录失败（HTTP ${res.status}）。`);
      }
      this.knownFolders.add(current);
    }
  }

  async list(relPath: string): Promise<string[]> {
    const url = this.resolveUrl(relPath);
    url.pathname = `${url.pathname.replace(/\/$/, "")}/`;
    const res = await this.request(
      url,
      "PROPFIND",
      '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>',
      { Depth: "1" }
    );
    if (res.status === 404) return [];
    if (res.status === 401 || res.status === 403) {
      throw new Error("WebDAV 认证失败（401/403），请检查账号与应用密码。");
    }
    if (res.status !== 207) {
      throw new Error(`WebDAV 目录枚举失败（HTTP ${res.status}）。`);
    }
    return parseDavMultistatusNames(res.text, url);
  }

  async testConnection(): Promise<void> {
    await this.mkdir("");
    await this.list("");
    const probe = `connection-test-${Date.now()}.json`;
    const payload = '{"schemaVersion":1,"kind":"connection-test"}';
    await this.put(probe, payload);
    const echoed = await this.get(probe);
    await this.remove(probe).catch(() => undefined);
    if (echoed !== payload) {
      throw new Error("WebDAV 读写一致性校验未通过。");
    }
  }
}

function clockIncludes(a: SyncClock, b: SyncClock): boolean {
  return Object.entries(b).every(([id, n]) => (a[id] ?? 0) >= n);
}

function mergeClocks(clocks: SyncClock[]): SyncClock {
  const out: SyncClock = {};
  for (const c of clocks) {
    for (const [id, n] of Object.entries(c)) {
      out[id] = Math.max(out[id] ?? 0, n);
    }
  }
  return out;
}

function safeSyncFilePath(path: string): boolean {
  return (
    !path
      .split("/")
      .some(
        (part) =>
          part.startsWith(".") ||
          part.includes(".tmp-") ||
          part.includes(".corrupt-") ||
          [
            "agent",
            "transactions",
            "conversation.json",
            "agent-resources.json",
            "mobile-legacy",
            "mobile-reference-migration.json",
          ].includes(part)
      ) &&
    (path === "writer.json" ||
      path === "long/index.json" ||
      path === "long/chapter-notes.json" ||
      path.endsWith(".md") ||
      /^long\/ledger\/[a-zA-Z0-9_-]+\.json$/.test(path))
  );
}

function canonicalFilesHash(files: Record<string, string>): string {
  const filtered = Object.fromEntries(
    Object.entries(files)
      .filter(([p]) => safeSyncFilePath(p))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  );
  return sha256Hex(stableSyncJson(filtered));
}

export async function listRemoteSyncSpaces(
  client: MobileWebDavClient
): Promise<SyncSpaceWire[]> {
  await client.mkdir("spaces");
  const ids = await client.list("spaces");
  const spaces: SyncSpaceWire[] = [];
  for (const id of ids) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) continue;
    const raw = await client.get(`spaces/${id}/space.json`);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as SyncSpaceWire;
      if (parsed.id === id) spaces.push(parsed);
    } catch {
      // Ignore unrelated files
    }
  }
  return spaces;
}

export async function createRemoteSyncSpace(
  client: MobileWebDavClient,
  name: string
): Promise<SyncSpaceWire> {
  const space: SyncSpaceWire = {
    schemaVersion: 1,
    id: createStableId("space").replace(/[^a-zA-Z0-9_-]/g, "_"),
    name: name.trim() || "Writer 双端同步空间",
    createdAt: new Date().toISOString(),
  };
  await client.mkdir(`spaces/${space.id}`);
  await client.put(`spaces/${space.id}/space.json`, stableSyncJson(space));
  return space;
}

async function readPackObject(
  client: MobileWebDavClient,
  spaceId: string,
  ref: SyncFileRef,
  packCache: Map<string, Record<string, string>>
): Promise<string> {
  let pack = packCache.get(ref.pack);
  if (!pack) {
    const raw = await client.get(
      `spaces/${spaceId}/objects/${ref.pack.slice(0, 2)}/${ref.pack}.json`
    );
    if (!raw || sha256Hex(raw) !== ref.pack) {
      throw new Error("远端同步对象包哈希校验失败。");
    }
    const parsed = JSON.parse(raw) as {
      schemaVersion: number;
      files: Record<string, string>;
    };
    pack = parsed.files;
    packCache.set(ref.pack, pack);
  }
  const content = pack[ref.hash];
  if (content === undefined || sha256Hex(content) !== ref.hash) {
    throw new Error("远端同步文件哈希不匹配。");
  }
  return content;
}

async function uploadPackObjects(
  client: MobileWebDavClient,
  spaceId: string,
  contents: string[],
  knownRefs: Map<string, SyncFileRef>
): Promise<Map<string, SyncFileRef>> {
  const refs = new Map(knownRefs);
  let batch: Record<string, string> = {};
  let batchBytes = 0;

  const flush = async () => {
    const hashes = Object.keys(batch);
    if (hashes.length === 0) return;
    const text = stableSyncJson({ schemaVersion: 1, files: batch });
    const packHash = sha256Hex(text);
    const objDir = `spaces/${spaceId}/objects/${packHash.slice(0, 2)}`;
    const objPath = `${objDir}/${packHash}.json`;
    const existing = await client.get(objPath);
    if (existing !== null && sha256Hex(existing) !== packHash) {
      throw new Error("云端已有内容包损坏，已停止同步，未覆盖原件。");
    }
    if (existing === null) {
      await client.mkdir(objDir);
      await client.put(objPath, text);
      const verified = await client.get(objPath);
      if (!verified || sha256Hex(verified) !== packHash) {
        throw new Error("上传同步内容包读回校验失败。");
      }
    }
    for (const h of hashes) {
      refs.set(h, { hash: h, pack: packHash });
    }
    batch = {};
    batchBytes = 0;
  };

  for (const content of contents) {
    const h = sha256Hex(content);
    if (refs.has(h) || batch[h] !== undefined) continue;
    if (batchBytes + content.length > 512_000) {
      await flush();
    }
    batch[h] = content;
    batchBytes += content.length;
  }
  await flush();
  return refs;
}

function commitGroupFolder(sequence: number): string {
  return String(Math.floor((sequence - 1) / 256)).padStart(10, "0");
}

async function loadRemoteDeviceCommits(
  client: MobileWebDavClient,
  spaceId: string
): Promise<Array<{ deviceId: string; hash: string; commit: SyncCommitWire }>> {
  const devicesRoot = `spaces/${spaceId}/devices`;
  const deviceIds = await client.list(devicesRoot);
  const loaded: Array<{
    deviceId: string;
    hash: string;
    commit: SyncCommitWire;
  }> = [];

  for (const devId of deviceIds) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(devId)) continue;
    const headRaw = await client.get(`${devicesRoot}/${devId}/head.json`);
    const invalid = new Error("设备同步记录损坏或校验失败，请在桌面端检查同步历史。");
    if (headRaw === null) {
      if ((await client.list(`${devicesRoot}/${devId}/commits`)).length) throw invalid;
      continue;
    }
    const head = parseSyncRecord(headRaw);
    if (
      head?.schemaVersion !== 1 ||
      typeof head.hash !== "string" || !/^[a-f0-9]{64}$/.test(head.hash) ||
      !Number.isSafeInteger(head.sequence) || head.sequence < 1
    ) throw invalid;
    const commitPath = `${devicesRoot}/${devId}/commits/${commitGroupFolder(head.sequence)}/${String(head.sequence).padStart(12, "0")}-${head.hash}.json`;
    const commitRaw = await client.get(commitPath);
    if (!commitRaw || sha256Hex(commitRaw) !== head.hash) throw invalid;
    const commit: SyncCommitWire = parseSyncRecord(commitRaw);
    if (
      commit?.schemaVersion !== 1 || commit.spaceId !== spaceId ||
      commit.deviceId !== devId || commit.sequence !== head.sequence ||
      !commit.items || typeof commit.items !== "object" || Array.isArray(commit.items) ||
      Object.entries(commit.items).some(([key, rev]) => !rev || key !== `${rev.kind}:${rev.id}`)
    ) throw invalid;
    loaded.push({ deviceId: devId, hash: head.hash, commit });
  }
  return loaded;
}

function parseSyncRecord(raw: string) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export interface BidirectionalSyncResult {
  nextBooks: MobileBookProject[];
  nextMaterials: MaterialItem[];
  nextSkills: SkillItem[];
  nextSyncState: SyncStateSnapshot;
  logEntry: SyncLogEntry;
}

export async function runBidirectionalWebDavSync(params: {
  client: MobileWebDavClient;
  books: MobileBookProject[];
  materials?: MaterialItem[];
  skills?: SkillItem[];
  syncState: SyncStateSnapshot;
  passwordAvailable: boolean;
}): Promise<BidirectionalSyncResult> {
  const { client, books, syncState } = params;
  const currentMaterials = params.materials ?? [];
  const currentSkills = params.skills ?? [];
  const config = syncState.config;
  if (!config || !config.spaceId) {
    throw new Error("请先配置 WebDAV 地址并选择或创建同步空间。");
  }

  const spaceId = config.spaceId;
  const deviceId = syncState.deviceId;
  const packCache = new Map<string, Record<string, string>>();

  const remoteDevices = await loadRemoteDeviceCommits(client, spaceId);
  const myRemote = remoteDevices.find((d) => d.deviceId === deviceId);
  const baseSequence = Math.max(
    syncState.sequence,
    myRemote?.commit.sequence ?? 0
  );

  const remoteRevisionsByKey = new Map<
    string,
    Array<{ deviceName: string; revision: SyncRevisionWire }>
  >();
  const knownFileRefs = new Map<string, SyncFileRef>();

  for (const { commit } of remoteDevices) {
    for (const [key, rev] of Object.entries(commit.items)) {
      const list = remoteRevisionsByKey.get(key) ?? [];
      list.push({ deviceName: commit.deviceName, revision: rev });
      remoteRevisionsByKey.set(key, list);
      for (const ref of Object.values(rev.files ?? {})) {
        knownFileRefs.set(ref.hash, ref);
      }
    }
  }

  const localOnlyMysteryBooks = books.filter(
    (b) => b.syncKind === "mystery-local"
  );
  const nextBooksMap = new Map<string, MobileBookProject>();
  for (const book of books) {
    if (book.syncKind === "long-book" || book.syncKind === "book") {
      nextBooksMap.set(`${book.syncKind}:${book.id}`, book);
    }
  }

  const mergedMaterialsMap = new Map<string, MaterialItem>(
    currentMaterials.map((m) => [m.id, m])
  );
  const mergedSkillsMap = new Map<string, SkillItem>(
    currentSkills.map((s) => [s.id, s])
  );

  const nextBaselines = { ...syncState.baselines };
  let pulledCount = 0;
  let pushedCount = 0;
  let conflictCount = 0;

  // 1. Pull remote `long-book`, `book` (short/script/academic), `material-library`, and `skill-library`
  for (const [key, candidates] of remoteRevisionsByKey.entries()) {
    const dominant =
      candidates.find((cand) =>
        candidates.every((other) =>
          clockIncludes(cand.revision.clock, other.revision.clock)
        )
      ) ?? candidates[candidates.length - 1];
    const remoteRev = dominant.revision;
    if (!remoteRev.files) continue;

    if (
      remoteRev.kind === "material-library" ||
      remoteRev.kind === "skill-library"
    ) {
      const baseline = nextBaselines[key];
      const remoteNewer =
        !baseline || !clockIncludes(baseline.clock, remoteRev.clock);
      if (remoteNewer) {
        const pulledFiles: Record<string, string> = {};
        for (const [path, ref] of Object.entries(remoteRev.files)) {
          pulledFiles[path] = await readPackObject(
            client,
            spaceId,
            ref,
            packCache
          );
        }
        if (remoteRev.kind === "material-library") {
          for (const mat of extractMaterialsFromSyncItem({
            id: remoteRev.id,
            title: remoteRev.title,
            files: pulledFiles,
          })) {
            mergedMaterialsMap.set(mat.id, mat);
          }
        } else {
          for (const sk of extractSkillsFromSyncItem({
            id: remoteRev.id,
            title: remoteRev.title,
            files: pulledFiles,
          })) {
            if (!mergedSkillsMap.get(sk.id)?.builtin) {
              mergedSkillsMap.set(sk.id, sk);
            }
          }
        }
        nextBaselines[key] = {
          clock: { ...remoteRev.clock },
          contentHash: canonicalFilesHash(pulledFiles),
        };
        pulledCount++;
      }
      continue;
    }

    if (remoteRev.kind !== "long-book" && remoteRev.kind !== "book") {
      continue;
    }

    const localBook = nextBooksMap.get(key);
    const baseline = nextBaselines[key];
    const remoteDominatesBaseline =
      !baseline ||
      (!clockIncludes(baseline.clock, remoteRev.clock) &&
        clockIncludes(remoteRev.clock, baseline.clock));

    const localChangedSinceBaseline = localBook
      ? !baseline ||
        canonicalFilesHash(localBook.files) !== baseline.contentHash
      : false;

    if (!localBook || (remoteDominatesBaseline && !localChangedSinceBaseline)) {
      const pulledFiles: Record<string, string> = {};
      for (const [path, ref] of Object.entries(remoteRev.files)) {
        pulledFiles[path] = await readPackObject(
          client,
          spaceId,
          ref,
          packCache
        );
      }
      const hydrated = hydrateBookFromSyncItem({
        kind: remoteRev.kind as "long-book" | "book",
        id: remoteRev.id,
        title: remoteRev.title,
        files: pulledFiles,
      });
      nextBooksMap.set(key, hydrated);
      nextBaselines[key] = {
        clock: { ...remoteRev.clock },
        contentHash: canonicalFilesHash(hydrated.files),
      };
      pulledCount++;
    } else if (
      localBook &&
      localChangedSinceBaseline &&
      (!baseline || !clockIncludes(baseline.clock, remoteRev.clock))
    ) {
      const pulledFiles: Record<string, string> = {};
      for (const [path, ref] of Object.entries(remoteRev.files)) {
        pulledFiles[path] = await readPackObject(
          client,
          spaceId,
          ref,
          packCache
        );
      }
      const conflictId = createStableId(
        localBook.spaceType === "long" ? "longbook" : "book"
      );
      const conflictTitle = `${localBook.title}（手机冲突副本）`;
      const backupFiles = { ...localBook.files };
      try {
        const mf = JSON.parse(backupFiles["writer.json"] ?? "{}");
        mf.id = conflictId;
        mf.title = conflictTitle;
        if (localBook.spaceType === "long" && backupFiles["long/index.json"]) {
          const idx = JSON.parse(backupFiles["long/index.json"]);
          idx.bookId = conflictId;
          backupFiles["long/index.json"] = JSON.stringify(idx, null, 2);
        }
        backupFiles["writer.json"] = JSON.stringify(mf, null, 2);
      } catch {
        // Keep raw backup files
      }
      const backupBook: MobileBookProject = {
        ...localBook,
        id: conflictId,
        title: conflictTitle,
        files: backupFiles,
      };
      nextBooksMap.set(`${backupBook.syncKind}:${backupBook.id}`, backupBook);

      const remoteBook = hydrateBookFromSyncItem({
        kind: remoteRev.kind as "long-book" | "book",
        id: remoteRev.id,
        title: remoteRev.title,
        files: pulledFiles,
      });
      nextBooksMap.set(key, remoteBook);
      nextBaselines[key] = {
        clock: { ...remoteRev.clock },
        contentHash: canonicalFilesHash(remoteBook.files),
      };
      conflictCount++;
    }
  }

  // 2. Prepare outgoing commit items (including preserved Desktop libraries/groups/model-configs)
  const commitItems: Record<string, SyncRevisionWire> = {};
  for (const [key, candidates] of remoteRevisionsByKey.entries()) {
    const latest = candidates[candidates.length - 1].revision;
    if (latest.kind !== "long-book" && latest.kind !== "book") {
      commitItems[key] = latest;
    }
  }

  const allUploadContents: string[] = [];
  const itemsToPublish: Array<{
    key: string;
    kind: "long-book" | "book" | "material-library" | "skill-library";
    id: string;
    title: string;
    safeFiles: Record<string, string>;
    changed: boolean;
  }> = [];

  for (const [key, book] of nextBooksMap.entries()) {
    if (book.syncKind !== "long-book" && book.syncKind !== "book") continue;
    const safeFiles = Object.fromEntries(
      Object.entries(book.files).filter(([p]) => safeSyncFilePath(p))
    );
    const currentHash = canonicalFilesHash(safeFiles);
    const baseline = nextBaselines[key];
    const changed = !baseline || baseline.contentHash !== currentHash;
    itemsToPublish.push({
      key,
      kind: book.syncKind,
      id: book.id,
      title: book.title,
      safeFiles,
      changed,
    });
    if (changed) {
      allUploadContents.push(...Object.values(safeFiles));
    }
  }

  const nextMaterialsList = [...mergedMaterialsMap.values()];
  const nextSkillsList = [...mergedSkillsMap.values()];

  const matLibItem = buildMaterialLibrarySyncItem(nextMaterialsList);
  if (matLibItem) {
    const mKey = `${matLibItem.kind}:${matLibItem.id}`;
    const mHash = canonicalFilesHash(matLibItem.files);
    const mChanged =
      !nextBaselines[mKey] || nextBaselines[mKey].contentHash !== mHash;
    itemsToPublish.push({
      key: mKey,
      kind: "material-library",
      id: matLibItem.id,
      title: matLibItem.title,
      safeFiles: matLibItem.files,
      changed: mChanged,
    });
    if (mChanged) {
      allUploadContents.push(...Object.values(matLibItem.files));
    }
  }

  const skillLibItem = buildSkillLibrarySyncItem(nextSkillsList);
  if (skillLibItem) {
    const sKey = `${skillLibItem.kind}:${skillLibItem.id}`;
    const sHash = canonicalFilesHash(skillLibItem.files);
    const sChanged =
      !nextBaselines[sKey] || nextBaselines[sKey].contentHash !== sHash;
    itemsToPublish.push({
      key: sKey,
      kind: "skill-library",
      id: skillLibItem.id,
      title: skillLibItem.title,
      safeFiles: skillLibItem.files,
      changed: sChanged,
    });
    if (sChanged) {
      allUploadContents.push(...Object.values(skillLibItem.files));
    }
  }

  let nextSequence = baseSequence;
  if (itemsToPublish.some((it) => it.changed)) {
    const uploadedRefs = await uploadPackObjects(
      client,
      spaceId,
      allUploadContents,
      knownFileRefs
    );

    for (const entry of itemsToPublish) {
      const remoteClocks = (remoteRevisionsByKey.get(entry.key) ?? []).map(
        (c) => c.revision.clock
      );
      const baseClock = mergeClocks([
        nextBaselines[entry.key]?.clock ?? {},
        ...remoteClocks,
      ]);

      if (entry.changed) {
        const bumpedClock: SyncClock = {
          ...baseClock,
          [deviceId]: (baseClock[deviceId] ?? 0) + 1,
        };
        const fileRefs: Record<string, SyncFileRef> = {};
        for (const [path, content] of Object.entries(entry.safeFiles)) {
          const h = sha256Hex(content);
          const ref = uploadedRefs.get(h) ?? knownFileRefs.get(h);
          if (!ref) {
            throw new Error(`同步文件缺少对象包引用：${path}`);
          }
          fileRefs[path] = ref;
        }
        commitItems[entry.key] = {
          kind: entry.kind,
          id: entry.id,
          title: entry.title,
          clock: bumpedClock,
          files: fileRefs,
        };
        nextBaselines[entry.key] = {
          clock: bumpedClock,
          contentHash: canonicalFilesHash(entry.safeFiles),
        };
        pushedCount++;
      } else {
        const existingRemote = remoteRevisionsByKey
          .get(entry.key)
          ?.at(-1)?.revision;
        if (existingRemote) {
          commitItems[entry.key] = existingRemote;
        }
      }
    }

    nextSequence = baseSequence + 1;
    const receipts: Record<string, string> = {};
    for (const dev of remoteDevices) {
      if (dev.deviceId !== deviceId) {
        receipts[dev.deviceId] = dev.hash;
      }
    }
    const commit: SyncCommitWire = {
      schemaVersion: 1,
      spaceId,
      deviceId,
      deviceName: config.deviceName.trim() || "Writer Android",
      sequence: nextSequence,
      createdAt: new Date().toISOString(),
      items: commitItems,
      receipts,
    };
    const commitText = stableSyncJson(commit);
    const commitHash = sha256Hex(commitText);
    const devRoot = `spaces/${spaceId}/devices/${deviceId}`;
    const groupDir = `${devRoot}/commits/${commitGroupFolder(nextSequence)}`;
    const commitPath = `${groupDir}/${String(nextSequence).padStart(12, "0")}-${commitHash}.json`;

    await client.mkdir(groupDir);
    await client.put(commitPath, commitText);
    const verifyCommit = await client.get(commitPath);
    if (verifyCommit !== commitText) {
      throw new Error("同步提交记录读回校验失败。");
    }
    await client.put(
      `${devRoot}/head.json`,
      stableSyncJson({
        schemaVersion: 1,
        hash: commitHash,
        sequence: nextSequence,
      })
    );
  }

  const nowIso = new Date().toISOString();
  const logEntry: SyncLogEntry = {
    id: createStableId("synclog"),
    at: nowIso,
    summary:
      pulledCount === 0 && pushedCount === 0 && conflictCount === 0
        ? "双端作品与资料库均已一致"
        : `拉取 ${pulledCount} 项 · 推送 ${pushedCount} 项${conflictCount > 0 ? ` · 冲突副本保护 ${conflictCount} 部` : ""}`,
    pulledCount,
    pushedCount,
    conflictCount,
  };

  const nextSyncState: SyncStateSnapshot = {
    ...syncState,
    hasPassword: params.passwordAvailable,
    sequence: nextSequence,
    lastSyncedAt: nowIso,
    baselines: nextBaselines,
    logs: [logEntry, ...syncState.logs].slice(0, 20),
  };

  const sortedBooks = [...nextBooksMap.values(), ...localOnlyMysteryBooks].sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt)
  );

  return {
    nextBooks: sortedBooks,
    nextMaterials: nextMaterialsList,
    nextSkills: nextSkillsList,
    nextSyncState,
    logEntry,
  };
}

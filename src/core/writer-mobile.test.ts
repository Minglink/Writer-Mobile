import { describe, expect, it } from "vitest";
import desktopMobileFixtureJson from "./fixtures/device-sync-mobile.json";
import {
  assembleCoWriteContext,
  callCustomModelText,
  executeCoWriteTurn,
} from "./ai-client";
import {
  appendAcademicReferenceCard,
  appendBookUnit,
  appendLongCharacterCard,
  appendLongStoryPlot,
  appendLongWorldbuildingItem,
  buildBookTreeNodes,
  buildMaterialLibrarySyncItem,
  buildSkillLibrarySyncItem,
  countBookTotalWords,
  createMobileBook,
  extractMaterialsFromSyncItem,
  extractSkillsFromSyncItem,
  hydrateBookFromSyncItem,
  resolveEditorPosition,
  searchAcrossBook,
  updateBookFileAtomic,
} from "./book-factory";
import {
  decodeBase64Utf8,
  encodeBase64Utf8,
  sha256Hex,
  stableSyncJson,
  storageKey,
} from "./crypto";
import { createDiffProposal, evaluateProseGuardrails } from "./diff-guard";
import { BUILTIN_STARTER_SKILLS, WRITERS_ROOM_ROLES } from "./genres";
import {
  computeImitationOverlapRatio,
  extractCharactersFromBook,
  generateStructuredBrainholes,
  runManuscriptAudit,
} from "./studios-and-audit";
import { DEFAULT_APPEARANCE_SETTINGS, resolveThemeTokens } from "./theme";
import type {
  MaterialItem,
  SkillItem,
  SyncStateSnapshot,
  WebDavSyncConfig,
} from "./types";
import {
  bindSyncSpace,
  buildDesktopJoinCode,
  createRemoteSyncSpace,
  listRemoteSyncSpaces,
  MobileWebDavClient,
  parseDesktopJoinCode,
  runBidirectionalWebDavSync,
} from "./webdav-sync";

function createInMemoryWebDavServer() {
  const files = new Map<string, string>();
  const dirs = new Set<string>(["/dav", "/dav/WriterSync"]);

  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.toString());
    const method = (init?.method ?? "GET").toUpperCase();
    const pathname = decodeURIComponent(url.pathname).replace(/\/+$/, "") || "/";

    const auth =
      (init?.headers as Record<string, string> | undefined)?.Authorization ?? "";
    if (!auth.startsWith("Basic ")) {
      return new Response("Unauthorized", { status: 401 });
    }

    if (method === "MKCOL") {
      dirs.add(pathname);
      return new Response("", { status: 201 });
    }

    if (method === "PUT") {
      const parent = pathname.slice(0, pathname.lastIndexOf("/")) || "/";
      if (!dirs.has(parent)) {
        return new Response("Conflict", { status: 409 });
      }
      files.set(pathname, String(init?.body ?? ""));
      return new Response("", { status: 201 });
    }

    if (method === "GET") {
      if (!files.has(pathname)) {
        return new Response("Not Found", { status: 404 });
      }
      return new Response(files.get(pathname)!, { status: 200 });
    }

    if (method === "DELETE") {
      files.delete(pathname);
      return new Response("", { status: 204 });
    }

    if (method === "PROPFIND") {
      if (!dirs.has(pathname)) {
        return new Response("Not Found", { status: 404 });
      }
      const prefix = `${pathname}/`;
      const children = new Set<string>();
      for (const d of dirs) {
        if (d.startsWith(prefix)) {
          const rest = d.slice(prefix.length);
          if (rest && !rest.includes("/")) children.add(`${d}/`);
        }
      }
      for (const f of files.keys()) {
        if (f.startsWith(prefix)) {
          const rest = f.slice(prefix.length);
          if (rest && !rest.includes("/")) children.add(f);
        }
      }

      const responsesXml = [
        `<d:response><d:href>${encodeURI(pathname)}/</d:href><d:propstat><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`,
        ...[...children].map(
          (c) =>
            `<d:response><d:href>${c
              .split("/")
              .map(encodeURIComponent)
              .join("/")}</d:href><d:propstat><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`
        ),
      ].join("");

      const xml = `<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:">${responsesXml}</d:multistatus>`;
      return new Response(xml, { status: 207 });
    }

    return new Response("Method Not Allowed", { status: 405 });
  };

  return { fetcher, files, dirs };
}

describe("crypto & Desktop hash parity", () => {
  it("matches NIST FIPS 180-4 SHA-256 vectors across empty, ASCII, multi-block, and UTF-8 Chinese prose", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    expect(
      sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")
    ).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
    );
    const chinese = "亥时三刻，归墟外海的黑潮比往日涨高了三尺。";
    const h = sha256Hex(chinese);
    expect(h).toHaveLength(64);
    expect(storageKey(chinese)).toBe(h.slice(0, 32));
  });

  it("round-trips UTF-8 Base64 and deterministic stableSyncJson", () => {
    const original = "user@example.test:密码_Writer_2026";
    expect(decodeBase64Utf8(encodeBase64Utf8(original))).toBe(original);
    expect(stableSyncJson({ b: 2, a: 1, c: undefined })).toBe('{"a":1,"b":2}');
  });
});

describe("theme presets & five-space deep structure factory", () => {
  it("derives light paper (#F6F1E4) and dark charcoal (#1B1A18) tokens accurately", () => {
    const light = resolveThemeTokens({
      ...DEFAULT_APPEARANCE_SETTINGS,
      mode: "light",
      presetId: "writer",
    });
    const dark = resolveThemeTokens({
      ...DEFAULT_APPEARANCE_SETTINGS,
      mode: "dark",
      presetId: "writer",
    });
    expect(light.surfaceMain).toBe("#F6F1E4");
    expect(dark.surfaceMain).toBe("#1B1A18");
    expect(dark.textPrimary).toBe("#C8C2B6");
    expect(dark.neutralSolidContrast).toBe("#17191C");
  });

  it("按书恢复章节和页签，目标被移除时回到正文，建树时无需逐章读正文", () => {
    const book = createMobileBook({ spaceType: "long", title: "渡口", genre: "仙侠" });
    const second = appendBookUnit(book, "潮声");
    let reads = 0;
    const nodes = buildBookTreeNodes({
      ...second.nextBook,
      files: new Proxy(second.nextBook.files, {
        get(target, key: string) {
          if (key.endsWith("/body.md")) reads++;
          return target[key];
        },
      }),
    });
    const saved = { nodeId: second.createdNodeId, tabKey: "card" };
    const restored = resolveEditorPosition(nodes, saved);
    expect(restored.node?.title).toBe("潮声");
    expect(restored.tab?.key).toBe("card");
    expect(reads).toBe(0);
    expect(restored.node?.subtitle).toBe("0 字");
    expect(reads).toBe(1);
    expect(resolveEditorPosition(nodes, { ...saved, tabKey: "gone" }).tab?.key).toBe("body");
    expect(resolveEditorPosition(buildBookTreeNodes(book), saved).tab?.key).toBe("body");
    expect(resolveEditorPosition([], saved).node).toBeNull();
  });

  it("creates all 5 creative spaces, mutates deep Long/Academic/Mystery structures, and runs full-book search", () => {
    let longBook = createMobileBook({
      spaceType: "long",
      title: "剑问归墟",
      genre: "仙侠",
      channel: "male",
      pacingMode: "fanqie",
      tropes: ["系统", "杀伐果断"],
    });
    expect(longBook.syncKind).toBe("long-book");
    expect(longBook.files["writer.json"]).toContain('"writer.long-book"');
    expect(longBook.files["long/index.json"]).toContain('"file_long-book-line"');

    // Deep mutations: chapter + character (major_supporting) + worldbuilding item + storyPlot
    longBook = appendBookUnit(longBook, "第二章 暗礁").nextBook;
    longBook = appendLongCharacterCard(
      longBook,
      "赵德柱",
      "major_supporting"
    ).nextBook;
    const wbNode = buildBookTreeNodes(longBook).find((n) =>
      n.id.startsWith("wb:")
    )!;
    const wbRes = appendLongWorldbuildingItem(
      longBook,
      wbNode.id.slice(3),
      "避水铜钱禁制"
    );
    longBook = wbRes.nextBook;
    longBook = appendLongStoryPlot(longBook, "夜探老蚌海沟").nextBook;

    const tree = buildBookTreeNodes(longBook);
    expect(tree.filter((n) => n.stage === "worldbuilding").length).toBe(7);
    expect(tree.filter((n) => n.stage === "manuscript").length).toBe(2);
    expect(tree.some((n) => n.title === "赵德柱")).toBe(true);
    expect(tree.some((n) => n.title.includes("夜探老蚌海沟"))).toBe(true);

    // Optimistic SHA-256 lock + bodyStatus update
    const ch1Node = tree.find((n) => n.stage === "manuscript")!;
    const conflict = updateBookFileAtomic(
      longBook,
      ch1Node.primaryPath,
      "新正文",
      sha256Hex("wrong-base")
    );
    expect(conflict.ok).toBe(false);

    const validSha = sha256Hex(longBook.files[ch1Node.primaryPath] ?? "");
    const updated = updateBookFileAtomic(
      longBook,
      ch1Node.primaryPath,
      "陆沉握紧避水铜钱潜入三十丈黑潮",
      validSha
    );
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      longBook = updated.nextBook;
      expect(countBookTotalWords(longBook)).toBe(15);
      const parsedIdx = JSON.parse(longBook.files["long/index.json"]);
      expect(parsedIdx.chapters[0].bodyStatus).toBe("written");
    }

    // Full-book search across worldbuilding + manuscript
    const hits = searchAcrossBook(longBook, "避水铜钱");
    expect(hits.length).toBeGreaterThanOrEqual(2);

    // Academic space + CiteKey reference card
    let academicBook = createMobileBook({
      spaceType: "academic",
      title: "长篇叙事记忆一致性研究",
      genre: "计算机与工程论文",
    });
    expect(academicBook.syncKind).toBe("book");
    academicBook = appendAcademicReferenceCard(academicBook, {
      citeKey: "zhang2026ledger",
      title: "Narrative Continuity Ledgers",
      cardType: "literature",
    }).nextBook;
    academicBook = appendBookUnit(academicBook, "相关工作与形式化定义").nextBook;
    expect(
      buildBookTreeNodes(academicBook).some((n) =>
        n.title.includes("zhang2026ledger")
      )
    ).toBe(true);

    // Short, Script, and Mystery spaces
    let shortBook = createMobileBook({
      spaceType: "short",
      title: "午夜当铺",
      genre: "悬疑脑洞",
      pacingMode: "viral_short",
    });
    shortBook = appendBookUnit(shortBook, "第二节 契约反噬").nextBook;
    expect(shortBook.syncKind).toBe("book");

    let scriptBook = createMobileBook({
      spaceType: "script",
      title: "逆命短剧",
      genre: "重生复仇",
    });
    scriptBook = appendBookUnit(scriptBook, "第二集 当众退婚").nextBook;
    expect(scriptBook.syncKind).toBe("book");

    let mysteryBook = createMobileBook({
      spaceType: "mystery",
      title: "孤馆雪夜录",
      genre: "硬核推理",
    });
    expect(mysteryBook.syncKind).toBe("mystery-local");
    mysteryBook = appendBookUnit(mysteryBook, "沈管事").nextBook;
    expect(
      buildBookTreeNodes(mysteryBook).some((n) => n.title.includes("沈管事"))
    ).toBe(true);
  });
});

describe("Writers' Room 6-Role Sandbox, Guardrails & Studios", () => {
  it("exposes all Writers' Room roles and strips global truth/secrets in scene_actor Blind Sandbox", () => {
    expect(WRITERS_ROOM_ROLES.map((r) => r.id)).toEqual([
      "coordinator",
      "plot_architect",
      "scene_actor",
      "chapter_writer",
      "prose_auditor",
      "continuity_recorder",
      "continuity_reviewer",
    ]);

    let book = createMobileBook({
      spaceType: "long",
      title: "盲演防泄底测试",
      genre: "悬疑灵异",
    });
    book = updateBookFileAtomic(
      book,
      "long/plot/book-line.md",
      "终局底牌：掌门玄微子实为域外天魔夺舍。"
    ).ok
      ? (updateBookFileAtomic(
          book,
          "long/plot/book-line.md",
          "终局底牌：掌门玄微子实为域外天魔夺舍。"
        ) as any).nextBook
      : book;

    const added = appendBookUnit(book, "第二章 真相揭秘");
    book = added.nextBook;
    const ch2Upd = updateBookFileAtomic(
      book,
      added.primaryPath,
      "第二章揭晓：玄微子露出天魔真身！"
    );
    if (ch2Upd.ok) book = ch2Upd.nextBook;

    const ch1Node = buildBookTreeNodes(book).find(
      (n) => n.stage === "manuscript" && n.title === "第一章"
    )!;

    // Normal coordinator sees book-line, never sees future chapter 2
    const coordCtx = assembleCoWriteContext({
      book,
      targetPath: ch1Node.primaryPath,
      agentRole: "coordinator",
      mountedSkills: [BUILTIN_STARTER_SKILLS[0]],
      mountedMaterials: [],
    });
    expect(coordCtx).toContain("当前处于第 1 章时间点");
    expect(coordCtx).not.toContain("露出天魔真身");

    // scene_actor Blind Sandbox physically strips AGENTS.md and book-line.md!
    const blindCtx = assembleCoWriteContext({
      book,
      targetPath: ch1Node.primaryPath,
      agentRole: "scene_actor",
      mountedSkills: [],
      mountedMaterials: [],
    });
    expect(blindCtx).toContain("他者盲演沙盒已激活");
    expect(blindCtx).not.toContain("域外天魔夺舍");
    expect(blindCtx).not.toContain("露出天魔真身");
  });

  it("enforces 0-Token Numeric Conservation Lock, Manuscript De-AI Audit, and 4-gram Imitation Overlap", () => {
    const orig =
      "千钧一发之际，他在 22:35 押上了最后的 50两银子与 500ml 灵液。";
    const equivalentRewrite =
      "危机迫在眉睫，他在二十二点三十五分押上了最后的五十两与 500毫升灵液。";
    expect(evaluateProseGuardrails(orig, equivalentRewrite, true).passed).toBe(
      true
    );

    const badRewrite = "好的，这是修改后的版本：\n“他在夜里押上了全部家当。";
    const badCheck = evaluateProseGuardrails(orig, badRewrite, true);
    expect(badCheck.passed).toBe(false);
    expect(badCheck.numericConservationPassed).toBe(false);
    expect(badCheck.quoteBalancePassed).toBe(false);
    expect(badCheck.metaLeakPassed).toBe(false);

    const proposal = createDiffProposal({
      bookId: "b1",
      targetPath: "long/chapters/x/body.md",
      targetTitle: "第一章",
      summary: "精修对白",
      originalText: "甲行\n乙行",
      proposedText: "甲行\n丙行",
      isRewrite: true,
    });
    expect(proposal.additions).toBe(1);
    expect(proposal.deletions).toBe(1);

    // 0-Token Manuscript De-AI Audit
    const clicheDraft = [
      "“这一战避无可避。陆沉嘴角勾起一抹冷笑，空气仿佛凝固，总而言之命运的齿轮开始转动。",
      "",
      "陆沉握紧断剑。",
      "",
      "陆沉踏前一步。",
      "",
      "陆沉挥剑斩落。",
    ].join("\n");
    const audit = runManuscriptAudit(clicheDraft);
    expect(audit.score).toBeLessThan(85);
    expect(audit.issues.some((i) => i.category === "ai_cliche")).toBe(true);
    expect(audit.issues.some((i) => i.category === "quote_unclosed")).toBe(true);
    expect(audit.issues.some((i) => i.category === "repeated_opener")).toBe(
      true
    );

    // 4-gram Imitation Overlap Check
    const sample = "风雪压低了残破的酒旗，少年把最后一枚铜钱按在柜台上。";
    const copied = "风雪压低了残破的酒旗，青年把最后一枚铜钱按在木桌上。";
    const fresh = "檐角冰棱寸寸欲裂，沈砚指尖抵住裂纹斑驳的算筹，一言不发。";
    expect(computeImitationOverlapRatio(sample, copied).percent).toBeGreaterThan(
      35
    );
    expect(computeImitationOverlapRatio(sample, fresh).percent).toBe(0);

    // Brainhole & Character Theater helpers
    const cards = generateStructuredBrainholes("替宗门守废脉", "仙侠");
    expect(cards).toHaveLength(3);
    const chars = extractCharactersFromBook(
      appendLongCharacterCard(
        createMobileBook({ spaceType: "long", title: "测试", genre: "仙侠" }),
        "沈砚"
      ).nextBook
    );
    expect(chars.some((c) => c.name === "沈砚")).toBe(true);
  });
});

describe("WebDAV device-sync interoperability (Books + Libraries + Desktop Fixtures)", () => {
  it.each(["head", "commit", "pack"] as const)("远端 %s 损坏时不会发布新版本", async (part) => {
    const server = createInMemoryWebDavServer();
    const config: WebDavSyncConfig = {
      provider: "webdav",
      endpoint: "https://dav.example.test/dav",
      username: "test",
      directory: "WriterSync",
      spaceId: "space_test",
      deviceName: "测试设备",
    };
    const params = {
      client: new MobileWebDavClient(config, "placeholder_pw", server.fetcher),
      books: [createMobileBook({ spaceType: "long", title: "测试", genre: "仙侠" })],
      syncState: {
        config, deviceId: "one", hasPassword: true, sequence: 0,
        lastSyncedAt: null, baselines: {}, logs: [],
      },
      passwordAvailable: true,
    };
    await runBidirectionalWebDavSync(params);
    for (const path of server.files.keys()) {
      if (part === "pack" && path.includes("/devices/")) server.files.delete(path);
      if (path.includes({ head: "/head.json", commit: "/commits/", pack: "/objects/" }[part])) {
        server.files.set(path, "{");
      }
    }
    const before = new Map(server.files);
    await expect(runBidirectionalWebDavSync({
      ...params, syncState: { ...params.syncState, deviceId: "two" },
    })).rejects.toThrow(/校验|损坏/);
    expect(server.files).toEqual(before);
  });

  it("hydrates Desktop fixture `device-sync-mobile.json` cleanly and round-trips books + libraries", async () => {
    const desktopItems = desktopMobileFixtureJson as unknown as Array<{
      kind: "long-book" | "book";
      id: string;
      title: string;
      files: Record<string, string>;
    }>;
    expect(desktopItems).toHaveLength(3);

    for (const item of desktopItems) {
      const hydrated = hydrateBookFromSyncItem(item);
      expect(hydrated.id).toBe(item.id);
      expect(buildBookTreeNodes(hydrated).length).toBeGreaterThan(0);
    }

    const cfg: WebDavSyncConfig = {
      provider: "webdav",
      endpoint: "https://dav.example.test/dav",
      username: "author@example.test",
      directory: "WriterSync",
      spaceId: "space_01",
      deviceName: "Writer Android",
    };
    const parsed = parseDesktopJoinCode(buildDesktopJoinCode(cfg));
    expect(parsed.endpoint).toBe("https://dav.example.test/dav");

    const server = createInMemoryWebDavServer();
    const clientA = new MobileWebDavClient(
      { ...cfg, spaceId: null },
      "placeholder_pw",
      server.fetcher
    );
    await clientA.testConnection();
    const createdSpace = await createRemoteSyncSpace(clientA, "全兼容同步空间");
    expect(
      (await listRemoteSyncSpaces(clientA)).map((s) => s.id)
    ).toContain(createdSpace.id);

    const cfgWithSpace: WebDavSyncConfig = {
      ...cfg,
      spaceId: createdSpace.id,
    };

    const mobileMaterials: MaterialItem[] = [
      {
        id: "mat_sync_01",
        title: "归墟海眼潮汐表",
        category: "world",
        content: "每逢朔月亥时黑潮退却三丈，露出古修士沉船。",
        tags: ["海眼"],
        updatedAt: "2026-12-04T06:00:00.000Z",
      },
    ];
    const mobileSkills: SkillItem[] = [
      ...BUILTIN_STARTER_SKILLS,
      {
        id: "sk_sync_custom_01",
        title: "冷硬短句搏杀技法",
        category: "style",
        summary: "拆书提炼的搏杀节奏",
        prompt: "搏杀段落每句不超过14字，以器物碰撞声替代形容词。",
        builtin: false,
        updatedAt: "2026-12-04T06:00:00.000Z",
      },
    ];

    const matSyncItem = buildMaterialLibrarySyncItem(mobileMaterials)!;
    const skSyncItem = buildSkillLibrarySyncItem(mobileSkills)!;
    expect(extractMaterialsFromSyncItem(matSyncItem)[0].title).toBe(
      "归墟海眼潮汐表"
    );
    expect(extractSkillsFromSyncItem(skSyncItem)[0].title).toBe(
      "冷硬短句搏杀技法"
    );

    const bookA = createMobileBook({
      spaceType: "long",
      title: "双端同步长篇",
      genre: "玄幻",
    });
    const acadA = createMobileBook({
      spaceType: "academic",
      title: "双端同步论文",
      genre: "社科论文",
    });

    const syncStateA: SyncStateSnapshot = {
      deviceId: "device_desktop_a",
      config: cfgWithSpace,
      hasPassword: true,
      sequence: 0,
      lastSyncedAt: null,
      baselines: {},
      logs: [],
    };

    const pushRes = await runBidirectionalWebDavSync({
      client: new MobileWebDavClient(
        cfgWithSpace,
        "placeholder_pw",
        server.fetcher
      ),
      books: [bookA, acadA],
      materials: mobileMaterials,
      skills: mobileSkills,
      syncState: syncStateA,
      passwordAvailable: true,
    });
    expect(pushRes.logEntry.pushedCount).toBe(4); // 2 books + 1 material-library + 1 skill-library
    const renamedDevice = bindSyncSpace(pushRes.nextSyncState, {
      ...cfgWithSpace,
      deviceName: "重命名设备",
    });
    expect(renamedDevice.baselines).toBe(pushRes.nextSyncState.baselines);
    const otherSpace = bindSyncSpace(renamedDevice, {
      ...cfgWithSpace,
      spaceId: "another_space",
    });
    expect(otherSpace.baselines).toEqual({});
    expect(otherSpace.lastSyncedAt).toBeNull();
    expect(otherSpace.sequence).toBe(0);

    // Device B pulls all 4 items cleanly!
    const syncStateB: SyncStateSnapshot = {
      deviceId: "device_android_b",
      config: { ...cfgWithSpace, deviceName: "Writer Android B" },
      hasPassword: true,
      sequence: 0,
      lastSyncedAt: null,
      baselines: {},
      logs: [],
    };
    const pullRes = await runBidirectionalWebDavSync({
      client: new MobileWebDavClient(
        syncStateB.config!,
        "placeholder_pw",
        server.fetcher
      ),
      books: [],
      materials: [],
      skills: [...BUILTIN_STARTER_SKILLS],
      syncState: syncStateB,
      passwordAvailable: true,
    });
    expect(pullRes.logEntry.pulledCount).toBe(4);
    expect(pullRes.nextBooks).toHaveLength(2);
    expect(
      pullRes.nextMaterials.some((m) => m.title === "归墟海眼潮汐表")
    ).toBe(true);
    expect(
      pullRes.nextSkills.some((s) => s.title === "冷硬短句搏杀技法")
    ).toBe(true);

    // Concurrent edit conflict protection
    const bodyPath = Object.keys(bookA.files).find((p) =>
      p.endsWith("/body.md")
    )!;
    const editedOnA = updateBookFileAtomic(
      pushRes.nextBooks.find((b) => b.id === bookA.id)!,
      bodyPath,
      "电脑端修改的正文版本"
    );
    const editedOnB = updateBookFileAtomic(
      pullRes.nextBooks.find((b) => b.id === bookA.id)!,
      bodyPath,
      "手机端离线修改的正文版本"
    );
    expect(editedOnA.ok && editedOnB.ok).toBe(true);
    if (!editedOnA.ok || !editedOnB.ok) return;

    await runBidirectionalWebDavSync({
      client: new MobileWebDavClient(
        cfgWithSpace,
        "placeholder_pw",
        server.fetcher
      ),
      books: [editedOnA.nextBook, acadA],
      materials: mobileMaterials,
      skills: mobileSkills,
      syncState: pushRes.nextSyncState,
      passwordAvailable: true,
    });

    const conflictRes = await runBidirectionalWebDavSync({
      client: new MobileWebDavClient(
        syncStateB.config!,
        "placeholder_pw",
        server.fetcher
      ),
      books: [
        editedOnB.nextBook,
        pullRes.nextBooks.find((b) => b.id === acadA.id)!,
      ],
      materials: pullRes.nextMaterials,
      skills: pullRes.nextSkills,
      syncState: pullRes.nextSyncState,
      passwordAvailable: true,
    });
    expect(conflictRes.logEntry.conflictCount).toBe(1);
    expect(
      conflictRes.nextBooks.some((b) => b.title.includes("手机冲突副本"))
    ).toBe(true);
  });
});

describe("Custom AI model client & structured Diff co-write", () => {
  it("supports OpenAI, Anthropic, Gemini protocols and produces DiffProposal", async () => {
    const book = createMobileBook({
      spaceType: "short",
      title: "夜航测试",
      genre: "悬疑脑洞",
    });
    const bodyPath = Object.keys(book.files).find((p) =>
      p.endsWith("/body.md")
    )!;
    const seeded = updateBookFileAtomic(
      book,
      bodyPath,
      "22:35，船舱里只剩下 50两银子。"
    );
    if (!seeded.ok) throw new Error("seed failed");

    const mockFetcher: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  "<proposal_summary>压紧船舱悬疑感并守恒数值</proposal_summary>\n<proposal_content>\n22:35，油灯将熄，船舱暗格里只剩下最后 50两银子。\n</proposal_content>",
              },
            },
          ],
        }),
        { status: 200 }
      );

    const turn = await executeCoWriteTurn({
      mode: "rewrite",
      agentRole: "chapter_writer",
      userInstruction: "强化氛围感",
      book: seeded.nextBook,
      targetPath: bodyPath,
      targetTitle: "第一节",
      mountedSkills: [],
      mountedMaterials: [],
      model: {
        id: "m1",
        label: "Mock OpenAI",
        provider: "Test",
        modelId: "test-model",
        api: "openai-completions",
        baseUrl: "https://api.example.test/v1",
        temperature: 0.7,
        maxTokens: 1024,
        hasApiKey: true,
        updatedAt: new Date().toISOString(),
      },
      apiKey: "placeholder_test_key",
      fetcher: mockFetcher,
    });

    expect(turn.proposal).toBeDefined();
    expect(turn.proposal?.guardrail.numericConservationPassed).toBe(true);

    const anthropicReply = await callCustomModelText({
      model: {
        id: "m2",
        label: "Claude",
        provider: "Anthropic",
        modelId: "claude-test",
        api: "anthropic-messages",
        baseUrl: "https://api.example.test",
        temperature: 0.5,
        maxTokens: 256,
        hasApiKey: true,
        updatedAt: new Date().toISOString(),
      },
      apiKey: "placeholder_key",
      systemPrompt: "sys",
      userPrompt: "hi",
      fetcher: async () =>
        new Response(
          JSON.stringify({ content: [{ type: "text", text: "连接正常" }] }),
          { status: 200 }
        ),
    });
    expect(anthropicReply).toBe("连接正常");

    const geminiReply = await callCustomModelText({
      model: {
        id: "m3",
        label: "Gemini",
        provider: "Google",
        modelId: "gemini-test",
        api: "google-generative-ai",
        baseUrl: "https://api.example.test/v1beta",
        temperature: 0.5,
        maxTokens: 256,
        hasApiKey: true,
        updatedAt: new Date().toISOString(),
      },
      apiKey: "placeholder_key",
      systemPrompt: "sys",
      userPrompt: "hi",
      fetcher: async () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Gemini正常" }] } }],
          }),
          { status: 200 }
        ),
    });
    expect(geminiReply).toBe("Gemini正常");
  });
});

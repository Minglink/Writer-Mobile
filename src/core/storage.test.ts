import { afterEach, describe, expect, it, vi } from "vitest";
import { loadPersistedState, savePersistedStateAtomic } from "./storage";
import { createAutosave } from "../state/autosave";

const disk = vi.hoisted(() => ({
  files: new Map<string, string>(),
  failMove: false,
  platform: { OS: "web" },
}));

vi.mock("react-native", () => ({ Platform: disk.platform }));
vi.mock("expo-file-system", () => ({
  Paths: { document: "test" },
  Directory: class {
    exists = true;
  },
  File: class {
    constructor(_: unknown, public name: string) {}
    get exists() {
      return disk.files.has(this.name);
    }
    async text() {
      return disk.files.get(this.name);
    }
    async write(content: string) {
      disk.files.set(this.name, content);
    }
    delete() {
      disk.files.delete(this.name);
    }
    async move(to: { name: string }) {
      if (disk.failMove && to.name.endsWith(".json")) throw new Error("写入中断");
      disk.files.set(to.name, disk.files.get(this.name)!);
      this.delete();
      this.name = to.name;
    }
  },
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  disk.files.clear();
  disk.failMove = false;
  disk.platform.OS = "web";
});

describe("本地书案保护", () => {
  it("合并键入、立即保存、过期回调与失败重试都以最新内容为准", async () => {
    disk.platform.OS = "android";
    const state = await loadPersistedState();
    vi.useFakeTimers();
    const first = Promise.withResolvers<void>();
    const report = vi.fn();
    const write = vi.fn<typeof savePersistedStateAtomic>()
      .mockReturnValueOnce(first.promise)
      .mockRejectedValueOnce(new Error("空间不足"))
      .mockResolvedValueOnce(undefined);
    const queue = createAutosave(write, report);
    queue.schedule(state);
    queue.schedule({ ...state, activeBookId: null });
    await vi.advanceTimersByTimeAsync(220);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0].activeBookId).toBeNull();
    queue.schedule(state);
    first.resolve();
    await first.promise;
    expect(report).not.toHaveBeenCalledWith("saved");
    await queue.flush();
    expect(report).toHaveBeenLastCalledWith("failed");
    await queue.flush();
    expect(report).toHaveBeenLastCalledWith("saved");
    expect(write).toHaveBeenLastCalledWith(state);
    await vi.runAllTimersAsync();
    expect(write).toHaveBeenCalledTimes(3);
  });

  it("旧版书案无需续写位置，保存新位置后重开能读回", async () => {
    disk.platform.OS = "android";
    const state = await loadPersistedState();
    expect(state.editorByBookId).toBeUndefined();
    const position = { [state.books[0].id]: { nodeId: "chapter:2", tabKey: "card" } };
    await savePersistedStateAtomic({ ...state, editorByBookId: position });
    expect((await loadPersistedState()).editorByBookId).toEqual(position);
  });

  it.each(["", "{", "{}", '{"schemaVersion":2,"books":[]}'])(
    "读取异常数据时不回写示例书 (%s)",
    async (raw) => {
      const setItem = vi.fn();
      vi.stubGlobal("localStorage", { getItem: () => raw, setItem });
      await expect(loadPersistedState()).rejects.toThrow();
      expect(setItem).not.toHaveBeenCalled();
    }
  );

  it("原生替换中断后仍能打开上一次保存，重试成功后读到最新内容", async () => {
    disk.platform.OS = "android";
    const sample = await loadPersistedState();
    const latest = { ...sample, books: [], activeBookId: null };
    disk.failMove = true;
    await expect(savePersistedStateAtomic(latest)).rejects.toThrow("写入中断");
    disk.failMove = false;
    expect((await loadPersistedState()).books).toEqual(sample.books);
    await savePersistedStateAtomic(latest);
    expect((await loadPersistedState()).books).toEqual([]);
    expect([...disk.files.keys()].filter((name) => name.includes(".tmp"))).toEqual([]);
  });
});

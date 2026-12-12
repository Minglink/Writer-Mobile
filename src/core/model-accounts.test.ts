import { describe, expect, it } from "vitest";
import {
  changeAccountStatus,
  filterAccounts,
  resolveAccount,
} from "./model-accounts";
import type { CustomModelConfig } from "./types";

const primary: CustomModelConfig = {
  id: "one",
  label: "主笔",
  provider: "Demo",
  modelId: "writer",
  api: "openai-completions",
  baseUrl: "https://example.test/v1",
  hasApiKey: true,
  temperature: 0.7,
  maxTokens: 4096,
  updatedAt: "2026-01-01",
};
const backup = {
  ...primary,
  id: "two",
  label: "备选",
  group: "短篇",
  note: "校稿",
};
const state = { models: [primary, backup], defaultModelId: primary.id };

describe("本机模型账号", () => {
  it("旧配置保持默认，同平台同模型按账号 ID 区分", () => {
    expect(resolveAccount(state)).toBe(primary);
    expect(resolveAccount(state, backup.id)).toBe(backup);
    expect(resolveAccount(state, "unknown")).toBeUndefined();
  });

  it("停用后不将书稿发送到其他账号", () => {
    const next = changeAccountStatus(state, primary.id, "disabled");
    expect(next.defaultModelId).toBeNull();
    expect(resolveAccount(next)).toBeUndefined();
    expect(resolveAccount(next, primary.id)).toBeUndefined();
    expect(resolveAccount(next, backup.id)).toBe(backup);
    expect(filterAccounts(next.models, "disabled", "DEMO", "")).toHaveLength(1);
  });

  it("回收站独立筛选并阻止直接调用，恢复需手动启用", () => {
    const next = changeAccountStatus(state, backup.id, "trashed");
    expect(filterAccounts(next.models, "all", "", "")).toEqual([primary]);
    expect(filterAccounts(next.models, "trashed", "校稿", "短篇")).toHaveLength(
      1
    );
    expect(filterAccounts(next.models, "trashed", "校稿", "长篇")).toHaveLength(
      0
    );
    expect(changeAccountStatus(next, backup.id, "active")).toBe(next);
    const restored = changeAccountStatus(next, backup.id, "disabled");
    expect(resolveAccount(restored, backup.id)).toBeUndefined();
    expect(
      resolveAccount(
        changeAccountStatus(restored, backup.id, "active"),
        backup.id
      )?.id
    ).toBe(backup.id);
    expect(resolveAccount(restored)).toBe(primary);
  });
});

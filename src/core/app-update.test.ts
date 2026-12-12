import { describe, expect, it } from "vitest";
import { parseUpdate, reminderDue, verifyApk } from "./app-update";

const manifest = {
  schemaVersion: 1,
  enabled: true,
  channel: "stable",
  version: "0.2.10",
  title: "优化书架",
  releaseNotes: ["改进同步"],
  mandatory: false,
  androidSize: 123,
  androidSha256: "a".repeat(64),
};

describe("Android release checks", () => {
  it.each([
    null,
    {},
    { ...manifest, schemaVersion: 2 },
    { ...manifest, channel: "preview" },
    { ...manifest, version: "0.2.11-rc.1" },
    { ...manifest, version: "../update" },
    { ...manifest, androidSha256: "invalid" },
    { ...manifest, androidSize: 0 },
    { ...manifest, mandatory: "true" },
    { ...manifest, releaseNotes: [0] },
    { ...manifest, minimumSupportedVersion: "xx" },
  ])("rejects malformed or unverified update metadata %#", (item) => {
    expect(() => parseUpdate(item, "0.2.5")).toThrow();
  });
  it("only offers newer enabled releases in numeric order", () => {
    expect(parseUpdate(manifest, "0.2.9")?.version).toBe("0.2.10");
    expect(parseUpdate(manifest, "0.2.10")).toBeNull();
    expect(parseUpdate(manifest, "0.3.0")).toBeNull();
    expect(parseUpdate({ ...manifest, enabled: false }, "0.2.5")).toBeNull();
    expect(
      parseUpdate(
        { ...manifest, androidSize: undefined, androidSha256: undefined },
        "0.2.11",
      ),
    ).toBeNull();
  });
  it("respects the minimum version and limits skip to a single optional release", () => {
    const available = parseUpdate(manifest, "0.2.5")!;
    expect(reminderDue(available, "0.2.10:skip", 100)).toBe(false);
    expect(reminderDue(available, "0.2.9:skip", 100)).toBe(true);
    expect(reminderDue(available, "0.2.10:101", 100)).toBe(false);
    expect(reminderDue(available, "0.2.10:101", 101)).toBe(true);
    expect(reminderDue(available, "broken", 101)).toBe(true);
    const required = parseUpdate(
      { ...manifest, minimumSupportedVersion: "0.2.6" },
      "0.2.5",
    )!;
    expect(required.mandatory).toBe(true);
    expect(reminderDue(required, "0.2.10:skip", 100)).toBe(true);
  });
  it("refuses truncated files and mismatched SHA-256 digests", () => {
    const update = parseUpdate(manifest, "0.2.5")!;
    expect(() =>
      verifyApk(update, 122, new Uint8Array(32).fill(170)),
    ).toThrow();
    expect(() => verifyApk(update, 123, new Uint8Array(32))).toThrow();
    expect(() =>
      verifyApk(update, 123, new Uint8Array(32).fill(170)),
    ).not.toThrow();
  });
});

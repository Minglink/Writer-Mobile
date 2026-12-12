const repository = "https://github.com/Minglink/Writer/releases";
export const releasePage = repository + "/latest";
const manifestUrl =
  "https://raw.githubusercontent.com/Minglink/Writer/main/update.json";

export interface AppUpdate {
  version: string;
  mandatory: boolean;
  title: string;
  releaseNotes: string[];
  androidSize: number;
  androidSha256: string;
}

function versionParts(value: unknown): number[] {
  if (typeof value !== "string" || !/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(value)) {
    throw new Error("版本号无效");
  }
  return value.split(".").map(Number);
}

function newer(version: string, current: string) {
  const [a, b, c] = versionParts(version);
  const [x, y, z] = versionParts(current);
  return (a - x || b - y || c - z) > 0;
}

export function parseUpdate(input: unknown, current: string): AppUpdate | null {
  if (!input || typeof input !== "object") throw new Error("更新清单无效");
  const data = input as Record<string, unknown>;
  if (
    data.schemaVersion !== 1 ||
    data.channel !== "stable" ||
    typeof data.enabled !== "boolean" ||
    typeof data.version !== "string"
  ) {
    throw new Error("更新清单无效");
  }
  if (!data.enabled || !newer(data.version, current)) return null;
  if (
    typeof data.title !== "string" ||
    !data.title.trim() ||
    data.title.length > 120 ||
    !Array.isArray(data.releaseNotes) ||
    data.releaseNotes.length > 50 ||
    !data.releaseNotes.every(
      (note) => typeof note === "string" && note.length <= 500,
    ) ||
    typeof data.mandatory !== "boolean" ||
    typeof data.androidSize !== "number" ||
    !Number.isSafeInteger(data.androidSize) ||
    data.androidSize <= 0 ||
    typeof data.androidSha256 !== "string" ||
    !/^[a-f0-9]{64}$/i.test(data.androidSha256)
  ) {
    throw new Error("缺少有效的 Android 更新信息");
  }
  const minimum = data.minimumSupportedVersion;
  if (minimum !== undefined && typeof minimum !== "string")
    throw new Error("版本号无效");
  return {
    version: data.version,
    title: data.title,
    releaseNotes: data.releaseNotes,
    mandatory:
      data.mandatory || (minimum !== undefined && newer(minimum, current)),
    androidSize: data.androidSize,
    androidSha256: data.androidSha256.toLowerCase(),
  };
}

export function reminderDue(
  update: AppUpdate,
  saved: string | null,
  now: number,
) {
  const [version, choice] = saved?.split(":") ?? [];
  if (version !== update.version) return true;
  if (choice === "skip") return update.mandatory;
  return !(Number(choice) > now);
}

export async function checkForUpdate(current: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(manifestUrl, {
      signal: controller.signal,
      headers: { "Cache-Control": "no-cache" },
    });
    if (!response.ok) throw new Error("无法读取更新清单");
    return parseUpdate(await response.json(), current);
  } finally {
    clearTimeout(timer);
  }
}

export function apkUrl(version: string) {
  versionParts(version);
  return (
    repository + "/download/v" + version + "/Writer-" + version + "-android.apk"
  );
}

export function verifyApk(update: AppUpdate, size: number, digest: Uint8Array) {
  const hash = Array.from(digest, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (size !== update.androidSize || hash !== update.androidSha256)
    throw new Error("安装包校验失败");
}

export async function downloadApk(
  update: AppUpdate,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const { File, Paths } = await import("expo-file-system");
  const crypto = await import("expo-crypto");
  const file = new File(Paths.cache, "writer-update.apk");
  try {
    await File.downloadFileAsync(apkUrl(update.version), file, {
      signal,
      idempotent: true,
      onProgress: ({ bytesWritten }) =>
        progress(
          Math.min(99, Math.floor((100 * bytesWritten) / update.androidSize)),
        ),
    });
    if (signal.aborted || file.size !== update.androidSize)
      throw new Error("安装包不完整");
    const digest = await crypto.digest(
      crypto.CryptoDigestAlgorithm.SHA256,
      await file.bytes(),
    );
    verifyApk(update, file.size, new Uint8Array(digest));
    if (signal.aborted) throw new Error("下载已取消");
    return file.contentUri;
  } catch (error) {
    if (file.exists) file.delete();
    throw error;
  }
}

export async function installApk(uri: string) {
  const { startActivityAsync } = await import("expo-intent-launcher");
  await startActivityAsync("android.intent.action.VIEW", {
    data: uri,
    type: "application/vnd.android.package-archive",
    flags: 1,
  });
}

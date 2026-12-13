import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const rootDir = resolve(import.meta.dirname, "..");
const releaseOutDir = join(rootDir, "release");

const sdkDir =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  join(
    process.env.LOCALAPPDATA || "C:\\Users\\Administrator\\AppData\\Local",
    "Android",
    "Sdk"
  );

const javaHome =
  process.env.JAVA_HOME ||
  "C:\\Program Files\\Eclipse Adoptium\\jdk-21.0.12.101-hotspot";

if (!existsSync(sdkDir)) {
  console.error(`Android SDK directory not found at: ${sdkDir}`);
  process.exit(1);
}

const env = {
  ...process.env,
  ANDROID_HOME: sdkDir,
  ANDROID_SDK_ROOT: sdkDir,
  JAVA_HOME: javaHome,
  PATH: `${join(javaHome, "bin")};${join(sdkDir, "platform-tools")};${process.env.PATH || ""}`,
};

// AGP / CMake / Ninja on Windows fail on non-ASCII physical paths (e.g. `Writer手机版本`)
// and paths > 260 chars. Use a short, isolated directory during Gradle builds.
const hasNonAscii = /[^\x00-\x7F]/.test(rootDir);
const stageDir =
  process.platform === "win32" && hasNonAscii
    ? mkdtempSync(join(homedir(), "wm-"))
    : rootDir;

try {
  if (stageDir !== rootDir) {
    console.log(`>>> Staging project to short ASCII path: ${stageDir}...`);
    // Robocopy exit codes 0..7 indicate success.
    const rc = spawnSync(
      "robocopy",
      [
        rootDir,
        stageDir,
        "/E",
        "/MT:16",
        "/NFL",
        "/NDL",
        "/NJH",
        "/NJS",
        "/XD",
        join(rootDir, ".git"),
        join(rootDir, ".expo"),
        join(rootDir, "release"),
        join(rootDir, "test"),
        join(rootDir, "dist-web"),
        join(rootDir, "android", "build"),
        join(rootDir, "android", "app", "build"),
        join(rootDir, "android", "app", ".cxx"),
      ],
      { stdio: "inherit" }
    );
    if ((rc.status ?? 8) >= 8) {
      console.error(`Robocopy failed with exit code ${rc.status}`);
      process.exit(1);
    }
  }

  const androidDir = join(stageDir, "android");
  // Windows 的短路径临时目录可能导致 JDK 无法建立 Gradle 的本机通信。
  if (stageDir !== rootDir) {
    env.JAVA_TOOL_OPTIONS = [
      env.JAVA_TOOL_OPTIONS,
      `"-Djdk.net.unixdomain.tmpdir=${stageDir}"`,
    ].filter(Boolean).join(" ");
  }
  const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8"));
  const { expo } = JSON.parse(readFileSync(join(rootDir, "app.json"), "utf8"));
  if (expo.version !== pkg.version) throw new Error("Android 与 package.json 版本不一致");
  const pre = spawnSync(
    "npx",
    ["expo", "prebuild", "--platform", "android", "--no-clean", "--no-install"],
    {
      cwd: stageDir,
      env,
      stdio: "inherit",
      shell: true,
    }
  );
  if (pre.status !== 0) throw new Error("Android prebuild failed");
  const escapedSdk = sdkDir.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
  writeFileSync(
    join(androidDir, "local.properties"),
    `sdk.dir=${escapedSdk}\n`,
    "utf8"
  );

  console.log(`>>> Building Android Release APK via Gradle in ${androidDir}...`);
  const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
  const build = spawnSync(gradlew, [
    "assembleRelease",
    "-PreactNativeArchitectures=arm64-v8a,x86_64",
    ...(process.platform === "win32" ? ["--init-script", "../scripts/windows-cmake.gradle"] : []),
    "--no-daemon",
  ], {
    cwd: androidDir,
    env,
    stdio: "inherit",
    shell: true,
  });

  if (build.status !== 0) {
    throw new Error(`Gradle failed with exit code ${build.status}`);
  }

  const apkSource = join(
    androidDir,
    "app",
    "build",
    "outputs",
    "apk",
    "release",
    "app-release.apk"
  );

  if (!existsSync(apkSource)) {
    console.error(`Expected APK not found at: ${apkSource}`);
    process.exit(1);
  }

  mkdirSync(releaseOutDir, { recursive: true });
  const targetApk = join(releaseOutDir, `Writer-${pkg.version}-android.apk`);
  copyFileSync(apkSource, targetApk);

  const bytes = statSync(targetApk).size;
  const sha256 = createHash("sha256")
    .update(readFileSync(targetApk))
    .digest("hex");

  console.log("\n=== Writer Android APK Build Complete ===");
  console.log(`APK Path : ${targetApk}`);
  console.log(
    `Size     : ${(bytes / (1024 * 1024)).toFixed(2)} MB (${bytes} bytes)`
  );
  console.log(`SHA-256  : ${sha256}`);
} finally {
  if (stageDir !== rootDir && existsSync(stageDir)) {
    rmSync(stageDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 });
  }
}

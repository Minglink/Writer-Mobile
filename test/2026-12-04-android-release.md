# 2026-12-04 Android 全兼容版构建与跨端测试记录

## 1. 交付产物信息

- **安装包路径**：`C:\Users\Administrator\Desktop\Writer手机版本\release\Writer-0.2.0-android.apk`
- **包名 / 版本**：`com.minglink.writer` / `versionName=0.2.0` (`versionCode=200`)
- **SDK 兼容范围**：`minSdkVersion=24` (Android 7.0+) / `targetSdkVersion=36` / `compileSdkVersion=37`
- **原生架构**：`arm64-v8a`、`x86_64`
- **包体积**：`36.25 MB` (`38,005,646` bytes)
- **SHA-256**：`81c6c964e5d200d8bb7dcb823eee49225aefb70a23476f9c4fc0adac5d1b849b`
- **签名校验**：`apksigner verify` 通过（APK Signature Scheme v2）

## 2. 自动化与跨端真实契约测试

1. **TypeScript 全量静态类型检查**：
   - 执行 `npm run typecheck`（`tsc --noEmit`）通过，0 告警 / 0 错误。
2. **移动端核心功能单元与集成测试（Vitest）**：
   - 执行 `npm test`（`src/core/writer-mobile.test.ts`，8 组测试套件全绿通过）：
     - FIPS 180-4 SHA-256 哈希向量、`storageKey`、UTF-8 Base64 与 `stableSyncJson`；
     - 宣纸浅色 (`#F6F1E4`) / 松烟深色 (`#1B1A18` + `#C8C2B6`) 四套书页色彩预设；
     - 五大创作空间（`long` / `short` / `script` / `academic` / `mystery`）工程初始化与深层结构增补（世界观条目、四级人物卡、故事情节、学术 `CiteKey` 文献卡、全书跨阶段检索、乐观 SHA-256 原子锁）；
     - 编剧室七席位分工、`scene_actor` 盲演沙盒物理剥离 `AGENTS.md` 与故事线底牌、未来章节截断防剧透；
     - 0-Token 数字守恒锁、0-Token 成稿体检（高频 AI 套话 / 未闭合引号 / 过密长段 / 句首复读）与 `4-gram` 仿写查重；
     - WebDAV `device-sync` 双向同步（作品 + 素材库 + 技能库）与并发修改冲突副本保护。
3. **跨端真实桌面端 `@writer/contracts` + `SyncRemote` + `validateDesktopSyncItem` 往返测试**：
   - 直接调用桌面端真实源码 `packages/contracts/src/index.ts`、`apps/desktop/src/extras/device-sync/engine/remote.ts` 与 `apps/desktop/src/utilities/device-sync-files.ts`：
     - `MysteryBookManifestSchema` 与 `syncJoinCodeSchema` 严格校验通过；
     - 手机端新建并深度编辑的长篇 (`long-book`)、短篇 (`book`)、剧本 (`book`)、学术论文 (`book`)、随身素材库 (`material-library`)、自定义技能库 (`skill-library`) 推送至共享 WebDAV 后，经桌面端 `SyncRemote.spaces()` / `devices()` / `item()` 解包并通过 `validateDesktopSyncItem` 零报错校验；
     - 桌面端发布官方夹具 `device-sync-mobile.json`（`book_exchange`、`script_exchange`、`longbook_exchange`）→ 手机端拉取并续写新章节 → 回推 WebDAV → 再次通过桌面端 `validateDesktopSyncItem` 往返校验。

## 3. 界面走查与 Android 17 模拟器真机实测截图存档

完整截图存档于 `test/2026-12-04-android-release/`：
- `01-bookshelf-light.png`：宣纸浅色书架
- `02-create-book-blueprint.png`：五体裁开书蓝图向导
- `03-editor-light.png` / `07-editor-dark.png`：五阶段码字台浅色与松烟深色对比
- `04-ai-diff-proposal.png`：红绿增删 Diff 审阅门与数字守恒锁
- `05-webdav-sync.png`：WebDAV 双端同步与连接码
- `06-settings-dark.png`：自定义模型 Keystore 加密接入与主题预设
- `08-writers-room-blind-sandbox.png`：编剧室七席位与他者盲演沙盒（零上帝视角）
- `09-full-book-search.png`：全书跨阶段检索命中直达
- `10-manuscript-deai-audit.png`：0-Token 成稿体检（去 AI 味 / 引号 / 节奏评分）
- `11-version-history-snapshots.png`：接受 Diff 提案前自动留存的历史版本快照
- `12-studios-brainhole.png`：五大创作工坊 · 脑洞工坊反套路裂变
- `13-studios-imitation-4gram.png`：五大创作工坊 · 仿写工坊与 `4-gram` 原文重合率核验
- `14-academic-citekey-tree.png`：学术写作空间 `CiteKey` 文献卡目录树
- `15a-android-emulator-before-inset.png` / `15-android-emulator-native.png`：Android 17 (API 37) 模拟器安装 `Writer-0.2.0-android.apk` 冷启动真机截图（修复全面屏底部手势条安全区前后对比）
- `16-android-emulator-studios.png`：Android 17 模拟器原生运行五大创作工坊

## 4. 未覆盖边界说明

- **真实云端大模型在线计费请求与真实坚果云公网账号联调**：遵循仓库安全规范，测试不写入真实生产 API Key 或网盘口令；已通过自定义 HTTP 协议桩与桌面端真实 `SyncRemote` 内存 WebDAV 服务器完成端到端协议层验证，用户在设置页填入个人 API Key / WebDAV 应用密码后即可直连。
- **桌面端内置会员订阅通道 (`dsh`)**：该通道绑定桌面端主进程宿主凭据，移动端通过「设置 → 自定义大模型 API」接入作者自有 DeepSeek / OpenAI / Claude / Gemini 密钥实现同等智能体共创与工坊能力。

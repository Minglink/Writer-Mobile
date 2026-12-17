<div align="center">

# Writer Mobile（源码 `v0.2.7`）

**《作家 · Writer》Android 手机端 —— 与桌面端 100% 契约互通的本地优先 AI 网文与长篇写作工作台**

*在电脑写完一段，拿起手机无缝接力：五阶段长篇防吃书、七席位编剧室盲演沙盒、五大创作工坊与红绿 Diff 审阅门。*

[![Release](https://img.shields.io/badge/Release-v0.2.7-8B5E34?style=flat-square)](https://github.com/Minglink/Writer/releases/tag/v0.2.7)
[![Download APK](https://img.shields.io/badge/Android_7.0%2B-下载_Writer--0.2.7--android.apk-3D6F56?style=flat-square&logo=android)](https://github.com/Minglink/Writer/releases/download/v0.2.7/Writer-0.2.7-android.apk)
[![Desktop Repo](https://img.shields.io/badge/Desktop_Workbench-Minglink%2FWriter-2C2824?style=flat-square&logo=windows)](https://github.com/Minglink/Writer)
[![Tech Stack](https://img.shields.io/badge/Expo_58-React_Native_0.88_%2B_TypeScript-2F6668?style=flat-square&logo=react)](./package.json)
[![QQ 交流群](https://img.shields.io/badge/QQ_交流群-1138597895-2F6668?style=flat-square)](https://github.com/Minglink/Writer#交流与反馈)

[下载 Android APK (`v0.2.7`)](https://github.com/Minglink/Writer/releases/download/v0.2.7/Writer-0.2.7-android.apk) · [Windows 桌面端主仓库 (`Minglink/Writer`)](https://github.com/Minglink/Writer) · [AI 技术交流论坛](https://openorigin.link/) · QQ 交流群：`1138597895`

</div>

---

## v0.2.7 长篇性能与手机码字体验升级

- **800+ 章超长篇虚拟列表与毫秒级目录筛选**：目录树抽屉、全书跨阶段检索（按 50 条分页按需加载）与长章阅读预览全面升级 `FlatList` 虚拟化渲染，并基于文件快照引用记忆化缓存全书总字数，百章长篇切书与开抽屉零卡顿。
- **中文网文快捷标点与首行缩进栏**：编辑模式底部新增可随时开关的书页快捷输入栏（全角首行缩进 `　　` / 新起缩进段、成对闭合 `“”` 与 `《》` 光标自动居中或包裹选区、`——`、`……`、`，`、`。`、`？`、`！`），以及底栏 **上篇 / 下篇** 一键切章。
- **AI 生成随时停止、超时兜底与防串书竞态锁**：编剧室共创与五大创作工坊均支持一键「停止」中断生成与 90 秒请求超时保护；工坊推演期间若切换作品自动丢弃旧书异步返回结果，严防跨书串写。
- **更多模型预设与输入清洗**：模型账号新增 DeepSeek R1、Gemini 2.5 Flash、OpenRouter 与本地 Ollama 网关预设，保存时自动清洗首尾空白字符。

## v0.2.5 更新提醒

启动时自动检查 GitHub 稳定版，前台每 6 小时复查。可查看版本说明，选择立即更新、24 小时后提醒或跳过本次可选更新。设置页底部的“检查更新”随时可用。

下载后先核对 APK 大小和 SHA-256，再打开系统安装器。首次安装可能需要在系统设置里允许 Writer 安装应用。v0.2.4 及更早版本请先手动覆盖安装一次，保留原有书稿。

## v0.2.4 模型账号

- 进入「设置 → 模型账号」，为同一服务商添加不同名称和密钥的 API 账号。可编辑名称、分组和备注，按状态和关键词查找账号。
- 编剧室和工坊只使用已启用的账号。停用默认账号不会自动改用其他服务商，请手动选择新的默认账号。
- 移入回收站会停用账号并保留本机加密密钥。恢复后仍需手动启用，确认永久删除后清除密钥。账号不随书稿同步。
- 本次 APK 沿用旧版 Android Debug 证书，支持同签名版本覆盖安装。

## v0.2.3 更新

- 书架显示当前章节和片段。点击「继续写作」回到上次打开的章节或章卡，每部作品单独记住位置。
- 写长篇时按需计算目录字数。切到后台时立即尝试保存，写入失败可原地重试，读取异常会保留原有文件。
- WebDAV 首次测试连接和同步使用当前填写的配置。切换空间后重新核对待上传内容，发现损坏记录时中止同步。同步期间继续编辑的内容会保留在本机，请按提示再次同步。

## 界面实拍（Android 17 真机 & 390×844 移动视口）

| Android 17 真机书架（全面屏手势安全区适配） | 五阶段码字台 + 编剧室七席位 Diff 审阅门 | 松烟夜间护眼模式 (`#1B1A18`) |
| :---: | :---: | :---: |
| ![Android 真机书架](./docs/images/v021-android-native-bookshelf.png) | ![编剧室七席位与 Diff 提案](./docs/images/v021-mobile-02-writers-room.png) | ![夜间松烟护眼码字台](./docs/images/v021-mobile-07-editor-dark.png) |
| **脑洞工坊（反套路黄金钩子裂变）** | **仿写工坊（节奏换壳 + `4-gram` 查重）** | **与桌面端互通的 WebDAV 双端同步** |
| ![脑洞工坊](./docs/images/v021-mobile-03-studio-brainhole.png) | ![仿写工坊与 4-gram 查重](./docs/images/v021-mobile-04-studio-imitation.png) | ![WebDAV 双端同步](./docs/images/v021-mobile-05-webdav-sync.png) |

---

## 与桌面端 [Minglink/Writer](https://github.com/Minglink/Writer) 全功能与契约兼容矩阵

1. **五大创作空间与深层目录结构 100% 互通（通过桌面端 `@writer/contracts` 严格校验）**：
   - **长篇小说 (`writer.long-book`)**：完整 **世界观 → 人物设计 → 剧情设计 → 正文 → 连续性账本** 五阶段切换，支持七维世界观分类 + 独立设定条目、四级人物卡分组（主角 / 主要配角 / 次要配角 / 路人）、故事情节 (`storyPlots`)、章卡与 `<=1000` 字倒金字塔接续包及伏笔变化归档。
   - **短篇故事 & 剧本/短剧 (`writer.book` v4)**：对齐 `CurrentBookProjectManifestSchema` 与 `portableBookSchema`，支持人设概览、多阶剧情大纲与分节/分集正文及人物状态联动。
   - **学术写作 (`writer.book` v4 `academic`)**：支持研究立意、术语符号表、`CiteKey` 文献/证据卡增补与三轨章节文稿。
   - **剧本杀 (`writer.mystery-book`)**：对齐 `MysteryBookManifestSchema`，支持上帝真相盘、嫌疑人档案/传单、分幕剧本、搜证线索轮次与 DM 手册。
2. **编剧室七席位分工与他者盲演沙盒**：
   - 内置 **主协调 (`coordinator`)、反套路章卡架构师 (`plot_architect`)、他者盲演演员 (`scene_actor`)、极净切片写手 (`chapter_writer`)、只读总编审校官 (`prose_auditor`)、连续性记录员 (`continuity_recorder`)、一致性审校官 (`continuity_reviewer`)**；
   - `scene_actor` 盲演沙盒在上下文装配层物理剥离 `AGENTS.md`、全书故事线与上帝真相底牌，严格按当场可见信息推演真实对手戏；长篇自动按当前章节顺位截断未来章节防剧透。
3. **五大创作工坊 (`StudiosScreen`)**：
   - **脑洞工坊**（反套路钩子裂变 + 一键开书/入素材库）、**仿写工坊**（句式骨架重塑 + 字符级 `4-gram` 原文重合率核验）、**人物剧场**（多角色冲突对戏）、**拆书炼技**（拆书与改稿复盘一键沉淀为 `/` 技能）、**书名简介**（黄金三段定位一键采纳）。
4. **书页护眼码字台、成稿去 AI 味体检与历史快照**：
   - 严格同步桌面端色彩推导：宣纸浅色 (`#F6F1E4`)、松烟暖炭黑 (`#1B1A18` + `#C8C2B6`) 及 **Writer 书页、暖纸、海雾、豆沙护眼** 四套预设；
   - 内置 **全书跨阶段检索（点击直达）**、**0-Token 成稿体检（高频 AI 套话剔除 / 未闭合引号 / 手机过密长段 / 句首复读）**、**历史版本快照（接受 Diff 提案前自动备份原稿 + 手动快照无损恢复）**、**0-Token 数字守恒锁** 与 `.md` 全文导出分享。
5. **与桌面端 `SyncRemote` 字节级兼容的 WebDAV 双向同步 & Keystore 硬件加密**：
   - 支持粘贴/生成 `writer.sync.join` 同步连接码，基于 `spaces/<id>/objects/` 内容寻址对象包与向量时钟提交协议双向同步作品、素材库与自定义技能库，并发改稿自动留存「手机冲突副本」；
   - 支持接入 `OpenAI Completions`（DeepSeek / OpenAI / 硅基流动等）、`OpenAI Responses`、`Anthropic Messages`（Claude）、`Google Generative AI`（Gemini），所有 API Key 与网盘应用密码均通过 `expo-secure-store` 存于 Android 系统 Keystore。

---

## 快速开始与构建

直接下载已签名安装包：[Writer-0.2.7-android.apk](https://github.com/Minglink/Writer/releases/download/v0.2.7/Writer-0.2.7-android.apk)（支持 Android 7.0+，`arm64-v8a` / `x86_64`）。

从源码本地开发与打包（需 `Node.js >= 24`、JDK 21、Android SDK）：

```bash
git clone https://github.com/Minglink/Writer-Mobile.git
cd Writer-Mobile

npm install          # 安装依赖
npm run typecheck    # 严格 TypeScript 类型检查
npm test             # 运行 Vitest 全功能、护栏与桌面端同步夹具测试
npm start            # 启动 Expo 开发服务器
npm run build:apk    # 自动执行 prebuild 与 Gradle 编译生成 release/Writer-0.2.7-android.apk
```

---

## 交流与开源协议

- **Windows 桌面端主仓库**：[https://github.com/Minglink/Writer](https://github.com/Minglink/Writer)
- **AI 技术交流论坛**：[https://openorigin.link/](https://openorigin.link/)
- **QQ 交流群**：`1138597895`
- **开源协议**：同主仓库采用 **PolyForm Noncommercial License 1.0.0** 非商业开源协议。

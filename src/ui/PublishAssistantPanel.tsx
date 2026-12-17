import * as Clipboard from "expo-clipboard";
import React, { useEffect, useMemo, useState } from "react";
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  DEFAULT_MOBILE_CLEAN_OPTIONS,
  type MobilePublishCleanOptions,
  type MobilePublishMode,
  type MobilePublishPlatform,
  type MobilePublishWarningCode,
  buildBatchPublishExportText,
  buildMobilePreflightPlan,
  extractPublishableChapters,
  mergeMobilePublishPlatforms,
} from "../core/publish-assistant";
import { useWriterMobile } from "../state/WriterMobileContext";

type SubTab = "queue" | "ledger" | "platforms";

function warningText(code: MobilePublishWarningCode): string {
  switch (code) {
    case "empty_title":
      return "标题为空";
    case "empty_body":
      return "正文为空";
    case "below_min_words":
      return "字数偏少";
    case "above_max_words":
      return "超出字数上限";
    case "unclosed_quotes":
      return "引号未闭合";
    case "already_published":
      return "已发布过";
  }
}

export const PublishAssistantPanel: React.FC = () => {
  const {
    state,
    tokens,
    activeBook,
    publishAssistantState,
    savePublishCustomPlatform,
    deletePublishCustomPlatform,
    markPublishLedgerEntry,
    clearPublishLedgerEntry,
    notify,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const [subTab, setSubTab] = useState<SubTab>("queue");
  const platforms = useMemo(
    () => mergeMobilePublishPlatforms(publishAssistantState.customPlatforms),
    [publishAssistantState.customPlatforms]
  );

  const [platformId, setPlatformId] = useState("fanqie");
  const currentPlatform = useMemo(
    () => platforms.find((p) => p.id === platformId) ?? platforms[0]!,
    [platforms, platformId]
  );

  const [bookId, setBookId] = useState(
    activeBook?.id ?? state.books[0]?.id ?? ""
  );
  useEffect(() => {
    if (!state.books.some((b) => b.id === bookId)) {
      setBookId(activeBook?.id ?? state.books[0]?.id ?? "");
    }
  }, [activeBook?.id, bookId, state.books]);

  const currentBook = useMemo(
    () => state.books.find((b) => b.id === bookId) ?? activeBook ?? null,
    [state.books, bookId, activeBook]
  );

  const chapters = useMemo(
    () =>
      currentBook
        ? extractPublishableChapters(
            currentBook,
            currentPlatform.id,
            publishAssistantState.ledgerEntries
          )
        : [],
    [currentBook, currentPlatform.id, publishAssistantState.ledgerEntries]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  useEffect(() => {
    setSelectedIds(
      chapters
        .filter((c) => c.ledgerStatus !== "published")
        .slice(0, 5)
        .map((c) => c.chapterId)
    );
  }, [currentBook?.id, currentPlatform.id, chapters.length]);

  const [cleanOptions, setCleanOptions] = useState<MobilePublishCleanOptions>({
    ...DEFAULT_MOBILE_CLEAN_OPTIONS,
  });
  const [mode, setMode] = useState<MobilePublishMode>("draft");
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [dailySlotsInput, setDailySlotsInput] = useState("08:00, 20:00");
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(
    null
  );

  const [customName, setCustomName] = useState("");
  const [customUrl, setCustomUrl] = useState("https://author.example.test/");
  const [customMinWords, setCustomMinWords] = useState("1000");

  const dailySlots = useMemo(() => {
    const parts = dailySlotsInput
      .split(/[,，\s]+/)
      .map((x) => x.trim())
      .filter((x) => /^\d{2}:\d{2}$/.test(x));
    return parts.length > 0 ? parts : ["08:00", "20:00"];
  }, [dailySlotsInput]);

  const preflightItems = useMemo(
    () =>
      buildMobilePreflightPlan({
        chapters,
        selectedIds,
        platform: currentPlatform,
        cleanOptions,
        schedule: { mode, startDate, dailySlots },
      }),
    [chapters, selectedIds, currentPlatform, cleanOptions, mode, startDate, dailySlots]
  );

  const toggleSelect = (chapterId: string) => {
    setSelectedIds((prev) =>
      prev.includes(chapterId)
        ? prev.filter((id) => id !== chapterId)
        : [...prev, chapterId]
    );
  };

  const openPortal = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      notify("无法打开浏览器，请检查平台网址。", "danger");
    }
  };

  const copyText = async (label: string, text: string) => {
    try {
      await Clipboard.setStringAsync(text);
      notify(`已复制${label}`, "success");
    } catch {
      notify("复制失败，请检查剪贴板权限。", "warning");
    }
  };

  const handleSaveCustomSite = () => {
    const name = customName.trim();
    if (!name) {
      notify("请填写自定义站点名称", "warning");
      return;
    }
    const id = `custom-${Date.now().toString(36).slice(-5)}`;
    const minWordCount = Math.max(
      0,
      Number.parseInt(customMinWords, 10) || 1000
    );
    const next: MobilePublishPlatform = {
      id,
      name,
      builtin: false,
      portalUrl: customUrl.trim(),
      minWordCount,
      maxWordCount: 20000,
      notes: "手机端自定义写作平台",
    };
    try {
      savePublishCustomPlatform(next);
      setPlatformId(next.id);
      setCustomName("");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "保存自定义站点失败",
        "danger"
      );
    }
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Sub-tabs */}
      <View style={styles.rowWrap}>
        {(
          [
            { id: "queue", label: "队列与排期" },
            {
              id: "ledger",
              label: `发布台账 (${publishAssistantState.ledgerEntries.length})`,
            },
            { id: "platforms", label: "站点规则" },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setSubTab(tab.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active
                    ? tokens.neutralSolid
                    : tokens.surfaceRaised,
                  borderColor: active
                    ? tokens.neutralSolid
                    : tokens.themeLineSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  fontWeight: active ? "600" : "400",
                  color: active
                    ? tokens.neutralSolidContrast
                    : tokens.textPrimary,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {subTab === "queue" && (
        <>
          {/* Platform & Book selector */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.themeLineSoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(13.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              1. 选择发布平台与作品
            </Text>
            <View style={styles.rowWrap}>
              {platforms.map((p) => {
                const active = p.id === currentPlatform.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setPlatformId(p.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? tokens.accentSoft
                          : tokens.surfaceMuted,
                        borderColor: active
                          ? tokens.accent
                          : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        fontWeight: active ? "600" : "400",
                        color: active ? tokens.accent : tokens.textPrimary,
                      }}
                    >
                      {p.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: tokens.textSecondary,
              }}
            >
              {currentPlatform.notes}
            </Text>
            <View style={styles.rowWrap}>
              <Pressable
                onPress={() => openPortal(currentPlatform.portalUrl)}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: tokens.neutralSolid,
                    borderColor: tokens.neutralSolid,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    fontWeight: "600",
                    color: tokens.neutralSolidContrast,
                  }}
                >
                  打开{currentPlatform.name}作家后台
                </Text>
              </Pressable>
              {preflightItems.length > 0 && currentBook && (
                <Pressable
                  onPress={() =>
                    copyText(
                      ` ${preflightItems.length} 章批量发布包`,
                      buildBatchPublishExportText(
                        currentBook.title,
                        currentPlatform.name,
                        preflightItems
                      )
                    )
                  }
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.themeLineSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(12 * s),
                      color: tokens.textPrimary,
                    }}
                  >
                    复制批量发布包
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Book pills */}
            <View style={styles.rowWrap}>
              {state.books.map((book) => {
                const active = book.id === currentBook?.id;
                return (
                  <Pressable
                    key={book.id}
                    onPress={() => setBookId(book.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? tokens.accentSoft
                          : tokens.surfaceMuted,
                        borderColor: active
                          ? tokens.accent
                          : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: active ? tokens.accent : tokens.textPrimary,
                      }}
                    >
                      《{book.title}》
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Clean & Schedule options */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.themeLineSoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(13.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              2. 净化排版与定时排期
            </Text>
            <View style={styles.rowWrap}>
              {(
                [
                  { key: "stripMarkdown", label: "剥离 Markdown" },
                  { key: "indentParagraphs", label: "段首双全角缩进" },
                  { key: "collapseBlankLines", label: "合并多余空行" },
                ] as const
              ).map((opt) => {
                const on = cleanOptions[opt.key];
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() =>
                      setCleanOptions((prev) => ({
                        ...prev,
                        [opt.key]: !prev[opt.key],
                      }))
                    }
                    style={[
                      styles.chip,
                      {
                        backgroundColor: on
                          ? tokens.accentSoft
                          : tokens.surfaceMuted,
                        borderColor: on ? tokens.accent : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: on ? tokens.accent : tokens.textSecondary,
                      }}
                    >
                      {on ? "✓ " : ""}
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.rowWrap}>
              {(
                [
                  { id: "draft", label: "存草稿箱（推荐）" },
                  { id: "scheduled", label: "定时排期发布" },
                ] as const
              ).map((m) => {
                const active = mode === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setMode(m.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? tokens.neutralSolid
                          : tokens.surfaceMuted,
                        borderColor: active
                          ? tokens.neutralSolid
                          : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: active
                          ? tokens.neutralSolidContrast
                          : tokens.textPrimary,
                      }}
                    >
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {mode === "scheduled" && (
              <View style={{ gap: 8 }}>
                <TextInput
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="起始日期 YYYY-MM-DD"
                  placeholderTextColor={tokens.textTertiary}
                  style={[
                    styles.input,
                    {
                      color: tokens.textPrimary,
                      backgroundColor: tokens.surfaceMain,
                      borderColor: tokens.themeLineSoft,
                      fontSize: Math.round(12.5 * s),
                    },
                  ]}
                />
                <TextInput
                  value={dailySlotsInput}
                  onChangeText={setDailySlotsInput}
                  placeholder="每日发布时段，如 08:00, 20:00"
                  placeholderTextColor={tokens.textTertiary}
                  style={[
                    styles.input,
                    {
                      color: tokens.textPrimary,
                      backgroundColor: tokens.surfaceMain,
                      borderColor: tokens.themeLineSoft,
                      fontSize: Math.round(12.5 * s),
                    },
                  ]}
                />
              </View>
            )}
          </View>

          {/* Chapter checklist */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.themeLineSoft,
              },
            ]}
          >
            <View style={styles.betweenRow}>
              <Text
                style={{
                  fontSize: Math.round(13.5 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                }}
              >
                3. 选择待发章节（已选 {selectedIds.length}/{chapters.length}）
              </Text>
              <Pressable
                onPress={() =>
                  setSelectedIds(
                    selectedIds.length === chapters.length
                      ? []
                      : chapters.map((c) => c.chapterId)
                  )
                }
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.accent,
                  }}
                >
                  {selectedIds.length === chapters.length ? "清空" : "全选"}
                </Text>
              </Pressable>
            </View>

            {chapters.map((ch) => {
              const checked = selectedIds.includes(ch.chapterId);
              return (
                <Pressable
                  key={ch.chapterId}
                  onPress={() => toggleSelect(ch.chapterId)}
                  style={[
                    styles.chapterRow,
                    {
                      backgroundColor: tokens.surfaceMain,
                      borderColor: checked
                        ? tokens.accent
                        : tokens.themeLineSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(13 * s),
                      color: checked ? tokens.accent : tokens.textTertiary,
                    }}
                  >
                    {checked ? "☑" : "☐"}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: Math.round(12.5 * s),
                        fontWeight: "500",
                        color: tokens.textPrimary,
                      }}
                    >
                      {ch.title}
                    </Text>
                    <Text
                      style={{
                        fontSize: Math.round(11 * s),
                        color: tokens.textTertiary,
                      }}
                    >
                      {ch.wordCount} 字
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: Math.round(11 * s),
                      color:
                        ch.ledgerStatus === "published"
                          ? tokens.success
                          : ch.ledgerStatus === "modified"
                            ? tokens.warning
                            : tokens.textTertiary,
                    }}
                  >
                    {ch.ledgerStatus === "published"
                      ? "已发布"
                      : ch.ledgerStatus === "modified"
                        ? "已修改"
                        : "未发布"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Preflight items */}
          {preflightItems.map((item) => (
            <View
              key={item.chapterId}
              style={[
                styles.card,
                {
                  backgroundColor: tokens.surfaceRaised,
                  borderColor: tokens.themeLineSoft,
                },
              ]}
            >
              <View style={styles.betweenRow}>
                <Text
                  style={{
                    flex: 1,
                    fontSize: Math.round(13 * s),
                    fontWeight: "600",
                    color: tokens.textPrimary,
                  }}
                >
                  {item.title}
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.textSecondary,
                  }}
                >
                  {item.wordCount} 字 · {item.scheduledAt || "存草稿"}
                </Text>
              </View>

              <View style={styles.rowWrap}>
                {item.warnings.length === 0 ? (
                  <Text
                    style={{
                      fontSize: Math.round(11 * s),
                      color: tokens.success,
                    }}
                  >
                    ✓ 预检通过
                  </Text>
                ) : (
                  item.warnings.map((w) => (
                    <Text
                      key={w}
                      style={{
                        fontSize: Math.round(11 * s),
                        color: tokens.warning,
                      }}
                    >
                      ⚠ {warningText(w)}
                    </Text>
                  ))
                )}
              </View>

              <View style={styles.rowWrap}>
                <Pressable
                  onPress={() => copyText("章节标题", item.title)}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.themeLineSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(11.5 * s),
                      color: tokens.textPrimary,
                    }}
                  >
                    复制标题
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => copyText("净化正文", item.cleanedBody)}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accent,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(11.5 * s),
                      fontWeight: "600",
                      color: tokens.accent,
                    }}
                  >
                    复制净化正文
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    setExpandedChapterId(
                      expandedChapterId === item.chapterId
                        ? null
                        : item.chapterId
                    )
                  }
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.themeLineSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(11.5 * s),
                      color: tokens.textPrimary,
                    }}
                  >
                    {expandedChapterId === item.chapterId ? "收起预览" : "预览"}
                  </Text>
                </Pressable>
                {currentBook && (
                  <Pressable
                    onPress={() =>
                      markPublishLedgerEntry({
                        platformId: currentPlatform.id,
                        bookId: currentBook.id,
                        bookTitle: currentBook.title,
                        chapterId: item.chapterId,
                        chapterTitle: item.title,
                        contentHash: item.contentHash,
                        wordCount: item.wordCount,
                        mode,
                        scheduledAt: item.scheduledAt,
                      })
                    }
                    style={[
                      styles.actionBtn,
                      {
                        backgroundColor: tokens.neutralSolid,
                        borderColor: tokens.neutralSolid,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.neutralSolidContrast,
                      }}
                    >
                      登记已发布
                    </Text>
                  </Pressable>
                )}
              </View>

              {expandedChapterId === item.chapterId && (
                <View
                  style={[
                    styles.previewBox,
                    {
                      backgroundColor: tokens.surfaceMain,
                      borderColor: tokens.themeLineSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(12 * s),
                      lineHeight: Math.round(20 * s),
                      color: tokens.textPrimary,
                    }}
                  >
                    {item.cleanedBody || "（正文为空）"}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </>
      )}

      {subTab === "ledger" && (
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surfaceRaised,
              borderColor: tokens.themeLineSoft,
            },
          ]}
        >
          <Text
            style={{
              fontSize: Math.round(13.5 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
            }}
          >
            本地发布台账（改稿自动标记待更新）
          </Text>
          {publishAssistantState.ledgerEntries.length === 0 ? (
            <Text
              style={{
                fontSize: Math.round(12 * s),
                color: tokens.textTertiary,
              }}
            >
              暂无发布记录。复制发布后点击「登记已发布」即可追踪章节状态。
            </Text>
          ) : (
            publishAssistantState.ledgerEntries.map((entry) => (
              <View
                key={entry.id}
                style={[
                  styles.chapterRow,
                  {
                    backgroundColor: tokens.surfaceMain,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: Math.round(12.5 * s),
                      fontWeight: "600",
                      color: tokens.textPrimary,
                    }}
                  >
                    [{entry.platformId}] {entry.bookTitle} · {entry.chapterTitle}
                  </Text>
                  <Text
                    style={{
                      fontSize: Math.round(11 * s),
                      color: tokens.textTertiary,
                    }}
                  >
                    {entry.wordCount} 字 ·{" "}
                    {entry.mode === "draft"
                      ? "草稿箱"
                      : entry.scheduledAt || "定时"}
                  </Text>
                </View>
                <Pressable onPress={() => clearPublishLedgerEntry(entry.id)}>
                  <Text
                    style={{
                      fontSize: Math.round(11.5 * s),
                      color: tokens.danger,
                    }}
                  >
                    清除
                  </Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      )}

      {subTab === "platforms" && (
        <View style={{ gap: 12 }}>
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.themeLineSoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(13.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              新增自定义小说站点
            </Text>
            <TextInput
              value={customName}
              onChangeText={setCustomName}
              placeholder="站点名称（如：飞卢 / 刺猬猫 / 自建站）"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  color: tokens.textPrimary,
                  backgroundColor: tokens.surfaceMain,
                  borderColor: tokens.themeLineSoft,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <TextInput
              value={customUrl}
              onChangeText={setCustomUrl}
              placeholder="作家后台地址（https://...）"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  color: tokens.textPrimary,
                  backgroundColor: tokens.surfaceMain,
                  borderColor: tokens.themeLineSoft,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <TextInput
              value={customMinWords}
              onChangeText={setCustomMinWords}
              keyboardType="numeric"
              placeholder="建议最少字数（默认 1000）"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  color: tokens.textPrimary,
                  backgroundColor: tokens.surfaceMain,
                  borderColor: tokens.themeLineSoft,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <Pressable
              onPress={handleSaveCustomSite}
              style={[
                styles.actionBtn,
                {
                  alignSelf: "flex-start",
                  backgroundColor: tokens.neutralSolid,
                  borderColor: tokens.neutralSolid,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  fontWeight: "600",
                  color: tokens.neutralSolidContrast,
                }}
              >
                保存自定义站点
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.themeLineSoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(13.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              已配置站点（{platforms.length}）
            </Text>
            {platforms.map((p) => (
              <View
                key={p.id}
                style={[
                  styles.chapterRow,
                  {
                    backgroundColor: tokens.surfaceMain,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: Math.round(12.5 * s),
                      fontWeight: "600",
                      color: tokens.textPrimary,
                    }}
                  >
                    {p.name} {p.builtin ? "（内置）" : "（自定义）"}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: Math.round(11 * s),
                      color: tokens.textTertiary,
                    }}
                  >
                    {p.portalUrl}
                  </Text>
                </View>
                {!p.builtin && (
                  <Pressable onPress={() => deletePublishCustomPlatform(p.id)}>
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.danger,
                      }}
                    >
                      删除
                    </Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  rowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
  },
  betweenRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  actionBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  chapterRow: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
});

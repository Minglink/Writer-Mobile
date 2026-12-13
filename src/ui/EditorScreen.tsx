import * as Clipboard from "expo-clipboard";
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  countManuscriptWords,
  DESKTOP_CHARACTER_TYPES,
  type DesktopCharacterGroupId,
} from "../core/book-factory";
import { LONG_STAGE_META } from "../core/genres";
import { runManuscriptAudit } from "../core/studios-and-audit";
import type { ManuscriptMatch } from "../core/manuscript-search";
import type { LongStageId } from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";
import { AiCoWriteSheet } from "./AiCoWriteSheet";
import { ManuscriptFindBar } from "./ManuscriptFindBar";

function revealWebMatch(
  area: HTMLTextAreaElement,
  source: string,
  { start, end }: ManuscriptMatch
) {
  // textarea 将 CRLF 折为 LF，替换仍使用原稿的下标。
  if (source.length !== area.value.length) {
    start = source.slice(0, start).replace(/\r\n/g, "\n").length;
    end = source.slice(0, end).replace(/\r\n/g, "\n").length;
  }
  area.focus();
  area.setSelectionRange(start, end);
  if (area.scrollHeight <= area.clientHeight) return;
  const style = getComputedStyle(area);
  const mirror = document.createElement("div");
  Object.assign(mirror.style, {
    position: "fixed",
    visibility: "hidden",
    width: area.clientWidth + "px",
    font: style.font,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    whiteSpace: style.whiteSpace,
    overflowWrap: style.overflowWrap,
    wordBreak: style.wordBreak,
  });
  mirror.textContent = area.value.slice(0, start);
  const marker = document.createElement("span");
  marker.textContent = area.value.slice(start, end);
  mirror.append(marker, area.value.slice(end));
  document.body.append(mirror);
  const top = marker.offsetTop;
  mirror.remove();
  if (
    top < area.scrollTop ||
    top + parseFloat(style.lineHeight) > area.scrollTop + area.clientHeight
  ) {
    area.scrollTop = Math.max(0, top - area.clientHeight / 3);
  }
}

export const EditorScreen: React.FC = () => {
  const {
    state,
    tokens,
    activeBook,
    treeNodes,
    selectedNode,
    selectNode,
    selectedTabKey,
    setSelectedTabKey,
    jumpToFile,
    activeFilePath,
    activeFileTitle,
    activeFileContent,
    saveStatus,
    canUndo,
    canRedo,
    undoEdit,
    redoEdit,
    editActiveFile,
    addChapterOrUnit,
    addCharacterCard,
    addWorldbuildingItem,
    addStoryPlot,
    addAcademicRefCard,
    searchCurrentBook,
    activeFileVersions,
    saveVersionSnapshot,
    restoreVersionSnapshot,
    exportActiveBook,
    setActiveTab,
    notify,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const selectedStage = selectedNode?.stage ?? "manuscript";
  const [drawerStage, setDrawerStage] = useState<LongStageId>(selectedStage);
  const [treeVisible, setTreeVisible] = useState(false);
  const [aiVisible, setAiVisible] = useState(false);
  const editor = useRef<React.ComponentRef<typeof TextInput>>(null);
  const documentKey = activeBook?.id + ":" + activeFilePath;
  const [find, setFind] = useState<{ key: string; query: string } | null>(null);
  const pendingWebJump = useRef<typeof find>(null);
  const searchOpen = find?.key === documentKey;
  useEffect(() => {
    setFind((current) => (current?.key === documentKey ? current : null));
  }, [documentKey]);

  const locateMatch = useCallback(({ start, end }: ManuscriptMatch) => {
    const input = editor.current;
    if (!input) return;
    if (Platform.OS === "web") {
      revealWebMatch(input as unknown as HTMLTextAreaElement, activeFileContent, {
        start,
        end,
      });
      return;
    }
    requestAnimationFrame(() => {
      if (editor.current !== input) return;
      input.focus();
      input.setSelection(start, end);
    });
  }, [activeFileContent]);
  const [bookSearchModalOpen, setBookSearchModalOpen] = useState(false);
  const [bookSearchQuery, setBookSearchQuery] = useState("");
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [snapshotLabelInput, setSnapshotLabelInput] = useState("");

  const [newTitleInput, setNewTitleInput] = useState("");
  const [newCharName, setNewCharName] = useState("");
  const [charGroup, setCharGroup] =
    useState<DesktopCharacterGroupId>("protagonist");
  const [academicAddKind, setAcademicAddKind] = useState<"section" | "ref">(
    "section"
  );
  const [newCiteKey, setNewCiteKey] = useState("");
  const [newRefTitle, setNewRefTitle] = useState("");

  const wordCount = useMemo(
    () => countManuscriptWords(activeFileContent),
    [activeFileContent]
  );

  const pendingProposalsCount = useMemo(() => {
    if (!activeBook) return 0;
    const msgs = state.conversationsByBookId[activeBook.id] ?? [];
    return msgs.filter((m) => m.proposal?.status === "pending").length;
  }, [activeBook, state.conversationsByBookId]);

  const stageFilteredNodes = useMemo(() => {
    if (!treeVisible || !activeBook) return [];
    if (activeBook.spaceType !== "long") return treeNodes;
    return treeNodes.filter((n) => n.stage === drawerStage);
  }, [activeBook, treeNodes, drawerStage, treeVisible]);

  const bookSearchHits = useMemo(
    () =>
      bookSearchModalOpen && bookSearchQuery.trim()
        ? searchCurrentBook(bookSearchQuery.trim())
        : [],
    [bookSearchModalOpen, bookSearchQuery, searchCurrentBook]
  );

  const deferredContent = useDeferredValue(activeFileContent);
  const auditContent = auditModalOpen ? activeFileContent : deferredContent;
  const auditReport = useMemo(
    () => runManuscriptAudit(auditContent),
    [auditContent]
  );

  const activeWorldCategoryId = useMemo(() => {
    if (selectedNode?.id.startsWith("wb:")) {
      return selectedNode.id.slice(3);
    }
    const firstWb = treeNodes.find((n) => n.id.startsWith("wb:"));
    return firstWb ? firstWb.id.slice(3) : "world_power";
  }, [selectedNode, treeNodes]);

  const handleCopyContent = async () => {
    await Clipboard.setStringAsync(activeFileContent);
    notify("已复制当前文稿全文到剪贴板", "success");
  };

  const handleSelectStage = (stage: LongStageId) => {
    if (selectedStage === stage) return;
    const firstInStage = treeNodes.find((n) => n.stage === stage);
    if (firstInStage) selectNode(firstInStage.id);
    else {
      setDrawerStage(stage);
      setTreeVisible(true);
    }
  };

  if (!activeBook) {
    return (
      <View
        style={[
          styles.emptyWrap,
          { backgroundColor: tokens.surfaceMain },
        ]}
      >
        <Text
          style={{
            fontSize: Math.round(16 * s),
            fontWeight: "600",
            color: tokens.textPrimary,
          }}
        >
          当前尚未打开作品
        </Text>
        <Text
          style={{
            fontSize: Math.round(13 * s),
            color: tokens.textSecondary,
            marginTop: 6,
          }}
        >
          请先从书架选择一部作品，或新建书籍开启连载。
        </Text>
        <Pressable
          onPress={() => setActiveTab("bookshelf")}
          style={[
            styles.goShelfBtn,
            { backgroundColor: tokens.neutralSolid },
          ]}
        >
          <Text
            style={{
              fontSize: Math.round(13 * s),
              fontWeight: "600",
              color: tokens.neutralSolidContrast,
            }}
          >
            前往书架
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: tokens.surfaceMain }]}>
      {/* 1. Top Workspace Header */}
      <View
        style={[
          styles.topHeader,
          {
            backgroundColor: tokens.sidebarSurface,
            borderBottomColor: tokens.themeLineSoft,
          },
        ]}
      >
        <Pressable
          onPress={() => {
            setDrawerStage(selectedStage);
            setTreeVisible(true);
          }}
          style={[
            styles.headerActionBtn,
            {
              backgroundColor: tokens.surfaceMain,
              borderColor: tokens.themeLineSoft,
            },
          ]}
        >
          <Text
            style={{
              fontSize: Math.round(12 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
            }}
          >
            ☰ 目录
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTreeVisible(true)}
          style={{ flex: 1, marginHorizontal: 8 }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: Math.round(11 * s),
              color: tokens.textTertiary,
            }}
          >
            《{activeBook.title}》
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontSize: Math.round(14 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
            }}
          >
            {selectedNode?.title ?? "文稿"}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setAiVisible(true)}
          style={[
            styles.aiBtn,
            { backgroundColor: tokens.neutralSolid },
          ]}
        >
          <Text
            style={{
              fontSize: Math.round(12 * s),
              fontWeight: "600",
              color: tokens.neutralSolidContrast,
            }}
          >
            ✦ 编剧室{pendingProposalsCount > 0 ? ` (${pendingProposalsCount})` : ""}
          </Text>
        </Pressable>
      </View>

      {/* 2. Five-Stage Switcher for Long-Form Workbench */}
      {activeBook.spaceType === "long" && (
        <View
          style={[
            styles.stageStrip,
            {
              backgroundColor: tokens.surfaceRaised,
              borderBottomColor: tokens.themeLineSoft,
            },
          ]}
        >
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}
          >
            {LONG_STAGE_META.map((st) => {
              const active = st.id === selectedStage;
              return (
                <Pressable
                  key={st.id}
                  onPress={() => handleSelectStage(st.id)}
                  style={[
                    styles.stageChip,
                    {
                      backgroundColor: active
                        ? tokens.accentSoft
                        : "transparent",
                      borderColor: active ? tokens.accent : "transparent",
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(12 * s),
                      fontWeight: active ? "600" : "400",
                      color: active ? tokens.accent : tokens.textSecondary,
                    }}
                  >
                    {st.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* 3. Associated File Switcher Row (per DESIGN.md: own row, shrink-to-fit, hidden when single file) */}
      {selectedNode && selectedNode.tabs.length > 1 && (
        <View
          style={[
            styles.assocRow,
            {
              backgroundColor: tokens.surfaceMuted,
              borderBottomColor: tokens.themeLineSoft,
            },
          ]}
        >
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 12 }}
          >
            <View
              style={[
                styles.segmentedGroup,
                { backgroundColor: tokens.surfaceHover },
              ]}
            >
              {selectedNode.tabs.map((tab) => {
                const isSel = tab.key === selectedTabKey;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => setSelectedTabKey(tab.key)}
                    style={[
                      styles.segItem,
                      isSel && { backgroundColor: tokens.surfaceMain },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        fontWeight: isSel ? "600" : "400",
                        color: isSel
                          ? tokens.textPrimary
                          : tokens.textSecondary,
                      }}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      )}

      {/* 4. Single-Row Action Toolbar (horizontally scrollable) */}
      <View
        style={[
          styles.toolbarRow,
          {
            backgroundColor: tokens.surfaceMuted,
            borderBottomColor: tokens.themeLineSoft,
          },
        ]}
      >
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.toolbarScrollContent}
        >
          <View
            style={[
              styles.segmentedGroup,
              { backgroundColor: tokens.surfaceHover },
            ]}
          >
            {(
              [
                ["edit", "编辑"],
                ["preview", "预览"],
              ] as const
            ).map(([mId, mLabel]) => {
              const active = viewMode === mId;
              return (
                <Pressable
                  key={mId}
                  onPress={() => {
                    if (mId === "preview") setFind(null);
                    setViewMode(mId);
                  }}
                  style={[
                    styles.segItem,
                    active && { backgroundColor: tokens.surfaceMain },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(11.5 * s),
                      fontWeight: active ? "600" : "400",
                      color: active
                        ? tokens.textPrimary
                        : tokens.textSecondary,
                    }}
                  >
                    {mLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={[
              styles.toolbarDivider,
              { backgroundColor: tokens.themeLineSoft },
            ]}
          />

          <Pressable
            onPress={undoEdit}
            disabled={!canUndo}
            style={[
              styles.toolIconBtn,
              {
                backgroundColor: tokens.surfaceMain,
                borderColor: tokens.themeLineSoft,
                opacity: canUndo ? 1 : 0.4,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: tokens.textPrimary,
              }}
            >
              ↶ 撤销
            </Text>
          </Pressable>

          <Pressable
            onPress={redoEdit}
            disabled={!canRedo}
            style={[
              styles.toolIconBtn,
              {
                backgroundColor: tokens.surfaceMain,
                borderColor: tokens.themeLineSoft,
                opacity: canRedo ? 1 : 0.4,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: tokens.textPrimary,
              }}
            >
              ↷ 重做
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setFind(null);
              setBookSearchModalOpen(true);
            }}
            style={[
              styles.toolIconBtn,
              {
                backgroundColor: tokens.surfaceMain,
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
              全书检索
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setAuditModalOpen(true)}
            style={[
              styles.toolIconBtn,
              {
                backgroundColor:
                  auditReport.issues.length > 0
                    ? tokens.warningSoft
                    : tokens.surfaceMain,
                borderColor:
                  auditReport.issues.length > 0
                    ? tokens.warning
                    : tokens.themeLineSoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: tokens.textPrimary,
              }}
            >
              成稿体检{auditReport.issues.length > 0 ? ` (${auditReport.issues.length})` : ""}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setVersionModalOpen(true)}
            style={[
              styles.toolIconBtn,
              {
                backgroundColor: tokens.surfaceMain,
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
              历史版本 ({activeFileVersions.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setViewMode("edit");
              setFind(searchOpen ? null : { key: documentKey, query: "" });
            }}
            style={[
              styles.toolIconBtn,
              {
                backgroundColor: searchOpen
                  ? tokens.accentSoft
                  : tokens.surfaceMain,
                borderColor: searchOpen
                  ? tokens.accent
                  : tokens.themeLineSoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: searchOpen ? tokens.accent : tokens.textPrimary,
              }}
            >
              查找替换
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void handleCopyContent()}
            style={[
              styles.toolIconBtn,
              {
                backgroundColor: tokens.surfaceMain,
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
              复制全文
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void exportActiveBook()}
            style={[
              styles.toolIconBtn,
              {
                backgroundColor: tokens.surfaceMain,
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
              导出 .md
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      {searchOpen && (
        <ManuscriptFindBar
          key={documentKey}
          initialQuery={find.query}
          onLocate={locateMatch}
          onClose={() => setFind(null)}
        />
      )}

      {/* 5. Main Book-Page Writing & Reading Surface */}
      {viewMode === "edit" ? (
        <View style={[styles.editorScroll, { paddingHorizontal: 18, paddingTop: 18 }]}>
          <Text
            style={{
              fontSize: Math.round(19 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
              fontFamily: tokens.editorFontFamily,
              marginBottom: 12,
            }}
          >
            {activeFileTitle}
          </Text>
          <TextInput
            key={documentKey}
            ref={editor}
            value={activeFileContent}
            onChangeText={editActiveFile}
            multiline
            placeholder="在书页上落笔第一行正文，或点击右上角「✦ 编剧室」呼出六角色协同脑暴/续写……"
            placeholderTextColor={tokens.textTertiary}
            style={[
              styles.proseInput,
              {
                color: tokens.textPrimary,
                fontSize: tokens.editorFontSize,
                lineHeight: Math.round(tokens.editorFontSize * 1.75),
                fontFamily: tokens.editorFontFamily,
              },
            ]}
          />
        </View>
      ) : (
        <ScrollView
          style={styles.editorScroll}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 18,
            paddingBottom: 42,
          }}
        >
          <Text
            style={{
              fontSize: Math.round(20 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
              fontFamily: tokens.editorFontFamily,
              marginBottom: 14,
            }}
          >
            {activeFileTitle}
          </Text>
          {(activeFileContent.trim()
            ? activeFileContent.split("\n")
            : ["（当前文稿暂无内容）"]
          ).map((line, idx) => {
            const trimmed = line.trim();
            if (!trimmed) {
              return <View key={idx} style={{ height: 10 }} />;
            }
            const isH1 = trimmed.startsWith("# ");
            const isH2 = trimmed.startsWith("## ");
            const isQuote = trimmed.startsWith("> ");
            return (
              <Text
                key={idx}
                style={{
                  fontSize: isH1
                    ? tokens.editorFontSize + 4
                    : isH2
                      ? tokens.editorFontSize + 2
                      : tokens.editorFontSize,
                  fontWeight: isH1 || isH2 ? "600" : "400",
                  color: isQuote ? tokens.textSecondary : tokens.textPrimary,
                  lineHeight: Math.round(tokens.editorFontSize * 1.8),
                  fontFamily: tokens.editorFontFamily,
                  marginBottom: 8,
                  paddingLeft: isQuote ? 10 : 0,
                  borderLeftWidth: isQuote ? 2 : 0,
                  borderLeftColor: tokens.accent,
                }}
              >
                {trimmed.replace(/^#{1,3}\s+|^>\s+/, "")}
              </Text>
            );
          })}
        </ScrollView>
      )}

      {/* 6. Unified Bottom Status Bar */}
      <View
        style={[
          styles.statusBar,
          {
            backgroundColor: tokens.surfaceMuted,
            borderTopColor: tokens.themeLineSoft,
          },
        ]}
      >
        <Text
          style={{
            fontSize: Math.round(11 * s),
            color: tokens.textSecondary,
          }}
        >
          当前 {wordCount.toLocaleString()} 字
        </Text>
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            textAlign: "center",
            fontSize: Math.round(10.5 * s),
            color: tokens.textTertiary,
            marginHorizontal: 8,
          }}
        >
          {activeFileTitle}
        </Text>
        <Text
          style={{
            fontSize: Math.round(11 * s),
            color:
              saveStatus === "failed" ? tokens.dangerText :
              saveStatus === "saved" ? tokens.success : tokens.textSecondary,
            fontWeight: "500",
          }}
        >
          {saveStatus === "failed" ? "● 未保存" : saveStatus === "saved" ? "● 已保存" : "◌ 保存中"}
        </Text>
      </View>

      {/* Directory Tree Drawer Modal */}
      <Modal
        visible={treeVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setTreeVisible(false)}
      >
        <View
          style={[styles.drawerBackdrop, { backgroundColor: tokens.backdrop }]}
        >
          <View
            style={[
              styles.drawerPanel,
              {
                backgroundColor: tokens.sidebarSurface,
                borderRightColor: tokens.themeLine,
              },
            ]}
          >
            <View
              style={[
                styles.drawerHeader,
                { borderBottomColor: tokens.themeLineSoft },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: Math.round(15 * s),
                    fontWeight: "600",
                    color: tokens.textPrimary,
                  }}
                >
                  《{activeBook.title}》
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(11 * s),
                    color: tokens.textTertiary,
                    marginTop: 2,
                  }}
                >
                  目录树导航 · {activeBook.genre}
                </Text>
              </View>
              <Pressable
                onPress={() => setTreeVisible(false)}
                style={[
                  styles.headerActionBtn,
                  {
                    backgroundColor: tokens.surfaceMain,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.textSecondary,
                  }}
                >
                  收起
                </Text>
              </Pressable>
            </View>

            {activeBook.spaceType === "long" && (
              <View
                style={[
                  styles.drawerStageWrap,
                  { borderBottomColor: tokens.themeLineSoft },
                ]}
              >
                {LONG_STAGE_META.map((st) => {
                  const on = st.id === drawerStage;
                  return (
                    <Pressable
                      key={st.id}
                      onPress={() => setDrawerStage(st.id)}
                      style={[
                        styles.drawerStageBtn,
                        {
                          backgroundColor: on
                            ? tokens.accentSoft
                            : tokens.surfaceMain,
                          borderColor: on
                            ? tokens.accent
                            : tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          fontWeight: on ? "600" : "400",
                          color: on ? tokens.accent : tokens.textSecondary,
                        }}
                      >
                        {st.shortLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ padding: 12, gap: 6 }}
            >
              {stageFilteredNodes.map((node) => {
                const isSelected = node.id === selectedNode?.id;
                const subtitle = node.subtitle;
                return (
                  <Pressable
                    key={node.id}
                    onPress={() => {
                      selectNode(node.id);
                      setTreeVisible(false);
                    }}
                    style={[
                      styles.treeItem,
                      {
                        backgroundColor: isSelected
                          ? tokens.surfaceSelected
                          : tokens.surfaceMain,
                        borderColor: isSelected
                          ? tokens.accent
                          : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        flex: 1,
                        fontSize: Math.round(13 * s),
                        fontWeight: isSelected ? "600" : "400",
                        color: isSelected
                          ? tokens.accent
                          : tokens.textPrimary,
                      }}
                    >
                      {node.title}
                    </Text>
                    {subtitle && (
                      <Text
                        style={{
                          fontSize: Math.round(11 * s),
                          color: tokens.textTertiary,
                        }}
                      >
                        {subtitle}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Stage-Aware Deep Structural Creation Footer */}
            <View
              style={[
                styles.drawerFooter,
                { borderTopColor: tokens.themeLineSoft },
              ]}
            >
              {activeBook.spaceType === "long" &&
              drawerStage === "characters" ? (
                <View style={{ gap: 6 }}>
                  <ScrollView
                    horizontal
                    keyboardShouldPersistTaps="handled"
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 5 }}
                  >
                    {DESKTOP_CHARACTER_TYPES.map((ct) => {
                      const on = ct.id === charGroup;
                      return (
                        <Pressable
                          key={ct.id}
                          onPress={() => setCharGroup(ct.id)}
                          style={[
                            styles.drawerStageBtn,
                            {
                              backgroundColor: on
                                ? tokens.accentSoft
                                : tokens.surfaceMain,
                              borderColor: on
                                ? tokens.accent
                                : tokens.themeLineSoft,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: Math.round(11 * s),
                              color: on ? tokens.accent : tokens.textSecondary,
                            }}
                          >
                            {ct.title}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <TextInput
                      value={newCharName}
                      onChangeText={setNewCharName}
                      placeholder="输入新角色姓名…"
                      placeholderTextColor={tokens.textTertiary}
                      style={[
                        styles.drawerInput,
                        {
                          backgroundColor: tokens.surfaceMain,
                          borderColor: tokens.themeLine,
                          color: tokens.textPrimary,
                          fontSize: Math.round(12 * s),
                        },
                      ]}
                    />
                    <Pressable
                      onPress={() => {
                        addCharacterCard(newCharName, charGroup);
                        setNewCharName("");
                        setTreeVisible(false);
                      }}
                      style={[
                        styles.drawerAddBtn,
                        { backgroundColor: tokens.neutralSolid },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(12 * s),
                          fontWeight: "600",
                          color: tokens.neutralSolidContrast,
                        }}
                      >
                        + 人物卡
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : activeBook.spaceType === "long" &&
                drawerStage === "worldbuilding" ? (
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <TextInput
                    value={newTitleInput}
                    onChangeText={setNewTitleInput}
                    placeholder="在当前分类下新建世界观条目…"
                    placeholderTextColor={tokens.textTertiary}
                    style={[
                      styles.drawerInput,
                      {
                        backgroundColor: tokens.surfaceMain,
                        borderColor: tokens.themeLine,
                        color: tokens.textPrimary,
                        fontSize: Math.round(12 * s),
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => {
                      addWorldbuildingItem(activeWorldCategoryId, newTitleInput);
                      setNewTitleInput("");
                      setTreeVisible(false);
                    }}
                    style={[
                      styles.drawerAddBtn,
                      { backgroundColor: tokens.neutralSolid },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(12 * s),
                        fontWeight: "600",
                        color: tokens.neutralSolidContrast,
                      }}
                    >
                      + 设定条目
                    </Text>
                  </Pressable>
                </View>
              ) : activeBook.spaceType === "long" &&
                drawerStage === "plot" ? (
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <TextInput
                    value={newTitleInput}
                    onChangeText={setNewTitleInput}
                    placeholder="新建故事情节名称…"
                    placeholderTextColor={tokens.textTertiary}
                    style={[
                      styles.drawerInput,
                      {
                        backgroundColor: tokens.surfaceMain,
                        borderColor: tokens.themeLine,
                        color: tokens.textPrimary,
                        fontSize: Math.round(12 * s),
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => {
                      addStoryPlot(newTitleInput);
                      setNewTitleInput("");
                      setTreeVisible(false);
                    }}
                    style={[
                      styles.drawerAddBtn,
                      { backgroundColor: tokens.neutralSolid },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(12 * s),
                        fontWeight: "600",
                        color: tokens.neutralSolidContrast,
                      }}
                    >
                      + 故事情节
                    </Text>
                  </Pressable>
                </View>
              ) : activeBook.spaceType === "academic" ? (
                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {(
                      [
                        ["section", "新建章节"],
                        ["ref", "新建文献卡"],
                      ] as const
                    ).map(([k, lbl]) => {
                      const on = academicAddKind === k;
                      return (
                        <Pressable
                          key={k}
                          onPress={() => setAcademicAddKind(k)}
                          style={[
                            styles.drawerStageBtn,
                            {
                              backgroundColor: on
                                ? tokens.accentSoft
                                : tokens.surfaceMain,
                              borderColor: on
                                ? tokens.accent
                                : tokens.themeLineSoft,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: Math.round(11 * s),
                              color: on ? tokens.accent : tokens.textSecondary,
                            }}
                          >
                            {lbl}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {academicAddKind === "ref" ? (
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      <TextInput
                        value={newCiteKey}
                        onChangeText={setNewCiteKey}
                        placeholder="CiteKey (如 wang2026)"
                        placeholderTextColor={tokens.textTertiary}
                        style={[
                          styles.drawerInput,
                          {
                            backgroundColor: tokens.surfaceMain,
                            borderColor: tokens.themeLine,
                            color: tokens.textPrimary,
                            fontSize: Math.round(11.5 * s),
                          },
                        ]}
                      />
                      <TextInput
                        value={newRefTitle}
                        onChangeText={setNewRefTitle}
                        placeholder="文献标题"
                        placeholderTextColor={tokens.textTertiary}
                        style={[
                          styles.drawerInput,
                          {
                            backgroundColor: tokens.surfaceMain,
                            borderColor: tokens.themeLine,
                            color: tokens.textPrimary,
                            fontSize: Math.round(11.5 * s),
                          },
                        ]}
                      />
                      <Pressable
                        onPress={() => {
                          addAcademicRefCard({
                            citeKey: newCiteKey || "ref2026",
                            title: newRefTitle || "核心文献卡片",
                          });
                          setNewCiteKey("");
                          setNewRefTitle("");
                          setTreeVisible(false);
                        }}
                        style={[
                          styles.drawerAddBtn,
                          { backgroundColor: tokens.neutralSolid },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(12 * s),
                            fontWeight: "600",
                            color: tokens.neutralSolidContrast,
                          }}
                        >
                          + 文献
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      <TextInput
                        value={newTitleInput}
                        onChangeText={setNewTitleInput}
                        placeholder="新学术章节标题…"
                        placeholderTextColor={tokens.textTertiary}
                        style={[
                          styles.drawerInput,
                          {
                            backgroundColor: tokens.surfaceMain,
                            borderColor: tokens.themeLine,
                            color: tokens.textPrimary,
                            fontSize: Math.round(12 * s),
                          },
                        ]}
                      />
                      <Pressable
                        onPress={() => {
                          addChapterOrUnit(newTitleInput);
                          setNewTitleInput("");
                          setTreeVisible(false);
                        }}
                        style={[
                          styles.drawerAddBtn,
                          { backgroundColor: tokens.neutralSolid },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(12 * s),
                            fontWeight: "600",
                            color: tokens.neutralSolidContrast,
                          }}
                        >
                          + 章节
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              ) : (
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <TextInput
                    value={newTitleInput}
                    onChangeText={setNewTitleInput}
                    placeholder={
                      activeBook.spaceType === "long"
                        ? "新章标题（留空自动编号）"
                        : activeBook.spaceType === "mystery"
                          ? "新增嫌疑角色姓名"
                          : "新分节/分集标题（可留空）"
                    }
                    placeholderTextColor={tokens.textTertiary}
                    style={[
                      styles.drawerInput,
                      {
                        backgroundColor: tokens.surfaceMain,
                        borderColor: tokens.themeLine,
                        color: tokens.textPrimary,
                        fontSize: Math.round(12 * s),
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => {
                      addChapterOrUnit(newTitleInput);
                      setNewTitleInput("");
                      setTreeVisible(false);
                    }}
                    style={[
                      styles.drawerAddBtn,
                      { backgroundColor: tokens.neutralSolid },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(12 * s),
                        fontWeight: "600",
                        color: tokens.neutralSolidContrast,
                      }}
                    >
                      {activeBook.spaceType === "long"
                        ? "+ 新建章"
                        : activeBook.spaceType === "mystery"
                          ? "+ 新角色"
                          : "+ 新建节"}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
          <Pressable
            style={{ flex: 1 }}
            onPress={() => setTreeVisible(false)}
          />
        </View>
      </Modal>

      {/* Full-Book Search Modal */}
      <Modal
        visible={bookSearchModalOpen}
        animationType="slide"
        onDismiss={() => {
          const jump = pendingWebJump.current;
          pendingWebJump.current = null;
          if (jump?.key === documentKey) setFind(jump);
        }}
        transparent
        onRequestClose={() => setBookSearchModalOpen(false)}
      >
        <View style={[styles.sheetBackdrop, { backgroundColor: tokens.backdrop }]}>
          <View
            style={[
              styles.toolModalCard,
              {
                backgroundColor: tokens.surfaceMain,
                borderColor: tokens.themeLine,
              },
            ]}
          >
            <View
              style={[
                styles.toolModalHeader,
                { borderBottomColor: tokens.themeLineSoft },
              ]}
            >
              <Text
                numberOfLines={2}
                style={{
                  flex: 1,
                  fontSize: Math.round(15.5 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                }}
              >
                全书检索 · 《{activeBook.title}》
              </Text>
              <Pressable
                onPress={() => setBookSearchModalOpen(false)}
                style={[
                  styles.headerActionBtn,
                  {
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.textSecondary,
                  }}
                >
                  关闭
                </Text>
              </Pressable>
            </View>

            <View style={{ padding: 14, gap: 10, flex: 1 }}>
              <TextInput
                value={bookSearchQuery}
                onChangeText={setBookSearchQuery}
                placeholder="输入人名、道具、伏笔词检索全书设定与章节…"
                placeholderTextColor={tokens.textTertiary}
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLine,
                    color: tokens.textPrimary,
                    fontSize: Math.round(13 * s),
                  },
                ]}
              />

              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 8, paddingBottom: 20 }}
              >
                {bookSearchQuery.trim() && bookSearchHits.length === 0 && (
                  <Text
                    style={{
                      fontSize: Math.round(12.5 * s),
                      color: tokens.textTertiary,
                      textAlign: "center",
                      paddingVertical: 20,
                    }}
                  >
                    未在全书文档中找到「{bookSearchQuery}」
                  </Text>
                )}
                {bookSearchHits.map((hit) => (
                  <Pressable
                    key={`${hit.nodeId}:${hit.path}`}
                    onPress={() => {
                      setViewMode("edit");
                      const jump = {
                        key: activeBook.id + ":" + hit.path,
                        query: bookSearchQuery.trim(),
                      };
                      // Web 弹窗退出时会把焦点交还原按钮，等它关闭再选中正文。
                      if (Platform.OS === "web") pendingWebJump.current = jump;
                      else setFind(jump);
                      jumpToFile(hit.nodeId, hit.tabKey);
                      setBookSearchModalOpen(false);
                    }}
                    style={[
                      styles.hitCard,
                      {
                        backgroundColor: tokens.surfaceRaised,
                        borderColor: tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          flex: 1,
                          fontSize: Math.round(13 * s),
                          fontWeight: "600",
                          color: tokens.textPrimary,
                        }}
                      >
                        {hit.title}
                      </Text>
                      <Text
                        style={{
                          fontSize: Math.round(11 * s),
                          color: tokens.accent,
                          fontWeight: "600",
                        }}
                      >
                        {hit.matchCount} 处匹配 →
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.textSecondary,
                        lineHeight: Math.round(17 * s),
                        marginTop: 4,
                      }}
                    >
                      {hit.snippet}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>

      {/* 0-Token Manuscript De-AI Audit Modal */}
      <Modal
        visible={auditModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setAuditModalOpen(false)}
      >
        <View style={[styles.sheetBackdrop, { backgroundColor: tokens.backdrop }]}>
          <View
            style={[
              styles.toolModalCard,
              {
                backgroundColor: tokens.surfaceMain,
                borderColor: tokens.themeLine,
              },
            ]}
          >
            <View
              style={[
                styles.toolModalHeader,
                { borderBottomColor: tokens.themeLineSoft },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(15.5 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                }}
              >
                0-Token 成稿体检（去 AI 味 / 引号 / 节奏）
              </Text>
              <Pressable
                onPress={() => setAuditModalOpen(false)}
                style={[
                  styles.headerActionBtn,
                  {
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.textSecondary,
                  }}
                >
                  关闭
                </Text>
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
              <View
                style={[
                  styles.hitCard,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(18 * s),
                    fontWeight: "700",
                    color:
                      auditReport.score >= 88
                        ? tokens.success
                        : tokens.warning,
                  }}
                >
                  文风健康度 {auditReport.score} 分
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    color: tokens.textSecondary,
                    marginTop: 4,
                  }}
                >
                  共 {auditReport.wordCount} 字 · {auditReport.paragraphCount} 个自然段 · 检出{" "}
                  {auditReport.issues.length} 项关注点
                </Text>
              </View>

              {auditReport.issues.length === 0 ? (
                <View style={{ paddingVertical: 20, alignItems: "center" }}>
                  <Text
                    style={{
                      fontSize: Math.round(13 * s),
                      color: tokens.success,
                      fontWeight: "600",
                    }}
                  >
                    ✓ 未检出高频 AI 套话、未闭合引号或过密长段，文风干净利落
                  </Text>
                </View>
              ) : (
                auditReport.issues.map((issue) => (
                  <View
                    key={issue.id}
                    style={[
                      styles.hitCard,
                      {
                        backgroundColor: tokens.surfaceRaised,
                        borderColor:
                          issue.severity === "warning"
                            ? tokens.warning
                            : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(12.5 * s),
                        fontWeight: "600",
                        color: tokens.textPrimary,
                      }}
                    >
                      {issue.severity === "warning" ? "⚠ " : "• "}
                      {issue.title}
                    </Text>
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.textSecondary,
                        marginTop: 4,
                      }}
                    >
                      建议：{issue.suggestion}
                    </Text>
                    {issue.replaceFrom !== undefined && (
                      <Pressable
                        onPress={() => {
                          editActiveFile(
                            activeFileContent
                              .split(issue.replaceFrom!)
                              .join(issue.replaceTo ?? "")
                          );
                          notify(`已清理「${issue.replaceFrom}」`, "success");
                        }}
                        style={[
                          styles.inlineFixBtn,
                          {
                            backgroundColor: tokens.neutralSolid,
                            marginTop: 8,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(11.5 * s),
                            fontWeight: "600",
                            color: tokens.neutralSolidContrast,
                          }}
                        >
                          一键剔除该套话词
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Document Version History Snapshot Modal */}
      <Modal
        visible={versionModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setVersionModalOpen(false)}
      >
        <View style={[styles.sheetBackdrop, { backgroundColor: tokens.backdrop }]}>
          <View
            style={[
              styles.toolModalCard,
              {
                backgroundColor: tokens.surfaceMain,
                borderColor: tokens.themeLine,
              },
            ]}
          >
            <View
              style={[
                styles.toolModalHeader,
                { borderBottomColor: tokens.themeLineSoft },
              ]}
            >
              <Text
                numberOfLines={2}
                style={{
                  flex: 1,
                  fontSize: Math.round(15.5 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                }}
              >
                历史版本快照 · {activeFileTitle}
              </Text>
              <Pressable
                onPress={() => setVersionModalOpen(false)}
                style={[
                  styles.headerActionBtn,
                  {
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.textSecondary,
                  }}
                >
                  关闭
                </Text>
              </Pressable>
            </View>

            <View style={{ padding: 14, gap: 10, flex: 1 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={snapshotLabelInput}
                  onChangeText={setSnapshotLabelInput}
                  placeholder="输入版本备注（如：精修前定稿）"
                  placeholderTextColor={tokens.textTertiary}
                  style={[
                    styles.findInput,
                    {
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.themeLine,
                      color: tokens.textPrimary,
                      fontSize: Math.round(12.5 * s),
                    },
                  ]}
                />
                <Pressable
                  onPress={() => {
                    saveVersionSnapshot(snapshotLabelInput);
                    setSnapshotLabelInput("");
                  }}
                  style={[
                    styles.replaceBtn,
                    { backgroundColor: tokens.neutralSolid },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(12 * s),
                      fontWeight: "600",
                      color: tokens.neutralSolidContrast,
                    }}
                  >
                    + 存快照
                  </Text>
                </Pressable>
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 8, paddingBottom: 20 }}
              >
                {activeFileVersions.length === 0 ? (
                  <Text
                    style={{
                      fontSize: Math.round(12.5 * s),
                      color: tokens.textTertiary,
                      textAlign: "center",
                      paddingVertical: 20,
                    }}
                  >
                    当前文稿暂无快照（接受智能体 Diff 提案时会自动备份原稿，也可点击上方手动保存）
                  </Text>
                ) : (
                  activeFileVersions.map((ver) => (
                    <View
                      key={ver.id}
                      style={[
                        styles.hitCard,
                        {
                          backgroundColor: tokens.surfaceRaised,
                          borderColor: tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontSize: Math.round(13 * s),
                              fontWeight: "600",
                              color: tokens.textPrimary,
                            }}
                          >
                            {ver.label}
                          </Text>
                          <Text
                            style={{
                              fontSize: Math.round(11 * s),
                              color: tokens.textTertiary,
                              marginTop: 2,
                            }}
                          >
                            {ver.wordCount} 字 ·{" "}
                            {new Date(ver.createdAt).toLocaleString()}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => {
                            restoreVersionSnapshot(ver.id);
                            setVersionModalOpen(false);
                          }}
                          style={[
                            styles.headerActionBtn,
                            {
                              backgroundColor: tokens.surfaceMain,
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
                            恢复此版
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>

      {/* AI Co-Write & Writers' Room Drawer */}
      <AiCoWriteSheet
        visible={aiVisible}
        onClose={() => setAiVisible(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  goShelfBtn: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  headerActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
  },
  aiBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 7,
  },
  stageStrip: {
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  stageChip: {
    paddingHorizontal: 11,
    paddingVertical: 4.5,
    borderRadius: 7,
    borderWidth: 1,
  },
  assocRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  segmentedGroup: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 2.5,
    borderRadius: 8,
    gap: 3,
  },
  segItem: {
    paddingHorizontal: 11,
    paddingVertical: 4.5,
    borderRadius: 6,
  },
  toolbarRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  toolbarScrollContent: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 6,
  },
  toolbarDivider: {
    width: 1,
    height: 18,
    marginHorizontal: 2,
  },
  toolIconBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  findInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  replaceBtn: {
    paddingHorizontal: 12,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  editorScroll: {
    flex: 1,
  },
  proseInput: {
    flex: 1,
    minHeight: 0,
    textAlignVertical: "top",
    padding: 0,
  },
  statusBar: {
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    borderTopWidth: 1,
  },
  drawerBackdrop: {
    flex: 1,
    flexDirection: "row",
  },
  drawerPanel: {
    width: "84%",
    maxWidth: 350,
    height: "100%",
    borderRightWidth: 1,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: 8,
  },
  drawerStageWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 10,
    gap: 6,
    borderBottomWidth: 1,
  },
  drawerStageBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  treeItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  drawerFooter: {
    padding: 12,
    borderTopWidth: 1,
  },
  drawerInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  drawerAddBtn: {
    paddingHorizontal: 12,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  toolModalCard: {
    height: "78%",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    overflow: "hidden",
  },
  toolModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalInput: {
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  hitCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  inlineFixBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 7,
  },
});

import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { countBookTotalWords } from "../core/book-factory";
import {
  CHANNEL_TROPES,
  CREATIVE_SPACES,
  LONG_GENRE_CHANNELS,
  LONG_PACING_MODES,
} from "../core/genres";
import type {
  BookSpaceType,
  LongPacingMode,
  MobileBookProject,
} from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";
import { CreateBookModal } from "./CreateBookModal";

export const BookshelfScreen: React.FC = () => {
  const {
    state,
    tokens,
    openBook,
    deleteBook,
    updateBookPositioning,
    setActiveTab,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const [search, setSearch] = useState("");
  const [spaceFilter, setSpaceFilter] = useState<"all" | BookSpaceType>("all");
  const [createVisible, setCreateVisible] = useState(false);
  const [confirmDeleteBook, setConfirmDeleteBook] =
    useState<MobileBookProject | null>(null);
  const [positioningBook, setPositioningBook] =
    useState<MobileBookProject | null>(null);
  const [posGenre, setPosGenre] = useState("");
  const [posPacing, setPosPacing] = useState<LongPacingMode>("qidian");
  const [posTropes, setPosTropes] = useState<string[]>([]);
  const [transitionNote, setTransitionNote] = useState("");

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.books.filter((b) => {
      if (spaceFilter !== "all" && b.spaceType !== spaceFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.genre.toLowerCase().includes(q) ||
        b.tropes.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [state.books, spaceFilter, search]);

  const totalAllWords = useMemo(
    () => state.books.reduce((acc, b) => acc + countBookTotalWords(b), 0),
    [state.books]
  );

  const openPositioningModal = (book: MobileBookProject) => {
    setPositioningBook(book);
    setPosGenre(book.genre);
    setPosPacing((book.pacingMode as LongPacingMode) ?? "qidian");
    setPosTropes([...book.tropes]);
    setTransitionNote("");
  };

  const spaceLabel = (sp: BookSpaceType) =>
    CREATIVE_SPACES.find((c) => c.id === sp)?.label ?? sp;

  return (
    <View style={[styles.root, { backgroundColor: tokens.surfaceMain }]}>
      {/* Top Literary Header */}
      <View
        style={[
          styles.topBar,
          { borderBottomColor: tokens.themeLineSoft },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: Math.round(10 * s),
              letterSpacing: 1.4,
              color: tokens.textTertiary,
              fontWeight: "600",
            }}
          >
            WRITER · 本地优先写作案头
          </Text>
          <Text
            style={{
              fontSize: Math.round(21 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
              marginTop: 2,
            }}
          >
            我的书架
          </Text>
        </View>
        <Pressable
          onPress={() => setCreateVisible(true)}
          style={[
            styles.newBookBtn,
            { backgroundColor: tokens.neutralSolid },
          ]}
        >
          <Text
            style={{
              color: tokens.neutralSolidContrast,
              fontSize: Math.round(12.5 * s),
              fontWeight: "600",
            }}
          >
            + 新建书籍
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Summary Strip */}
        <View
          style={[
            styles.summaryStrip,
            {
              backgroundColor: tokens.surfaceRaised,
              borderColor: tokens.themeLineSoft,
            },
          ]}
        >
          <View>
            <Text
              style={{
                fontSize: Math.round(11 * s),
                color: tokens.textTertiary,
              }}
            >
              本地存稿总量
            </Text>
            <Text
              style={{
                fontSize: Math.round(18 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
                marginTop: 2,
              }}
            >
              {state.books.length} 部作品 · {totalAllWords.toLocaleString()} 字
            </Text>
          </View>
          <Pressable
            onPress={() => setActiveTab("sync")}
            style={[
              styles.syncQuickBtn,
              {
                backgroundColor: tokens.surfaceMuted,
                borderColor: tokens.themeLine,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: tokens.textSecondary,
                fontWeight: "500",
              }}
            >
              {state.sync.lastSyncedAt ? "已连双端同步" : "连接电脑同步"}
            </Text>
          </Pressable>
        </View>

        {/* Search Input */}
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="搜索书名、题材赛道或流派标签……"
          placeholderTextColor={tokens.textTertiary}
          style={[
            styles.searchBox,
            {
              backgroundColor: tokens.surfaceMuted,
              borderColor: tokens.themeLineSoft,
              color: tokens.textPrimary,
              fontSize: Math.round(13 * s),
            },
          ]}
        />

        {/* Space Filter Row */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
        >
          {(
            [
              ["all", "全部空间"],
              ...CREATIVE_SPACES.map((sp) => [sp.id, sp.label] as const),
            ] as const
          ).map(([id, label]) => {
            const active = spaceFilter === id;
            return (
              <Pressable
                key={id}
                onPress={() => setSpaceFilter(id)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active
                      ? tokens.surfaceSelected
                      : tokens.surfaceMuted,
                    borderColor: active
                      ? tokens.themeLine
                      : tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    fontWeight: active ? "600" : "400",
                    color: active ? tokens.textPrimary : tokens.textSecondary,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Book Cards */}
        {filteredBooks.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.themeLineSoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(14 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              暂无匹配作品
            </Text>
            <Text
              style={{
                fontSize: Math.round(12.5 * s),
                color: tokens.textSecondary,
                marginTop: 6,
                textAlign: "center",
              }}
            >
              点击右上角「+ 新建书籍」开启新书，或前往「同步」拉取桌面端作品。
            </Text>
          </View>
        ) : (
          filteredBooks.map((book) => {
            const wordCount = countBookTotalWords(book);
            const isCurrent = book.id === state.activeBookId;
            return (
              <Pressable
                key={book.id}
                onPress={() => openBook(book.id)}
                style={[
                  styles.bookCard,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: isCurrent
                      ? tokens.accent
                      : tokens.themeLineSoft,
                  },
                ]}
              >
                <View style={styles.bookHeaderRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.badgeRow}>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: tokens.accentSoft },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(10.5 * s),
                            fontWeight: "600",
                            color: tokens.accent,
                          }}
                        >
                          {spaceLabel(book.spaceType)}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: tokens.surfaceMuted },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(10.5 * s),
                            color: tokens.textSecondary,
                          }}
                        >
                          {book.genre}
                        </Text>
                      </View>
                      {isCurrent && (
                        <Text
                          style={{
                            fontSize: Math.round(10.5 * s),
                            color: tokens.accent,
                            fontWeight: "600",
                          }}
                        >
                          ● 当前在写
                        </Text>
                      )}
                    </View>
                    <Text
                      style={{
                        fontSize: Math.round(16 * s),
                        fontWeight: "600",
                        color: tokens.textPrimary,
                      }}
                    >
                      《{book.title}》
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: Math.round(13 * s),
                      fontWeight: "600",
                      color: tokens.textSecondary,
                    }}
                  >
                    {wordCount.toLocaleString()} 字
                  </Text>
                </View>

                {book.tropes.length > 0 && (
                  <View style={[styles.badgeRow, { marginTop: 8 }]}>
                    {book.tropes.map((tr) => (
                      <Text
                        key={tr}
                        style={{
                          fontSize: Math.round(11 * s),
                          color: tokens.textTertiary,
                        }}
                      >
                        #{tr}
                      </Text>
                    ))}
                  </View>
                )}

                <View
                  style={[
                    styles.cardFooter,
                    { borderTopColor: tokens.themeLineSoft },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(11 * s),
                      color: tokens.textTertiary,
                    }}
                  >
                    更新于 {book.updatedAt.slice(0, 16).replace("T", " ")} · v
                    {book.revision}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {book.spaceType === "long" && (
                      <Pressable
                        onPress={() => openPositioningModal(book)}
                        style={[
                          styles.smallActionBtn,
                          {
                            backgroundColor: tokens.surfaceMuted,
                            borderColor: tokens.themeLineSoft,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(11 * s),
                            color: tokens.textSecondary,
                          }}
                        >
                          网文定位
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => setConfirmDeleteBook(book)}
                      style={[
                        styles.smallActionBtn,
                        {
                          backgroundColor: tokens.dangerSoft,
                          borderColor: tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(11 * s),
                          color: tokens.dangerText,
                        }}
                      >
                        移除
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Create Book Modal */}
      <CreateBookModal
        visible={createVisible}
        onClose={() => setCreateVisible(false)}
      />

      {/* Smooth Positioning Transition Modal */}
      <Modal
        visible={Boolean(positioningBook)}
        transparent
        animationType="fade"
        onRequestClose={() => setPositioningBook(null)}
      >
        <View style={[styles.dialogOverlay, { backgroundColor: tokens.backdrop }]}>
          <View
            style={[
              styles.dialogBox,
              {
                backgroundColor: tokens.surfaceMain,
                borderColor: tokens.themeLine,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(17 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              网文定位与连载平滑变轨
            </Text>
            <Text
              style={{
                fontSize: Math.round(12 * s),
                color: tokens.textSecondary,
                marginTop: 4,
              }}
            >
              不动已写前文一字，增量合并新节奏与流派进《{positioningBook?.title}》的 AGENTS.md。
            </Text>

            <ScrollView style={{ maxHeight: 340, marginTop: 12 }}>
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                  marginBottom: 6,
                }}
              >
                题材调整
              </Text>
              <View style={styles.chipWrap}>
                {LONG_GENRE_CHANNELS[
                  positioningBook?.channel ?? "male"
                ]
                  .slice(0, 10)
                  .map((g) => (
                    <Pressable
                      key={g}
                      onPress={() => setPosGenre(g)}
                      style={[
                        styles.miniChip,
                        {
                          backgroundColor:
                            posGenre === g
                              ? tokens.accentSoft
                              : tokens.surfaceMuted,
                          borderColor:
                            posGenre === g
                              ? tokens.accent
                              : tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color:
                            posGenre === g ? tokens.accent : tokens.textPrimary,
                        }}
                      >
                        {g}
                      </Text>
                    </Pressable>
                  ))}
              </View>

              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                  marginTop: 12,
                  marginBottom: 6,
                }}
              >
                节奏风向
              </Text>
              <View style={styles.chipWrap}>
                {LONG_PACING_MODES.map((pm) => (
                  <Pressable
                    key={pm.id}
                    onPress={() => setPosPacing(pm.id)}
                    style={[
                      styles.miniChip,
                      {
                        backgroundColor:
                          posPacing === pm.id
                            ? tokens.accentSoft
                            : tokens.surfaceMuted,
                        borderColor:
                          posPacing === pm.id
                            ? tokens.accent
                            : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color:
                          posPacing === pm.id
                            ? tokens.accent
                            : tokens.textPrimary,
                      }}
                    >
                      {pm.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                  marginTop: 12,
                  marginBottom: 6,
                }}
              >
                流派标签
              </Text>
              <View style={styles.chipWrap}>
                {CHANNEL_TROPES[positioningBook?.channel ?? "male"]
                  .slice(0, 8)
                  .map((tr) => {
                    const on = posTropes.includes(tr.tag);
                    return (
                      <Pressable
                        key={tr.tag}
                        onPress={() =>
                          setPosTropes((prev) =>
                            on
                              ? prev.filter((x) => x !== tr.tag)
                              : prev.length < 6
                                ? [...prev, tr.tag]
                                : prev
                          )
                        }
                        style={[
                          styles.miniChip,
                          {
                            backgroundColor: on
                              ? tokens.accentSoft
                              : tokens.surfaceMuted,
                            borderColor: on
                              ? tokens.accent
                              : tokens.themeLineSoft,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(11.5 * s),
                            color: on ? tokens.accent : tokens.textPrimary,
                          }}
                        >
                          #{tr.tag}
                        </Text>
                      </Pressable>
                    );
                  })}
              </View>

              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                  marginTop: 12,
                  marginBottom: 6,
                }}
              >
                平滑转型备注（写入下章过渡指引）
              </Text>
              <TextInput
                value={transitionNote}
                onChangeText={setTransitionNote}
                placeholder="例如：从底层采珠生存自然切入宗门外门悬疑暗线……"
                placeholderTextColor={tokens.textTertiary}
                multiline
                style={[
                  styles.searchBox,
                  {
                    minHeight: 60,
                    textAlignVertical: "top",
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLine,
                    color: tokens.textPrimary,
                    fontSize: Math.round(12.5 * s),
                  },
                ]}
              />
            </ScrollView>

            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setPositioningBook(null)}
                style={[
                  styles.dialogSecondaryBtn,
                  {
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(13 * s),
                    color: tokens.textSecondary,
                  }}
                >
                  取消
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (positioningBook) {
                    updateBookPositioning({
                      bookId: positioningBook.id,
                      genre: posGenre,
                      pacingMode: posPacing,
                      tropes: posTropes,
                      smoothTransitionNote: transitionNote,
                    });
                    setPositioningBook(null);
                  }
                }}
                style={[
                  styles.dialogPrimaryBtn,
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
                  保存并平滑变轨
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        visible={Boolean(confirmDeleteBook)}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDeleteBook(null)}
      >
        <View style={[styles.dialogOverlay, { backgroundColor: tokens.backdrop }]}>
          <View
            style={[
              styles.dialogBox,
              {
                backgroundColor: tokens.surfaceMain,
                borderColor: tokens.themeLine,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(17 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              确认移除本地作品？
            </Text>
            <Text
              style={{
                fontSize: Math.round(13 * s),
                color: tokens.textSecondary,
                lineHeight: Math.round(19 * s),
                marginTop: 8,
              }}
            >
              即将从本机书架移除《{confirmDeleteBook?.title}》。移除前建议通过同步或导出备份。
            </Text>
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setConfirmDeleteBook(null)}
                style={[
                  styles.dialogSecondaryBtn,
                  {
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(13 * s),
                    color: tokens.textSecondary,
                  }}
                >
                  保留作品
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (confirmDeleteBook) {
                    deleteBook(confirmDeleteBook.id);
                    setConfirmDeleteBook(null);
                  }
                }}
                style={[
                  styles.dialogPrimaryBtn,
                  { backgroundColor: tokens.danger },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(13 * s),
                    fontWeight: "600",
                    color: "#FFFFFF",
                  }}
                >
                  确认移除
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  newBookBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  summaryStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  syncQuickBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 7,
    borderWidth: 1,
  },
  searchBox: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 26,
    alignItems: "center",
  },
  bookCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 15,
  },
  bookHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 5,
  },
  cardFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  smallActionBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  dialogOverlay: {
    flex: 1,
    justifyContent: "center",
    padding: 22,
  },
  dialogBox: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 20,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  dialogActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 18,
  },
  dialogSecondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  dialogPrimaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
});

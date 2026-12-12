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
    activeBook,
    activeFileTitle,
    activeFileContent,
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

  const shelf = useMemo(() => {
    const books = state.books.map((book) => ({
      book,
      words: countBookTotalWords(book),
    }));
    books.sort((a, b) => b.book.updatedAt.localeCompare(a.book.updatedAt));
    return { books, total: books.reduce((sum, item) => sum + item.words, 0) };
  }, [state.books]);

  const query = search.trim().toLowerCase();
  const filteredBooks = shelf.books.filter(({ book }) => {
    if (spaceFilter !== "all" && book.spaceType !== spaceFilter) return false;
    return !query || [book.title, book.genre, ...book.tropes].some(
      (value) => value.toLowerCase().includes(query)
    );
  });
  const current = filteredBooks.findIndex(({ book }) => book === activeBook);
  if (current > 0) filteredBooks.unshift(...filteredBooks.splice(current, 1));
  const excerpt = activeFileContent.slice(0, 180).trim().replace(/\s+/g, " ");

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
      <View style={[styles.topBar, { borderBottomColor: tokens.themeLineSoft }]}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontSize: 11 * s, letterSpacing: 2, color: tokens.accent, fontWeight: "600" }}>
            WRITER
          </Text>
          <Text style={{ fontSize: 23 * s, fontWeight: "700", color: tokens.textPrimary }}>
            我的书架
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setCreateVisible(true)}
          style={[styles.newBookBtn, { backgroundColor: tokens.neutralSolid }]}
        >
          <Text style={{ color: tokens.neutralSolidContrast, fontSize: 13 * s, fontWeight: "600" }}>
            + 新建书籍
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.summaryStrip}>
          <Text style={{ fontSize: 13 * s, color: tokens.textSecondary }}>
            {state.books.length} 部作品 · {shelf.total.toLocaleString()} 字
          </Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setActiveTab("sync")}>
            <Text style={{ fontSize: 13 * s, color: tokens.accent, fontWeight: "500" }}>
              {state.sync.lastSyncedAt ? "查看同步记录" : "连接电脑同步"} →
            </Text>
          </Pressable>
        </View>

        <View style={[styles.searchBox, { backgroundColor: tokens.surfaceMuted, borderColor: tokens.themeLine }]}>
          <TextInput
            accessibilityLabel="搜索作品"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            placeholder="搜索书名、题材或标签"
            placeholderTextColor={tokens.textSecondary}
            style={{ flex: 1, color: tokens.textPrimary, fontSize: 14 * s, paddingVertical: 10 }}
          />
          {search.length > 0 && (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setSearch("")}>
              <Text style={{ color: tokens.accent, fontSize: 13 * s }}>清空</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 5, flexGrow: 1, justifyContent: "space-between" }}
        >
          {([
            ["all", "全部"], ["long", "长篇"], ["short", "短篇"],
            ["script", "剧本"], ["academic", "学术"], ["mystery", "剧本杀"],
          ] as const).map(([id, label]) => {
            const active = spaceFilter === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setSpaceFilter(id)}
                style={[styles.filterPill, { backgroundColor: active ? tokens.accentSoft : "transparent" }]}
              >
                <Text style={{ fontSize: 13 * s, fontWeight: active ? "600" : "400", color: active ? tokens.accent : tokens.textSecondary }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filteredBooks.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: tokens.surfaceRaised, borderColor: tokens.themeLineSoft }]}>
            <Text style={{ fontSize: 16 * s, fontWeight: "600", color: tokens.textPrimary }}>
              {state.books.length ? "没有找到匹配的作品" : "书架还是空的"}
            </Text>
            <Text style={{ fontSize: 13 * s, color: tokens.textSecondary, marginVertical: 10, textAlign: "center" }}>
              {state.books.length ? "试试其他书名、题材或标签。" : "新建作品，或从电脑同步已有书稿。"}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (!state.books.length) return setCreateVisible(true);
                setSearch("");
                setSpaceFilter("all");
              }}
              style={[styles.newBookBtn, { backgroundColor: tokens.neutralSolid }]}
            >
              <Text style={{ fontSize: 13 * s, color: tokens.neutralSolidContrast }}>
                {state.books.length ? "查看全部作品" : "新建第一部作品"}
              </Text>
            </Pressable>
          </View>
        ) : filteredBooks.map(({ book, words }) => {
          const isCurrent = book === activeBook;
          const time = new Date(book.updatedAt);
          return (
            <View
              key={book.id}
              style={[styles.bookCard, {
                backgroundColor: tokens.surfaceRaised,
                borderColor: isCurrent ? tokens.accent : tokens.themeLine,
              }]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${isCurrent ? "继续写作" : "打开"}《${book.title}》`}
                onPress={() => openBook(book.id)}
                style={{ gap: 10 }}
              >
                <View style={styles.bookHeaderRow}>
                  <View style={[styles.badgeRow, { flex: 1 }]}>
                    {isCurrent && (
                      <View style={[styles.badge, { backgroundColor: tokens.accentSoft }]}>
                        <Text style={{ fontSize: 12 * s, color: tokens.accent, fontWeight: "600" }}>正在写</Text>
                      </View>
                    )}
                    <Text style={{ fontSize: 12 * s, color: tokens.textSecondary }}>
                      {spaceLabel(book.spaceType)} · {book.genre}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13 * s, color: tokens.textSecondary }}>
                    {words.toLocaleString()} 字
                  </Text>
                </View>
                <Text style={{ fontSize: (isCurrent ? 21 : 18) * s, fontWeight: "700", color: tokens.textPrimary }}>
                  《{book.title}》
                </Text>
                {book.tropes.length > 0 && (
                  <Text numberOfLines={2} style={{ fontSize: 12 * s, color: tokens.textSecondary }}>
                    {book.tropes.map((tag) => "#" + tag).join("   ")}
                  </Text>
                )}
                {isCurrent && activeFileTitle && (
                  <View style={[styles.resume, { backgroundColor: tokens.surfaceMuted }]}>
                    <Text numberOfLines={2} style={{ fontSize: 14 * s, color: tokens.accent, fontWeight: "600" }}>
                      {activeFileTitle}
                    </Text>
                    {excerpt.length > 0 && (
                      <Text numberOfLines={2} style={{ fontSize: 14 * s, lineHeight: 23 * s, color: tokens.textPrimary, fontFamily: tokens.editorFontFamily }}>
                        {excerpt}
                      </Text>
                    )}
                    <Text style={{ fontSize: 14 * s, color: tokens.accent, fontWeight: "600" }}>
                      继续写作 →
                    </Text>
                  </View>
                )}
              </Pressable>

              <View style={[styles.cardFooter, { borderTopColor: tokens.themeLineSoft }]}>
                <Text style={{ fontSize: 12 * s, color: tokens.textSecondary }}>
                  {time.toLocaleDateString()} 更新
                </Text>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  {book.spaceType === "long" && (
                    <Pressable accessibilityRole="button" onPress={() => openPositioningModal(book)} style={styles.smallActionBtn}>
                      <Text style={{ fontSize: 13 * s, color: tokens.textSecondary }}>网文定位</Text>
                    </Pressable>
                  )}
                  <Pressable accessibilityRole="button" onPress={() => setConfirmDeleteBook(book)} style={styles.smallActionBtn}>
                    <Text style={{ fontSize: 13 * s, color: tokens.dangerText }}>移除</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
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
    paddingVertical: 11,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 8,
  },
  summaryStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    minHeight: 28,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 9,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    minHeight: 36,
    justifyContent: "center",
  },
  resume: {
    padding: 14,
    gap: 8,
    borderRadius: 9,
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
    padding: 16,
    paddingBottom: 8,
  },
  bookHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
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
    paddingTop: 6,
    flexWrap: "wrap",
    gap: 6,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  smallActionBtn: {
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: 6,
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

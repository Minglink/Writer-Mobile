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
import {
  ACADEMIC_GENRES,
  CHANNEL_TROPES,
  CREATIVE_SPACES,
  generateBookBlueprint,
  LONG_GENRE_CHANNELS,
  LONG_PACING_MODES,
  MYSTERY_GENRES,
  SCRIPT_GENRES,
  SHORT_GENRE_CHANNELS,
  SHORT_PACING_MODES,
} from "../core/genres";
import type {
  BookGenreChannel,
  BookSpaceType,
  LongPacingMode,
  ShortPacingMode,
} from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";

interface CreateBookModalProps {
  visible: boolean;
  onClose: () => void;
}

export const CreateBookModal: React.FC<CreateBookModalProps> = ({
  visible,
  onClose,
}) => {
  const { tokens, createBook, notify } = useWriterMobile();
  const s = tokens.uiScale;

  const [spaceType, setSpaceType] = useState<BookSpaceType>("long");
  const [channel, setChannel] = useState<BookGenreChannel>("male");
  const [genre, setGenre] = useState<string>("仙侠");
  const [longPacing, setLongPacing] = useState<LongPacingMode>("fanqie");
  const [shortPacing, setShortPacing] =
    useState<ShortPacingMode>("viral_short");
  const [tropes, setTropes] = useState<string[]>(["凡人流", "智商在线"]);
  const [title, setTitle] = useState("");
  const [seedNote, setSeedNote] = useState("");

  const availableGenres = useMemo(() => {
    if (spaceType === "long") return LONG_GENRE_CHANNELS[channel];
    if (spaceType === "short") return SHORT_GENRE_CHANNELS[channel];
    if (spaceType === "script") return SCRIPT_GENRES;
    if (spaceType === "academic") return ACADEMIC_GENRES;
    return MYSTERY_GENRES;
  }, [spaceType, channel]);

  const effectiveGenre = availableGenres.includes(genre)
    ? genre
    : availableGenres[0];

  const availableTropes = useMemo(
    () =>
      spaceType === "long" || spaceType === "short"
        ? CHANNEL_TROPES[channel]
        : [],
    [spaceType, channel]
  );

  const blueprint = useMemo(
    () =>
      generateBookBlueprint({
        spaceType,
        title: title || "新书试作",
        genre: effectiveGenre,
        channel,
        pacingMode:
          spaceType === "long"
            ? longPacing
            : spaceType === "short"
              ? shortPacing
              : undefined,
        tropes,
      }),
    [spaceType, title, effectiveGenre, channel, longPacing, shortPacing, tropes]
  );

  const toggleTrope = (tag: string) => {
    setTropes((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 6) {
        notify("流派与卖点标签最多选择 6 项", "warning");
        return prev;
      }
      return [...prev, tag];
    });
  };

  const handleConfirm = () => {
    if (!title.trim()) {
      notify("请输入作品标题后再开书", "warning");
      return;
    }
    createBook({
      spaceType,
      title: title.trim(),
      genre: effectiveGenre,
      channel:
        spaceType === "long" || spaceType === "short" ? channel : undefined,
      pacingMode:
        spaceType === "long"
          ? longPacing
          : spaceType === "short"
            ? shortPacing
            : undefined,
      tropes: spaceType === "long" || spaceType === "short" ? tropes : [],
      initialSeedNote: seedNote.trim(),
    });
    setTitle("");
    setSeedNote("");
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: tokens.backdrop }]}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.surfaceMain,
              borderColor: tokens.themeLine,
            },
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.header,
              { borderBottomColor: tokens.themeLineSoft },
            ]}
          >
            <View>
              <Text
                style={{
                  fontSize: Math.round(10 * s),
                  letterSpacing: 1.2,
                  color: tokens.textTertiary,
                  fontWeight: "600",
                }}
              >
                CREATE WORKSPACE
              </Text>
              <Text
                style={{
                  fontSize: Math.round(18 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                  marginTop: 2,
                }}
              >
                新建作品 · 五大创作空间
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[
                styles.closeBtn,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLineSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  color: tokens.textSecondary,
                }}
              >
                取消
              </Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={{ padding: 18, gap: 16, paddingBottom: 28 }}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. Book Title */}
            <View style={{ gap: 6 }}>
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                }}
              >
                作品书名
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="例如：沧海问剑录 / 第七夜规则医院"
                placeholderTextColor={tokens.textTertiary}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLine,
                    color: tokens.textPrimary,
                    fontSize: Math.round(14 * s),
                  },
                ]}
              />
            </View>

            {/* 2. Five Creative Spaces */}
            <View style={{ gap: 8 }}>
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                }}
              >
                创作空间体裁
              </Text>
              <View style={styles.spaceGrid}>
                {CREATIVE_SPACES.map((sp) => {
                  const selected = sp.id === spaceType;
                  return (
                    <Pressable
                      key={sp.id}
                      onPress={() => {
                        setSpaceType(sp.id);
                        setTropes([]);
                      }}
                      style={[
                        styles.spaceCard,
                        {
                          backgroundColor: selected
                            ? tokens.accentSoft
                            : tokens.surfaceRaised,
                          borderColor: selected
                            ? tokens.accent
                            : tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <View style={styles.spaceCardRow}>
                        <Text
                          style={{
                            fontSize: Math.round(13.5 * s),
                            fontWeight: "600",
                            color: selected
                              ? tokens.accent
                              : tokens.textPrimary,
                          }}
                        >
                          {sp.label}
                        </Text>
                        <Text
                          style={{
                            fontSize: Math.round(10 * s),
                            color: tokens.textTertiary,
                          }}
                        >
                          {sp.badge}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={2}
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color: tokens.textSecondary,
                          lineHeight: Math.round(16 * s),
                          marginTop: 4,
                        }}
                      >
                        {sp.description}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 3. Male / Female Channel Switch (Long & Short) */}
            {(spaceType === "long" || spaceType === "short") && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    fontWeight: "600",
                    color: tokens.textSecondary,
                  }}
                >
                  读者频道与细分赛道
                </Text>
                <View
                  style={[
                    styles.segmentedRow,
                    { backgroundColor: tokens.surfaceHover },
                  ]}
                >
                  {(
                    [
                      ["male", "男频赛道"],
                      ["female", "女频赛道"],
                    ] as const
                  ).map(([chId, chLabel]) => {
                    const active = channel === chId;
                    return (
                      <Pressable
                        key={chId}
                        onPress={() => {
                          setChannel(chId);
                          setTropes([]);
                        }}
                        style={[
                          styles.segBtn,
                          active && { backgroundColor: tokens.surfaceMain },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(12 * s),
                            fontWeight: active ? "600" : "400",
                            color: active
                              ? tokens.textPrimary
                              : tokens.textSecondary,
                          }}
                        >
                          {chLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 4. Genre Chips */}
            <View style={{ gap: 8 }}>
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                }}
              >
                题材分类
              </Text>
              <View style={styles.chipWrap}>
                {availableGenres.map((g) => {
                  const active = g === effectiveGenre;
                  return (
                    <Pressable
                      key={g}
                      onPress={() => setGenre(g)}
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
                          fontSize: Math.round(12 * s),
                          fontWeight: active ? "600" : "400",
                          color: active ? tokens.accent : tokens.textPrimary,
                        }}
                      >
                        {g}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 5. Platform Pacing Mode */}
            {spaceType === "long" && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    fontWeight: "600",
                    color: tokens.textSecondary,
                  }}
                >
                  连载与节奏风向
                </Text>
                {LONG_PACING_MODES.map((pm) => {
                  const active = pm.id === longPacing;
                  return (
                    <Pressable
                      key={pm.id}
                      onPress={() => setLongPacing(pm.id)}
                      style={[
                        styles.pacingCard,
                        {
                          backgroundColor: active
                            ? tokens.accentSoft
                            : tokens.surfaceRaised,
                          borderColor: active
                            ? tokens.accent
                            : tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(13 * s),
                          fontWeight: "600",
                          color: active ? tokens.accent : tokens.textPrimary,
                        }}
                      >
                        {pm.label}
                      </Text>
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color: tokens.textSecondary,
                          marginTop: 2,
                        }}
                      >
                        {pm.tagline}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {spaceType === "short" && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    fontWeight: "600",
                    color: tokens.textSecondary,
                  }}
                >
                  短篇节奏风向
                </Text>
                {SHORT_PACING_MODES.map((pm) => {
                  const active = pm.id === shortPacing;
                  return (
                    <Pressable
                      key={pm.id}
                      onPress={() => setShortPacing(pm.id)}
                      style={[
                        styles.pacingCard,
                        {
                          backgroundColor: active
                            ? tokens.accentSoft
                            : tokens.surfaceRaised,
                          borderColor: active
                            ? tokens.accent
                            : tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(13 * s),
                          fontWeight: "600",
                          color: active ? tokens.accent : tokens.textPrimary,
                        }}
                      >
                        {pm.label}
                      </Text>
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color: tokens.textSecondary,
                          marginTop: 2,
                        }}
                      >
                        {pm.tagline}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* 6. Tropes */}
            {availableTropes.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    fontWeight: "600",
                    color: tokens.textSecondary,
                  }}
                >
                  热门流派与卖点标签（已选 {tropes.length}/6）
                </Text>
                <View style={styles.chipWrap}>
                  {availableTropes.map((tr) => {
                    const active = tropes.includes(tr.tag);
                    return (
                      <Pressable
                        key={tr.tag}
                        onPress={() => toggleTrope(tr.tag)}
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
                            fontSize: Math.round(12 * s),
                            fontWeight: active ? "600" : "400",
                            color: active ? tokens.accent : tokens.textPrimary,
                          }}
                        >
                          #{tr.tag}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 7. Core Idea Note */}
            <View style={{ gap: 6 }}>
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                }}
              >
                核心一句话立意 / 开篇脑洞（选填）
              </Text>
              <TextInput
                value={seedNote}
                onChangeText={setSeedNote}
                multiline
                placeholder="写下核心设定或主角执念，开书时自动写入故事线……"
                placeholderTextColor={tokens.textTertiary}
                style={[
                  styles.input,
                  {
                    minHeight: 70,
                    textAlignVertical: "top",
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLine,
                    color: tokens.textPrimary,
                    fontSize: Math.round(13.5 * s),
                  },
                ]}
              />
            </View>

            {/* 8. Live Book Blueprint Card */}
            <View
              style={[
                styles.blueprintCard,
                {
                  backgroundColor: tokens.surfaceRaised,
                  borderColor: tokens.themeLine,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(10.5 * s),
                  letterSpacing: 1,
                  fontWeight: "600",
                  color: tokens.accent,
                }}
              >
                实时生成 · 题材开书蓝图 & AGENTS.md
              </Text>
              <Text
                style={{
                  fontSize: Math.round(13.5 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                  marginTop: 4,
                }}
              >
                {blueprint.positioning}
              </Text>
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  color: tokens.textSecondary,
                  lineHeight: Math.round(18 * s),
                  marginTop: 6,
                }}
              >
                • 核心卖点：{blueprint.coreSellingPoint}
              </Text>
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  color: tokens.textSecondary,
                  lineHeight: Math.round(18 * s),
                  marginTop: 4,
                }}
              >
                • 开篇打法：{blueprint.goldenThreePlan}
              </Text>
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  color: tokens.textTertiary,
                  lineHeight: Math.round(17 * s),
                  marginTop: 6,
                }}
              >
                工程目录：{blueprint.worldCategories.join(" · ")}
              </Text>
            </View>
          </ScrollView>

          {/* Footer */}
          <View
            style={[
              styles.footer,
              {
                borderTopColor: tokens.themeLineSoft,
                backgroundColor: tokens.surfaceMain,
              },
            ]}
          >
            <Pressable
              onPress={handleConfirm}
              style={[
                styles.primaryBtn,
                { backgroundColor: tokens.neutralSolid },
              ]}
            >
              <Text
                style={{
                  color: tokens.neutralSolidContrast,
                  fontSize: Math.round(14 * s),
                  fontWeight: "600",
                }}
              >
                创建作品并进入写作台
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "92%",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
  },
  body: {
    flexGrow: 0,
  },
  input: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  spaceGrid: {
    gap: 8,
  },
  spaceCard: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  spaceCardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  segmentedRow: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 3,
    borderRadius: 9,
    gap: 4,
  },
  segBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 7,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
  },
  pacingCard: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  blueprintCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  footer: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  primaryBtn: {
    borderRadius: 9,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});

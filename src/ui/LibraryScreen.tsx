import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { MaterialCategory, SkillCategory } from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";

const MATERIAL_CATEGORIES: ReadonlyArray<[MaterialCategory, string]> = [
  ["character", "人设切片"],
  ["gimmick", "金手指/机制"],
  ["plot", "高光桥段"],
  ["world", "世界风物"],
  ["other", "灵感随记"],
];

const SKILL_CATEGORIES: ReadonlyArray<[SkillCategory, string]> = [
  ["plot", "节奏钩子"],
  ["style", "文风去AI腔"],
  ["audit", "防剧透审校"],
  ["general", "通用技法"],
];

export const LibraryScreen: React.FC = () => {
  const {
    state,
    tokens,
    addMaterial,
    deleteMaterial,
    addSkill,
    deleteSkill,
    notify,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const [subTab, setSubTab] = useState<"materials" | "skills">("materials");
  const [creating, setCreating] = useState(false);

  // Material form
  const [matTitle, setMatTitle] = useState("");
  const [matCat, setMatCat] = useState<MaterialCategory>("character");
  const [matContent, setMatContent] = useState("");

  // Skill form
  const [skTitle, setSkTitle] = useState("");
  const [skCat, setSkCat] = useState<SkillCategory>("plot");
  const [skSummary, setSkSummary] = useState("");
  const [skPrompt, setSkPrompt] = useState("");

  const handleSaveMaterial = () => {
    if (!matTitle.trim() || !matContent.trim()) {
      notify("请填写素材标题与正文内容", "warning");
      return;
    }
    addMaterial({
      title: matTitle,
      category: matCat,
      content: matContent,
      tags: [
        MATERIAL_CATEGORIES.find(([id]) => id === matCat)?.[1] ?? "素材",
      ],
    });
    setMatTitle("");
    setMatContent("");
    setCreating(false);
  };

  const handleSaveSkill = () => {
    if (!skTitle.trim() || !skPrompt.trim()) {
      notify("请填写技能名称与执行提示词", "warning");
      return;
    }
    addSkill({
      title: skTitle,
      category: skCat,
      summary: skSummary.trim() || skPrompt.trim().slice(0, 48),
      prompt: skPrompt,
    });
    setSkTitle("");
    setSkSummary("");
    setSkPrompt("");
    setCreating(false);
  };

  return (
    <View style={[styles.root, { backgroundColor: tokens.surfaceMain }]}>
      <View
        style={[
          styles.topBar,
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
            KNOWLEDGE & CRAFT
          </Text>
          <Text
            style={{
              fontSize: Math.round(20 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
              marginTop: 2,
            }}
          >
            资料库 · 素材与炼技
          </Text>
        </View>
        <Pressable
          onPress={() => setCreating((v) => !v)}
          style={[
            styles.addBtn,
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
            {creating
              ? "收起表单"
              : subTab === "materials"
                ? "+ 新建素材"
                : "+ 新建技能"}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Sub-tab Switcher */}
        <View
          style={[
            styles.segmentedRow,
            { backgroundColor: tokens.surfaceHover },
          ]}
        >
          {(
            [
              ["materials", `素材库 (@引用 · ${state.materials.length})`],
              ["skills", `技能库 (/挂载 · ${state.skills.length})`],
            ] as const
          ).map(([id, label]) => {
            const active = subTab === id;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  setSubTab(id);
                  setCreating(false);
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
                    color: active ? tokens.textPrimary : tokens.textSecondary,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Creation Card */}
        {creating && subTab === "materials" && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.accent,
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
              收入新素材（写作时可通过 @ 精准喂入智能体）
            </Text>
            <TextInput
              value={matTitle}
              onChangeText={setMatTitle}
              placeholder="素材标题，例如：归墟黑潮奇观描写 / 反派口癖"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(13 * s),
                },
              ]}
            />
            <View style={styles.chipWrap}>
              {MATERIAL_CATEGORIES.map(([cId, cLabel]) => {
                const on = matCat === cId;
                return (
                  <Pressable
                    key={cId}
                    onPress={() => setMatCat(cId)}
                    style={[
                      styles.chip,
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
                      {cLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={matContent}
              onChangeText={setMatContent}
              multiline
              placeholder="输入设定细节、器物规制或台词片段……"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  minHeight: 88,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(13 * s),
                },
              ]}
            />
            <Pressable
              onPress={handleSaveMaterial}
              style={[
                styles.saveBtn,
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
                保存素材条目
              </Text>
            </Pressable>
          </View>
        )}

        {creating && subTab === "skills" && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.accent,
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
              沉淀专属写作技能（共创时可通过 / 一键挂载）
            </Text>
            <TextInput
              value={skTitle}
              onChangeText={setSkTitle}
              placeholder="技能名称，例如：古风权谋潜台词拉扯"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(13 * s),
                },
              ]}
            />
            <View style={styles.chipWrap}>
              {SKILL_CATEGORIES.map(([cId, cLabel]) => {
                const on = skCat === cId;
                return (
                  <Pressable
                    key={cId}
                    onPress={() => setSkCat(cId)}
                    style={[
                      styles.chip,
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
                      {cLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={skSummary}
              onChangeText={setSkSummary}
              placeholder="一句话用途摘要（选填）"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <TextInput
              value={skPrompt}
              onChangeText={setSkPrompt}
              multiline
              placeholder="输入具体的技法约束与正反例规则……"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  minHeight: 92,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(13 * s),
                },
              ]}
            />
            <Pressable
              onPress={handleSaveSkill}
              style={[
                styles.saveBtn,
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
                保存技能
              </Text>
            </Pressable>
          </View>
        )}

        {/* Items List */}
        {subTab === "materials"
          ? state.materials.map((mat) => (
              <View
                key={mat.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <View style={styles.cardRow}>
                  <Text
                    style={{
                      fontSize: Math.round(14.5 * s),
                      fontWeight: "600",
                      color: tokens.textPrimary,
                      flex: 1,
                    }}
                  >
                    @{mat.title}
                  </Text>
                  <Pressable onPress={() => deleteMaterial(mat.id)}>
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.dangerText,
                      }}
                    >
                      删除
                    </Text>
                  </Pressable>
                </View>
                <Text
                  style={{
                    fontSize: Math.round(12.5 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(18.5 * s),
                  }}
                >
                  {mat.content}
                </Text>
              </View>
            ))
          : state.skills.map((sk) => (
              <View
                key={sk.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <View style={styles.cardRow}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: Math.round(14.5 * s),
                        fontWeight: "600",
                        color: tokens.textPrimary,
                      }}
                    >
                      /{sk.title}
                    </Text>
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.accent,
                        marginTop: 2,
                      }}
                    >
                      {sk.builtin ? "内置技法" : "自定义技能"} · {sk.summary}
                    </Text>
                  </View>
                  {!sk.builtin && (
                    <Pressable onPress={() => deleteSkill(sk.id)}>
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color: tokens.dangerText,
                        }}
                      >
                        删除
                      </Text>
                    </Pressable>
                  )}
                </View>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(18 * s),
                  }}
                >
                  {sk.prompt}
                </Text>
              </View>
            ))}
      </ScrollView>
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
  addBtn: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 8,
  },
  segmentedRow: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 3,
    borderRadius: 9,
    gap: 4,
  },
  segBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 7,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  saveBtn: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
});

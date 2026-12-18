import React, { useState } from "react";
import { expo } from "../../app.json";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  type AppearanceMode,
  type EditorFontFamilyId,
  THEME_PRESETS,
} from "../core/theme";
import { ModelAccounts } from "./ModelAccounts";
import { SubscriptionAccountsPanel } from "./SubscriptionAccountsPanel";
import { useWriterMobile } from "../state/WriterMobileContext";

export const SettingsScreen: React.FC<{
  onCheckUpdate: () => void;
  updateAvailable: boolean;
}> = ({ onCheckUpdate, updateAvailable }) => {
  const { state, tokens, updateAppearance } = useWriterMobile();
  const s = tokens.uiScale;
  const app = state.appearance;

  const [section, setSection] = useState<
    "subscriptions" | "accounts" | "appearance"
  >("subscriptions");

  return (
    <View style={[styles.root, { backgroundColor: tokens.surfaceMain }]}>
      <View
        style={[styles.topBar, { borderBottomColor: tokens.themeLineSoft }]}
      >
        <Text
          style={{
            fontSize: Math.round(10 * s),
            letterSpacing: 1.2,
            color: tokens.textTertiary,
            fontWeight: "600",
          }}
        >
          WRITER / SETTINGS
        </Text>
        <Text
          style={{
            fontSize: Math.round(20 * s),
            fontWeight: "600",
            color: tokens.textPrimary,
            marginTop: 2,
          }}
        >
          设置
        </Text>
        <View
          style={[
            styles.segmentedRow,
            { marginTop: 12, backgroundColor: tokens.surfaceMuted },
          ]}
        >
          {(
            [
              { id: "subscriptions", label: "订阅直登" },
              { id: "accounts", label: "API 账号" },
              { id: "appearance", label: "护眼外观" },
            ] as const
          ).map((item) => {
            const selected = section === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setSection(item.id)}
                style={[
                  styles.segBtn,
                  {
                    flex: 1,
                    alignItems: "center",
                    paddingVertical: 9,
                    backgroundColor: selected
                      ? tokens.surfaceRaised
                      : "transparent",
                  },
                ]}
              >
                <Text
                  style={{
                    color: selected ? tokens.accent : tokens.textSecondary,
                    fontSize: 13 * s,
                    fontWeight: "600",
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        key={section}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
      >
        {section === "subscriptions" ? (
          <SubscriptionAccountsPanel />
        ) : section === "accounts" ? (
          <ModelAccounts />
        ) : (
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
                fontSize: Math.round(15 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              书页护眼外观
            </Text>

            {/* Light / Dark / System */}
            <View style={styles.rowBetween}>
              <Text
                style={{
                  fontSize: Math.round(12.5 * s),
                  color: tokens.textSecondary,
                }}
              >
                亮暗模式
              </Text>
              <View
                style={[
                  styles.segmentedRow,
                  { backgroundColor: tokens.surfaceHover },
                ]}
              >
                {(
                  [
                    ["light", "浅色书页"],
                    ["dark", "松烟夜间"],
                    ["system", "随系统"],
                  ] as ReadonlyArray<[AppearanceMode, string]>
                ).map(([mId, mLabel]) => {
                  const active = app.mode === mId;
                  return (
                    <Pressable
                      key={mId}
                      onPress={() => updateAppearance({ mode: mId })}
                      style={[
                        styles.segBtn,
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
            </View>

            {/* Four Builtin Eye-care Presets */}
            <Text
              style={{
                fontSize: Math.round(12 * s),
                color: tokens.textSecondary,
                marginTop: 4,
              }}
            >
              色彩预设
            </Text>
            <View style={styles.presetGrid}>
              {THEME_PRESETS.map((preset) => {
                const selected = app.presetId === preset.id;
                const sample = preset[tokens.scheme];
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => updateAppearance({ presetId: preset.id })}
                    style={[
                      styles.presetCard,
                      {
                        backgroundColor: sample.background,
                        borderColor: selected
                          ? sample.accent
                          : tokens.themeLine,
                        borderWidth: selected ? 2 : 1,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text
                        style={{
                          fontSize: Math.round(12.5 * s),
                          fontWeight: "600",
                          color: sample.foreground,
                        }}
                      >
                        {preset.label}
                      </Text>
                      <View
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 6,
                          backgroundColor: sample.accent,
                        }}
                      />
                    </View>
                    <Text
                      style={{
                        fontSize: Math.round(10.5 * s),
                        color: sample.foreground,
                        opacity: 0.72,
                        marginTop: 3,
                      }}
                    >
                      {preset.subtitle}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Editor Font Family */}
            <View style={styles.rowBetween}>
              <Text
                style={{
                  fontSize: Math.round(12.5 * s),
                  color: tokens.textSecondary,
                }}
              >
                正文字体
              </Text>
              <View
                style={[
                  styles.segmentedRow,
                  { backgroundColor: tokens.surfaceHover },
                ]}
              >
                {(
                  [
                    ["song", "宋体衬线"],
                    ["kai", "楷体韵味"],
                    ["sans", "清爽黑体"],
                  ] as ReadonlyArray<[EditorFontFamilyId, string]>
                ).map(([fId, fLabel]) => {
                  const active = app.editorFontFamily === fId;
                  return (
                    <Pressable
                      key={fId}
                      onPress={() =>
                        updateAppearance({ editorFontFamily: fId })
                      }
                      style={[
                        styles.segBtn,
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
                        {fLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Font Size Steppers */}
            <View style={styles.rowBetween}>
              <Text
                style={{
                  fontSize: Math.round(12.5 * s),
                  color: tokens.textSecondary,
                }}
              >
                码字正文字号：{app.editorFontSize}px
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() =>
                    updateAppearance({
                      editorFontSize: Math.max(14, app.editorFontSize - 1),
                    })
                  }
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.themeLine,
                    },
                  ]}
                >
                  <Text
                    style={{ color: tokens.textPrimary, fontWeight: "600" }}
                  >
                    A-
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    updateAppearance({
                      editorFontSize: Math.min(30, app.editorFontSize + 1),
                    })
                  }
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.themeLine,
                    },
                  ]}
                >
                  <Text
                    style={{ color: tokens.textPrimary, fontWeight: "600" }}
                  >
                    A+
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.rowBetween}>
              <Text
                style={{
                  fontSize: Math.round(12.5 * s),
                  color: tokens.textSecondary,
                }}
              >
                界面字号：{app.uiFontSize}px
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() =>
                    updateAppearance({
                      uiFontSize: Math.max(12, app.uiFontSize - 1),
                    })
                  }
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.themeLine,
                    },
                  ]}
                >
                  <Text
                    style={{ color: tokens.textPrimary, fontWeight: "600" }}
                  >
                    -
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    updateAppearance({
                      uiFontSize: Math.min(20, app.uiFontSize + 1),
                    })
                  }
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: tokens.surfaceMuted,
                      borderColor: tokens.themeLine,
                    },
                  ]}
                >
                  <Text
                    style={{ color: tokens.textPrimary, fontWeight: "600" }}
                  >
                    +
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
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
              fontSize: Math.round(14 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
            }}
          >
            关于《作家 · Writer》Android 版
          </Text>
          <Text
            style={{
              fontSize: Math.round(12 * s),
              color: tokens.textSecondary,
              lineHeight: Math.round(18.5 * s),
            }}
          >
            版本 v{expo.version} · 专为网文作家与长篇创作者打造的本地优先 AI
            写作工作台。所有作品均按开放的 writer.json + UTF-8 Markdown
            格式保存，支持与桌面端通过 WebDAV 无缝双向同步。
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onCheckUpdate}
            style={[styles.rowBetween, {minHeight:46, paddingHorizontal:12, borderRadius:8,backgroundColor:tokens.surfaceMuted}]}
          >
            <Text style={{color:tokens.accent,fontSize:14*s,fontWeight:"600"}}>检查更新</Text>
            <Text style={{color:tokens.textSecondary,fontSize:12*s}}>{updateAvailable ? "有新版本  ›" : "启动时自动检查  ›"}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  card: {
    borderWidth: 1,
    borderRadius: 13,
    padding: 15,
    gap: 12,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  segmentedRow: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 8,
    gap: 3,
  },
  segBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  presetGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  presetCard: {
    width: "48%",
    borderRadius: 10,
    padding: 11,
  },
  stepBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
  },
});

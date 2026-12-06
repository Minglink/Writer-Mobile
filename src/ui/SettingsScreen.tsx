import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  type AppearanceMode,
  type EditorFontFamilyId,
  THEME_PRESETS,
} from "../core/theme";
import type { ModelApiKind } from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";

const PROVIDER_TEMPLATES: ReadonlyArray<{
  label: string;
  provider: string;
  modelId: string;
  api: ModelApiKind;
  baseUrl: string;
}> = [
  {
    label: "DeepSeek V3 / R1",
    provider: "DeepSeek",
    modelId: "deepseek-chat",
    api: "openai-completions",
    baseUrl: "https://api.deepseek.com/v1",
  },
  {
    label: "OpenAI GPT",
    provider: "OpenAI",
    modelId: "gpt-4o",
    api: "openai-completions",
    baseUrl: "https://api.openai.com/v1",
  },
  {
    label: "Claude Sonnet",
    provider: "Anthropic",
    modelId: "claude-sonnet-4-20250514",
    api: "anthropic-messages",
    baseUrl: "https://api.anthropic.com",
  },
  {
    label: "Google Gemini",
    provider: "Google",
    modelId: "gemini-2.5-pro",
    api: "google-generative-ai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  },
  {
    label: "硅基流动 SiliconFlow",
    provider: "SiliconFlow",
    modelId: "deepseek-ai/DeepSeek-V3",
    api: "openai-completions",
    baseUrl: "https://api.siliconflow.cn/v1",
  },
];

export const SettingsScreen: React.FC = () => {
  const {
    state,
    tokens,
    updateAppearance,
    saveCustomModel,
    removeCustomModel,
    setDefaultModel,
    testModel,
    notify,
  } = useWriterMobile();
  const s = tokens.uiScale;
  const app = state.appearance;

  const [addingModel, setAddingModel] = useState(false);
  const [mLabel, setMLabel] = useState("DeepSeek 写作主力");
  const [mProvider, setMProvider] = useState("DeepSeek");
  const [mModelId, setMModelId] = useState("deepseek-chat");
  const [mApi, setMApi] = useState<ModelApiKind>("openai-completions");
  const [mBaseUrl, setMBaseUrl] = useState("https://api.deepseek.com/v1");
  const [mApiKey, setMApiKey] = useState("");
  const [testingId, setTestingId] = useState<string | null>(null);

  const applyTemplate = (tpl: (typeof PROVIDER_TEMPLATES)[number]) => {
    setMLabel(tpl.label);
    setMProvider(tpl.provider);
    setMModelId(tpl.modelId);
    setMApi(tpl.api);
    setMBaseUrl(tpl.baseUrl);
  };

  const handleSaveModel = async () => {
    if (!mLabel.trim() || !mModelId.trim()) {
      notify("请填写模型显示名称与模型 ID", "warning");
      return;
    }
    await saveCustomModel({
      label: mLabel,
      provider: mProvider,
      modelId: mModelId,
      api: mApi,
      baseUrl: mBaseUrl,
      temperature: 0.7,
      maxTokens: 4096,
      apiKey: mApiKey,
    });
    setMApiKey("");
    setAddingModel(false);
  };

  const handleTestModel = async (id: string) => {
    setTestingId(id);
    try {
      await testModel(id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "连接测试失败", "danger");
    } finally {
      setTestingId(null);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: tokens.surfaceMain }]}>
      <View
        style={[
          styles.topBar,
          { borderBottomColor: tokens.themeLineSoft },
        ]}
      >
        <Text
          style={{
            fontSize: Math.round(10 * s),
            letterSpacing: 1.2,
            color: tokens.textTertiary,
            fontWeight: "600",
          }}
        >
          APPEARANCE & MODELS
        </Text>
        <Text
          style={{
            fontSize: Math.round(20 * s),
            fontWeight: "600",
            color: tokens.textPrimary,
            marginTop: 2,
          }}
        >
          设置 · 护眼外观与模型连接
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* 1. Appearance Section */}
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
                    onPress={() => updateAppearance({ editorFontFamily: fId })}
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
                <Text style={{ color: tokens.textPrimary, fontWeight: "600" }}>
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
                <Text style={{ color: tokens.textPrimary, fontWeight: "600" }}>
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
                <Text style={{ color: tokens.textPrimary, fontWeight: "600" }}>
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
                <Text style={{ color: tokens.textPrimary, fontWeight: "600" }}>
                  +
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* 2. Custom Model API Pool */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surfaceRaised,
              borderColor: tokens.themeLineSoft,
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: Math.round(15 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                }}
              >
                模型与连接（自定义 API）
              </Text>
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  color: tokens.textTertiary,
                  marginTop: 2,
                }}
              >
                API Key 仅由 Android Keystore 硬件加密保存于本机
              </Text>
            </View>
            <Pressable
              onPress={() => setAddingModel((v) => !v)}
              style={[
                styles.smallPrimaryBtn,
                { backgroundColor: tokens.neutralSolid },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  fontWeight: "600",
                  color: tokens.neutralSolidContrast,
                }}
              >
                {addingModel ? "收起" : "+ 添加模型"}
              </Text>
            </Pressable>
          </View>

          {addingModel && (
            <View
              style={[
                styles.subForm,
                {
                  backgroundColor: tokens.surfaceMain,
                  borderColor: tokens.themeLine,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                }}
              >
                一键填入主流服务商模板：
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {PROVIDER_TEMPLATES.map((tpl) => (
                  <Pressable
                    key={tpl.label}
                    onPress={() => applyTemplate(tpl)}
                    style={[
                      styles.tplChip,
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
                      {tpl.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <TextInput
                value={mLabel}
                onChangeText={setMLabel}
                placeholder="显示名称，如 DeepSeek R1"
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
                value={mModelId}
                onChangeText={setMModelId}
                autoCapitalize="none"
                placeholder="模型 ID，如 deepseek-chat / gpt-4o"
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

              <View style={styles.chipWrap}>
                {(
                  [
                    ["openai-completions", "OpenAI 兼容"],
                    ["openai-responses", "Responses"],
                    ["anthropic-messages", "Anthropic"],
                    ["google-generative-ai", "Gemini"],
                  ] as ReadonlyArray<[ModelApiKind, string]>
                ).map(([apiId, apiLabel]) => {
                  const active = mApi === apiId;
                  return (
                    <Pressable
                      key={apiId}
                      onPress={() => setMApi(apiId)}
                      style={[
                        styles.tplChip,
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
                          fontSize: Math.round(11 * s),
                          color: active ? tokens.accent : tokens.textPrimary,
                        }}
                      >
                        {apiLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={mBaseUrl}
                onChangeText={setMBaseUrl}
                autoCapitalize="none"
                placeholder="API 地址 Base URL"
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
                value={mApiKey}
                onChangeText={setMApiKey}
                secureTextEntry
                autoCapitalize="none"
                placeholder="输入 API Key（硬件加密存储）"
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

              <Pressable
                onPress={() => void handleSaveModel()}
                style={[
                  styles.saveModelBtn,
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
                  加密保存模型配置
                </Text>
              </Pressable>
            </View>
          )}

          {state.models.length === 0 ? (
            <Text
              style={{
                fontSize: Math.round(12 * s),
                color: tokens.textSecondary,
                lineHeight: Math.round(18 * s),
              }}
            >
              暂未添加自定义模型。点击右上角「+ 添加模型」可一键接入 DeepSeek、OpenAI、Claude、Gemini 等任意接口。
            </Text>
          ) : (
            state.models.map((m) => {
              const isDefault = m.id === state.defaultModelId;
              return (
                <View
                  key={m.id}
                  style={[
                    styles.modelItem,
                    {
                      backgroundColor: tokens.surfaceMain,
                      borderColor: isDefault
                        ? tokens.accent
                        : tokens.themeLineSoft,
                    },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: Math.round(13.5 * s),
                          fontWeight: "600",
                          color: tokens.textPrimary,
                        }}
                      >
                        {m.label}{" "}
                        {isDefault && (
                          <Text style={{ color: tokens.accent }}>
                            [当前默认]
                          </Text>
                        )}
                      </Text>
                      <Text
                        style={{
                          fontSize: Math.round(11 * s),
                          color: tokens.textTertiary,
                          marginTop: 2,
                        }}
                      >
                        {m.modelId} · {m.api}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "flex-end",
                      gap: 8,
                      marginTop: 8,
                    }}
                  >
                    {!isDefault && (
                      <Pressable
                        onPress={() => setDefaultModel(m.id)}
                        style={[
                          styles.miniBtn,
                          {
                            backgroundColor: tokens.surfaceMuted,
                            borderColor: tokens.themeLineSoft,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(11 * s),
                            color: tokens.textPrimary,
                          }}
                        >
                          设为默认
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => void handleTestModel(m.id)}
                      style={[
                        styles.miniBtn,
                        {
                          backgroundColor: tokens.accentSoft,
                          borderColor: tokens.accent,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(11 * s),
                          color: tokens.accent,
                          fontWeight: "600",
                        }}
                      >
                        {testingId === m.id ? "测试中…" : "测试连接"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void removeCustomModel(m.id)}
                      style={[
                        styles.miniBtn,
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
              );
            })
          )}
        </View>

        {/* 3. About Card */}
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
            版本 v0.2.1 · 专为网文作家与长篇创作者打造的本地优先 AI 写作工作台。所有作品均按开放的 writer.json + UTF-8 Markdown 格式保存，支持与桌面端通过 WebDAV 无缝双向同步。
          </Text>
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
  smallPrimaryBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 7,
  },
  subForm: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 9,
  },
  tplChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  saveModelBtn: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  modelItem: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 11,
  },
  miniBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 6,
    borderWidth: 1,
  },
});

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
  filterAccounts,
  isActiveAccount,
  resolveAccount,
  type AccountFilter,
} from "../core/model-accounts";
import type { ModelApiKind, CustomModelConfig } from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";

const PROVIDER_TEMPLATES: ReadonlyArray<{
  label: string;
  provider: string;
  modelId: string;
  api: ModelApiKind;
  baseUrl: string;
}> = [
  {
    label: "DeepSeek V3",
    provider: "DeepSeek",
    modelId: "deepseek-chat",
    api: "openai-completions",
    baseUrl: "https://api.deepseek.com/v1",
  },
  {
    label: "DeepSeek R1",
    provider: "DeepSeek",
    modelId: "deepseek-reasoner",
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
    label: "Gemini Pro",
    provider: "Google",
    modelId: "gemini-2.5-pro",
    api: "google-generative-ai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  },
  {
    label: "Gemini Flash",
    provider: "Google",
    modelId: "gemini-2.5-flash",
    api: "google-generative-ai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  },
  {
    label: "硅基流动",
    provider: "SiliconFlow",
    modelId: "deepseek-ai/DeepSeek-V3",
    api: "openai-completions",
    baseUrl: "https://api.siliconflow.cn/v1",
  },
  {
    label: "OpenRouter",
    provider: "OpenRouter",
    modelId: "deepseek/deepseek-chat",
    api: "openai-completions",
    baseUrl: "https://openrouter.ai/api/v1",
  },
  {
    label: "本地 Ollama",
    provider: "Ollama",
    modelId: "qwen2.5:14b",
    api: "openai-completions",
    baseUrl: "http://127.0.0.1:11434/v1",
  },
];

const filters: [AccountFilter, string][] = [
  ["all", "全部"],
  ["active", "启用中"],
  ["disabled", "已停用"],
  ["trashed", "回收站"],
];

const protocols: [ModelApiKind, string][] = [
  ["openai-completions", "OpenAI 兼容"],
  ["openai-responses", "Responses"],
  ["anthropic-messages", "Anthropic"],
  ["google-generative-ai", "Gemini"],
];

export function ModelAccounts() {
  const {
    state,
    tokens: t,
    saveCustomModel,
    removeCustomModel,
    setAccountStatus,
    setDefaultModel,
    testModel,
    notify,
  } = useWriterMobile();
  const [filter, setFilter] = useState<AccountFilter>("all");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState<CustomModelConfig | "new" | null>(
    null
  );
  const [draft, setDraft] = useState({
    ...PROVIDER_TEMPLATES[0],
    note: "",
    group: "",
  });
  const [key, setKey] = useState("");
  const current = resolveAccount(state);
  const matches = filterAccounts(state.models, filter, query, group);
  const groups = [...new Set(state.models.map((m) => m.group).filter(Boolean))];
  const s = t.uiScale;
  const title = {
    color: t.textPrimary,
    fontSize: 15 * s,
    fontWeight: "600",
  } as const;
  const hint = { color: t.textSecondary, fontSize: 12 * s, lineHeight: 18 * s };
  const input = [
    styles.input,
    {
      backgroundColor: t.surfaceMain,
      borderColor: t.themeLine,
      color: t.textPrimary,
      fontSize: 13 * s,
    },
  ];
  const card = [
    styles.card,
    { backgroundColor: t.surfaceRaised, borderColor: t.themeLineSoft },
  ];
  const button = (
    label: string,
    action: () => void,
    tone: "normal" | "active" | "primary" | "danger" = "normal"
  ) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      disabled={!!busy}
      onPress={action}
      style={({ pressed }) => [
        styles.button,
        {
          opacity: pressed ? 0.65 : 1,
          backgroundColor:
            tone === "primary"
              ? t.neutralSolid
              : tone === "active"
                ? t.accentSoft
                : tone === "danger"
                  ? t.dangerSoft
                  : t.surfaceMuted,
        },
      ]}
    >
      <Text
        style={{
          fontSize: 12 * s,
          fontWeight: "600",
          color:
            tone === "primary"
              ? t.neutralSolidContrast
              : tone === "active"
                ? t.accent
                : tone === "danger"
                  ? t.dangerText
                  : t.textPrimary,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
  const field = (
    name: keyof Omit<typeof draft, "api">,
    label: string,
    maxLength: number
  ) => (
    <View style={{ gap: 4 }}>
      <Text style={hint}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={draft[name]}
        maxLength={maxLength}
        autoCapitalize="none"
        onChangeText={(text) => setDraft({ ...draft, [name]: text })}
        style={input}
      />
    </View>
  );
  const open = (m?: CustomModelConfig) => {
    setKey("");
    setConfirmId("");
    setDraft(
      m
        ? { ...m, note: m.note ?? "", group: m.group ?? "" }
        : { ...PROVIDER_TEMPLATES[0], note: "", group: "" }
    );
    setEditing(m ?? "new");
  };
  const reset = () => {
    setConfirmId("");
    setFilter("all");
    setGroup("");
    setQuery("");
  };
  const run = async (id: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(id);
    try {
      await fn();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "操作失败，请重试",
        "danger"
      );
    } finally {
      setBusy("");
    }
  };
  const save = async () => {
    if (!editing) return;
    if (!draft.label.trim() || !draft.modelId.trim() || !draft.baseUrl.trim()) {
      notify("请填写账号名称、模型 ID 和接口地址", "warning");
      return;
    }
    if (
      state.models.some(
        (m) =>
          m.label === draft.label.trim() &&
          (editing === "new" || m.id !== editing.id)
      )
    ) {
      notify("此账号名称已使用，请换个名称以区分账号", "warning");
      return;
    }
    await saveCustomModel({
      label: draft.label.trim(),
      provider: draft.provider.trim(),
      modelId: draft.modelId.trim(),
      api: draft.api,
      baseUrl: draft.baseUrl.trim(),
      group: draft.group.trim(),
      note: draft.note.trim(),
      apiKey: key.trim(),
      id: editing === "new" ? undefined : editing.id,
      temperature: editing === "new" ? 0.7 : editing.temperature,
      maxTokens: editing === "new" ? 4096 : editing.maxTokens,
    });
    setKey("");
    setEditing(null);
    reset();
  };

  if (editing)
    return (
      <View style={card}>
        <View style={styles.between}>
          <Text style={title}>
            {editing === "new" ? "添加 API 账号" : "编辑账号"}
          </Text>
          {button("取消", () => {
            setEditing(null);
            setKey("");
          })}
        </View>
        {editing === "new" ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.chips}
          >
            {PROVIDER_TEMPLATES.map((tpl) =>
              button(
                tpl.label,
                () => {
                  setDraft({ ...draft, ...tpl });
                  setKey("");
                },
                draft.baseUrl === tpl.baseUrl && draft.modelId === tpl.modelId
                  ? "active"
                  : "normal"
              )
            )}
          </ScrollView>
        ) : (
          <Text style={hint}>
            {editing.provider} · {editing.modelId}
            {"\n"}更换接口请新建账号。
          </Text>
        )}
        {field("label", "账号名称", 64)}
        {editing === "new" && (
          <>
            {field("provider", "服务商", 64)}
            {field("modelId", "模型 ID", 160)}
            <View style={styles.row}>
              {protocols.map(([id, name]) =>
                button(
                  name,
                  () => setDraft({ ...draft, api: id }),
                  draft.api === id ? "active" : "normal"
                )
              )}
            </View>
            {field("baseUrl", "API 地址", 512)}
          </>
        )}
        <TextInput
          accessibilityLabel="API Key"
          value={key}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={
            editing === "new"
              ? "API Key · 仅在本机保存"
              : "更换 API Key，留空保留原密钥"
          }
          placeholderTextColor={t.textTertiary}
          onChangeText={setKey}
          style={input}
        />
        {field("group", "分组（可选）", 32)}
        {field("note", "备注（请勿填写密钥）", 160)}
        {button(
          busy ? "保存中…" : "保存账号",
          () => void run("save", save),
          "primary"
        )}
      </View>
    );

  return (
    <View style={{ gap: 12 }}>
      <View style={card}>
        <View style={styles.between}>
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={hint}>默认写作账号</Text>
            <Text style={title}>{current?.label ?? "尚未选择"}</Text>
            <Text style={hint}>
              {current
                ? current.provider + " · " + current.modelId
                : "编剧室和工坊使用此账号"}
            </Text>
          </View>
          {button("＋ 添加账号", () => open(), "primary")}
        </View>
        {state.models.length > 0 && (
          <>
            <TextInput
              style={input}
              value={query}
              autoCapitalize="none"
              placeholder="搜索账号、服务商、模型或备注"
              accessibilityLabel="搜索账号"
              placeholderTextColor={t.textTertiary}
              onChangeText={(text) => {
                setConfirmId("");
                setQuery(text);
              }}
            />
            <View style={styles.row}>
              {filters.map(([id, name]) =>
                button(
                  name + " " + filterAccounts(state.models, id, "", "").length,
                  () => {
                    setFilter(id);
                    setConfirmId("");
                  },
                  filter === id ? "active" : "normal"
                )
              )}
            </View>
            {groups.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                {["", ...groups].map((name) =>
                  button(
                    name || "全部分组",
                    () => {
                      setGroup(name ?? "");
                      setConfirmId("");
                    },
                    group === name ? "active" : "normal"
                  )
                )}
              </ScrollView>
            )}
          </>
        )}
        {filter === "trashed" && (
          <Text style={hint}>
            回收站保留本机密钥，恢复后需手动启用。永久删除将一并清除密钥。
          </Text>
        )}
        {!state.models.length && (
          <Text style={hint}>
            可为同一服务商添加多个账号。API Key
            由系统加密保存在本机，不随作品同步。
          </Text>
        )}
      </View>
      {state.models.length > 0 && !matches.length && (
        <View style={card}>
          <Text style={hint}>
            {filter === "trashed" && !query && !group
              ? "回收站为空"
              : "没有符合条件的账号"}
          </Text>
          {button("查看全部账号", reset)}
        </View>
      )}
      {matches.map((m) => {
        const active = isActiveAccount(m);
        const primary = current?.id === m.id;
        return (
          <View
            key={m.id}
            style={[...card, primary && { borderColor: t.accent }]}
          >
            <View style={styles.between}>
              <Text style={[title, { flex: 1 }]}>{m.label}</Text>
              <Text
                style={[hint, { color: active ? t.accent : t.textSecondary }]}
              >
                {primary
                  ? "默认"
                  : active
                    ? "启用中"
                    : m.status === "trashed"
                      ? "回收站"
                      : "已停用"}
              </Text>
            </View>
            <View style={{ gap: 3 }}>
              <Text style={hint}>
                {m.provider} · {m.modelId}
              </Text>
              {!!(m.group || m.note) && (
                <Text style={hint}>
                  {[m.group, m.note].filter(Boolean).join("  /  ")}
                </Text>
              )}
              {!!m.lastUsedAt && (
                <Text style={hint}>
                  最近使用 {new Date(m.lastUsedAt).toLocaleString()}
                </Text>
              )}
            </View>
            {confirmId === m.id ? (
              <>
                <Text style={[hint, { color: t.dangerText }]}>
                  永久删除「{m.label}」和本机密钥？此操作无法撤销。
                </Text>
                <View style={styles.row}>
                  {button("取消", () => setConfirmId(""))}
                  {button(
                    "确认永久删除",
                    () =>
                      void run(m.id, async () => {
                        await removeCustomModel(m.id);
                        reset();
                      }),
                    "danger"
                  )}
                </View>
              </>
            ) : m.status === "trashed" ? (
              <View style={styles.row}>
                {button(
                  "恢复到已停用",
                  () => {
                    setAccountStatus(m.id, "disabled");
                    reset();
                    setFilter("disabled");
                  },
                  "active"
                )}
                {button("永久删除", () => setConfirmId(m.id), "danger")}
              </View>
            ) : (
              <View style={styles.row}>
                {active &&
                  !primary &&
                  button("设为默认", () => setDefaultModel(m.id), "active")}
                {active &&
                  button(
                    busy === m.id ? "测试中…" : "测试连接",
                    () => void run(m.id, () => testModel(m.id))
                  )}
                {button("编辑", () => open(m))}
                {button(active ? "停用" : "启用", () => {
                  setAccountStatus(m.id, active ? "disabled" : "active");
                  setFilter("all");
                })}
                {button(
                  "移入回收站",
                  () => setAccountStatus(m.id, "trashed"),
                  "danger"
                )}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 13, padding: 14, gap: 11 },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chips: { gap: 6, alignItems: "center" },
  button: {
    minHeight: 36,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    maxWidth: "100%",
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 10,
    minHeight: 42,
  },
});

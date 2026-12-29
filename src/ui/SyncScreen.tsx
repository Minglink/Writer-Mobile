import * as Clipboard from "expo-clipboard";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { SyncProviderType } from "../core/types";
import {
  buildDesktopJoinCode,
  parseDesktopJoinCode,
  type SyncSpaceWire,
} from "../core/webdav-sync";
import { useWriterMobile } from "../state/WriterMobileContext";
import { OfficialPassportCard } from "./OfficialPassportCard";

export const SyncScreen: React.FC = () => {
  const {
    state,
    tokens,
    saveSyncConfig,
    testWebDav,
    createWebDavSpace,
    syncNow,
    notify,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const existing = state.sync.config;
  const [provider, setProvider] = useState<SyncProviderType>(
    existing?.provider ?? "jianguoyun"
  );
  const [endpoint, setEndpoint] = useState(
    existing?.endpoint ?? "https://dav.jianguoyun.com/dav"
  );
  const [username, setUsername] = useState(existing?.username ?? "");
  const [password, setPassword] = useState("");
  const [directory, setDirectory] = useState(
    existing?.directory ?? "WriterSync"
  );
  const [spaceId, setSpaceId] = useState<string | null>(
    existing?.spaceId ?? null
  );
  const [deviceName, setDeviceName] = useState(
    existing?.deviceName ?? "Writer Android"
  );
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [newSpaceName, setNewSpaceName] = useState("主力写作空间");
  const [spaces, setSpaces] = useState<SyncSpaceWire[]>([]);
  const [busy, setBusy] = useState<"test" | "sync" | "create" | null>(null);

  useEffect(() => {
    if (existing) {
      setProvider(existing.provider);
      setEndpoint(existing.endpoint);
      setUsername(existing.username);
      setDirectory(existing.directory);
      setSpaceId(existing.spaceId);
      setDeviceName(existing.deviceName);
    }
  }, [existing]);

  const handleImportJoinCode = () => {
    try {
      const parsed = parseDesktopJoinCode(joinCodeInput);
      if (parsed.provider) setProvider(parsed.provider);
      if (parsed.endpoint) setEndpoint(parsed.endpoint);
      if (parsed.username) setUsername(parsed.username);
      if (parsed.directory) setDirectory(parsed.directory);
      if (parsed.spaceId !== undefined) setSpaceId(parsed.spaceId);
      setJoinCodeInput("");
      notify("已解析桌面端连接码，请补充应用密码后保存", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "连接码解析失败", "danger");
    }
  };

  const handleCopyJoinCode = async () => {
    if (!endpoint.trim() || !username.trim()) {
      notify("请先填写 WebDAV 地址与账号再生成连接码", "warning");
      return;
    }
    const code = buildDesktopJoinCode({
      provider,
      endpoint,
      username,
      directory,
      spaceId,
      deviceName,
    });
    await Clipboard.setStringAsync(code);
    notify("已复制同步连接码（不含密码，可在桌面端粘贴接入）", "success");
  };

  const handleSave = async (standalone = false) => {
    if (!endpoint.trim().startsWith("https://")) {
      notify("WebDAV 地址必须以 https:// 开头", "warning");
      return false;
    }
    if (!username.trim()) {
      notify("请输入 WebDAV 登录账号", "warning");
      return false;
    }
    try {
      await saveSyncConfig(
        { provider, endpoint, username, directory, spaceId, deviceName },
        password || undefined
      );
      setPassword("");
      if (standalone) notify("已更新同步配置", "success");
      return true;
    } catch (err) {
      notify(err instanceof Error ? err.message : "同步配置保存失败", "danger");
      return false;
    }
  };

  const handleTest = async () => {
    setBusy("test");
    try {
      if (!(await handleSave())) return;
      const found = await testWebDav();
      setSpaces(found);
      if (!spaceId && found[0]) {
        setSpaceId(found[0].id);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "连接测试未通过", "danger");
    } finally {
      setBusy(null);
    }
  };

  const handleCreateSpace = async () => {
    setBusy("create");
    try {
      if (!(await handleSave())) return;
      const created = await createWebDavSpace(newSpaceName);
      setSpaces((prev) => [...prev, created]);
      setSpaceId(created.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "创建空间失败", "danger");
    } finally {
      setBusy(null);
    }
  };

  const handleSyncNow = async () => {
    setBusy("sync");
    try {
      if (!(await handleSave())) return;
      await syncNow();
    } catch (err) {
      notify(err instanceof Error ? err.message : "同步未完成", "danger");
    } finally {
      setBusy(null);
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
        <View>
          <Text
            style={{
              fontSize: Math.round(10 * s),
              letterSpacing: 1.2,
              color: tokens.textTertiary,
              fontWeight: "600",
            }}
          >
            DEVICE SYNC · WEBDAV
          </Text>
          <Text
            style={{
              fontSize: Math.round(20 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
              marginTop: 2,
            }}
          >
            双端同步（兼容电脑端 Writer）
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
      >
        <OfficialPassportCard />

        {/* Status Banner */}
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
            <Text
              style={{
                fontSize: Math.round(14 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              本机同步状态
            </Text>
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                fontWeight: "600",
                color: state.sync.lastSyncedAt
                  ? tokens.success
                  : tokens.textTertiary,
              }}
            >
              {state.sync.lastSyncedAt
                ? `上次同步 ${state.sync.lastSyncedAt.slice(0, 16).replace("T", " ")}`
                : "尚未执行同步"}
            </Text>
          </View>
          <Text
            style={{
              fontSize: Math.round(12 * s),
              color: tokens.textSecondary,
              lineHeight: Math.round(18 * s),
            }}
          >
            采用与桌面端一致的内容寻址对象包（spaces/&lt;id&gt;/objects）与向量时钟提交协议。并发改稿会自动另存「手机冲突副本」，零丢稿风险。
          </Text>

          <Pressable
            onPress={() => void handleSyncNow()}
            disabled={busy !== null}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: tokens.neutralSolid,
                opacity: busy !== null ? 0.55 : 1,
              },
            ]}
          >
            {busy === "sync" ? (
              <ActivityIndicator
                size="small"
                color={tokens.neutralSolidContrast}
              />
            ) : (
              <Text
                style={{
                  fontSize: Math.round(13.5 * s),
                  fontWeight: "600",
                  color: tokens.neutralSolidContrast,
                }}
              >
                立即双向增量同步
              </Text>
            )}
          </Pressable>
        </View>

        {/* Quick Join Code Import/Export */}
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
            <Text
              style={{
                fontSize: Math.round(13.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              桌面端同步连接码（writer.sync.join）
            </Text>
            <Pressable onPress={() => void handleCopyJoinCode()}>
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  color: tokens.accent,
                  fontWeight: "600",
                }}
              >
                生成并复制
              </Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              value={joinCodeInput}
              onChangeText={setJoinCodeInput}
              placeholder='粘贴桌面端生成的 {"kind":"writer.sync.join",...}'
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12 * s),
                },
              ]}
            />
            <Pressable
              onPress={handleImportJoinCode}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  color: tokens.textPrimary,
                  fontWeight: "600",
                }}
              >
                解析填入
              </Text>
            </Pressable>
          </View>
        </View>

        {/* WebDAV Form */}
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
            WebDAV / 坚果云 连接配置
          </Text>

          <View
            style={[
              styles.segmentedRow,
              { backgroundColor: tokens.surfaceHover },
            ]}
          >
            {(
              [
                ["jianguoyun", "坚果云 WebDAV"],
                ["webdav", "标准 HTTPS WebDAV"],
              ] as const
            ).map(([pId, pLabel]) => {
              const active = provider === pId;
              return (
                <Pressable
                  key={pId}
                  onPress={() => {
                    setProvider(pId);
                    if (pId === "jianguoyun" && !endpoint) {
                      setEndpoint("https://dav.jianguoyun.com/dav");
                    }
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
                    {pLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={endpoint}
            onChangeText={setEndpoint}
            autoCapitalize="none"
            placeholder="https://dav.jianguoyun.com/dav"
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

          <TextInput
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            placeholder="登录邮箱或用户名"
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

          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder={
              state.sync.hasPassword
                ? "应用专用密码已加密保存（留空保持不变）"
                : "输入应用专用密码（经系统 Keystore 加密存储）"
            }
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

          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              value={directory}
              onChangeText={setDirectory}
              placeholder="同步目录 WriterSync"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <TextInput
              value={deviceName}
              onChangeText={setDeviceName}
              placeholder="设备名"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
          </View>

          <TextInput
            value={spaceId ?? ""}
            onChangeText={(v) => setSpaceId(v.trim() || null)}
            autoCapitalize="none"
            placeholder="同步空间 ID（测试连接后可一键选择或新建）"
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

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => void handleSave(true)}
              disabled={busy !== null}
              style={[
                styles.secondaryBtn,
                {
                  flex: 1,
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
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
                保存配置
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleTest()}
              disabled={busy !== null}
              style={[
                styles.secondaryBtn,
                {
                  flex: 1,
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accent,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12.5 * s),
                  fontWeight: "600",
                  color: tokens.accent,
                }}
              >
                {busy === "test" ? "检测中…" : "测试连接 & 拉取空间"}
              </Text>
            </Pressable>
          </View>

          {/* Discovered Remote Spaces */}
          {spaces.length > 0 && (
            <View style={{ gap: 6, marginTop: 4 }}>
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  color: tokens.textSecondary,
                  fontWeight: "600",
                }}
              >
                云端可用同步空间：
              </Text>
              {spaces.map((sp) => {
                const active = sp.id === spaceId;
                return (
                  <Pressable
                    key={sp.id}
                    onPress={() => setSpaceId(sp.id)}
                    style={[
                      styles.spaceItem,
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
                        fontSize: Math.round(12.5 * s),
                        fontWeight: "600",
                        color: active ? tokens.accent : tokens.textPrimary,
                      }}
                    >
                      {sp.name} ({sp.id})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Create Space Row */}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <TextInput
              value={newSpaceName}
              onChangeText={setNewSpaceName}
              placeholder="新建云端同步空间名称"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12 * s),
                },
              ]}
            />
            <Pressable
              onPress={() => void handleCreateSpace()}
              disabled={busy !== null}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  color: tokens.textPrimary,
                }}
              >
                新建空间
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Sync History Logs */}
        {state.sync.logs.length > 0 && (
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
              最近同步记录
            </Text>
            {state.sync.logs.slice(0, 6).map((log) => (
              <View
                key={log.id}
                style={[
                  styles.logRow,
                  { borderTopColor: tokens.themeLineSoft },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    color: tokens.textPrimary,
                  }}
                >
                  {log.summary}
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(10.5 * s),
                    color: tokens.textTertiary,
                    marginTop: 2,
                  }}
                >
                  {log.at.slice(0, 19).replace("T", " ")}
                </Text>
              </View>
            ))}
          </View>
        )}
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
    gap: 10,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  primaryBtn: {
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  segmentedRow: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 3,
    borderRadius: 9,
    gap: 4,
  },
  segBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 7,
  },
  spaceItem: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 7,
    borderWidth: 1,
  },
  logRow: {
    paddingTop: 8,
    borderTopWidth: 1,
  },
});

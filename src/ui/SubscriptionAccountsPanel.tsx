import * as Clipboard from "expo-clipboard";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  SUBSCRIPTION_PROVIDERS,
  completeMobileOAuthSession,
  createMobileOAuthSession,
  importManualSubscriptionToken,
  pollGitHubCopilotDeviceFlowOnce,
  startGitHubCopilotDeviceFlow,
  type PendingDeviceFlowSession,
  type PendingOAuthSession,
  type SubscriptionProviderId,
} from "../core/subscriptions";
import { useWriterMobile } from "../state/WriterMobileContext";

export const SubscriptionAccountsPanel: React.FC = () => {
  const {
    tokens,
    subscriptionAccounts,
    saveSubscriptionAccount,
    removeSubscriptionAccount,
    toggleSubscriptionAccount,
    setPrimarySubscriptionAccount,
    testModel,
    notify,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [oauthSession, setOauthSession] = useState<PendingOAuthSession | null>(
    null
  );
  const [callbackInput, setCallbackInput] = useState("");

  const [deviceSession, setDeviceSession] =
    useState<PendingDeviceFlowSession | null>(null);

  const [manualProvider, setManualProvider] =
    useState<SubscriptionProviderId | null>(null);
  const [manualTokenInput, setManualTokenInput] = useState("");
  const [manualLabelInput, setManualLabelInput] = useState("");

  const handleStartOAuth = async (provider: SubscriptionProviderId) => {
    setBusyProvider(provider);
    try {
      const session = await createMobileOAuthSession(provider);
      setOauthSession(session);
      setCallbackInput("");
      setManualProvider(null);
      await Linking.openURL(session.authorizeUrl);
      notify("已打开浏览器授权页，登录完成后请复制地址栏回调链接粘贴回来。", "info");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "启动浏览器登录失败",
        "danger"
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handlePasteCallback = async () => {
    try {
      const clip = await Clipboard.getStringAsync();
      if (clip.trim()) {
        setCallbackInput(clip.trim());
      } else {
        notify("剪贴板为空，请先在浏览器地址栏复制回调链接。", "warning");
      }
    } catch {
      notify("读取剪贴板失败，请长按输入框手动粘贴。", "warning");
    }
  };

  const handleCompleteOAuth = async () => {
    if (!oauthSession) return;
    setBusyProvider(oauthSession.provider);
    try {
      const { account, secret } = await completeMobileOAuthSession(
        oauthSession,
        callbackInput
      );
      await saveSubscriptionAccount(account, secret);
      setOauthSession(null);
      setCallbackInput("");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "换取登录凭证失败",
        "danger"
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleStartCopilotDevice = async () => {
    setBusyProvider("github-copilot");
    try {
      const session = await startGitHubCopilotDeviceFlow();
      setDeviceSession(session);
      setManualProvider(null);
      await Clipboard.setStringAsync(session.userCode).catch(() => {});
      notify(`已生成并复制设备码 ${session.userCode}，请点击打开 GitHub 确认。`, "info");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "申请 GitHub 设备码失败",
        "danger"
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handlePollCopilotDevice = async () => {
    if (!deviceSession) return;
    setBusyProvider("github-copilot");
    try {
      const res = await pollGitHubCopilotDeviceFlowOnce(deviceSession);
      if (res.status === "pending") {
        notify("GitHub 尚未确认授权，请在浏览器输入设备码并点击确认后再试。", "warning");
        return;
      }
      await saveSubscriptionAccount(res.account, res.secret);
      setDeviceSession(null);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "完成 Copilot 登录失败",
        "danger"
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleImportManual = async (provider: SubscriptionProviderId) => {
    setBusyProvider(provider);
    try {
      const { account, secret } = importManualSubscriptionToken(
        provider,
        manualTokenInput,
        manualLabelInput
      );
      await saveSubscriptionAccount(account, secret);
      setManualProvider(null);
      setManualTokenInput("");
      setManualLabelInput("");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "导入订阅凭证失败",
        "danger"
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleTestProvider = async (provider: SubscriptionProviderId) => {
    const meta = SUBSCRIPTION_PROVIDERS.find((p) => p.id === provider);
    const firstModel = meta?.models[0];
    if (!firstModel) return;
    setBusyProvider(provider);
    try {
      await testModel(firstModel.id);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "连通性校验失败",
        "danger"
      );
    } finally {
      setBusyProvider(null);
    }
  };

  return (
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
            fontSize: Math.round(15 * s),
            fontWeight: "600",
            color: tokens.textPrimary,
          }}
        >
          九大 AI 订阅账号直登（免 API Key）
        </Text>
        <Text
          style={{
            fontSize: Math.round(12 * s),
            lineHeight: Math.round(18 * s),
            color: tokens.textSecondary,
          }}
        >
          与桌面端一致支持 ChatGPT / Google Antigravity / Gemini CLI / GitHub
          Copilot / Claude Code 等 9 大平台。凭证加密保存在手机系统安全存储中，登录成功后模型自动挂载到写作台与工坊。
        </Text>
      </View>

      {SUBSCRIPTION_PROVIDERS.map((meta) => {
        const accounts = subscriptionAccounts.filter(
          (a) => a.provider === meta.id
        );
        const isBusy = busyProvider === meta.id;
        const isOAuthOpen = oauthSession?.provider === meta.id;
        const isDeviceOpen =
          meta.id === "github-copilot" && deviceSession !== null;
        const isManualOpen = manualProvider === meta.id;

        return (
          <View
            key={meta.id}
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor:
                  accounts.length > 0 ? tokens.accent : tokens.themeLineSoft,
              },
            ]}
          >
            <View style={styles.betweenRow}>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: Math.round(14 * s),
                    fontWeight: "600",
                    color: tokens.textPrimary,
                  }}
                >
                  {meta.name}
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.textSecondary,
                    marginTop: 2,
                  }}
                >
                  {meta.description}
                </Text>
              </View>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor:
                      accounts.length > 0
                        ? tokens.accentSoft
                        : tokens.surfaceMuted,
                    borderColor:
                      accounts.length > 0
                        ? tokens.accent
                        : tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(10.5 * s),
                    fontWeight: "600",
                    color:
                      accounts.length > 0
                        ? tokens.accent
                        : tokens.textSecondary,
                  }}
                >
                  {accounts.length > 0 ? `已连 ${accounts.length}` : meta.badge}
                </Text>
              </View>
            </View>

            {/* Connected accounts */}
            {accounts.map((acc) => (
              <View
                key={acc.id}
                style={[
                  styles.accountRow,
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
                    {acc.displayName}
                    {acc.isPrimary ? "（主号）" : ""}
                  </Text>
                  <Text
                    style={{
                      fontSize: Math.round(11 * s),
                      color: tokens.textTertiary,
                    }}
                  >
                    {acc.enabled ? "已启用 · 模型已挂载" : "已停用"}
                    {acc.planTier ? ` · ${acc.planTier}` : ""}
                  </Text>
                </View>
                <View style={styles.rowWrap}>
                  <Pressable
                    onPress={() => handleTestProvider(meta.id)}
                    style={[
                      styles.smallBtn,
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
                      测通
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => toggleSubscriptionAccount(acc.id)}
                    style={[
                      styles.smallBtn,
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
                      {acc.enabled ? "停用" : "启用"}
                    </Text>
                  </Pressable>
                  {!acc.isPrimary && (
                    <Pressable
                      onPress={() => setPrimarySubscriptionAccount(acc.id)}
                      style={[
                        styles.smallBtn,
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
                        设主号
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => removeSubscriptionAccount(acc.id)}
                    style={[
                      styles.smallBtn,
                      {
                        backgroundColor: tokens.surfaceMuted,
                        borderColor: tokens.danger,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11 * s),
                        color: tokens.danger,
                      }}
                    >
                      退出
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}

            {/* Primary Login Action Row */}
            <View style={styles.rowWrap}>
              {meta.authModes.includes("oauth_pkce") && (
                <Pressable
                  disabled={isBusy}
                  onPress={() => handleStartOAuth(meta.id)}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: tokens.neutralSolid,
                      borderColor: tokens.neutralSolid,
                    },
                  ]}
                >
                  {isBusy ? (
                    <ActivityIndicator
                      size="small"
                      color={tokens.neutralSolidContrast}
                    />
                  ) : (
                    <Text
                      style={{
                        fontSize: Math.round(12 * s),
                        fontWeight: "600",
                        color: tokens.neutralSolidContrast,
                      }}
                    >
                      浏览器 OAuth 登录
                    </Text>
                  )}
                </Pressable>
              )}

              {meta.authModes.includes("device_flow") && (
                <Pressable
                  disabled={isBusy}
                  onPress={handleStartCopilotDevice}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: tokens.neutralSolid,
                      borderColor: tokens.neutralSolid,
                    },
                  ]}
                >
                  {isBusy ? (
                    <ActivityIndicator
                      size="small"
                      color={tokens.neutralSolidContrast}
                    />
                  ) : (
                    <Text
                      style={{
                        fontSize: Math.round(12 * s),
                        fontWeight: "600",
                        color: tokens.neutralSolidContrast,
                      }}
                    >
                      获取 8 位设备码登录
                    </Text>
                  )}
                </Pressable>
              )}

              <Pressable
                onPress={() => {
                  setManualProvider(isManualOpen ? null : meta.id);
                  setManualTokenInput("");
                  setManualLabelInput("");
                }}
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
                  {isManualOpen ? "收起手动导入" : "导入令牌 / JSON"}
                </Text>
              </Pressable>
            </View>

            {/* OAuth Callback Paste Box */}
            {isOAuthOpen && oauthSession && (
              <View
                style={[
                  styles.subPanel,
                  {
                    backgroundColor: tokens.surfaceMain,
                    borderColor: tokens.accent,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(17 * s),
                  }}
                >
                  在浏览器完成登录后，页面会跳转到 localhost 回调页（提示无法访问属正常现象）。请完整复制浏览器地址栏链接（或授权码）粘贴到下方：
                </Text>
                <TextInput
                  value={callbackInput}
                  onChangeText={setCallbackInput}
                  placeholder="粘贴回调链接（http://localhost:.../?code=...）或授权码"
                  placeholderTextColor={tokens.textTertiary}
                  multiline
                  style={[
                    styles.input,
                    {
                      color: tokens.textPrimary,
                      backgroundColor: tokens.surfaceRaised,
                      borderColor: tokens.themeLineSoft,
                      fontSize: Math.round(12 * s),
                    },
                  ]}
                />
                <View style={styles.rowWrap}>
                  <Pressable
                    onPress={handlePasteCallback}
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
                      粘贴剪贴板
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={isBusy}
                    onPress={handleCompleteOAuth}
                    style={[
                      styles.actionBtn,
                      {
                        backgroundColor: tokens.accent,
                        borderColor: tokens.accent,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        fontWeight: "600",
                        color: "#ffffff",
                      }}
                    >
                      完成登录
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setOauthSession(null)}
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
                        color: tokens.textSecondary,
                      }}
                    >
                      取消
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* GitHub Copilot Device Flow Box */}
            {isDeviceOpen && deviceSession && (
              <View
                style={[
                  styles.subPanel,
                  {
                    backgroundColor: tokens.surfaceMain,
                    borderColor: tokens.accent,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    color: tokens.textSecondary,
                  }}
                >
                  请在 GitHub 设备授权页输入下方 8 位验证码：
                </Text>
                <Text
                  selectable
                  style={{
                    fontSize: Math.round(22 * s),
                    fontWeight: "700",
                    letterSpacing: 3,
                    color: tokens.accent,
                    marginVertical: 4,
                  }}
                >
                  {deviceSession.userCode}
                </Text>
                <View style={styles.rowWrap}>
                  <Pressable
                    onPress={async () => {
                      await Clipboard.setStringAsync(
                        deviceSession.userCode
                      ).catch(() => {});
                      await Linking.openURL(deviceSession.verificationUri);
                    }}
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
                        fontWeight: "600",
                        color: tokens.neutralSolidContrast,
                      }}
                    >
                      复制码并打开 GitHub
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={isBusy}
                    onPress={handlePollCopilotDevice}
                    style={[
                      styles.actionBtn,
                      {
                        backgroundColor: tokens.accent,
                        borderColor: tokens.accent,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        fontWeight: "600",
                        color: "#ffffff",
                      }}
                    >
                      我已确认，完成登录
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Manual Token / JSON Import Box */}
            {isManualOpen && (
              <View
                style={[
                  styles.subPanel,
                  {
                    backgroundColor: tokens.surfaceMain,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <TextInput
                  value={manualLabelInput}
                  onChangeText={setManualLabelInput}
                  placeholder="账号备注名称（可选，例如：我的 Plus 主号）"
                  placeholderTextColor={tokens.textTertiary}
                  style={[
                    styles.input,
                    {
                      color: tokens.textPrimary,
                      backgroundColor: tokens.surfaceRaised,
                      borderColor: tokens.themeLineSoft,
                      fontSize: Math.round(12 * s),
                    },
                  ]}
                />
                <TextInput
                  value={manualTokenInput}
                  onChangeText={setManualTokenInput}
                  placeholder={meta.tokenHint}
                  placeholderTextColor={tokens.textTertiary}
                  multiline
                  style={[
                    styles.input,
                    {
                      color: tokens.textPrimary,
                      backgroundColor: tokens.surfaceRaised,
                      borderColor: tokens.themeLineSoft,
                      fontSize: Math.round(12 * s),
                      minHeight: 68,
                    },
                  ]}
                />
                <Pressable
                  disabled={isBusy}
                  onPress={() => handleImportManual(meta.id)}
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
                    导入并挂载模型
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        );
      })}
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
  betweenRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  rowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
  },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  accountRow: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 10,
    gap: 8,
  },
  actionBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  smallBtn: {
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  subPanel: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});

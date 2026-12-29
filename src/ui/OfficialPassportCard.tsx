import * as Clipboard from "expo-clipboard";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  DEFAULT_CLOUD_MARKET_BASE_URL,
  fetchMarketAccountOverview,
  fetchMarketCaptcha,
  loginMarketAccount,
  logoutMarketAccount,
  MARKET_SESSION_SECRET_KEY,
  parseSvgCaptchaGlyphs,
  registerMarketAccount,
  type CaptchaGlyph,
  type MarketAccountOverview,
} from "../core/cloud-market";
import {
  deleteSecretSecurely,
  readSecretSecurely,
  saveSecretSecurely,
} from "../core/storage";
import { useWriterMobile } from "../state/WriterMobileContext";

export const OfficialPassportCard: React.FC = () => {
  const { tokens, notify } = useWriterMobile();
  const s = tokens.uiScale;

  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [account, setAccount] = useState<MarketAccountOverview | null>(null);
  const [tab, setTab] = useState<"login" | "register">("login");
  const [expanded, setExpanded] = useState(false);

  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaGlyphs, setCaptchaGlyphs] = useState<CaptchaGlyph[]>([]);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [captchaError, setCaptchaError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  const refreshCaptcha = useCallback(async () => {
    setLoadingCaptcha(true);
    setCaptchaError(null);
    setCaptchaAnswer("");
    try {
      const challenge = await fetchMarketCaptcha();
      setCaptchaToken(challenge.captchaToken);
      setCaptchaGlyphs(parseSvgCaptchaGlyphs(challenge.svgDataUrl));
    } catch (err) {
      setCaptchaToken("");
      setCaptchaGlyphs([]);
      setCaptchaError(
        err instanceof Error ? err.message : "验证码加载失败，点击重试"
      );
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  const hydrateSession = useCallback(async (token: string) => {
    try {
      const overview = await fetchMarketAccountOverview(token);
      setSessionToken(token);
      setAccount(overview);
    } catch {
      await deleteSecretSecurely(MARKET_SESSION_SECRET_KEY).catch(
        () => undefined
      );
      setSessionToken(null);
      setAccount(null);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const saved = await readSecretSecurely(MARKET_SESSION_SECRET_KEY);
      if (saved) {
        await hydrateSession(saved);
      }
    })();
  }, [hydrateSession]);

  useEffect(() => {
    if (expanded && !account && !captchaToken && !loadingCaptcha) {
      void refreshCaptcha();
    }
  }, [expanded, account, captchaToken, loadingCaptcha, refreshCaptcha]);

  const handleSubmit = async () => {
    if (busy) return;
    if (!captchaToken || !captchaAnswer.trim()) {
      notify("请输入右侧 4 位图形安全验证码", "warning");
      return;
    }
    if (tab === "register" && password !== confirmPassword) {
      notify("两次输入的密码不一致", "warning");
      return;
    }
    setBusy(true);
    try {
      if (tab === "login") {
        const res = await loginMarketAccount({
          identifier,
          password,
          captchaToken,
          captchaAnswer,
        });
        await saveSecretSecurely(MARKET_SESSION_SECRET_KEY, res.sessionToken);
        await hydrateSession(res.sessionToken);
        setPassword("");
        notify(`已连接官网通行证：${res.user.displayName}`, "success");
      } else {
        const res = await registerMarketAccount({
          username,
          displayName,
          email,
          password,
          captchaToken,
          captchaAnswer,
        });
        await saveSecretSecurely(MARKET_SESSION_SECRET_KEY, res.sessionToken);
        await hydrateSession(res.sessionToken);
        setPassword("");
        setConfirmPassword("");
        if (res.recoveryCode) setRecoveryCode(res.recoveryCode);
        notify(`注册成功，已同步官网通行证：${res.user.displayName}`, "success");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "操作失败，请重试", "danger");
      await refreshCaptcha();
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshAccount = async () => {
    if (!sessionToken || busy) return;
    setBusy(true);
    try {
      await hydrateSession(sessionToken);
      notify("已刷新官网通行证云端资产", "success");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!sessionToken || busy) return;
    setBusy(true);
    try {
      await logoutMarketAccount(sessionToken);
      await deleteSecretSecurely(MARKET_SESSION_SECRET_KEY);
      setSessionToken(null);
      setAccount(null);
      setRecoveryCode(null);
      notify("已退出官网通行证（本地书架与文稿不受影响）", "info");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tokens.surfaceRaised,
          borderColor: account ? tokens.success : tokens.themeLineSoft,
        },
      ]}
    >
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: Math.round(14.5 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
            }}
          >
            官网通行证 · 双端账号协同
          </Text>
          <Text
            style={{
              fontSize: Math.round(11.5 * s),
              color: tokens.textSecondary,
              marginTop: 2,
            }}
          >
            {account
              ? `已连接 ${account.user.displayName} (@${account.user.username}) · ${DEFAULT_CLOUD_MARKET_BASE_URL}`
              : `与电脑端共用同一账号（${DEFAULT_CLOUD_MARKET_BASE_URL}）`}
          </Text>
        </View>
        {!account && (
          <Pressable
            onPress={() => setExpanded((v) => !v)}
            style={[
              styles.chipBtn,
              {
                backgroundColor: tokens.surfaceMuted,
                borderColor: tokens.themeLine,
              },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(12 * s),
                fontWeight: "600",
                color: tokens.accent,
              }}
            >
              {expanded ? "收起" : "登录 / 注册"}
            </Text>
          </Pressable>
        )}
      </View>

      {recoveryCode && (
        <View
          style={[
            styles.recoveryBox,
            {
              backgroundColor: tokens.surfaceMuted,
              borderColor: tokens.accent,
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
            请立即备份 16 位安全恢复密钥（仅展示一次）：
          </Text>
          <Text
            selectable
            style={{
              fontSize: Math.round(14 * s),
              fontWeight: "700",
              color: tokens.accent,
              marginTop: 4,
              letterSpacing: 1,
            }}
          >
            {recoveryCode}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <Pressable
              onPress={async () => {
                await Clipboard.setStringAsync(recoveryCode);
                notify("已复制安全恢复密钥", "success");
              }}
              style={[
                styles.chipBtn,
                {
                  backgroundColor: tokens.neutralSolid,
                  borderColor: tokens.neutralSolid,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  color: tokens.neutralSolidContrast,
                  fontWeight: "600",
                }}
              >
                复制密钥
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setRecoveryCode(null)}
              style={[
                styles.chipBtn,
                {
                  backgroundColor: tokens.surfaceRaised,
                  borderColor: tokens.themeLine,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11.5 * s),
                  color: tokens.textSecondary,
                }}
              >
                已妥善保存
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {account ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View
              style={[
                styles.statBox,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLineSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11 * s),
                  color: tokens.textTertiary,
                }}
              >
                云端收藏专家
              </Text>
              <Text
                style={{
                  fontSize: Math.round(16 * s),
                  fontWeight: "700",
                  color: tokens.textPrimary,
                  marginTop: 2,
                }}
              >
                {account.favoriteCount} 位
              </Text>
            </View>
            <View
              style={[
                styles.statBox,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLineSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11 * s),
                  color: tokens.textTertiary,
                }}
              >
                我发布的专家
              </Text>
              <Text
                style={{
                  fontSize: Math.round(16 * s),
                  fontWeight: "700",
                  color: tokens.textPrimary,
                  marginTop: 2,
                }}
              >
                {account.myExpertCount} 席
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => void handleRefreshAccount()}
              disabled={busy}
              style={[
                styles.primaryBtn,
                { flex: 1, backgroundColor: tokens.neutralSolid },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12.5 * s),
                  fontWeight: "600",
                  color: tokens.neutralSolidContrast,
                }}
              >
                {busy ? "同步中…" : "刷新云端资产"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleLogout()}
              disabled={busy}
              style={[
                styles.chipBtn,
                {
                  paddingHorizontal: 14,
                  justifyContent: "center",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  color: tokens.dangerText,
                  fontWeight: "600",
                }}
              >
                退出账号
              </Text>
            </Pressable>
          </View>
        </View>
      ) : expanded ? (
        <View style={{ gap: 10 }}>
          <View
            style={[
              styles.tabRow,
              { backgroundColor: tokens.surfaceHover },
            ]}
          >
            {(
              [
                ["login", "账号登录"],
                ["register", "免费注册"],
              ] as const
            ).map(([id, label]) => {
              const active = tab === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => {
                    setTab(id);
                    void refreshCaptcha();
                  }}
                  style={[
                    styles.tabBtn,
                    active && { backgroundColor: tokens.surfaceMain },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(12.5 * s),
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

          {tab === "login" ? (
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              placeholder="输入官网用户名或电子邮箱"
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
          ) : (
            <>
              <TextInput
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                placeholder="唯一登录账号名（3-36 位字母/数字/下划线）"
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
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="公开作家笔名"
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
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="电子邮箱"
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
            </>
          )}

          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="登录密码（至少 8 位）"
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

          {tab === "register" && (
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder="确认登录密码"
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
          )}

          {/* Captcha Row */}
          <View style={styles.captchaRow}>
            <TextInput
              value={captchaAnswer}
              onChangeText={setCaptchaAnswer}
              autoCapitalize="characters"
              maxLength={8}
              placeholder="输入右侧 4 位字符"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(13 * s),
                },
              ]}
            />
            <Pressable
              onPress={() => void refreshCaptcha()}
              disabled={loadingCaptcha}
              style={styles.captchaBox}
            >
              {loadingCaptcha ? (
                <ActivityIndicator size="small" color="#6b5e4c" />
              ) : captchaGlyphs.length > 0 ? (
                <View style={styles.captchaGlyphRow}>
                  {captchaGlyphs.map((g, idx) => (
                    <Text
                      key={`${g.char}-${idx}`}
                      style={{
                        color: g.color,
                        fontSize: 20,
                        fontWeight: "700",
                        transform: [
                          { translateY: g.offsetY },
                          { rotate: `${g.rotateDeg}deg` },
                        ],
                      }}
                    >
                      {g.char}
                    </Text>
                  ))}
                </View>
              ) : (
                <Text style={{ fontSize: 12, color: "#8f3228", fontWeight: "600" }}>
                  点击重试
                </Text>
              )}
            </Pressable>
          </View>
          {captchaError && (
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: tokens.dangerText,
              }}
            >
              {captchaError}
            </Text>
          )}

          <Pressable
            onPress={() => void handleSubmit()}
            disabled={busy}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: tokens.neutralSolid,
                opacity: busy ? 0.6 : 1,
              },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={tokens.neutralSolidContrast} />
            ) : (
              <Text
                style={{
                  fontSize: Math.round(13 * s),
                  fontWeight: "600",
                  color: tokens.neutralSolidContrast,
                }}
              >
                {tab === "login"
                  ? "立即登录并同步云端资产"
                  : "完成注册并开启多端同步"}
              </Text>
            )}
          </Pressable>
        </View>
      ) : null}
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
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  chipBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tabRow: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 8,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 7,
    borderRadius: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  captchaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  captchaBox: {
    width: 116,
    height: 42,
    borderRadius: 8,
    backgroundColor: "#efe9dc",
    borderWidth: 1,
    borderColor: "#d4cbba",
    alignItems: "center",
    justifyContent: "center",
  },
  captchaGlyphRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    width: "100%",
    paddingHorizontal: 6,
  },
  primaryBtn: {
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  statBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 9,
    padding: 10,
  },
  recoveryBox: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 10,
  },
});

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { expo } from "../../app.json";
import {
  apkUrl,
  checkForUpdate,
  downloadApk,
  installApk,
  releasePage,
  reminderDue,
  type AppUpdate,
} from "../core/app-update";
import { readSecretSecurely, saveSecretSecurely } from "../core/storage";
import { useWriterMobile } from "../state/WriterMobileContext";

const reminderKey = "writer.update.reminder";
type Phase =
  | "checking"
  | "current"
  | "available"
  | "failed"
  | "downloading"
  | "downloadError"
  | "ready";

async function preference(value?: string) {
  try {
    if (Platform.OS === "web") {
      if (value) localStorage.setItem(reminderKey, value);
      return localStorage.getItem(reminderKey);
    }
    if (value) await saveSecretSecurely(reminderKey, value);
    return await readSecretSecurely(reminderKey);
  } catch {
    return null;
  }
}

export function useAppUpdate(enabled: boolean, canPrompt: boolean) {
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const [phase, setPhase] = useState<Phase>("checking");
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(false);
  const [percent, setPercent] = useState(0);
  const [uri, setUri] = useState("");
  const [error, setError] = useState("");
  const [active, setActive] = useState(AppState.currentState !== "background");
  const checking = useRef(false);
  const download = useRef<AbortController | null>(null);
  const manual = useRef(false);
  const nextCheck = useRef(0);

  const check = useCallback(async (requested: boolean) => {
    if (requested) {
      manual.current = true;
      setVisible(true);
      setPending(false);
    }
    if (
      checking.current ||
      download.current ||
      (!requested && Date.now() < nextCheck.current)
    )
      return;
    checking.current = true;
    setPhase("checking");
    setUri("");
    setError("");
    try {
      const [available, saved] = await Promise.all([
        checkForUpdate(expo.version),
        preference(),
      ]);
      setUpdate(available);
      setPhase(available ? "available" : "current");
      setNotice(
        Boolean(
          available &&
          (available.mandatory || saved !== available.version + ":skip"),
        ),
      );
      setPending(
        Boolean(
          !manual.current &&
          available &&
          reminderDue(available, saved, Date.now()),
        ),
      );
      nextCheck.current = Date.now() + 6 * 3600000;
    } catch {
      setPhase("failed");
      setUpdate(null);
      setPending(false);
      nextCheck.current = Date.now() + 900000;
    } finally {
      checking.current = false;
      manual.current = false;
    }
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => {
      subscription.remove();
      download.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!enabled || !active || visible) return;
    void check(false);
    const timer = setInterval(() => void check(false), 60000);
    return () => clearInterval(timer);
  }, [enabled, active, visible, check]);
  useEffect(() => {
    if (pending && canPrompt && enabled && active) {
      setPending(false);
      setVisible(true);
    }
  }, [pending, canPrompt, enabled, active]);

  function close(skip = false) {
    if (download.current) {
      download.current.abort();
      return;
    }
    setVisible(false);
    setPending(false);
    if (!update || phase === "checking") return;
    if (skip && !update.mandatory) {
      setNotice(false);
      void preference(update.version + ":skip");
    } else if (notice) {
      void preference(update.version + ":" + (Date.now() + 86400000));
    }
  }

  async function openInstaller(fileUri: string) {
    setError("");
    try {
      await installApk(fileUri);
    } catch {
      setError("无法打开安装器，请检查安装权限或从发布页下载。");
    }
  }
  async function openLink(url: string) {
    try {
      await Linking.openURL(url);
    } catch {
      setError("无法打开浏览器，请检查系统设置。");
    }
  }
  async function startDownload() {
    if (!update || download.current) return;
    if (Platform.OS !== "android") {
      await openLink(apkUrl(update.version));
      return;
    }
    const task = new AbortController();
    download.current = task;
    setPercent(0);
    setError("");
    setPhase("downloading");
    let fileUri: string;
    try {
      fileUri = await downloadApk(update, task.signal, setPercent);
    } catch {
      setPhase(task.signal.aborted ? "available" : "downloadError");
      return;
    } finally {
      download.current = null;
    }
    setUri(fileUri);
    setPhase("ready");
    await openInstaller(fileUri);
  }

  return {
    notice,
    check: () => void check(true),
    dialog: visible ? (
      <AppUpdateDialog
        phase={phase}
        update={update}
        percent={percent}
        error={error}
        onClose={close}
        onCheck={() => void check(true)}
        onDownload={() => void (uri ? openInstaller(uri) : startDownload())}
        onRelease={() => void openLink(releasePage)}
      />
    ) : null,
  };
}

function AppUpdateDialog({
  phase,
  update,
  percent,
  error,
  onClose,
  onCheck,
  onDownload,
  onRelease,
}: {
  phase: Phase;
  update: AppUpdate | null;
  percent: number;
  error: string;
  onClose: (skip?: boolean) => void;
  onCheck: () => void;
  onDownload: () => void;
  onRelease: () => void;
}) {
  const { tokens: t } = useWriterMobile();
  const s = t.uiScale;
  const checking = phase === "checking",
    downloading = phase === "downloading";
  const available = !checking && update;
  const secondary = {
    color: t.textSecondary,
    fontSize: 13 * s,
    lineHeight: 20 * s,
  };
  const button = (label: string, action: () => void, primary = false) => (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={({ pressed }) => [
        styles.button,
        {
          opacity: pressed ? 0.68 : 1,
          backgroundColor: primary ? t.neutralSolid : "transparent",
        },
      ]}
    >
      <Text
        style={{
          fontWeight: "600",
          fontSize: 14 * s,
          color: primary ? t.neutralSolidContrast : t.accent,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
  return (
    <Modal
      transparent
      animationType="fade"
      visible
      onRequestClose={() => onClose()}
    >
      <View style={[styles.backdrop, { backgroundColor: t.backdrop }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: t.surfaceRaised, borderColor: t.themeLineSoft },
          ]}
        >
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <Text
              style={{ fontSize: 12 * s, fontWeight: "600", color: t.accent }}
            >
              WRITER　/　版本更新
            </Text>
            <Text
              accessibilityRole="header"
              style={{
                fontSize: 21 * s,
                fontWeight: "600",
                color: t.textPrimary,
              }}
            >
              {checking
                ? "正在检查更新…"
                : phase === "failed"
                  ? "暂时无法检查更新"
                  : !available
                    ? "已是最新版本"
                    : phase === "ready"
                      ? "安装包已校验"
                      : downloading
                        ? "正在下载更新"
                        : (available.mandatory ? "重要更新" : "发现新版本") +
                          " v" +
                          available.version}
            </Text>
            <Text style={secondary}>
              当前版本 v{expo.version}
              {available
                ? "   ·   " +
                  (available.androidSize / 1048576).toFixed(1) +
                  " MB"
                : ""}
            </Text>
            {checking ? (
              <ActivityIndicator color={t.accent} />
            ) : available ? (
              <View style={[styles.notes, { backgroundColor: t.surfaceMuted }]}>
                <Text
                  style={{
                    fontSize: 15 * s,
                    fontWeight: "600",
                    color: t.textPrimary,
                  }}
                >
                  {available.title}
                </Text>
                {available.releaseNotes.map((note, i) => (
                  <Text key={i} style={secondary}>
                    · {note}
                  </Text>
                ))}
              </View>
            ) : phase === "failed" ? (
              <Text style={secondary}>
                请检查网络连接，稍后重试或打开 GitHub 发布页。
              </Text>
            ) : null}
            {downloading && (
              <View
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: percent }}
                style={{ gap: 8 }}
              >
                <View
                  style={{
                    backgroundColor: t.themeLineSoft,
                    height: 5,
                    borderRadius: 3,
                  }}
                >
                  <View
                    style={{
                      backgroundColor: t.accent,
                      height: 5,
                      width: `${percent}%`,
                      borderRadius: 3,
                    }}
                  />
                </View>
                <Text style={secondary}>
                  {percent === 99 ? "正在完成下载和校验…" : percent + "%"}
                </Text>
              </View>
            )}
            {phase === "ready" && (
              <Text style={secondary}>
                请在系统安装器中确认更新。如系统要求，请允许 Writer
                安装应用，再返回继续安装。
              </Text>
            )}
            {phase === "downloadError" && (
              <Text style={[secondary, { color: t.dangerText }]}>
                下载或校验失败，安装已停止。请检查网络和可用空间后重试。
              </Text>
            )}
            {!!error && (
              <Text style={[secondary, { color: t.dangerText }]}>{error}</Text>
            )}
            {available &&
              !downloading &&
              button(
                phase === "ready"
                  ? "继续安装"
                  : phase === "downloadError"
                    ? "重新下载"
                    : "立即更新",
                onDownload,
                true,
              )}
            {phase === "failed" && button("重新检查", onCheck, true)}
            {(phase === "failed" || phase === "downloadError" || !!error) &&
              button("打开 GitHub 发布页", onRelease)}
            <View style={styles.actions}>
              {available &&
                !available.mandatory &&
                phase === "available" &&
                button("跳过此版本", () => onClose(true))}
              {button(
                downloading ? "取消下载" : available ? "24 小时后提醒" : "关闭",
                () => onClose(),
              )}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    padding: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  card: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "85%",
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  content: { padding: 22, gap: 12 },
  notes: { borderRadius: 10, padding: 14, gap: 8 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-evenly",
  },
  button: {
    minHeight: 46,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
    borderRadius: 10,
  },
});

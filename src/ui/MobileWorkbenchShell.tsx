import { StatusBar } from "expo-status-bar";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  type ActiveTabId,
  useWriterMobile,
} from "../state/WriterMobileContext";
import { useAppUpdate } from "./AppUpdateDialog";
import { BookshelfScreen } from "./BookshelfScreen";
import { EditorScreen } from "./EditorScreen";
import { LibraryScreen } from "./LibraryScreen";
import { SettingsScreen } from "./SettingsScreen";
import { StudiosScreen } from "./StudiosScreen";
import { SyncScreen } from "./SyncScreen";

const NAV_TABS: ReadonlyArray<{
  id: ActiveTabId;
  label: string;
  glyph: string;
}> = [
  { id: "bookshelf", label: "书架", glyph: "▤" },
  { id: "editor", label: "写作台", glyph: "✎" },
  { id: "studios", label: "工坊", glyph: "✦" },
  { id: "library", label: "资料库", glyph: "❖" },
  { id: "sync", label: "同步", glyph: "⇄" },
  { id: "settings", label: "设置", glyph: "⚙" },
];

export const MobileWorkbenchShell: React.FC = () => {
  const {
    ready, loadFailed, retryLoad, saveStatus, retrySave,
    tokens, activeTab, setActiveTab, toast,
  } = useWriterMobile();
  const insets = useSafeAreaInsets();
  const s = tokens.uiScale;
  const updates = useAppUpdate(ready && !loadFailed, (activeTab === "bookshelf" || activeTab === "settings") && saveStatus !== "failed");

  if (loadFailed) {
    return (
      <View style={[styles.loadingRoot, { backgroundColor: tokens.surfaceMain, padding: 28 }]}>
        <Text style={{ color: tokens.textPrimary, fontSize: 18 * s, fontWeight: "600" }}>
          暂时无法打开本地书案
        </Text>
        <Text style={{ color: tokens.textSecondary, marginVertical: 16, fontSize: 14 * s }}>
          请检查设备存储空间和文件访问权限后重试。原有书稿已保留，请勿清除应用数据。
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={retryLoad}
          style={{ backgroundColor: tokens.neutralSolid, borderRadius: 8, padding: 14 }}
        >
          <Text style={{ color: tokens.neutralSolidContrast, fontSize: 14 * s }}>重新载入</Text>
        </Pressable>
      </View>
    );
  }

  if (!ready) {
    return (
      <View
        style={[
          styles.loadingRoot,
          { backgroundColor: tokens.surfaceMain },
        ]}
      >
        <ActivityIndicator size="large" color={tokens.accent} />
        <Text
          style={{
            marginTop: 12,
            fontSize: 14,
            color: tokens.textSecondary,
          }}
        >
          正在载入本地书案……
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.safeRoot,
        {
          backgroundColor: tokens.surfaceMain,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <StatusBar style={tokens.scheme === "dark" ? "light" : "dark"} />

      {updates.dialog}

      {/* Main Content Screen */}
      <View style={styles.screenWrap}>
        {activeTab === "bookshelf" && <BookshelfScreen />}
        {activeTab === "editor" && <EditorScreen />}
        {activeTab === "studios" && <StudiosScreen />}
        {activeTab === "library" && <LibraryScreen />}
        {activeTab === "sync" && <SyncScreen />}
        {activeTab === "settings" && <SettingsScreen onCheckUpdate={updates.check} updateAvailable={updates.notice} />}
      </View>

      {/* Non-layout-pushing Floating Toast (per DESIGN.md) */}
      {saveStatus === "failed" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLiveRegion="assertive"
          onPress={retrySave}
          style={[styles.toastWrap, {
            backgroundColor: tokens.surfaceRaised,
            borderColor: tokens.danger,
            bottom: 100 + insets.bottom,
            flexDirection: "row",
            gap: 12,
            minHeight: 48,
          }]}
        >
          <Text style={{ flex: 1, color: tokens.dangerText, fontSize: 13 * s }}>
            修改尚未保存，请检查存储空间后重试。
          </Text>
          <Text style={{ color: tokens.accent, fontSize: 14 * s, fontWeight: "600" }}>
            重试保存
          </Text>
        </Pressable>
      ) : toast && (
        <View
          pointerEvents="none"
          style={[
            styles.toastWrap,
            {
              bottom: 68 + insets.bottom,
              backgroundColor: tokens.surfaceRaised,
              borderColor:
                toast.tone === "danger"
                  ? tokens.danger
                  : toast.tone === "warning"
                    ? tokens.warning
                    : toast.tone === "success"
                      ? tokens.success
                      : tokens.themeLine,
            },
          ]}
        >
          <Text
            style={{
              fontSize: Math.round(12.5 * s),
              color: tokens.textPrimary,
              fontWeight: "500",
            }}
          >
            {toast.text}
          </Text>
        </View>
      )}

      {/* Bottom Primary Navigation Bar */}
      <View
        style={[
          styles.bottomBar,
          {
            height: 56 + insets.bottom,
            paddingBottom: insets.bottom,
            backgroundColor: tokens.sidebarSurface,
            borderTopColor: tokens.themeLineSoft,
          },
        ]}
      >
        {NAV_TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={styles.navItem}
            >
              {tab.id === "settings" && updates.notice && (
                <View accessibilityLabel="有新版本" style={{position:"absolute",top:6,right:"26%",backgroundColor:tokens.danger,width:7,height:7,borderRadius:4}} />
              )}
              <Text
                style={{
                  fontSize: Math.round(14.5 * s),
                  color: active ? tokens.accent : tokens.textTertiary,
                }}
              >
                {tab.glyph}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: Math.round(10.5 * s),
                  fontWeight: active ? "600" : "400",
                  color: active ? tokens.accent : tokens.textSecondary,
                  marginTop: 2,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  loadingRoot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  safeRoot: {
    flex: 1,
  },
  screenWrap: {
    flex: 1,
  },
  toastWrap: {
    position: "absolute",
    left: 20,
    right: 20,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
    zIndex: 10000,
    elevation: 6,
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
  },
  navItem: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
});

import { StatusBar } from "expo-status-bar";
import React from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  type ActiveTabId,
  useWriterMobile,
} from "../state/WriterMobileContext";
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
  const { ready, tokens, activeTab, setActiveTab, toast } = useWriterMobile();
  const s = tokens.uiScale;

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
          paddingTop:
            Platform.OS === "android" ? (RNStatusBar.currentHeight ?? 24) : 0,
        },
      ]}
    >
      <StatusBar style={tokens.scheme === "dark" ? "light" : "dark"} />

      {/* Main Content Screen */}
      <View style={styles.screenWrap}>
        {activeTab === "bookshelf" && <BookshelfScreen />}
        {activeTab === "editor" && <EditorScreen />}
        {activeTab === "studios" && <StudiosScreen />}
        {activeTab === "library" && <LibraryScreen />}
        {activeTab === "sync" && <SyncScreen />}
        {activeTab === "settings" && <SettingsScreen />}
      </View>

      {/* Non-layout-pushing Floating Toast (per DESIGN.md) */}
      {toast && (
        <View
          pointerEvents="none"
          style={[
            styles.toastWrap,
            {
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
    bottom: Platform.OS === "android" ? 86 : 68,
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
    height: Platform.OS === "android" ? 74 : 56,
    paddingBottom: Platform.OS === "android" ? 18 : 0,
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

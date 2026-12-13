import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  findManuscriptMatches,
  manuscriptExcerpt,
  replaceManuscriptMatches,
  type ManuscriptMatch,
} from "../core/manuscript-search";
import { useWriterMobile } from "../state/WriterMobileContext";

interface Props {
  initialQuery: string;
  onLocate: (match: ManuscriptMatch) => void;
  onClose: () => void;
}

export function ManuscriptFindBar({ initialQuery, onLocate, onClose }: Props) {
  const {
    tokens: t,
    activeFileContent: text,
    editActiveFile,
    notify,
  } = useWriterMobile();
  const [query, setQuery] = useState(initialQuery);
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(!initialQuery);
  const [index, setIndex] = useState(0);
  const [confirming, setConfirming] = useState<string | null>(null);
  useEffect(() => setConfirming(null), [text]);
  const matches = useMemo(
    () => findManuscriptMatches(text, query, matchCase),
    [text, query, matchCase]
  );
  const count = matches.length;
  const current = Math.min(index, count - 1);
  const hit = matches[current];
  const pendingLocation = useRef(Boolean(initialQuery));
  useEffect(() => {
    if (!pendingLocation.current || !hit) return;
    pendingLocation.current = false;
    onLocate(hit);
  }, [hit, onLocate]);

  function locate(i: number) {
    if (!count) return;
    const target = (i + count) % count;
    setIndex(target);
    onLocate(matches[target]);
  }

  function replaceOne() {
    if (!hit) return;
    const updated = replaceManuscriptMatches(text, [hit], replacement);
    const after = hit.start + replacement.length;
    const next = findManuscriptMatches(updated, query, matchCase).findIndex(
      (m) => m.start >= after
    );
    if (updated !== text) editActiveFile(updated);
    setIndex(next);
    pendingLocation.current = updated !== text && next >= 0;
    if (next < 0) notify("已到文末，可从头继续查找", "info");
    else if (updated === text) locate(next);
  }

  function changeQuery(value: string) {
    setQuery(value);
    setIndex(0);
    setConfirming(null);
  }
  function replaceAll() {
    if (confirming !== text || !count) return;
    const updated = replaceManuscriptMatches(text, matches, replacement);
    setConfirming(null);
    if (updated === text) {
      notify("替换前后内容相同", "info");
      return;
    }
    editActiveFile(updated);
    setIndex(-1);
    notify(`已替换当前文稿中的 ${count} 处，可撤销`, "success");
  }

  const size = Math.round(12 * t.uiScale);
  const field = [
    styles.input,
    {
      backgroundColor: t.surfaceMain,
      borderColor: t.themeLine,
      color: t.textPrimary,
      fontSize: size,
    },
  ];
  const dialogOpen = confirming !== null && confirming === text;
  function action(
    label: string,
    onPress: () => void,
    disabled = false,
    primary = false,
    accessibilityLabel = label
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
        onPress={onPress}
        style={[
          styles.button,
          {
            backgroundColor: primary ? t.neutralSolid : t.surfaceMuted,
            opacity: disabled ? 0.48 : 1,
          },
        ]}
      >
        <Text
          style={{
            fontSize: size,
            color: primary ? t.neutralSolidContrast : t.textPrimary,
            fontWeight: "500",
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: t.surfaceRaised, borderColor: t.themeLineSoft },
      ]}
    >
      <View style={styles.row}>
        <TextInput
          value={query}
          onChangeText={changeQuery}
          accessibilityLabel="查找词"
          placeholder="查找词"
          placeholderTextColor={t.textTertiary}
          style={field}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => locate(current < 0 ? 0 : current)}
        />
        <TextInput
          value={replacement}
          onChangeText={(value) => {
            setConfirming(null);
            setReplacement(value);
          }}
          accessibilityLabel="替换为"
          placeholder="替换为"
          placeholderTextColor={t.textTertiary}
          style={field}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="区分大小写"
          accessibilityState={{ selected: matchCase }}
          onPress={() => {
            setMatchCase(!matchCase);
            changeQuery(query);
          }}
          style={[
            styles.button,
            { backgroundColor: matchCase ? t.accentSoft : t.surfaceMuted },
          ]}
        >
          <Text
            style={{
              color: matchCase ? t.accent : t.textSecondary,
              fontWeight: "600",
              fontSize: size,
            }}
          >
            Aa
          </Text>
        </Pressable>
        {action("关闭", onClose, false, false, "关闭查找替换")}
      </View>
      {dialogOpen ? (
        <View style={styles.row}>
          <Text
            style={{
              flex: 1,
              minWidth: 90,
              fontSize: size,
              color: t.textPrimary,
            }}
          >
            {replacement ? "替换" : "删除"}当前文稿中匹配的 {count} 处文字？
          </Text>
          {action("取消", () => setConfirming(null))}
          {action(
            replacement ? "确认替换" : "确认删除",
            replaceAll,
            false,
            true
          )}
        </View>
      ) : (
        <View style={styles.row}>
          <Text
            accessibilityLiveRegion="polite"
            style={{
              color: t.textSecondary,
              fontSize: size,
              fontVariant: ["tabular-nums"],
              marginRight: "auto",
            }}
          >
            {!count
              ? query
                ? "无匹配"
                : "0 / 0"
              : hit
                ? `${current + 1} / ${count}`
                : "已到文末"}
          </Text>
          {action(
            "上一处",
            () => locate(current < 0 ? count - 1 : current - 1),
            !count
          )}
          {action("下一处", () => locate(current + 1), !count)}
          {action("替换", replaceOne, !hit)}
          {action("全部替换", () => setConfirming(text), !count, true)}
        </View>
      )}
      {hit && !dialogOpen && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="定位当前匹配"
          onPress={() => locate(current)}
        >
          <Text
            numberOfLines={1}
            style={{
              color: t.textSecondary,
              fontSize: size,
              lineHeight: Math.round(18 * t.uiScale),
            }}
          >
            {manuscriptExcerpt(text, hit.start - 10, hit.start)}
            <Text
              style={{
                backgroundColor: t.accentSoft,
                color: t.accent,
                fontWeight: "700",
              }}
            >
              {text.slice(hit.start, hit.end)}
            </Text>
            {manuscriptExcerpt(text, hit.end, hit.end + 26)}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: 1,
  },
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 5 },
  button: {
    paddingHorizontal: 8,
    minHeight: 34,
    borderRadius: 7,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 5,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 34,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
});

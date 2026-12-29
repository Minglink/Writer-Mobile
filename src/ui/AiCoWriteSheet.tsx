import { isActiveAccount, resolveAccount } from "../core/model-accounts";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CO_WRITE_MODES } from "../core/ai-client";
import { WRITERS_ROOM_ROLES } from "../core/genres";
import type {
  CoWriteMode,
  DiffProposal,
  WritersRoomRoleId,
} from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";

interface AiCoWriteSheetProps {
  visible: boolean;
  onClose: () => void;
}

export const AiCoWriteSheet: React.FC<AiCoWriteSheetProps> = ({
  visible,
  onClose,
}) => {
  const {
    state,
    tokens,
    activeBook,
    activeFileTitle,
    sendCoWritePrompt,
    generateOfflineDemoProposal,
    acceptProposal,
    rejectProposal,
    clearBookConversation,
    setActiveTab,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const [mode, setMode] = useState<CoWriteMode>("rewrite");
  const [agentRole, setAgentRole] = useState<WritersRoomRoleId>("coordinator");
  const [instruction, setInstruction] = useState("");
  const [mountedSkillIds, setMountedSkillIds] = useState<string[]>([]);
  const [mountedMaterialIds, setMountedMaterialIds] = useState<string[]>([]);
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [showSkillPicker, setShowSkillPicker] = useState(false);
  const [showMaterialPicker, setShowMaterialPicker] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string | undefined>(
    undefined
  );
  const [sending, setSending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const currentModeMeta = useMemo(
    () => CO_WRITE_MODES.find((m) => m.id === mode) ?? CO_WRITE_MODES[0],
    [mode]
  );

  const currentRoleMeta = useMemo(
    () =>
      WRITERS_ROOM_ROLES.find((r) => r.id === agentRole) ??
      WRITERS_ROOM_ROLES[0],
    [agentRole]
  );

  const messages = useMemo(
    () =>
      activeBook ? (state.conversationsByBookId[activeBook.id] ?? []) : [],
    [activeBook, state.conversationsByBookId]
  );

  const availableAccounts = state.models.filter(isActiveAccount);
  const activeModel = resolveAccount(state, selectedModelId);

  const handleSelectRole = (roleId: WritersRoomRoleId) => {
    setAgentRole(roleId);
    if (roleId === "plot_architect" || roleId === "scene_actor") {
      setMode("brainstorm");
    } else if (roleId === "prose_auditor" || roleId === "continuity_reviewer") {
      setMode("audit");
    } else if (roleId === "chapter_writer" || roleId === "continuity_recorder") {
      setMode("rewrite");
    }
  };

  const handleSend = async () => {
    if (!instruction.trim() || sending || !activeModel) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setSending(true);
    const text = instruction;
    setInstruction("");
    try {
      await sendCoWritePrompt({
        mode,
        agentRole,
        instruction: text,
        mountedSkillIds,
        mountedMaterialIds,
        webSearchEnabled,
        modelId: activeModel?.id,
        signal: controller.signal,
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setSending(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const toggleSkill = (id: string) => {
    setMountedSkillIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleMaterial = (id: string) => {
    setMountedMaterialIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const renderProposalCard = (messageId: string, proposal: DiffProposal) => {
    const statusLabel =
      proposal.status === "pending"
        ? "待审阅"
        : proposal.status === "accepted"
          ? "已接受落盘"
          : proposal.status === "rejected"
            ? "已拒绝"
            : "版本冲突已拦截";
    const statusColor =
      proposal.status === "accepted"
        ? tokens.success
        : proposal.status === "pending"
          ? tokens.accent
          : proposal.status === "conflict"
            ? tokens.warning
            : tokens.textTertiary;

    return (
      <View
        style={[
          styles.proposalCard,
          {
            backgroundColor: tokens.surfaceMain,
            borderColor:
              proposal.status === "pending"
                ? tokens.accent
                : tokens.themeLineSoft,
          },
        ]}
      >
        <View style={styles.proposalHead}>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: Math.round(12.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              Diff 提案 · {proposal.targetTitle}
            </Text>
            <Text
              style={{
                fontSize: Math.round(11 * s),
                color: tokens.textSecondary,
                marginTop: 2,
              }}
            >
              +{proposal.additions} 行 / -{proposal.deletions} 行 ·{" "}
              {proposal.guardrail.numericConservationPassed
                ? "数字守恒锁通过"
                : "存在锚点告警"}
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              { backgroundColor: tokens.surfaceMuted },
            ]}
          >
            <Text
              style={{
                fontSize: Math.round(10.5 * s),
                fontWeight: "600",
                color: statusColor,
              }}
            >
              {statusLabel}
            </Text>
          </View>
        </View>

        {proposal.guardrail.warnings.length > 0 && (
          <View
            style={[
              styles.warningBanner,
              { backgroundColor: tokens.warningSoft },
            ]}
          >
            {proposal.guardrail.warnings.map((w, idx) => (
              <Text
                key={idx}
                style={{
                  fontSize: Math.round(11 * s),
                  color: tokens.textPrimary,
                  lineHeight: Math.round(16 * s),
                }}
              >
                ⚠ {w}
              </Text>
            ))}
          </View>
        )}

        <View
          style={[
            styles.diffBox,
            {
              backgroundColor: tokens.surfaceMuted,
              borderColor: tokens.themeLineSoft,
            },
          ]}
        >
          {proposal.hunks.slice(0, 28).map((line, idx) => {
            const bg =
              line.type === "add"
                ? tokens.successSoft
                : line.type === "remove"
                  ? tokens.dangerSoft
                  : "transparent";
            const fg =
              line.type === "add"
                ? tokens.success
                : line.type === "remove"
                  ? tokens.dangerText
                  : tokens.textSecondary;
            const prefix =
              line.type === "add" ? "+ " : line.type === "remove" ? "- " : "  ";
            return (
              <View
                key={idx}
                style={[styles.diffLine, { backgroundColor: bg }]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: fg,
                    lineHeight: Math.round(17 * s),
                  }}
                >
                  {prefix}
                  {line.text || " "}
                </Text>
              </View>
            );
          })}
          {proposal.hunks.length > 28 && (
            <Text
              style={{
                fontSize: Math.round(11 * s),
                color: tokens.textTertiary,
                padding: 6,
              }}
            >
              …… 共 {proposal.hunks.length} 行变更
            </Text>
          )}
        </View>

        {proposal.status === "pending" && (
          <View style={styles.proposalActions}>
            <Pressable
              onPress={() => rejectProposal(messageId)}
              style={[
                styles.rejectBtn,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLineSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  color: tokens.textSecondary,
                }}
              >
                拒绝提案
              </Text>
            </Pressable>
            <Pressable
              onPress={() => acceptProposal(messageId)}
              style={[
                styles.acceptBtn,
                { backgroundColor: tokens.neutralSolid },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  fontWeight: "600",
                  color: tokens.neutralSolidContrast,
                }}
              >
                接受并落盘
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[styles.backdrop, { backgroundColor: tokens.backdrop }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.surfaceMain,
              borderColor: tokens.themeLine,
            },
          ]}
        >
          {/* Sheet Header */}
          <View
            style={[
              styles.header,
              { borderBottomColor: tokens.themeLineSoft },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: Math.round(15.5 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                }}
              >
                编剧室共创 · {activeFileTitle || "当前文稿"}
              </Text>
              <Text
                style={{
                  fontSize: Math.round(11 * s),
                  color: currentRoleMeta.blindSandbox
                    ? tokens.warning
                    : tokens.textTertiary,
                  marginTop: 2,
                }}
              >
                {currentRoleMeta.blindSandbox
                  ? "盲演沙盒已激活：物理剥离全书大纲/AGENTS/真相底牌，零上帝视角"
                  : "限知防剧透裁剪已激活 · 改稿自动留存快照并经 Diff 审阅门确认"}
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {activeBook && messages.length > 0 && (
                <Pressable
                  onPress={() => clearBookConversation(activeBook.id)}
                  style={[
                    styles.headerBtn,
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
                    清空
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={onClose}
                style={[
                  styles.headerBtn,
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
                    fontWeight: "600",
                  }}
                >
                  返回正文
                </Text>
              </Pressable>
            </View>
          </View>

          {/* 6-Role Writers' Room Selector matching Desktop Writer */}
          <View
            style={[
              styles.roleStrip,
              {
                backgroundColor: tokens.sidebarSurface,
                borderBottomColor: tokens.themeLineSoft,
              },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}
            >
              {WRITERS_ROOM_ROLES.map((r) => {
                const active = r.id === agentRole;
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => handleSelectRole(r.id)}
                    style={[
                      styles.rolePill,
                      {
                        backgroundColor: active
                          ? tokens.accentSoft
                          : tokens.surfaceMain,
                        borderColor: active
                          ? tokens.accent
                          : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        fontWeight: active ? "600" : "400",
                        color: active ? tokens.accent : tokens.textPrimary,
                      }}
                    >
                      {r.shortLabel}
                    </Text>
                    <Text
                      style={{
                        fontSize: Math.round(9.5 * s),
                        color: tokens.textTertiary,
                      }}
                    >
                      {r.modeBadge}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Co-Write Mode Selector */}
          <View
            style={[
              styles.modeStrip,
              {
                backgroundColor: tokens.surfaceRaised,
                borderBottomColor: tokens.themeLineSoft,
              },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: 6,
                paddingHorizontal: 14,
                alignItems: "center",
              }}
            >
              {CO_WRITE_MODES.map((m) => {
                const active = m.id === mode;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setMode(m.id)}
                    style={[
                      styles.modePill,
                      {
                        backgroundColor: active
                          ? tokens.surfaceSelected
                          : tokens.surfaceMuted,
                        borderColor: active
                          ? tokens.accent
                          : tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        fontWeight: active ? "600" : "400",
                        color: active ? tokens.accent : tokens.textPrimary,
                      }}
                    >
                      {m.label} · {m.badge}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => generateOfflineDemoProposal(mode, agentRole)}
                style={[
                  styles.modePill,
                  {
                    backgroundColor: tokens.surfaceMain,
                    borderColor: tokens.themeLine,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11 * s),
                    fontWeight: "600",
                    color: tokens.textSecondary,
                  }}
                >
                  ⚡ 演练「{currentRoleMeta.shortLabel}」
                </Text>
              </Pressable>
            </ScrollView>
          </View>

          {/* Conversation Messages */}
          <ScrollView
            style={styles.chatArea}
            contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 20 }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={[
                styles.roleDutyBanner,
                {
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLineSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11 * s),
                  color: tokens.textSecondary,
                  lineHeight: Math.round(16 * s),
                }}
              >
                <Text style={{ fontWeight: "600", color: tokens.textPrimary }}>
                  当前席位 · {currentRoleMeta.label}：
                </Text>
                {currentRoleMeta.systemDuty}
              </Text>
            </View>

            {!activeModel && (
              <View
                style={[
                  styles.noticeBox,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: tokens.themeLineSoft,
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
                  请先选择已启用的写作账号
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(17 * s),
                    marginTop: 4,
                  }}
                >
                  支持接入 DeepSeek、OpenAI、Claude、Gemini 等兼容接口（密钥经系统 Keystore 加密存储）；也可直接点击下方「演练当前席位」体验六角色分工与红绿 Diff 审阅门。
                </Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                  <Pressable
                    onPress={() => {
                      onClose();
                      setActiveTab("settings");
                    }}
                    style={[
                      styles.inlineBtn,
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
                      前往设置接入 API
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => generateOfflineDemoProposal(mode, agentRole)}
                    style={[
                      styles.inlineBtn,
                      {
                        backgroundColor: tokens.surfaceMuted,
                        borderWidth: 1,
                        borderColor: tokens.themeLine,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.textPrimary,
                      }}
                    >
                      演练当前席位 ({currentRoleMeta.shortLabel})
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {messages.length === 0 && activeModel && (
              <View style={{ paddingVertical: 14, alignItems: "center" }}>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    color: tokens.textTertiary,
                    textAlign: "center",
                  }}
                >
                  当前账号：{activeModel.label} · 用「/技能」挂载技法，「@素材」喂入设定
                </Text>
              </View>
            )}

            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const msgRoleMeta = WRITERS_ROOM_ROLES.find(
                (r) => r.id === msg.agentRole
              );
              return (
                <View
                  key={msg.id}
                  style={[
                    styles.msgBubble,
                    {
                      alignSelf: isUser ? "flex-end" : "stretch",
                      maxWidth: isUser ? "88%" : "100%",
                      backgroundColor: isUser
                        ? tokens.surfaceSelected
                        : tokens.surfaceRaised,
                      borderColor: msg.error
                        ? tokens.danger
                        : tokens.themeLineSoft,
                    },
                  ]}
                >
                  <View style={styles.msgMeta}>
                    <Text
                      style={{
                        fontSize: Math.round(10.5 * s),
                        fontWeight: "600",
                        color: isUser ? tokens.accent : tokens.textSecondary,
                      }}
                    >
                      {isUser
                        ? "作者指令"
                        : `${msgRoleMeta?.label ?? "Writer 智能体"}${msg.modelLabel ? ` · ${msg.modelLabel}` : ""}`}
                    </Text>
                    <Text
                      style={{
                        fontSize: Math.round(10 * s),
                        color: tokens.textTertiary,
                      }}
                    >
                      {CO_WRITE_MODES.find((m) => m.id === msg.mode)?.label}
                    </Text>
                  </View>

                  {((msg.mountedSkillTitles?.length ?? 0) > 0 ||
                    (msg.mountedMaterialTitles?.length ?? 0) > 0) && (
                    <View style={styles.mountTagRow}>
                      {msg.mountedSkillTitles?.map((t) => (
                        <Text
                          key={t}
                          style={{
                            fontSize: Math.round(10.5 * s),
                            color: tokens.accent,
                          }}
                        >
                          /{t}
                        </Text>
                      ))}
                      {msg.mountedMaterialTitles?.map((t) => (
                        <Text
                          key={t}
                          style={{
                            fontSize: Math.round(10.5 * s),
                            color: tokens.textSecondary,
                          }}
                        >
                          @{t}
                        </Text>
                      ))}
                    </View>
                  )}

                  <Text
                    style={{
                      fontSize: Math.round(13 * s),
                      color: msg.error ? tokens.dangerText : tokens.textPrimary,
                      lineHeight: Math.round(19.5 * s),
                      marginTop: 4,
                    }}
                  >
                    {msg.content}
                  </Text>

                  {(msg.webSearchSources?.length ?? 0) > 0 && (
                    <View
                      style={{
                        marginTop: 8,
                        paddingTop: 6,
                        borderTopWidth: 1,
                        borderTopColor: tokens.themeLineSoft,
                        gap: 3,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(10.5 * s),
                          fontWeight: "600",
                          color: tokens.textTertiary,
                        }}
                      >
                        🌐 本轮免费联网参考（{msg.webSearchSources!.length} 条）：
                      </Text>
                      {msg.webSearchSources!.slice(0, 3).map((src, i) => (
                        <Text
                          key={`${src.url}-${i}`}
                          numberOfLines={1}
                          style={{
                            fontSize: Math.round(10.5 * s),
                            color: tokens.textSecondary,
                          }}
                        >
                          · {src.title}
                          {src.siteName ? ` (${src.siteName})` : ""}
                        </Text>
                      ))}
                    </View>
                  )}

                  {msg.proposal && renderProposalCard(msg.id, msg.proposal)}
                </View>
              );
            })}
          </ScrollView>

          {/* Expandable `/` Skill & `@` Material Pickers */}
          {showSkillPicker && (
            <View
              style={[
                styles.pickerTray,
                {
                  backgroundColor: tokens.surfaceRaised,
                  borderTopColor: tokens.themeLineSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                  marginBottom: 6,
                }}
              >
                点击挂载「/ 写作技能」：
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {state.skills.map((sk) => {
                  const on = mountedSkillIds.includes(sk.id);
                  return (
                    <Pressable
                      key={sk.id}
                      onPress={() => toggleSkill(sk.id)}
                      style={[
                        styles.trayChip,
                        {
                          backgroundColor: on
                            ? tokens.accentSoft
                            : tokens.surfaceMuted,
                          borderColor: on
                            ? tokens.accent
                            : tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color: on ? tokens.accent : tokens.textPrimary,
                        }}
                      >
                        /{sk.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {showMaterialPicker && (
            <View
              style={[
                styles.pickerTray,
                {
                  backgroundColor: tokens.surfaceRaised,
                  borderTopColor: tokens.themeLineSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: Math.round(11 * s),
                  fontWeight: "600",
                  color: tokens.textSecondary,
                  marginBottom: 6,
                }}
              >
                点击引用「@ 素材设定」：
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {state.materials.map((mat) => {
                  const on = mountedMaterialIds.includes(mat.id);
                  return (
                    <Pressable
                      key={mat.id}
                      onPress={() => toggleMaterial(mat.id)}
                      style={[
                        styles.trayChip,
                        {
                          backgroundColor: on
                            ? tokens.accentSoft
                            : tokens.surfaceMuted,
                          borderColor: on
                            ? tokens.accent
                            : tokens.themeLineSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color: on ? tokens.accent : tokens.textPrimary,
                        }}
                      >
                        @{mat.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Input Composer */}
          <View
            style={[
              styles.composer,
              {
                backgroundColor: tokens.surfaceMain,
                borderTopColor: tokens.themeLineSoft,
              },
            ]}
          >
            <View style={styles.composerTools}>
              <Pressable
                onPress={() => {
                  setShowSkillPicker((v) => !v);
                  setShowMaterialPicker(false);
                }}
                style={[
                  styles.toolChip,
                  {
                    backgroundColor:
                      mountedSkillIds.length > 0
                        ? tokens.accentSoft
                        : tokens.surfaceMuted,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color:
                      mountedSkillIds.length > 0
                        ? tokens.accent
                        : tokens.textSecondary,
                  }}
                >
                  / 技能 ({mountedSkillIds.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setShowMaterialPicker((v) => !v);
                  setShowSkillPicker(false);
                }}
                style={[
                  styles.toolChip,
                  {
                    backgroundColor:
                      mountedMaterialIds.length > 0
                        ? tokens.accentSoft
                        : tokens.surfaceMuted,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    color:
                      mountedMaterialIds.length > 0
                        ? tokens.accent
                        : tokens.textSecondary,
                  }}
                >
                  @ 素材 ({mountedMaterialIds.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setWebSearchEnabled((v) => !v)}
                style={[
                  styles.toolChip,
                  {
                    backgroundColor: webSearchEnabled
                      ? tokens.accentSoft
                      : tokens.surfaceMuted,
                    borderColor: webSearchEnabled
                      ? tokens.accent
                      : tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    fontWeight: webSearchEnabled ? "600" : "400",
                    color: webSearchEnabled
                      ? tokens.accent
                      : tokens.textSecondary,
                  }}
                >
                  {webSearchEnabled ? "🌐 联网已开" : "🌐 联网搜索"}
                </Text>
              </Pressable>

              {(availableAccounts.length > 1 || (!activeModel && availableAccounts.length > 0)) && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {availableAccounts.map((m) => {
                    const isSel = m.id === activeModel?.id;
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => setSelectedModelId(m.id)}
                        style={[
                          styles.toolChip,
                          {
                            backgroundColor: isSel
                              ? tokens.surfaceSelected
                              : tokens.surfaceMuted,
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
                          {m.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            <View style={styles.inputRow}>
              <TextInput
                value={instruction}
                onChangeText={setInstruction}
                multiline
                placeholder={`[${currentRoleMeta.shortLabel}] ${currentModeMeta.placeholder}`}
                placeholderTextColor={tokens.textTertiary}
                style={[
                  styles.promptInput,
                  {
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLine,
                    color: tokens.textPrimary,
                    fontSize: Math.round(13 * s),
                  },
                ]}
              />
              {sending ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="停止生成"
                  onPress={handleStop}
                  style={[
                    styles.sendBtn,
                    {
                      backgroundColor: tokens.dangerSoft,
                      borderWidth: 1,
                      borderColor: tokens.danger,
                      flexDirection: "row",
                      gap: 6,
                    },
                  ]}
                >
                  <ActivityIndicator size="small" color={tokens.dangerText} />
                  <Text
                    style={{
                      color: tokens.dangerText,
                      fontSize: Math.round(12 * s),
                      fontWeight: "600",
                    }}
                  >
                    停止
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => void handleSend()}
                  disabled={!activeModel || !instruction.trim()}
                  style={[
                    styles.sendBtn,
                    {
                      backgroundColor: tokens.neutralSolid,
                      opacity: !activeModel || !instruction.trim() ? 0.45 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: tokens.neutralSolidContrast,
                      fontSize: Math.round(12.5 * s),
                      fontWeight: "600",
                    }}
                  >
                    发送
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    height: "90%",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
  },
  roleStrip: {
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  rolePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  modeStrip: {
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  chatArea: {
    flex: 1,
  },
  roleDutyBanner: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  noticeBox: {
    borderWidth: 1,
    borderRadius: 11,
    padding: 13,
  },
  inlineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 7,
  },
  msgBubble: {
    borderWidth: 1,
    borderRadius: 11,
    padding: 12,
  },
  msgMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  mountTagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  proposalCard: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 11,
    gap: 8,
  },
  proposalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  warningBanner: {
    padding: 8,
    borderRadius: 7,
    gap: 4,
  },
  diffBox: {
    borderWidth: 1,
    borderRadius: 7,
    overflow: "hidden",
    paddingVertical: 4,
  },
  diffLine: {
    paddingHorizontal: 8,
    paddingVertical: 1.5,
  },
  proposalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 2,
  },
  rejectBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 7,
    borderWidth: 1,
  },
  acceptBtn: {
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderRadius: 7,
  },
  pickerTray: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderTopWidth: 1,
  },
  trayChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  composer: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  composerTools: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  toolChip: {
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  promptInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    maxHeight: 110,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  sendBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
});

import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  buildLocalSkillFromMarketExpert,
  buildLocalSkillsFromMarketTeam,
  getMarketSkillDetail,
  listMarketAgentTeams,
  listMarketFreeSkills,
  type MarketAgentTeamItem,
  type MarketExpertSummary,
} from "../core/cloud-market";
import type { MaterialCategory, SkillCategory } from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";

const MARKET_WORKSPACES: ReadonlyArray<[string, string]> = [
  ["all", "全部"],
  ["long-male", "男频长篇"],
  ["long-female", "女频长篇"],
  ["short-viral", "爆款短篇"],
  ["script", "短剧剧本"],
  ["general", "通用精修"],
];

const TEAM_WORKSPACES: ReadonlyArray<[string, string]> = [
  ["all", "全部"],
  ["long", "长篇"],
  ["short", "短篇"],
  ["script", "短剧/漫剧"],
  ["mystery", "剧本杀"],
  ["academic", "学术"],
];

const MATERIAL_CATEGORIES: ReadonlyArray<[MaterialCategory, string]> = [
  ["character", "人设切片"],
  ["gimmick", "金手指/机制"],
  ["plot", "高光桥段"],
  ["world", "世界风物"],
  ["other", "灵感随记"],
];

const SKILL_CATEGORIES: ReadonlyArray<[SkillCategory, string]> = [
  ["plot", "节奏钩子"],
  ["style", "文风去AI腔"],
  ["audit", "防剧透审校"],
  ["general", "通用技法"],
];

export const LibraryScreen: React.FC = () => {
  const {
    state,
    tokens,
    addMaterial,
    deleteMaterial,
    addSkill,
    deleteSkill,
    notify,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const [subTab, setSubTab] = useState<
    "materials" | "skills" | "market" | "teams"
  >("materials");
  const [creating, setCreating] = useState(false);

  // Free Agent Team Plaza state (https://aisup.lat/api/v1/agent-teams)
  const [teamQuery, setTeamQuery] = useState("");
  const [teamWorkspace, setTeamWorkspace] = useState("all");
  const [teamItems, setTeamItems] = useState<MarketAgentTeamItem[]>([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);

  const loadMarketTeams = useCallback(
    async (q = teamQuery, ws = teamWorkspace) => {
      setTeamLoading(true);
      setTeamError(null);
      try {
        const items = await listMarketAgentTeams({
          query: q,
          workspaceType: ws,
        });
        setTeamItems(items);
      } catch (err) {
        setTeamError(
          err instanceof Error
            ? err.message
            : "无法连接智能体团队广场，请点击重试"
        );
      } finally {
        setTeamLoading(false);
      }
    },
    [teamQuery, teamWorkspace]
  );

  useEffect(() => {
    if (subTab === "teams" && teamItems.length === 0 && !teamLoading) {
      void loadMarketTeams();
    }
  }, [subTab, teamItems.length, teamLoading, loadMarketTeams]);

  const handleInstallMarketTeam = (team: MarketAgentTeamItem) => {
    const candidates = buildLocalSkillsFromMarketTeam(team);
    let added = 0;
    for (const sk of candidates) {
      if (!state.skills.some((existing) => existing.title === sk.title)) {
        addSkill(sk);
        added++;
      }
    }
    if (added === 0) {
      notify(`「${team.title}」全部 ${candidates.length} 席角色已在技能库中`, "info");
    } else {
      notify(
        `已导入「${team.title}」${added} 席角色到技能库（AI 协写可直接挂载，亦可同步电脑端）`,
        "success"
      );
    }
  };

  // Free Expert Market state (https://aisup.lat)
  const [marketQuery, setMarketQuery] = useState("");
  const [marketWorkspace, setMarketWorkspace] = useState("all");
  const [marketItems, setMarketItems] = useState<MarketExpertSummary[]>([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [installingId, setInstallingId] = useState<string | null>(null);

  const loadMarketSkills = useCallback(
    async (q = marketQuery, ws = marketWorkspace) => {
      setMarketLoading(true);
      setMarketError(null);
      try {
        const items = await listMarketFreeSkills({
          query: q,
          workspaceType: ws,
        });
        setMarketItems(items);
      } catch (err) {
        setMarketError(
          err instanceof Error ? err.message : "无法连接免费技能市场，请点击重试"
        );
      } finally {
        setMarketLoading(false);
      }
    },
    [marketQuery, marketWorkspace]
  );

  useEffect(() => {
    if (subTab === "market" && marketItems.length === 0 && !marketLoading) {
      void loadMarketSkills();
    }
  }, [subTab, marketItems.length, marketLoading, loadMarketSkills]);

  const handleInstallMarketSkill = async (item: MarketExpertSummary) => {
    if (installingId) return;
    if (state.skills.some((sk) => sk.title === item.title)) {
      notify(`「${item.title}」已在技能库中`, "info");
      return;
    }
    setInstallingId(item.id);
    try {
      const detail = await getMarketSkillDetail(item.id).catch(() => item);
      addSkill(buildLocalSkillFromMarketExpert(detail));
      notify(`已免费收录「${item.title}」到技能库（可同步到电脑端）`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "收录失败，请重试", "danger");
    } finally {
      setInstallingId(null);
    }
  };

  // Material form
  const [matTitle, setMatTitle] = useState("");
  const [matCat, setMatCat] = useState<MaterialCategory>("character");
  const [matContent, setMatContent] = useState("");

  // Skill form
  const [skTitle, setSkTitle] = useState("");
  const [skCat, setSkCat] = useState<SkillCategory>("plot");
  const [skSummary, setSkSummary] = useState("");
  const [skPrompt, setSkPrompt] = useState("");

  const handleSaveMaterial = () => {
    if (!matTitle.trim() || !matContent.trim()) {
      notify("请填写素材标题与正文内容", "warning");
      return;
    }
    addMaterial({
      title: matTitle,
      category: matCat,
      content: matContent,
      tags: [
        MATERIAL_CATEGORIES.find(([id]) => id === matCat)?.[1] ?? "素材",
      ],
    });
    setMatTitle("");
    setMatContent("");
    setCreating(false);
  };

  const handleSaveSkill = () => {
    if (!skTitle.trim() || !skPrompt.trim()) {
      notify("请填写技能名称与执行提示词", "warning");
      return;
    }
    addSkill({
      title: skTitle,
      category: skCat,
      summary: skSummary.trim() || skPrompt.trim().slice(0, 48),
      prompt: skPrompt,
    });
    setSkTitle("");
    setSkSummary("");
    setSkPrompt("");
    setCreating(false);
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
            KNOWLEDGE & CRAFT
          </Text>
          <Text
            style={{
              fontSize: Math.round(20 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
              marginTop: 2,
            }}
          >
            资料库 · 素材与炼技
          </Text>
        </View>
        {subTab !== "market" && subTab !== "teams" && (
          <Pressable
            onPress={() => setCreating((v) => !v)}
            style={[
              styles.addBtn,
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
              {creating
                ? "收起表单"
                : subTab === "materials"
                  ? "+ 新建素材"
                  : "+ 新建技能"}
            </Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Sub-tab Switcher */}
        <View
          style={[
            styles.segmentedRow,
            { backgroundColor: tokens.surfaceHover },
          ]}
        >
          {(
            [
              ["materials", `素材 (${state.materials.length})`],
              ["skills", `技能 (${state.skills.length})`],
              [
                "market",
                marketItems.length > 0
                  ? `免费技能 (${marketItems.length})`
                  : "免费技能",
              ],
              [
                "teams",
                teamItems.length > 0
                  ? `智能体团队 (${teamItems.length})`
                  : "智能体团队",
              ],
            ] as const
          ).map(([id, label]) => {
            const active = subTab === id;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  setSubTab(id);
                  setCreating(false);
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
                    color: active ? tokens.textPrimary : tokens.textSecondary,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Creation Card */}
        {creating && subTab === "materials" && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.accent,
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
              收入新素材（写作时可通过 @ 精准喂入智能体）
            </Text>
            <TextInput
              value={matTitle}
              onChangeText={setMatTitle}
              placeholder="素材标题，例如：归墟黑潮奇观描写 / 反派口癖"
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
            <View style={styles.chipWrap}>
              {MATERIAL_CATEGORIES.map(([cId, cLabel]) => {
                const on = matCat === cId;
                return (
                  <Pressable
                    key={cId}
                    onPress={() => setMatCat(cId)}
                    style={[
                      styles.chip,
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
                      {cLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={matContent}
              onChangeText={setMatContent}
              multiline
              placeholder="输入设定细节、器物规制或台词片段……"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  minHeight: 88,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(13 * s),
                },
              ]}
            />
            <Pressable
              onPress={handleSaveMaterial}
              style={[
                styles.saveBtn,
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
                保存素材条目
              </Text>
            </Pressable>
          </View>
        )}

        {creating && subTab === "skills" && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.surfaceRaised,
                borderColor: tokens.accent,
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
              沉淀专属写作技能（共创时可通过 / 一键挂载）
            </Text>
            <TextInput
              value={skTitle}
              onChangeText={setSkTitle}
              placeholder="技能名称，例如：古风权谋潜台词拉扯"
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
            <View style={styles.chipWrap}>
              {SKILL_CATEGORIES.map(([cId, cLabel]) => {
                const on = skCat === cId;
                return (
                  <Pressable
                    key={cId}
                    onPress={() => setSkCat(cId)}
                    style={[
                      styles.chip,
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
                      {cLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={skSummary}
              onChangeText={setSkSummary}
              placeholder="一句话用途摘要（选填）"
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
              value={skPrompt}
              onChangeText={setSkPrompt}
              multiline
              placeholder="输入具体的技法约束与正反例规则……"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  minHeight: 92,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(13 * s),
                },
              ]}
            />
            <Pressable
              onPress={handleSaveSkill}
              style={[
                styles.saveBtn,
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
                保存技能
              </Text>
            </Pressable>
          </View>
        )}

        {/* Items List */}
        {subTab === "teams" ? (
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
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={teamQuery}
                  onChangeText={setTeamQuery}
                  onSubmitEditing={() =>
                    void loadMarketTeams(teamQuery, teamWorkspace)
                  }
                  placeholder="搜索 18 支免费开源写作团队（如：番茄 / 剧本杀 / 短剧 / 学术）"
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
                <Pressable
                  onPress={() =>
                    void loadMarketTeams(teamQuery, teamWorkspace)
                  }
                  style={[
                    styles.addBtn,
                    {
                      backgroundColor: tokens.neutralSolid,
                      justifyContent: "center",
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
                    搜索
                  </Text>
                </Pressable>
              </View>
              <View style={styles.chipWrap}>
                {TEAM_WORKSPACES.map(([wsId, wsLabel]) => {
                  const active = teamWorkspace === wsId;
                  return (
                    <Pressable
                      key={wsId}
                      onPress={() => {
                        setTeamWorkspace(wsId);
                        void loadMarketTeams(teamQuery, wsId);
                      }}
                      style={[
                        styles.chip,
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
                          fontSize: Math.round(11.5 * s),
                          color: active ? tokens.accent : tokens.textPrimary,
                          fontWeight: active ? "600" : "400",
                        }}
                      >
                        {wsLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {teamLoading ? (
              <View style={{ paddingVertical: 24, alignItems: "center", gap: 8 }}>
                <ActivityIndicator size="small" color={tokens.accent} />
                <Text style={{ fontSize: Math.round(12 * s), color: tokens.textTertiary }}>
                  正在从官网团队广场加载开源智能体团队…
                </Text>
              </View>
            ) : teamError ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: tokens.danger,
                  },
                ]}
              >
                <Text style={{ fontSize: Math.round(12.5 * s), color: tokens.dangerText }}>
                  {teamError}
                </Text>
                <Pressable
                  onPress={() => void loadMarketTeams(teamQuery, teamWorkspace)}
                  style={[styles.saveBtn, { backgroundColor: tokens.neutralSolid }]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(12.5 * s),
                      fontWeight: "600",
                      color: tokens.neutralSolidContrast,
                    }}
                  >
                    重新加载
                  </Text>
                </Pressable>
              </View>
            ) : (
              teamItems.map((team) => {
                const expanded = expandedTeamId === team.id;
                const allInstalled = team.members.every((m) =>
                  state.skills.some(
                    (sk) => sk.title === `${team.title}·${m.name}`
                  )
                );
                return (
                  <View
                    key={team.id}
                    style={[
                      styles.card,
                      {
                        backgroundColor: tokens.surfaceRaised,
                        borderColor: tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <View style={styles.cardRow}>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: Math.round(14.5 * s),
                            fontWeight: "600",
                            color: tokens.textPrimary,
                          }}
                        >
                          {team.title}
                        </Text>
                        <Text
                          style={{
                            fontSize: Math.round(11.5 * s),
                            color: tokens.accent,
                            marginTop: 2,
                          }}
                        >
                          {team.memberCount} 席分工 · {team.sourceLicense} ·{" "}
                          {team.tagline}
                        </Text>
                      </View>
                      <Pressable
                        disabled={allInstalled}
                        onPress={() => handleInstallMarketTeam(team)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: allInstalled
                              ? tokens.surfaceMuted
                              : tokens.neutralSolid,
                            borderColor: allInstalled
                              ? tokens.themeLine
                              : tokens.neutralSolid,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(11.5 * s),
                            fontWeight: "600",
                            color: allInstalled
                              ? tokens.textTertiary
                              : tokens.neutralSolidContrast,
                          }}
                        >
                          {allInstalled ? "已导入" : "+ 一键入库"}
                        </Text>
                      </Pressable>
                    </View>
                    <Text
                      style={{
                        fontSize: Math.round(12 * s),
                        color: tokens.textSecondary,
                        lineHeight: Math.round(18 * s),
                      }}
                    >
                      {team.overview}
                    </Text>
                    <View style={styles.chipWrap}>
                      {team.members.map((m) => (
                        <View
                          key={m.id}
                          style={[
                            styles.chip,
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
                            {m.name}
                          </Text>
                        </View>
                      ))}
                    </View>
                    <Pressable
                      onPress={() =>
                        setExpandedTeamId(expanded ? null : team.id)
                      }
                    >
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color: tokens.accent,
                          fontWeight: "600",
                        }}
                      >
                        {expanded ? "收起成员职责" : "展开查看每位成员职责与提示词"}
                      </Text>
                    </Pressable>
                    {expanded && (
                      <View style={{ gap: 8, marginTop: 4 }}>
                        {team.members.map((m) => (
                          <View
                            key={m.id}
                            style={{
                              padding: 10,
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: tokens.themeLineSoft,
                              backgroundColor: tokens.surfaceMuted,
                              gap: 4,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: Math.round(12.5 * s),
                                fontWeight: "600",
                                color: tokens.textPrimary,
                              }}
                            >
                              {m.name}（
                              {m.agentMode === "pure-read"
                                ? "只读策划/审计"
                                : m.agentMode === "pure-bare"
                                  ? "隔离盲演"
                                  : "执笔/精修"}
                              ）
                            </Text>
                            <Text
                              style={{
                                fontSize: Math.round(11.5 * s),
                                color: tokens.textSecondary,
                                lineHeight: Math.round(17 * s),
                              }}
                            >
                              {m.description}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        ) : subTab === "market" ? (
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
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={marketQuery}
                  onChangeText={setMarketQuery}
                  onSubmitEditing={() =>
                    void loadMarketSkills(marketQuery, marketWorkspace)
                  }
                  placeholder="搜索 120 项免费写作技能（如：短剧 / 去AI味 / 熔炉 / 须弥）"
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
                <Pressable
                  onPress={() =>
                    void loadMarketSkills(marketQuery, marketWorkspace)
                  }
                  style={[
                    styles.addBtn,
                    {
                      backgroundColor: tokens.neutralSolid,
                      justifyContent: "center",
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
                    搜索
                  </Text>
                </Pressable>
              </View>
              <View style={styles.chipWrap}>
                {MARKET_WORKSPACES.map(([wsId, wsLabel]) => {
                  const active = marketWorkspace === wsId;
                  return (
                    <Pressable
                      key={wsId}
                      onPress={() => {
                        setMarketWorkspace(wsId);
                        void loadMarketSkills(marketQuery, wsId);
                      }}
                      style={[
                        styles.chip,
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
                          fontSize: Math.round(11.5 * s),
                          color: active ? tokens.accent : tokens.textPrimary,
                          fontWeight: active ? "600" : "400",
                        }}
                      >
                        {wsLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {marketLoading ? (
              <View style={{ paddingVertical: 24, alignItems: "center", gap: 8 }}>
                <ActivityIndicator size="small" color={tokens.accent} />
                <Text style={{ fontSize: Math.round(12 * s), color: tokens.textTertiary }}>
                  正在从官网免费市场加载开源写作技能…
                </Text>
              </View>
            ) : marketError ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: tokens.danger,
                  },
                ]}
              >
                <Text style={{ fontSize: Math.round(12.5 * s), color: tokens.dangerText }}>
                  {marketError}
                </Text>
                <Pressable
                  onPress={() => void loadMarketSkills(marketQuery, marketWorkspace)}
                  style={[styles.saveBtn, { backgroundColor: tokens.neutralSolid }]}
                >
                  <Text
                    style={{
                      fontSize: Math.round(12.5 * s),
                      fontWeight: "600",
                      color: tokens.neutralSolidContrast,
                    }}
                  >
                    重新加载
                  </Text>
                </Pressable>
              </View>
            ) : (
              marketItems.map((item) => {
                const installed = state.skills.some((sk) => sk.title === item.title);
                return (
                  <View
                    key={item.id}
                    style={[
                      styles.card,
                      {
                        backgroundColor: tokens.surfaceRaised,
                        borderColor: tokens.themeLineSoft,
                      },
                    ]}
                  >
                    <View style={styles.cardRow}>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontSize: Math.round(14.5 * s),
                            fontWeight: "600",
                            color: tokens.textPrimary,
                          }}
                        >
                          {item.title}
                        </Text>
                        <Text
                          style={{
                            fontSize: Math.round(11.5 * s),
                            color: tokens.accent,
                            marginTop: 2,
                          }}
                        >
                          免费开源 · {item.sourceLicense ?? "MIT"} · {item.tagline}
                        </Text>
                      </View>
                      <Pressable
                        disabled={installed || installingId === item.id}
                        onPress={() => void handleInstallMarketSkill(item)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: installed
                              ? tokens.surfaceMuted
                              : tokens.neutralSolid,
                            borderColor: installed
                              ? tokens.themeLine
                              : tokens.neutralSolid,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(11.5 * s),
                            fontWeight: "600",
                            color: installed
                              ? tokens.textTertiary
                              : tokens.neutralSolidContrast,
                          }}
                        >
                          {installingId === item.id
                            ? "收录中…"
                            : installed
                              ? "已收录"
                              : "+ 收录"}
                        </Text>
                      </Pressable>
                    </View>
                    <Text
                      numberOfLines={3}
                      style={{
                        fontSize: Math.round(12 * s),
                        color: tokens.textSecondary,
                        lineHeight: Math.round(18 * s),
                      }}
                    >
                      {item.overview}
                    </Text>
                  </View>
                );
              })
            )}
          </View>
        ) : subTab === "materials"
          ? state.materials.map((mat) => (
              <View
                key={mat.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <View style={styles.cardRow}>
                  <Text
                    style={{
                      fontSize: Math.round(14.5 * s),
                      fontWeight: "600",
                      color: tokens.textPrimary,
                      flex: 1,
                    }}
                  >
                    @{mat.title}
                  </Text>
                  <Pressable onPress={() => deleteMaterial(mat.id)}>
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.dangerText,
                      }}
                    >
                      删除
                    </Text>
                  </Pressable>
                </View>
                <Text
                  style={{
                    fontSize: Math.round(12.5 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(18.5 * s),
                  }}
                >
                  {mat.content}
                </Text>
              </View>
            ))
          : state.skills.map((sk) => (
              <View
                key={sk.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: tokens.surfaceRaised,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <View style={styles.cardRow}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: Math.round(14.5 * s),
                        fontWeight: "600",
                        color: tokens.textPrimary,
                      }}
                    >
                      /{sk.title}
                    </Text>
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        color: tokens.accent,
                        marginTop: 2,
                      }}
                    >
                      {sk.builtin ? "内置技法" : "自定义技能"} · {sk.summary}
                    </Text>
                  </View>
                  {!sk.builtin && (
                    <Pressable onPress={() => deleteSkill(sk.id)}>
                      <Text
                        style={{
                          fontSize: Math.round(11.5 * s),
                          color: tokens.dangerText,
                        }}
                      >
                        删除
                      </Text>
                    </Pressable>
                  )}
                </View>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(18 * s),
                  }}
                >
                  {sk.prompt}
                </Text>
              </View>
            ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  addBtn: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 8,
  },
  segmentedRow: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 3,
    borderRadius: 9,
    gap: 4,
  },
  segBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 7,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  saveBtn: {
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
});

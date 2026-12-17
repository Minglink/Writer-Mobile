import React, { useEffect, useMemo, useRef, useState } from "react";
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
  type BrainholeCard,
  computeImitationOverlapRatio,
  extractCharactersFromBook,
  generateStructuredBrainholes,
} from "../core/studios-and-audit";
import type { StudioToolId } from "../core/types";
import { useWriterMobile } from "../state/WriterMobileContext";
import { PublishAssistantPanel } from "./PublishAssistantPanel";

const STUDIO_TABS: ReadonlyArray<{
  id: StudioToolId;
  label: string;
  subtitle: string;
}> = [
  { id: "brainhole", label: "脑洞工坊", subtitle: "反套路开篇裂变" },
  { id: "imitation", label: "仿写工坊", subtitle: "节奏重塑 + 查重" },
  { id: "theater", label: "人物剧场", subtitle: "多角色盲演对戏" },
  { id: "decompose", label: "拆书炼技", subtitle: "拆书 & 改稿复盘" },
  { id: "identity", label: "书名简介", subtitle: "黄金三段定位" },
  { id: "publish", label: "平台发布", subtitle: "番茄/起点/自定义站" },
];

export const StudiosScreen: React.FC = () => {
  const {
    tokens,
    activeBook,
    createBook,
    addMaterial,
    addSkill,
    renameActiveBook,
    editBookFileByPath,
    askActiveModelRaw,
    notify,
  } = useWriterMobile();
  const s = tokens.uiScale;

  const [tool, setTool] = useState<StudioToolId>("brainhole");
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const activeBookIdRef = useRef<string | null>(activeBook?.id ?? null);
  activeBookIdRef.current = activeBook?.id ?? null;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  // 1. Brainhole state
  const [bhSeed, setBhSeed] = useState("寒门采珠户拾得需献祭寿元的仙门残账");
  const [bhGenre, setBhGenre] = useState(activeBook?.genre ?? "仙侠");
  const [bhCards, setBhCards] = useState<BrainholeCard[]>(() =>
    generateStructuredBrainholes("寒门采珠户拾得需献祭寿元的仙门残账", "仙侠")
  );

  useEffect(() => {
    if (activeBook?.genre) {
      setBhGenre(activeBook.genre);
    }
  }, [activeBook?.id, activeBook?.genre]);

  // 2. Imitation state
  const [imSource, setImSource] = useState(
    "铜灯在狂风里摇晃，掌柜把算盘珠子拨得噼啪作响：“子时前凑不齐三十两雪花银，这间铁匠铺连人带炉都得归赵家。”少年没说话，只是伸手按住了炉底那截烧得发红的断铁。"
  );
  const [imTargetSetting, setImTargetSetting] = useState(
    "末日废土辐射哨站，拾荒少年面对军阀催缴滤芯税，手握古文明反应堆核心"
  );
  const [imResult, setImResult] = useState(
    "应急灯管在酸雨拍击下滋滋闪灭，税官指节重重叩击着铅封柜台：“零点前交不出三枚二级滤芯，你们第七棚区的供氧阀今晚直接焊死。”林野一言不发，只将冻裂的右手缓缓抵在靴筒内那枚微烫的旧纪元火种匣上。"
  );

  // 3. Character Theater state
  const bookCharacters = useMemo(
    () => extractCharactersFromBook(activeBook),
    [activeBook]
  );
  const [thPrompt, setThPrompt] = useState(
    "两人在底舱狭路相逢，围绕一枚来历不明的赤纹珠互相试探底线但都不先翻脸"
  );
  const [thStageText, setThStageText] = useState("");

  // 4. Decompose / Revision Analysis state
  const [decMode, setDecMode] = useState<"book" | "revision">("book");
  const [decSource, setDecSource] = useState("");
  const [decRevised, setDecRevised] = useState("");
  const [decSkillTitle, setDecSkillTitle] = useState("冷峻感官动作压迫技法");
  const [decSkillPrompt, setDecSkillPrompt] = useState(
    "在强压迫对峙场景中：1. 先写环境器物的危急异变（风浪/灯火/声响）；2. 上位者台词须给出明确期限与量化筹码代价；3. 主角少说狠话，用肢体微动作触碰底牌收束悬念。"
  );

  // 5. Book Identity state
  const [idCandidates, setIdCandidates] = useState<
    Array<{ title: string; synopsis: string }>
  >([
    {
      title: activeBook ? `${activeBook.title}：从归墟残片问鼎` : "归墟残账",
      synopsis:
        "黑潮暴涨三尺之夜，采珠户陆沉必须在丑时前交出三枚赤纹珠，否则五十两寒冬税银翻倍。无人知晓他胸口那枚蚀寿青铜残片，已照见水下三十丈的筑基断剑与仙门千年血祭大局。",
    },
    {
      title: "长生：仙门灵脉皆入我账",
      synopsis:
        "凡俗苦海三千年，宗门视众生如薪柴。微末少年自东海珠船起步，每看破一桩死局便记下一笔因果死账——待仙门大劫降临之日，方知满朝真仙皆是账下欠债人。",
    },
  ]);

  const overlapStats = useMemo(
    () => computeImitationOverlapRatio(imSource, imResult),
    [imSource, imResult]
  );

  const handleStopStudio = () => {
    abortRef.current?.abort();
  };

  const runStudioTurn = async (params: {
    systemPrompt: string;
    userPrompt: string;
    requireSameBook?: boolean;
    onApply: (llmOutput: string | null) => void;
    successMessage: string;
    errorFallback: string;
  }) => {
    if (busy) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const startBookId = activeBookIdRef.current;
    setBusy(true);
    try {
      const llm = await askActiveModelRaw(
        params.systemPrompt,
        params.userPrompt,
        { signal: controller.signal }
      );
      if (controller.signal.aborted) {
        notify("已手动停止当前工坊推演", "info");
        return;
      }
      if (params.requireSameBook && activeBookIdRef.current !== startBookId) {
        notify("推演期间已切换作品，旧书结果已自动丢弃以防串书", "warning");
        return;
      }
      params.onApply(llm);
      notify(params.successMessage, "success");
    } catch (err) {
      if (controller.signal.aborted) {
        notify("已手动停止当前工坊推演", "info");
        return;
      }
      notify(
        err instanceof Error ? err.message : params.errorFallback,
        "danger"
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setBusy(false);
    }
  };

  const handleRunBrainhole = async () => {
    await runStudioTurn({
      systemPrompt:
        "你是网文脑洞工坊主理人。请围绕给定种子生成3个反套路开篇脑洞，用简洁分段列出书名、前300字钩子、代价硬约束与首卷反转。",
      userPrompt: `题材：${bhGenre}\n核心脑洞种子：${bhSeed}`,
      onApply: (llm) => {
        if (llm) {
          setBhCards([
            {
              id: `bh_${Date.now()}`,
              title: `《AI 裂变脑洞 · ${bhGenre}》`,
              genre: bhGenre,
              hook: llm,
              costRule: "已由当前默认大模型实时推演生成",
              twist: "可直接点击下方一键开新书或收入素材库",
            },
            ...generateStructuredBrainholes(bhSeed, bhGenre).slice(0, 2),
          ]);
        } else {
          setBhCards(generateStructuredBrainholes(bhSeed, bhGenre));
        }
      },
      successMessage: "已完成反套路脑洞裂变推演",
      errorFallback: "脑洞推演异常",
    });
  };

  const handleRunImitation = async () => {
    if (!imSource.trim()) {
      notify("请先粘贴参考范文片段", "warning");
      return;
    }
    await runStudioTurn({
      systemPrompt:
        "你是网文仿写工坊智能体。请仅提取参考范文的句式节奏、感官切入顺序与情绪张力骨架，彻底替换为目标新世界观与人物，严禁沿用原文四字以上连续词句。",
      userPrompt: `【参考范文】\n${imSource}\n\n【目标新设定】\n${imTargetSetting}`,
      onApply: (llm) => {
        if (llm) {
          setImResult(llm);
        } else {
          setImResult(
            `风雪倒灌进哨塔铁门，督军指尖在征收册上重重一划：“天亮前交不出三管净水药剂，你们外城流民营的地热管道全部截断。”沈彻垂下眼睑，隔着粗布衣襟按住肋下那枚正在低频震颤的旧纪元星核（目标背景：${imTargetSetting.slice(0, 24)}）。`
          );
        }
      },
      successMessage: "已生成换壳仿写稿并完成 4-gram 查重核验",
      errorFallback: "仿写生成失败",
    });
  };

  const handleRunTheater = async () => {
    const castSummary = bookCharacters
      .map((c) => `- ${c.name}：${c.profile || "性格鲜明、利益优先"}`)
      .join("\n");
    await runStudioTurn({
      systemPrompt:
        "你是人物剧场导演。请严格按出场角色档案与语言指纹演绎一场高张力潜台词对手戏，只写动作细节与对白，不写旁白总结。",
      userPrompt: `【当前书登场角色】\n${castSummary}\n\n【试演冲突情境】\n${thPrompt}`,
      requireSameBook: true,
      onApply: (llm) => {
        if (llm) {
          setThStageText(llm);
        } else {
          const c1 = bookCharacters[0]?.name ?? "陆沉";
          const c2 = bookCharacters[1]?.name ?? "赵管事";
          setThStageText(
            [
              `底舱油灯昏黄，海水拍击船壳的闷响一声紧似一声。`,
              "",
              `${c1}将浸湿的麻绳搁在木桶沿上，目光未抬：“这枚珠子表面的红丝还没褪净，现在开匣，甲板上那几位怕是都睡不踏实。”`,
              "",
              `${c2}盯着那只半掩的樟木匣，停顿两息才缓缓收回手：“你倒比你爹懂规矩。说吧，要抵今年的税，还是要换明早下船的路引？”`,
            ].join("\n")
          );
        }
      },
      successMessage: "已完成人物剧场对手戏试演",
      errorFallback: "剧场试演失败",
    });
  };

  const handleRunDecompose = async () => {
    const promptBody =
      decMode === "book"
        ? `请拆解以下名作片段的开篇钩子、感官密度与断章技法，浓缩为一条可复用的写作技能指令：\n${decSource}`
        : `请对比以下【初稿】与【精修稿】，提炼作者的个人改稿偏好并浓缩为一条可复用的精修技能指令：\n【初稿】${decSource}\n【精修稿】${decRevised}`;
    await runStudioTurn({
      systemPrompt: "你是拆书炼技与改稿复盘专家，请直接输出精炼可执行的技法规则。",
      userPrompt: promptBody,
      onApply: (llm) => {
        if (llm) {
          setDecSkillPrompt(llm);
        } else {
          setDecSkillPrompt(
            decMode === "book"
              ? "拆书提炼技法：1. 冲突切入不写背景铺垫，首句即给出时间死线与量化筹码压力；2. 对白采取“上位者施压 → 旁人恐慌衬托 → 主角沉默摸底牌”三角结构；3. 段尾落在具体器物异变。"
              : "改稿复盘个人习惯：1. 将“眯着眼”“心中暗想”等弱动词全部替换为具象肢体发力动作；2. 删去句末解释性补充，保留潜台词留白；3. 严格锚定时间与银两数额不变。"
          );
        }
      },
      successMessage: "已提炼可复用写作技能，点击下方可一键存入技能库",
      errorFallback: "拆书提炼失败",
    });
  };

  const handleRunIdentity = async () => {
    const bookTitle = activeBook?.title ?? "未命名新作";
    const bookGenre = activeBook?.genre ?? "仙侠";
    await runStudioTurn({
      systemPrompt:
        "你是网文书名与黄金简介包装主编。请给出2组高点击率备选书名与120字黄金三段式简介（困境钩子+金手指反差+长线悬念）。",
      userPrompt: `原书名：${bookTitle}\n题材：${bookGenre}\n设定：${activeBook?.files["long/plot/book-line.md"] ?? ""}`,
      requireSameBook: true,
      onApply: (llm) => {
        if (llm) {
          setIdCandidates((prev) => [
            { title: `${bookTitle}·高点击包装版`, synopsis: llm },
            ...prev.slice(0, 1),
          ]);
        }
      },
      successMessage: "已刷新书名与黄金简介候选方案",
      errorFallback: "书名简介生成失败",
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: tokens.surfaceMain }]}>
      <View
        style={[
          styles.topBar,
          styles.rowBetween,
          { borderBottomColor: tokens.themeLineSoft },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: Math.round(10 * s),
              letterSpacing: 1.2,
              color: tokens.textTertiary,
              fontWeight: "600",
            }}
          >
            CREATIVE STUDIOS · 创作工坊与拆书炼技
          </Text>
          <Text
            style={{
              fontSize: Math.round(20 * s),
              fontWeight: "600",
              color: tokens.textPrimary,
              marginTop: 2,
            }}
          >
            五大创作工坊
          </Text>
        </View>
        {busy && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="停止推演"
            onPress={handleStopStudio}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: tokens.dangerSoft,
                borderColor: tokens.danger,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              },
            ]}
          >
            <ActivityIndicator size="small" color={tokens.dangerText} />
            <Text
              style={{
                fontSize: Math.round(12 * s),
                fontWeight: "600",
                color: tokens.dangerText,
              }}
            >
              停止推演
            </Text>
          </Pressable>
        )}
      </View>

      {/* Studio Selector Strip */}
      <View
        style={[
          styles.tabStrip,
          {
            backgroundColor: tokens.surfaceRaised,
            borderBottomColor: tokens.themeLineSoft,
          },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}
        >
          {STUDIO_TABS.map((item) => {
            const active = item.id === tool;
            return (
              <Pressable
                key={item.id}
                onPress={() => setTool(item.id)}
                style={[
                  styles.studioPill,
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
                    fontWeight: active ? "600" : "400",
                    color: active ? tokens.accent : tokens.textPrimary,
                  }}
                >
                  {item.label}
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(10 * s),
                    color: tokens.textTertiary,
                  }}
                >
                  {item.subtitle}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* 1. Brainhole Studio */}
        {tool === "brainhole" && (
          <>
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
                  fontSize: Math.round(14.5 * s),
                  fontWeight: "600",
                  color: tokens.textPrimary,
                }}
              >
                脑洞工坊 · 反套路黄金钩子裂变
              </Text>
              <TextInput
                value={bhGenre}
                onChangeText={setBhGenre}
                placeholder="目标赛道，如：仙侠 / 规则怪谈 / 现言脑洞"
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
                value={bhSeed}
                onChangeText={setBhSeed}
                multiline
                placeholder="输入一句话设定或参考导语……"
                placeholderTextColor={tokens.textTertiary}
                style={[
                  styles.input,
                  {
                    minHeight: 68,
                    textAlignVertical: "top",
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLine,
                    color: tokens.textPrimary,
                    fontSize: Math.round(13 * s),
                  },
                ]}
              />
              <Pressable
                onPress={() => void handleRunBrainhole()}
                disabled={busy}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: tokens.neutralSolid },
                ]}
              >
                {busy ? (
                  <ActivityIndicator
                    size="small"
                    color={tokens.neutralSolidContrast}
                  />
                ) : (
                  <Text
                    style={{
                      fontSize: Math.round(13 * s),
                      fontWeight: "600",
                      color: tokens.neutralSolidContrast,
                    }}
                  >
                    裂变 3 组反套路开书方案
                  </Text>
                )}
              </Pressable>
            </View>

            {bhCards.map((card) => (
              <View
                key={card.id}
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
                    fontSize: Math.round(14.5 * s),
                    fontWeight: "600",
                    color: tokens.textPrimary,
                  }}
                >
                  {card.title}
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(12.5 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(18.5 * s),
                  }}
                >
                  • {card.hook}
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    color: tokens.accent,
                    lineHeight: Math.round(18 * s),
                  }}
                >
                  • {card.costRule}
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(18 * s),
                  }}
                >
                  • {card.twist}
                </Text>
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() =>
                      addMaterial({
                        title: card.title.replace(/[《》]/g, ""),
                        category: "gimmick",
                        content: `${card.hook}\n${card.costRule}\n${card.twist}`,
                        tags: ["脑洞工坊", card.genre],
                      })
                    }
                    style={[
                      styles.secondaryBtn,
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
                      收入素材库
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      createBook({
                        spaceType: "long",
                        title: card.title.replace(/[《》]/g, ""),
                        genre: card.genre || "玄幻",
                        initialSeedNote: `${card.hook}\n${card.costRule}\n${card.twist}`,
                      })
                    }
                    style={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accent,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        fontWeight: "600",
                        color: tokens.accent,
                      }}
                    >
                      以此脑洞一键开书
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </>
        )}

        {/* 2. Imitation Studio + 4-gram Overlap Dedupe */}
        {tool === "imitation" && (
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
                fontSize: Math.round(14.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              仿写工坊 · 拆节奏骨架 + 4-gram 查重防撞车
            </Text>
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: tokens.textSecondary,
              }}
            >
              参考范文片段（仅学句式长短与爽点推进，自动查重拦截照搬词句）：
            </Text>
            <TextInput
              value={imSource}
              onChangeText={setImSource}
              multiline
              style={[
                styles.input,
                {
                  minHeight: 82,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <Text
              style={{
                fontSize: Math.round(11.5 * s),
                color: tokens.textSecondary,
              }}
            >
              重塑目标世界观与角色处境：
            </Text>
            <TextInput
              value={imTargetSetting}
              onChangeText={setImTargetSetting}
              multiline
              style={[
                styles.input,
                {
                  minHeight: 58,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <Pressable
              onPress={() => void handleRunImitation()}
              disabled={busy}
              style={[
                styles.primaryBtn,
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
                重塑生成仿写片段并查重
              </Text>
            </Pressable>

            <View
              style={[
                styles.resultBox,
                {
                  backgroundColor: tokens.surfaceMain,
                  borderColor:
                    overlapStats.percent > 18
                      ? tokens.danger
                      : tokens.themeLineSoft,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text
                  style={{
                    fontSize: Math.round(12 * s),
                    fontWeight: "600",
                    color: tokens.textPrimary,
                  }}
                >
                  重塑成稿结果
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(11.5 * s),
                    fontWeight: "600",
                    color:
                      overlapStats.percent > 18
                        ? tokens.dangerText
                        : tokens.success,
                  }}
                >
                  4-gram 原文重合度：{overlapStats.percent}%{" "}
                  {overlapStats.percent <= 18 ? "（安全独立）" : "（重合偏高）"}
                </Text>
              </View>
              <Text
                style={{
                  fontSize: Math.round(13 * s),
                  color: tokens.textPrimary,
                  lineHeight: Math.round(20 * s),
                  marginTop: 6,
                }}
              >
                {imResult}
              </Text>
            </View>
          </View>
        )}

        {/* 3. Character Theater */}
        {tool === "theater" && (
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
                fontSize: Math.round(14.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              人物剧场 · 当前书角色同台试演（按书严格隔离）
            </Text>
            <Text
              style={{
                fontSize: Math.round(12 * s),
                color: tokens.textSecondary,
              }}
            >
              当前绑定作品：《{activeBook?.title ?? "未选作品"}》 · 已载入{" "}
              {bookCharacters.map((c) => c.name).join("、")}
            </Text>
            <TextInput
              value={thPrompt}
              onChangeText={setThPrompt}
              multiline
              placeholder="输入小剧场试演冲突情境……"
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  minHeight: 68,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <Pressable
              onPress={() => void handleRunTheater()}
              disabled={busy}
              style={[
                styles.primaryBtn,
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
                开演对手戏
              </Text>
            </Pressable>

            {Boolean(thStageText) && (
              <View
                style={[
                  styles.resultBox,
                  {
                    backgroundColor: tokens.surfaceMain,
                    borderColor: tokens.themeLineSoft,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: Math.round(13 * s),
                    color: tokens.textPrimary,
                    lineHeight: Math.round(20 * s),
                  }}
                >
                  {thStageText}
                </Text>
                <View style={[styles.actionRow, { marginTop: 10 }]}>
                  <Pressable
                    onPress={() =>
                      addMaterial({
                        title: `《${activeBook?.title ?? "剧场"}》对手戏切片`,
                        category: "plot",
                        content: thStageText,
                        tags: ["人物剧场"],
                      })
                    }
                    style={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: tokens.accentSoft,
                        borderColor: tokens.accent,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: Math.round(11.5 * s),
                        fontWeight: "600",
                        color: tokens.accent,
                      }}
                    >
                      沉淀进素材库
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        )}

        {/* 4. Book Analysis & Revision Skill Extractor */}
        {tool === "decompose" && (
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
                fontSize: Math.round(14.5 * s),
                fontWeight: "600",
                color: tokens.textPrimary,
              }}
            >
              拆书炼技 & 改稿复盘 · 自动沉淀专属「/ 技能」
            </Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(
                [
                  ["book", "名作拆书炼技"],
                  ["revision", "初稿 vs 精修稿复盘"],
                ] as const
              ).map(([mId, mLabel]) => {
                const active = decMode === mId;
                return (
                  <Pressable
                    key={mId}
                    onPress={() => setDecMode(mId)}
                    style={[
                      styles.secondaryBtn,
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
                        fontSize: Math.round(12 * s),
                        fontWeight: active ? "600" : "400",
                        color: active ? tokens.accent : tokens.textPrimary,
                      }}
                    >
                      {mLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={decSource}
              onChangeText={setDecSource}
              multiline
              placeholder={
                decMode === "book"
                  ? "粘贴要拆解节奏与钩子的名作段落……"
                  : "粘贴修改前的【初稿】段落……"
              }
              placeholderTextColor={tokens.textTertiary}
              style={[
                styles.input,
                {
                  minHeight: 74,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            {decMode === "revision" && (
              <TextInput
                value={decRevised}
                onChangeText={setDecRevised}
                multiline
                placeholder="粘贴你打磨后的【精修稿】段落……"
                placeholderTextColor={tokens.textTertiary}
                style={[
                  styles.input,
                  {
                    minHeight: 74,
                    textAlignVertical: "top",
                    backgroundColor: tokens.surfaceMuted,
                    borderColor: tokens.themeLine,
                    color: tokens.textPrimary,
                    fontSize: Math.round(12.5 * s),
                  },
                ]}
              />
            )}

            <Pressable
              onPress={() => void handleRunDecompose()}
              disabled={busy}
              style={[
                styles.primaryBtn,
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
                提炼可复用写作技能
              </Text>
            </Pressable>

            <TextInput
              value={decSkillTitle}
              onChangeText={setDecSkillTitle}
              placeholder="沉淀技能标题"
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
              value={decSkillPrompt}
              onChangeText={setDecSkillPrompt}
              multiline
              style={[
                styles.input,
                {
                  minHeight: 78,
                  textAlignVertical: "top",
                  backgroundColor: tokens.surfaceMuted,
                  borderColor: tokens.themeLine,
                  color: tokens.textPrimary,
                  fontSize: Math.round(12.5 * s),
                },
              ]}
            />
            <Pressable
              onPress={() =>
                addSkill({
                  title: decSkillTitle,
                  category: decMode === "book" ? "plot" : "style",
                  summary:
                    decMode === "book" ? "拆书炼技沉淀" : "改稿复盘沉淀",
                  prompt: decSkillPrompt,
                })
              }
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.accentSoft,
                  borderColor: tokens.accent,
                  alignItems: "center",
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
                一键存入技能库（共创时输入 / 即可挂载）
              </Text>
            </Pressable>
          </View>
        )}

        {/* 5. Book Identity (Title & Golden Synopsis) */}
        {tool === "identity" && (
          <>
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
                    fontSize: Math.round(14.5 * s),
                    fontWeight: "600",
                    color: tokens.textPrimary,
                  }}
                >
                  书名与黄金三段简介定位
                </Text>
                <Pressable
                  onPress={() => void handleRunIdentity()}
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
                      fontSize: Math.round(11.5 * s),
                      color: tokens.textPrimary,
                    }}
                  >
                    换一批方案
                  </Text>
                </Pressable>
              </View>
              <Text
                style={{
                  fontSize: Math.round(12 * s),
                  color: tokens.textSecondary,
                }}
              >
                当前目标书籍：《{activeBook?.title ?? "未选书籍"}》
              </Text>
            </View>

            {idCandidates.map((cand, idx) => (
              <View
                key={idx}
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
                  《{cand.title}》
                </Text>
                <Text
                  style={{
                    fontSize: Math.round(12.5 * s),
                    color: tokens.textSecondary,
                    lineHeight: Math.round(19 * s),
                  }}
                >
                  {cand.synopsis}
                </Text>
                {activeBook && (
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => renameActiveBook(cand.title)}
                      style={[
                        styles.secondaryBtn,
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
                        采纳为书名
                      </Text>
                    </Pressable>
                    {activeBook.spaceType === "long" && (
                      <Pressable
                        onPress={() => {
                          const cur =
                            activeBook.files["long/plot/book-line.md"] ?? "";
                          editBookFileByPath(
                            "long/plot/book-line.md",
                            `${cur.trim()}\n\n## 采纳黄金简介\n${cand.synopsis}\n`
                          );
                          notify("已写入本书《全书故事线》", "success");
                        }}
                        style={[
                          styles.secondaryBtn,
                          {
                            backgroundColor: tokens.accentSoft,
                            borderColor: tokens.accent,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: Math.round(11.5 * s),
                            fontWeight: "600",
                            color: tokens.accent,
                          }}
                        >
                          写入故事线
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            ))}
          </>
        )}

        {/* 6. Platform Publish Assistant */}
        {tool === "publish" && <PublishAssistantPanel />}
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
  tabStrip: {
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  studioPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  card: {
    borderWidth: 1,
    borderRadius: 13,
    padding: 15,
    gap: 10,
  },
  input: {
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  primaryBtn: {
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 7,
    borderWidth: 1,
  },
  resultBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
});

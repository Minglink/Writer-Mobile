import type { SkillCategory } from "./types";

export const DEFAULT_CLOUD_MARKET_BASE_URL = "https://aisup.lat";
export const MARKET_SESSION_SECRET_KEY = "writer_market_session_token";

export interface MobileWebSearchHit {
  title: string;
  url: string;
  snippet: string;
  summary: string;
  siteName?: string;
  publishedAt?: string;
}

export interface MarketExpertSummary {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  overview: string;
  workspaceType: string;
  stageTag: string;
  tags: string[];
  authorName: string;
  isFree: boolean;
  sourceLicense?: string | null;
  sourceRepoUrl?: string | null;
  sourceAuthor?: string | null;
  runCount?: number;
}

export interface MarketExpertDetail extends MarketExpertSummary {
  usageGuide?: string;
  sampleBefore?: string;
  sampleAfter?: string;
}

export interface MarketCaptchaChallenge {
  captchaToken: string;
  svgDataUrl: string;
  expiresInSeconds: number;
}

export interface CaptchaGlyph {
  char: string;
  color: string;
  rotateDeg: number;
  offsetY: number;
}

export interface MarketPassportUser {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  role?: string;
}

export interface MarketAccountOverview {
  user: MarketPassportUser;
  favoriteCount: number;
  myExpertCount: number;
  keyCount: number;
  syncedAt: string;
}

function normalizeBaseUrl(baseUrl?: string): string {
  return (baseUrl?.trim() || DEFAULT_CLOUD_MARKET_BASE_URL).replace(/\/+$/u, "");
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Extracts the 4 rendered glyphs from Writer's self-hosted SVG captcha so
 * React Native Android/iOS renders the challenge natively without WebView.
 */
export function parseSvgCaptchaGlyphs(svgDataUrl: string): CaptchaGlyph[] {
  const prefix = "data:image/svg+xml;base64,";
  const svg = svgDataUrl.startsWith(prefix)
    ? decodeBase64Utf8(svgDataUrl.slice(prefix.length))
    : svgDataUrl;
  const glyphs: CaptchaGlyph[] = [];
  const textRe = /<text\b([^>]*)>([^<]+)<\/text>/giu;
  let match: RegExpExecArray | null;
  while ((match = textRe.exec(svg)) !== null) {
    const attrs = match[1] ?? "";
    const char = (match[2] ?? "").trim();
    if (!char) continue;
    const fillMatch = /\bfill="([^"]+)"/iu.exec(attrs);
    const rotMatch = /rotate\(\s*([+-]?\d+(?:\.\d+)?)/iu.exec(attrs);
    const yMatch = /\by="(\d+(?:\.\d+)?)"/iu.exec(attrs);
    const y = yMatch ? Number(yMatch[1]) : 29;
    glyphs.push({
      char,
      color: fillMatch?.[1] || "#24211c",
      rotateDeg: rotMatch ? Number(rotMatch[1]) : 0,
      offsetY: Math.max(-5, Math.min(5, Math.round(y - 29))),
    });
  }
  return glyphs;
}

async function requestMarketJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    token?: string;
    baseUrl?: string;
    fetcher?: typeof fetch;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const fetchImpl = options.fetcher ?? fetch;
  const url = `${normalizeBaseUrl(options.baseUrl)}${path}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetchImpl(url, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    signal: options.signal ?? AbortSignal.timeout(12_000),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const errObj =
      parsed && typeof parsed.error === "object" && parsed.error !== null
        ? (parsed.error as Record<string, unknown>)
        : null;
    const message =
      (typeof errObj?.message === "string" && errObj.message) ||
      (typeof parsed?.message === "string" && parsed.message) ||
      `请求失败（HTTP ${res.status}）`;
    throw new Error(message);
  }
  if (parsed && "data" in parsed) {
    return parsed.data as T;
  }
  return parsed as T;
}

/** Official free web search via https://aisup.lat/api/v1/web-search (zero API key). */
export async function searchOfficialWeb(params: {
  query: string;
  count?: number;
  baseUrl?: string;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
}): Promise<MobileWebSearchHit[]> {
  const cleanQuery = params.query.trim().slice(0, 400);
  if (!cleanQuery) return [];
  const data = await requestMarketJson<{ results?: MobileWebSearchHit[] }>(
    "/api/v1/web-search",
    {
      method: "POST",
      body: { query: cleanQuery, count: Math.min(Math.max(1, params.count ?? 5), 10) },
      baseUrl: params.baseUrl,
      fetcher: params.fetcher,
      signal: params.signal,
    }
  );
  return Array.isArray(data?.results) ? data.results : [];
}

export function formatWebSearchContext(
  query: string,
  hits: readonly MobileWebSearchHit[]
): string {
  if (hits.length === 0) return "";
  const lines = hits.map((hit, idx) => {
    const host = hit.siteName ? `（${hit.siteName}）` : "";
    const snippet = (hit.summary || hit.snippet || "").trim().slice(0, 220);
    return `${idx + 1}. ${hit.title}${host}\n   链接：${hit.url}${snippet ? `\n   摘要：${snippet}` : ""}`;
  });
  return `【官方免费联网检索结果 · 关键词：${query.trim()}】\n请优先参考以下实时检索资料，若引用具体事实请注明来源：\n${lines.join("\n")}`;
}

export async function listMarketFreeSkills(params: {
  query?: string;
  workspaceType?: string;
  baseUrl?: string;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
} = {}): Promise<MarketExpertSummary[]> {
  const search = new URLSearchParams({ pricing: "free" });
  if (params.query?.trim()) search.set("q", params.query.trim());
  if (params.workspaceType && params.workspaceType !== "all") {
    search.set("workspaceType", params.workspaceType);
  }
  const data = await requestMarketJson<{ items?: MarketExpertSummary[] }>(
    `/api/v1/experts?${search.toString()}`,
    {
      baseUrl: params.baseUrl,
      fetcher: params.fetcher,
      signal: params.signal,
    }
  );
  return Array.isArray(data?.items) ? data.items : [];
}

export async function getMarketSkillDetail(
  idOrSlug: string,
  options: { baseUrl?: string; fetcher?: typeof fetch; signal?: AbortSignal } = {}
): Promise<MarketExpertDetail> {
  const data = await requestMarketJson<{ expert: MarketExpertDetail }>(
    `/api/v1/experts/${encodeURIComponent(idOrSlug)}`,
    options
  );
  return data.expert;
}

export function mapStageTagToMobileSkillCategory(
  stageTag: string
): SkillCategory {
  if (stageTag === "polish-deai") return "style";
  if (stageTag === "continuity-audit") return "audit";
  if (
    stageTag === "opening-hook" ||
    stageTag === "chapter-outline" ||
    stageTag === "worldbuilding"
  ) {
    return "plot";
  }
  return "general";
}

export function buildLocalSkillFromMarketExpert(expert: MarketExpertDetail): {
  title: string;
  category: SkillCategory;
  summary: string;
  prompt: string;
} {
  const parts: string[] = [
    `【来源：Writer 免费开源写作市场 · ${expert.title}】`,
    expert.tagline ? `核心定位：${expert.tagline}` : "",
    expert.overview ? `方法论概述：\n${expert.overview}` : "",
    expert.usageGuide ? `执行指南：\n${expert.usageGuide}` : "",
    expert.sampleAfter
      ? `成稿标杆参考：\n${expert.sampleAfter}`
      : "",
    expert.sourceRepoUrl
      ? `开源溯源：${expert.sourceRepoUrl}（${expert.sourceLicense ?? "MIT"}）`
      : "",
  ].filter(Boolean);

  return {
    title: expert.title,
    category: mapStageTagToMobileSkillCategory(expert.stageTag),
    summary: expert.tagline || expert.overview.slice(0, 60),
    prompt: parts.join("\n\n"),
  };
}

export function fetchMarketCaptcha(
  options: { baseUrl?: string; fetcher?: typeof fetch; signal?: AbortSignal } = {}
): Promise<MarketCaptchaChallenge> {
  return requestMarketJson<MarketCaptchaChallenge>("/api/v1/auth/captcha", options);
}

export async function loginMarketAccount(params: {
  identifier: string;
  password: string;
  captchaToken: string;
  captchaAnswer: string;
  baseUrl?: string;
  fetcher?: typeof fetch;
}): Promise<{ sessionToken: string; user: MarketPassportUser }> {
  const data = await requestMarketJson<{
    sessionToken?: string;
    token?: string;
    user: MarketPassportUser;
  }>("/api/v1/auth/login", {
    method: "POST",
    body: {
      identifier: params.identifier.trim(),
      password: params.password,
      rememberMe: true,
      captchaToken: params.captchaToken,
      captchaAnswer: params.captchaAnswer.trim(),
    },
    baseUrl: params.baseUrl,
    fetcher: params.fetcher,
  });
  const sessionToken = data.sessionToken ?? data.token ?? "";
  if (!sessionToken || !data.user) {
    throw new Error("登录返回会话令牌缺失，请重试。");
  }
  return { sessionToken, user: data.user };
}

export async function registerMarketAccount(params: {
  username: string;
  displayName: string;
  email: string;
  password: string;
  captchaToken: string;
  captchaAnswer: string;
  baseUrl?: string;
  fetcher?: typeof fetch;
}): Promise<{
  sessionToken: string;
  user: MarketPassportUser;
  recoveryCode?: string;
}> {
  const data = await requestMarketJson<{
    sessionToken?: string;
    token?: string;
    user: MarketPassportUser;
    recoveryCode?: string;
  }>("/api/v1/auth/register", {
    method: "POST",
    body: {
      username: params.username.trim(),
      displayName: params.displayName.trim(),
      email: params.email.trim(),
      password: params.password,
      agreedTerms: true,
      captchaToken: params.captchaToken,
      captchaAnswer: params.captchaAnswer.trim(),
    },
    baseUrl: params.baseUrl,
    fetcher: params.fetcher,
  });
  const sessionToken = data.sessionToken ?? data.token ?? "";
  if (!sessionToken || !data.user) {
    throw new Error("注册返回会话令牌缺失，请重试。");
  }
  return {
    sessionToken,
    user: data.user,
    ...(data.recoveryCode ? { recoveryCode: data.recoveryCode } : {}),
  };
}

export async function fetchMarketAccountOverview(
  sessionToken: string,
  options: { baseUrl?: string; fetcher?: typeof fetch } = {}
): Promise<MarketAccountOverview> {
  const me = await requestMarketJson<{ user: MarketPassportUser }>(
    "/api/v1/auth/me",
    { token: sessionToken, ...options }
  );
  const [favs, mine] = await Promise.all([
    requestMarketJson<{ items?: unknown[]; favoriteIds?: unknown[] }>(
      "/api/v1/favorites",
      { token: sessionToken, ...options }
    ).catch((): { items?: unknown[]; favoriteIds?: unknown[] } => ({ items: [] })),
    requestMarketJson<{ items?: unknown[] }>("/api/v1/me/experts", {
      token: sessionToken,
      ...options,
    }).catch((): { items?: unknown[] } => ({ items: [] })),
  ]);
  const favoriteCount = Array.isArray(favs.items)
    ? favs.items.length
    : Array.isArray(favs.favoriteIds)
      ? favs.favoriteIds.length
      : 0;
  const myExpertCount = Array.isArray(mine.items) ? mine.items.length : 0;
  return {
    user: me.user,
    favoriteCount,
    myExpertCount,
    keyCount: 0,
    syncedAt: new Date().toISOString(),
  };
}

export async function logoutMarketAccount(
  sessionToken: string,
  options: { baseUrl?: string; fetcher?: typeof fetch } = {}
): Promise<void> {
  await requestMarketJson("/api/v1/auth/logout", {
    method: "POST",
    body: {},
    token: sessionToken,
    ...options,
  }).catch(() => undefined);
}

export interface MarketAgentTeamMember {
  id: string;
  name: string;
  description: string;
  agentMode: "standard" | "pure-read" | "pure-bare";
  webSearchMode?: string;
  systemPrompt: string;
}

export interface MarketAgentTeamItem {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  overview: string;
  workspaceType: "long" | "short" | "script" | "mystery" | "academic";
  memberCount: number;
  members: MarketAgentTeamMember[];
  tags: string[];
  sourceLicense: string;
  sourceInspiration: string;
  downloadCount: number;
}

export async function listMarketAgentTeams(
  params: {
    query?: string;
    workspaceType?: string;
    baseUrl?: string;
    fetcher?: typeof fetch;
    signal?: AbortSignal;
  } = {}
): Promise<MarketAgentTeamItem[]> {
  const search = new URLSearchParams();
  if (params.query?.trim()) search.set("q", params.query.trim());
  if (params.workspaceType && params.workspaceType !== "all") {
    search.set("workspaceType", params.workspaceType);
  }
  const qs = search.toString();
  const data = await requestMarketJson<{ items?: MarketAgentTeamItem[] }>(
    `/api/v1/agent-teams${qs ? `?${qs}` : ""}`,
    {
      baseUrl: params.baseUrl,
      fetcher: params.fetcher,
      signal: params.signal,
    }
  );
  return Array.isArray(data?.items) ? data.items : [];
}

function mapTeamMemberCategory(member: MarketAgentTeamMember): SkillCategory {
  const text = `${member.name} ${member.description}`;
  if (/去\s*AI|润色|精修|留白|文风|台词/.test(text)) return "style";
  if (/审计|核查|防吃书|盲测|剧透|守门|校/.test(text)) return "audit";
  if (/大纲|章卡|选题|世界观|结构|分镜|策划|诡计|框架/.test(text)) return "plot";
  return "general";
}

export function buildLocalSkillsFromMarketTeam(team: MarketAgentTeamItem): Array<{
  title: string;
  category: SkillCategory;
  summary: string;
  prompt: string;
}> {
  return team.members.map((member) => ({
    title: `${team.title}·${member.name}`,
    category: mapTeamMemberCategory(member),
    summary: member.description,
    prompt: [
      `【来自开源智能体团队：${team.title} / 角色：${member.name}】`,
      `角色定位：${member.description}`,
      member.systemPrompt,
      `开源溯源：${team.sourceInspiration}（${team.sourceLicense}）`,
    ].join("\n\n"),
  }));
}

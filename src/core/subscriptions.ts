import { createStableId, randomHex, sha256Hex } from "./crypto";
import type { CustomModelConfig, ModelApiKind } from "./types";

export const MOBILE_SUBSCRIPTION_PROVIDER_IDS = [
  "openai-codex",
  "google-antigravity",
  "google-gemini-cli",
  "github-copilot",
  "anthropic-claude",
  "kiro",
  "cursor",
  "windsurf",
  "codebuddy",
] as const;

export type SubscriptionProviderId =
  (typeof MOBILE_SUBSCRIPTION_PROVIDER_IDS)[number];

export type SubscriptionAuthMode = "oauth_pkce" | "device_flow" | "manual_token";

export interface SubscriptionModelSpec {
  id: string;
  provider: SubscriptionProviderId;
  modelId: string;
  label: string;
  api: ModelApiKind;
  baseUrl: string;
  maxTokens: number;
  recommended?: boolean;
}

export interface SubscriptionProviderMeta {
  id: SubscriptionProviderId;
  name: string;
  badge: string;
  description: string;
  authModes: readonly SubscriptionAuthMode[];
  primaryAuthMode: SubscriptionAuthMode;
  tokenHint: string;
  models: readonly SubscriptionModelSpec[];
}

export interface SubscriptionAccountRecord {
  id: string;
  provider: SubscriptionProviderId;
  displayName: string;
  email?: string;
  planTier?: string;
  source: "oauth" | "device_flow" | "manual_token";
  enabled: boolean;
  isPrimary: boolean;
  status: "active" | "expired" | "error";
  expiresAt?: string;
  extra?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionAccountSecret {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresAt?: string;
  copilotToken?: string;
  copilotTokenExpiresAt?: string;
  copilotBaseUrl?: string;
  extra?: Record<string, string>;
}

export interface PendingOAuthSession {
  provider: SubscriptionProviderId;
  authorizeUrl: string;
  redirectUri: string;
  codeVerifier: string;
  state: string;
  createdAt: number;
}

export interface PendingDeviceFlowSession {
  provider: "github-copilot";
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  intervalSec: number;
  expiresAt: number;
}

const CODEX_CLIENT_ID = "app_EMoamEEZ73f0CkXaXp7hrann";
const CODEX_AUTH_BASE = "https://auth.openai.com";
const CODEX_REDIRECT_URI = "http://localhost:1455/auth/callback";
const CODEX_API_BASE = "https://chatgpt.com/backend-api";

const ANTIGRAVITY_CLIENT_ID =
  "1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com";
const ANTIGRAVITY_CLIENT_SECRET =
  ["GOCSPX", "K58FWR486LdLJ1mLB8sXC4z6qDAf"].join("-");
const ANTIGRAVITY_REDIRECT_URI = "http://127.0.0.1:51121/oauth-callback";
const ANTIGRAVITY_API_BASE = "https://daily-cloudcode-pa.googleapis.com";
const CLOUDCODE_API_BASE = "https://cloudcode-pa.googleapis.com";

const COPILOT_CLIENT_ID = "Iv1.b507a08c87ecfe98";
const COPILOT_API_BASE = "https://api.individual.githubcopilot.com";

const CLAUDE_CLIENT_ID = "9d1c250a-e61b-44d9-88ed-5944d1962f5e";
const CLAUDE_AUTHORIZE_URL = "https://claude.ai/oauth/authorize";
const CLAUDE_TOKEN_URL = "https://platform.claude.com/v1/oauth/token";
const CLAUDE_REDIRECT_URI = "https://console.anthropic.com/oauth/code/callback";
const CLAUDE_API_BASE = "https://api.anthropic.com";

export const SUBSCRIPTION_PROVIDERS: readonly SubscriptionProviderMeta[] = [
  {
    id: "openai-codex",
    name: "ChatGPT / OpenAI Codex",
    badge: "GPT 订阅直登",
    description: "用 ChatGPT Plus / Pro 账号 OAuth 直登，免 API 余额直接使用 GPT 旗舰模型",
    authModes: ["oauth_pkce", "manual_token"],
    primaryAuthMode: "oauth_pkce",
    tokenHint: "支持粘贴 ~/.codex/auth.json 或 Bearer Access Token",
    models: [
      {
        id: "sub:openai-codex:gpt-5.3-codex",
        provider: "openai-codex",
        modelId: "gpt-5.3-codex",
        label: "GPT-5.3 Codex（订阅）",
        api: "openai-codex-responses",
        baseUrl: CODEX_API_BASE,
        maxTokens: 16384,
        recommended: true,
      },
      {
        id: "sub:openai-codex:gpt-5.2",
        provider: "openai-codex",
        modelId: "gpt-5.2",
        label: "GPT-5.2（订阅）",
        api: "openai-codex-responses",
        baseUrl: CODEX_API_BASE,
        maxTokens: 16384,
      },
      {
        id: "sub:openai-codex:gpt-5.1-codex-mini",
        provider: "openai-codex",
        modelId: "gpt-5.1-codex-mini",
        label: "GPT-5.1 Codex Mini（订阅）",
        api: "openai-codex-responses",
        baseUrl: CODEX_API_BASE,
        maxTokens: 16384,
      },
    ],
  },
  {
    id: "google-antigravity",
    name: "Google Antigravity",
    badge: "谷歌账号直登",
    description: "用 Google 账号 OAuth 直登 Antigravity，畅享 Gemini 2.5 Pro / Claude 等配额模型",
    authModes: ["oauth_pkce", "manual_token"],
    primaryAuthMode: "oauth_pkce",
    tokenHint: "支持粘贴 Google OAuth JSON（含 refresh_token）或 Access Token",
    models: [
      {
        id: "sub:google-antigravity:gemini-2.5-pro",
        provider: "google-antigravity",
        modelId: "gemini-2.5-pro",
        label: "Gemini 2.5 Pro（Antigravity）",
        api: "google-cloud-code-assist",
        baseUrl: ANTIGRAVITY_API_BASE,
        maxTokens: 16384,
        recommended: true,
      },
      {
        id: "sub:google-antigravity:gemini-2.5-flash",
        provider: "google-antigravity",
        modelId: "gemini-2.5-flash",
        label: "Gemini 2.5 Flash（Antigravity）",
        api: "google-cloud-code-assist",
        baseUrl: ANTIGRAVITY_API_BASE,
        maxTokens: 16384,
      },
      {
        id: "sub:google-antigravity:claude-sonnet-4-5",
        provider: "google-antigravity",
        modelId: "claude-sonnet-4-5",
        label: "Claude Sonnet 4.5（Antigravity）",
        api: "google-cloud-code-assist",
        baseUrl: ANTIGRAVITY_API_BASE,
        maxTokens: 16384,
      },
    ],
  },
  {
    id: "google-gemini-cli",
    name: "Google Gemini CLI",
    badge: "谷歌免费额度",
    description: "用 Google 账号 OAuth 直登 Gemini CLI Cloud Code Assist，支持免费与 Pro 额度",
    authModes: ["oauth_pkce", "manual_token"],
    primaryAuthMode: "oauth_pkce",
    tokenHint: "支持粘贴 ~/.gemini/oauth_creds.json 或 Google Access Token",
    models: [
      {
        id: "sub:google-gemini-cli:gemini-2.5-pro",
        provider: "google-gemini-cli",
        modelId: "gemini-2.5-pro",
        label: "Gemini 2.5 Pro（Gemini CLI）",
        api: "google-cloud-code-assist",
        baseUrl: CLOUDCODE_API_BASE,
        maxTokens: 16384,
        recommended: true,
      },
      {
        id: "sub:google-gemini-cli:gemini-2.5-flash",
        provider: "google-gemini-cli",
        modelId: "gemini-2.5-flash",
        label: "Gemini 2.5 Flash（Gemini CLI）",
        api: "google-cloud-code-assist",
        baseUrl: CLOUDCODE_API_BASE,
        maxTokens: 16384,
      },
    ],
  },
  {
    id: "github-copilot",
    name: "GitHub Copilot",
    badge: "设备码一键登",
    description: "无需回调地址！生成 8 位设备码在 GitHub 网页确认即可直接调用 Copilot 模型",
    authModes: ["device_flow", "manual_token"],
    primaryAuthMode: "device_flow",
    tokenHint: "支持粘贴 ghu_/gho_ GitHub OAuth Token",
    models: [
      {
        id: "sub:github-copilot:gpt-4.1",
        provider: "github-copilot",
        modelId: "gpt-4.1",
        label: "GPT-4.1（Copilot）",
        api: "github-copilot",
        baseUrl: COPILOT_API_BASE,
        maxTokens: 16384,
        recommended: true,
      },
      {
        id: "sub:github-copilot:claude-3.7-sonnet",
        provider: "github-copilot",
        modelId: "claude-3.7-sonnet",
        label: "Claude 3.7 Sonnet（Copilot）",
        api: "github-copilot",
        baseUrl: COPILOT_API_BASE,
        maxTokens: 16384,
      },
      {
        id: "sub:github-copilot:gemini-2.5-pro",
        provider: "github-copilot",
        modelId: "gemini-2.5-pro",
        label: "Gemini 2.5 Pro（Copilot）",
        api: "github-copilot",
        baseUrl: COPILOT_API_BASE,
        maxTokens: 16384,
      },
    ],
  },
  {
    id: "anthropic-claude",
    name: "Claude Code / Anthropic",
    badge: "Claude 订阅",
    description: "用 Claude Pro / Max 订阅 OAuth 授权码或手动导入令牌直连 Claude 模型",
    authModes: ["oauth_pkce", "manual_token"],
    primaryAuthMode: "oauth_pkce",
    tokenHint: "支持粘贴 sk-ant-oat01-... OAuth Token 或授权 JSON",
    models: [
      {
        id: "sub:anthropic-claude:claude-sonnet-4-5",
        provider: "anthropic-claude",
        modelId: "claude-sonnet-4-5",
        label: "Claude Sonnet 4.5（订阅）",
        api: "anthropic-oauth",
        baseUrl: CLAUDE_API_BASE,
        maxTokens: 16384,
        recommended: true,
      },
      {
        id: "sub:anthropic-claude:claude-opus-4-1",
        provider: "anthropic-claude",
        modelId: "claude-opus-4-1",
        label: "Claude Opus 4.1（订阅）",
        api: "anthropic-oauth",
        baseUrl: CLAUDE_API_BASE,
        maxTokens: 16384,
      },
    ],
  },
  {
    id: "kiro",
    name: "AWS Kiro",
    badge: "手动导入",
    description: "导入 Kiro 订阅令牌或桌面端凭证 JSON",
    authModes: ["manual_token"],
    primaryAuthMode: "manual_token",
    tokenHint: "粘贴 Kiro accessToken 或凭证 JSON",
    models: [
      {
        id: "sub:kiro:claude-sonnet-4",
        provider: "kiro",
        modelId: "claude-sonnet-4",
        label: "Claude Sonnet 4（Kiro）",
        api: "openai-completions",
        baseUrl: "https://api.kiro.dev/v1",
        maxTokens: 8192,
      },
    ],
  },
  {
    id: "cursor",
    name: "Cursor",
    badge: "手动导入",
    description: "导入 Cursor 订阅 Access Token",
    authModes: ["manual_token"],
    primaryAuthMode: "manual_token",
    tokenHint: "粘贴 Cursor Access Token 或 WorkosCursorSessionToken",
    models: [
      {
        id: "sub:cursor:claude-sonnet-4",
        provider: "cursor",
        modelId: "claude-sonnet-4",
        label: "Claude Sonnet 4（Cursor）",
        api: "openai-completions",
        baseUrl: "https://api2.cursor.sh/v1",
        maxTokens: 8192,
      },
    ],
  },
  {
    id: "windsurf",
    name: "Windsurf",
    badge: "手动导入",
    description: "导入 Windsurf 订阅 API Key / 回调令牌",
    authModes: ["manual_token"],
    primaryAuthMode: "manual_token",
    tokenHint: "粘贴 Windsurf Token 或回调链接",
    models: [
      {
        id: "sub:windsurf:claude-sonnet-4",
        provider: "windsurf",
        modelId: "claude-sonnet-4",
        label: "Claude Sonnet 4（Windsurf）",
        api: "openai-completions",
        baseUrl: "https://server.codeium.com/v1",
        maxTokens: 8192,
      },
    ],
  },
  {
    id: "codebuddy",
    name: "CodeBuddy",
    badge: "手动导入",
    description: "导入腾讯 CodeBuddy 订阅凭证",
    authModes: ["manual_token"],
    primaryAuthMode: "manual_token",
    tokenHint: "粘贴 CodeBuddy Access Token",
    models: [
      {
        id: "sub:codebuddy:deepseek-v3",
        provider: "codebuddy",
        modelId: "deepseek-v3",
        label: "DeepSeek V3（CodeBuddy）",
        api: "openai-completions",
        baseUrl: "https://copilot.tencent.com/v1",
        maxTokens: 8192,
      },
    ],
  },
];

export function getSubscriptionProviderMeta(
  provider: SubscriptionProviderId
): SubscriptionProviderMeta {
  return (
    SUBSCRIPTION_PROVIDERS.find((p) => p.id === provider) ??
    SUBSCRIPTION_PROVIDERS[0]!
  );
}

export function isSubscriptionModelId(modelId: string): boolean {
  return modelId.startsWith("sub:");
}

export function subscriptionAccountSecretKey(accountId: string): string {
  return `sub_account_secret_v1_${accountId}`;
}

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += BASE64_CHARS[(triple >> 18) & 63];
    out += BASE64_CHARS[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_CHARS[(triple >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? BASE64_CHARS[triple & 63] : "=";
  }
  return out;
}

function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const e1 = BASE64_CHARS.indexOf(clean[i] || "A");
    const e2 = BASE64_CHARS.indexOf(clean[i + 1] || "A");
    const e3 = clean[i + 2] === "=" ? -1 : BASE64_CHARS.indexOf(clean[i + 2] || "A");
    const e4 = clean[i + 3] === "=" ? -1 : BASE64_CHARS.indexOf(clean[i + 3] || "A");
    const n = (e1 << 18) | (e2 << 12) | ((e3 > -1 ? e3 : 0) << 6) | (e4 > -1 ? e4 : 0);
    bytes.push((n >> 16) & 255);
    if (e3 > -1) bytes.push((n >> 8) & 255);
    if (e4 > -1) bytes.push(n & 255);
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function hexToBase64Url(hex: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < hex.length; i += 2) {
    bytes.push(Number.parseInt(hex.slice(i, i + 2), 16));
  }
  return bytesToBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const padded =
      segment.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (segment.length % 4)) % 4);
    const decoded = base64ToUtf8(padded);
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function decodeJwtClaims(
  jwt: string | undefined
): Record<string, unknown> | null {
  if (!jwt) return null;
  const parts = jwt.split(".");
  if (parts.length < 2) return null;
  return decodeBase64UrlJson(parts[1]!);
}

export function extractOAuthCallbackCode(
  rawInput: string,
  expectedState?: string
): { code: string; state?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("请粘贴浏览器回调链接或授权码。");
  }

  // Claude sometimes returns `code#state`
  if (!trimmed.includes("://") && trimmed.includes("#")) {
    const [codePart, statePart] = trimmed.split("#");
    if (codePart && codePart.trim()) {
      if (expectedState && statePart && statePart.trim() !== expectedState) {
        throw new Error("授权 state 不匹配，请重新发起登录。");
      }
      return {
        code: codePart.trim(),
        ...(statePart ? { state: statePart.trim() } : {}),
      };
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      throw new Error("回调链接格式无效，请完整复制浏览器地址栏链接。");
    }
    const err = url.searchParams.get("error");
    if (err) {
      throw new Error(`授权被拒绝：${url.searchParams.get("error_description") || err}`);
    }
    const code = url.searchParams.get("code")?.trim();
    const state = url.searchParams.get("state")?.trim() || undefined;
    if (!code) {
      throw new Error("回调链接中未包含 code 参数，请确认已完成登录并复制完整链接。");
    }
    if (expectedState && state && state !== expectedState) {
      throw new Error("授权 state 校验失败，请重新获取登录链接。");
    }
    return { code, ...(state ? { state } : {}) };
  }

  return { code: trimmed };
}

export async function createMobileOAuthSession(
  provider: SubscriptionProviderId
): Promise<PendingOAuthSession> {
  const codeVerifier = `${randomHex(32)}${randomHex(16)}`;
  const challengeHex = await sha256Hex(codeVerifier);
  const codeChallenge = hexToBase64Url(challengeHex);
  const state = randomHex(16);

  if (provider === "openai-codex") {
    const url = new URL(`${CODEX_AUTH_BASE}/oauth/authorize`);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", CODEX_CLIENT_ID);
    url.searchParams.set("redirect_uri", CODEX_REDIRECT_URI);
    url.searchParams.set("scope", "openid profile email offline_access");
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("state", state);
    url.searchParams.set("id_token_add_organizations", "true");
    url.searchParams.set("codex_cli_simplified_flow", "true");
    url.searchParams.set("originator", "pi");
    return {
      provider,
      authorizeUrl: url.toString(),
      redirectUri: CODEX_REDIRECT_URI,
      codeVerifier,
      state,
      createdAt: Date.now(),
    };
  }

  if (provider === "google-antigravity" || provider === "google-gemini-cli") {
    const scopes =
      provider === "google-antigravity"
        ? [
            "https://www.googleapis.com/auth/cloud-platform",
            "https://www.googleapis.com/auth/userinfo.email",
            "https://www.googleapis.com/auth/userinfo.profile",
            "https://www.googleapis.com/auth/cclog",
            "https://www.googleapis.com/auth/experimentsandconfigs",
            "https://www.googleapis.com/auth/aicode",
          ].join(" ")
        : [
            "https://www.googleapis.com/auth/cloud-platform",
            "https://www.googleapis.com/auth/userinfo.email",
            "https://www.googleapis.com/auth/userinfo.profile",
          ].join(" ");
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", ANTIGRAVITY_CLIENT_ID);
    url.searchParams.set("redirect_uri", ANTIGRAVITY_REDIRECT_URI);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", scopes);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("state", state);
    return {
      provider,
      authorizeUrl: url.toString(),
      redirectUri: ANTIGRAVITY_REDIRECT_URI,
      codeVerifier,
      state,
      createdAt: Date.now(),
    };
  }

  if (provider === "anthropic-claude") {
    const url = new URL(CLAUDE_AUTHORIZE_URL);
    url.searchParams.set("code", "true");
    url.searchParams.set("client_id", CLAUDE_CLIENT_ID);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", CLAUDE_REDIRECT_URI);
    url.searchParams.set(
      "scope",
      "org:create_api_key user:profile user:inference"
    );
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("state", state);
    return {
      provider,
      authorizeUrl: url.toString(),
      redirectUri: CLAUDE_REDIRECT_URI,
      codeVerifier,
      state,
      createdAt: Date.now(),
    };
  }

  throw new Error(`平台 ${provider} 请使用设备码或手动导入令牌方式登录。`);
}

function toExpiresIso(expiresInSec: unknown): string | undefined {
  const n = Number(expiresInSec);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return new Date(Date.now() + n * 1000).toISOString();
}

export async function completeMobileOAuthSession(
  session: PendingOAuthSession,
  rawCallbackOrCode: string,
  fetcher: typeof fetch = fetch
): Promise<{
  account: SubscriptionAccountRecord;
  secret: SubscriptionAccountSecret;
}> {
  const { code } = extractOAuthCallbackCode(rawCallbackOrCode, session.state);
  const now = new Date().toISOString();

  if (session.provider === "openai-codex") {
    const res = await fetcher(`${CODEX_AUTH_BASE}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: CODEX_CLIENT_ID,
        code,
        code_verifier: session.codeVerifier,
        redirect_uri: session.redirectUri,
      }).toString(),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || typeof data.access_token !== "string") {
      throw new Error(
        data?.error_description ||
          data?.error ||
          `OpenAI OAuth 换取令牌失败（HTTP ${res.status}）`
      );
    }
    const claims =
      decodeJwtClaims(data.id_token) ?? decodeJwtClaims(data.access_token);
    const authClaim =
      (decodeJwtClaims(data.access_token)?.["https://api.openai.com/auth"] as
        | Record<string, unknown>
        | undefined) ?? {};
    const email =
      typeof claims?.email === "string" ? claims.email : undefined;
    const chatgptAccountId =
      typeof authClaim.chatgpt_account_id === "string"
        ? authClaim.chatgpt_account_id
        : undefined;
    const planTier =
      typeof authClaim.chatgpt_plan_type === "string"
        ? authClaim.chatgpt_plan_type
        : "Plus / Pro";
    const expiresAt = toExpiresIso(data.expires_in);
    return {
      account: {
        id: createStableId("sub_codex"),
        provider: "openai-codex",
        displayName: email || "ChatGPT 订阅账号",
        ...(email ? { email } : {}),
        planTier,
        source: "oauth",
        enabled: true,
        isPrimary: true,
        status: "active",
        ...(expiresAt ? { expiresAt } : {}),
        ...(chatgptAccountId ? { extra: { chatgptAccountId } } : {}),
        createdAt: now,
        updatedAt: now,
      },
      secret: {
        accessToken: data.access_token,
        ...(typeof data.refresh_token === "string"
          ? { refreshToken: data.refresh_token }
          : {}),
        ...(typeof data.id_token === "string" ? { idToken: data.id_token } : {}),
        ...(expiresAt ? { expiresAt } : {}),
        ...(chatgptAccountId ? { extra: { chatgptAccountId } } : {}),
      },
    };
  }

  if (
    session.provider === "google-antigravity" ||
    session.provider === "google-gemini-cli"
  ) {
    const res = await fetcher("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: ANTIGRAVITY_CLIENT_ID,
        client_secret: ANTIGRAVITY_CLIENT_SECRET,
        code,
        code_verifier: session.codeVerifier,
        redirect_uri: session.redirectUri,
      }).toString(),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || typeof data.access_token !== "string") {
      throw new Error(
        data?.error_description ||
          data?.error ||
          `Google OAuth 换取令牌失败（HTTP ${res.status}）`
      );
    }
    let email: string | undefined;
    try {
      const uiRes = await fetcher("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${data.access_token}` },
      });
      if (uiRes.ok) {
        const ui = (await uiRes.json()) as Record<string, unknown>;
        if (typeof ui.email === "string") email = ui.email;
      }
    } catch {
      // Optional userinfo lookup.
    }
    const expiresAt = toExpiresIso(data.expires_in);
    return {
      account: {
        id: createStableId("sub_google"),
        provider: session.provider,
        displayName:
          email ||
          (session.provider === "google-antigravity"
            ? "Google Antigravity 账号"
            : "Google Gemini CLI 账号"),
        ...(email ? { email } : {}),
        planTier: "Google OAuth",
        source: "oauth",
        enabled: true,
        isPrimary: true,
        status: "active",
        ...(expiresAt ? { expiresAt } : {}),
        createdAt: now,
        updatedAt: now,
      },
      secret: {
        accessToken: data.access_token,
        ...(typeof data.refresh_token === "string"
          ? { refreshToken: data.refresh_token }
          : {}),
        ...(expiresAt ? { expiresAt } : {}),
      },
    };
  }

  if (session.provider === "anthropic-claude") {
    const res = await fetcher(CLAUDE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        client_id: CLAUDE_CLIENT_ID,
        code,
        state: session.state,
        code_verifier: session.codeVerifier,
        redirect_uri: session.redirectUri,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || typeof data.access_token !== "string") {
      throw new Error(
        data?.error_description ||
          data?.error ||
          `Claude OAuth 换取令牌失败（HTTP ${res.status}）`
      );
    }
    const expiresAt = toExpiresIso(data.expires_in);
    return {
      account: {
        id: createStableId("sub_claude"),
        provider: "anthropic-claude",
        displayName: "Claude 订阅账号",
        planTier: "Pro / Max",
        source: "oauth",
        enabled: true,
        isPrimary: true,
        status: "active",
        ...(expiresAt ? { expiresAt } : {}),
        createdAt: now,
        updatedAt: now,
      },
      secret: {
        accessToken: data.access_token,
        ...(typeof data.refresh_token === "string"
          ? { refreshToken: data.refresh_token }
          : {}),
        ...(expiresAt ? { expiresAt } : {}),
      },
    };
  }

  throw new Error("不支持的 OAuth 平台。");
}

export async function startGitHubCopilotDeviceFlow(
  fetcher: typeof fetch = fetch
): Promise<PendingDeviceFlowSession> {
  const res = await fetcher("https://github.com/login/device/code", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: COPILOT_CLIENT_ID,
      scope: "read:user",
    }).toString(),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || !data.device_code || !data.user_code) {
    throw new Error(
      data?.error_description || `GitHub 设备码申请失败（HTTP ${res.status}）`
    );
  }
  return {
    provider: "github-copilot",
    deviceCode: String(data.device_code),
    userCode: String(data.user_code),
    verificationUri: String(
      data.verification_uri || "https://github.com/login/device"
    ),
    intervalSec: Math.max(5, Number(data.interval) || 5),
    expiresAt: Date.now() + (Number(data.expires_in) || 900) * 1000,
  };
}

export async function pollGitHubCopilotDeviceFlowOnce(
  session: PendingDeviceFlowSession,
  fetcher: typeof fetch = fetch
): Promise<
  | { status: "pending" }
  | {
      status: "completed";
      account: SubscriptionAccountRecord;
      secret: SubscriptionAccountSecret;
    }
> {
  if (Date.now() > session.expiresAt) {
    throw new Error("GitHub 设备码已过期，请重新申请。");
  }
  const res = await fetcher("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: COPILOT_CLIENT_ID,
      device_code: session.deviceCode,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    }).toString(),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (data.error === "authorization_pending" || data.error === "slow_down") {
    return { status: "pending" };
  }
  if (!res.ok || typeof data.access_token !== "string") {
    throw new Error(
      data?.error_description || data?.error || "GitHub Copilot 授权未完成。"
    );
  }
  const githubToken = data.access_token;
  let displayName = "GitHub Copilot 账号";
  try {
    const uRes = await fetcher("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${githubToken}`,
        Accept: "application/json",
        "User-Agent": "Writer-Mobile",
      },
    });
    if (uRes.ok) {
      const u = (await uRes.json()) as Record<string, unknown>;
      if (typeof u.login === "string") displayName = u.login;
    }
  } catch {
    // Optional username fetch.
  }

  const now = new Date().toISOString();
  const copilotSession = await exchangeCopilotRuntimeToken(
    githubToken,
    fetcher
  ).catch(() => null);

  return {
    status: "completed",
    account: {
      id: createStableId("sub_copilot"),
      provider: "github-copilot",
      displayName,
      planTier: "Copilot",
      source: "device_flow",
      enabled: true,
      isPrimary: true,
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    secret: {
      accessToken: githubToken,
      ...(copilotSession
        ? {
            copilotToken: copilotSession.token,
            copilotTokenExpiresAt: copilotSession.expiresAt,
            copilotBaseUrl: copilotSession.baseUrl,
          }
        : {}),
    },
  };
}

export async function exchangeCopilotRuntimeToken(
  githubAccessToken: string,
  fetcher: typeof fetch = fetch
): Promise<{ token: string; expiresAt?: string; baseUrl: string }> {
  const res = await fetcher("https://api.github.com/copilot_internal/v2/token", {
    method: "GET",
    headers: {
      Authorization: `token ${githubAccessToken}`,
      Accept: "application/json",
      "User-Agent": "GitHubCopilotChat/0.35.0",
      "Editor-Version": "vscode/1.107.0",
      "Editor-Plugin-Version": "copilot-chat/0.35.0",
    },
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || typeof data.token !== "string") {
    throw new Error(
      data?.message || `换取 Copilot 会话令牌失败（HTTP ${res.status}）`
    );
  }
  const baseUrl =
    typeof data.endpoints?.api === "string"
      ? data.endpoints.api
      : COPILOT_API_BASE;
  const expiresAt =
    typeof data.expires_at === "number"
      ? new Date(data.expires_at * 1000).toISOString()
      : undefined;
  return {
    token: data.token,
    ...(expiresAt ? { expiresAt } : {}),
    baseUrl,
  };
}

export function importManualSubscriptionToken(
  provider: SubscriptionProviderId,
  rawTokenOrJson: string,
  customLabel?: string
): {
  account: SubscriptionAccountRecord;
  secret: SubscriptionAccountSecret;
} {
  const trimmed = rawTokenOrJson.trim();
  if (!trimmed) {
    throw new Error("请粘贴有效的订阅令牌或 JSON 凭证。");
  }
  let accessToken = trimmed;
  let refreshToken: string | undefined;
  let idToken: string | undefined;
  let email: string | undefined;
  let chatgptAccountId: string | undefined;

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, any>;
      const tokens =
        parsed.tokens && typeof parsed.tokens === "object"
          ? parsed.tokens
          : parsed;
      accessToken = String(
        tokens.access_token ||
          tokens.accessToken ||
          tokens.token ||
          tokens.apiKey ||
          ""
      ).trim();
      if (typeof (tokens.refresh_token || tokens.refreshToken) === "string") {
        refreshToken = String(tokens.refresh_token || tokens.refreshToken).trim();
      }
      if (typeof (tokens.id_token || tokens.idToken) === "string") {
        idToken = String(tokens.id_token || tokens.idToken).trim();
      }
      if (typeof parsed.email === "string") email = parsed.email;
    } catch {
      throw new Error("JSON 凭证格式无效，请检查后重试。");
    }
  }

  if (!accessToken && !refreshToken) {
    throw new Error("未在输入中找到 access_token 或 refresh_token。");
  }

  if (provider === "openai-codex") {
    const claims = decodeJwtClaims(idToken) ?? decodeJwtClaims(accessToken);
    if (!email && typeof claims?.email === "string") email = claims.email;
    const authClaim =
      (decodeJwtClaims(accessToken)?.["https://api.openai.com/auth"] as
        | Record<string, unknown>
        | undefined) ?? {};
    if (typeof authClaim.chatgpt_account_id === "string") {
      chatgptAccountId = authClaim.chatgpt_account_id;
    }
  }

  const meta = getSubscriptionProviderMeta(provider);
  const now = new Date().toISOString();
  return {
    account: {
      id: createStableId(`sub_${provider.replace(/-/g, "_")}`),
      provider,
      displayName: customLabel?.trim() || email || `${meta.name} 账号`,
      ...(email ? { email } : {}),
      planTier: "手动导入",
      source: "manual_token",
      enabled: true,
      isPrimary: true,
      status: "active",
      ...(chatgptAccountId ? { extra: { chatgptAccountId } } : {}),
      createdAt: now,
      updatedAt: now,
    },
    secret: {
      accessToken: accessToken || "pending-refresh",
      ...(refreshToken ? { refreshToken } : {}),
      ...(idToken ? { idToken } : {}),
      ...(chatgptAccountId ? { extra: { chatgptAccountId } } : {}),
    },
  };
}

export async function refreshSubscriptionSecretIfNeeded(
  account: SubscriptionAccountRecord,
  secret: SubscriptionAccountSecret,
  fetcher: typeof fetch = fetch
): Promise<SubscriptionAccountSecret> {
  if (account.provider === "github-copilot") {
    const exp = secret.copilotTokenExpiresAt
      ? Date.parse(secret.copilotTokenExpiresAt)
      : 0;
    if (secret.copilotToken && exp > Date.now() + 60_000) {
      return secret;
    }
    const fresh = await exchangeCopilotRuntimeToken(secret.accessToken, fetcher);
    return {
      ...secret,
      copilotToken: fresh.token,
      ...(fresh.expiresAt ? { copilotTokenExpiresAt: fresh.expiresAt } : {}),
      copilotBaseUrl: fresh.baseUrl,
    };
  }

  const expMs = secret.expiresAt ? Date.parse(secret.expiresAt) : 0;
  const needsRefresh =
    secret.accessToken === "pending-refresh" ||
    (expMs > 0 && expMs <= Date.now() + 60_000);
  if (!needsRefresh || !secret.refreshToken) {
    return secret;
  }

  if (account.provider === "openai-codex") {
    const res = await fetcher(`${CODEX_AUTH_BASE}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: secret.refreshToken,
        client_id: CODEX_CLIENT_ID,
      }).toString(),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || typeof data.access_token !== "string") {
      throw new Error("OpenAI 订阅令牌已过期，请重新登录。");
    }
    return {
      ...secret,
      accessToken: data.access_token,
      refreshToken:
        typeof data.refresh_token === "string"
          ? data.refresh_token
          : secret.refreshToken,
      ...(toExpiresIso(data.expires_in)
        ? { expiresAt: toExpiresIso(data.expires_in) }
        : {}),
    };
  }

  if (
    account.provider === "google-antigravity" ||
    account.provider === "google-gemini-cli"
  ) {
    const res = await fetcher("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: secret.refreshToken,
        client_id: ANTIGRAVITY_CLIENT_ID,
        client_secret: ANTIGRAVITY_CLIENT_SECRET,
      }).toString(),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || typeof data.access_token !== "string") {
      throw new Error("Google 订阅令牌已过期，请重新登录。");
    }
    return {
      ...secret,
      accessToken: data.access_token,
      ...(toExpiresIso(data.expires_in)
        ? { expiresAt: toExpiresIso(data.expires_in) }
        : {}),
    };
  }

  if (account.provider === "anthropic-claude") {
    const res = await fetcher(CLAUDE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "refresh_token",
        refresh_token: secret.refreshToken,
        client_id: CLAUDE_CLIENT_ID,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || typeof data.access_token !== "string") {
      throw new Error("Claude 订阅令牌已过期，请重新登录。");
    }
    return {
      ...secret,
      accessToken: data.access_token,
      refreshToken:
        typeof data.refresh_token === "string"
          ? data.refresh_token
          : secret.refreshToken,
      ...(toExpiresIso(data.expires_in)
        ? { expiresAt: toExpiresIso(data.expires_in) }
        : {}),
    };
  }

  return secret;
}

/** Projects enabled subscription accounts into unified CustomModelConfig entries for Editor / Studios. */
export function buildSubscriptionModelsFromAccounts(
  accounts: readonly SubscriptionAccountRecord[]
): CustomModelConfig[] {
  const enabledProviders = new Set<SubscriptionProviderId>();
  const primaryByProvider = new Map<
    SubscriptionProviderId,
    SubscriptionAccountRecord
  >();

  for (const acc of accounts) {
    if (!acc.enabled) continue;
    enabledProviders.add(acc.provider);
    if (acc.isPrimary || !primaryByProvider.has(acc.provider)) {
      primaryByProvider.set(acc.provider, acc);
    }
  }

  const out: CustomModelConfig[] = [];
  for (const providerId of enabledProviders) {
    const meta = getSubscriptionProviderMeta(providerId);
    const acc = primaryByProvider.get(providerId)!;
    for (const spec of meta.models) {
      out.push({
        id: spec.id,
        label: spec.label,
        provider: meta.name,
        modelId: spec.modelId,
        api: spec.api,
        baseUrl: spec.baseUrl,
        temperature: 0.7,
        maxTokens: spec.maxTokens,
        hasApiKey: true,
        group: "订阅直登",
        note: `${acc.displayName}${acc.planTier ? ` · ${acc.planTier}` : ""}`,
        status: "active",
        subscriptionProvider: providerId,
        subscriptionAccountId: acc.id,
        updatedAt: acc.updatedAt,
      });
    }
  }
  return out;
}

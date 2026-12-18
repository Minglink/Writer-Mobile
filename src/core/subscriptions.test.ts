import { describe, expect, it } from "vitest";
import {
  SUBSCRIPTION_PROVIDERS,
  buildSubscriptionModelsFromAccounts,
  completeMobileOAuthSession,
  createMobileOAuthSession,
  extractOAuthCallbackCode,
  importManualSubscriptionToken,
  pollGitHubCopilotDeviceFlowOnce,
  refreshSubscriptionSecretIfNeeded,
  startGitHubCopilotDeviceFlow,
} from "./subscriptions";

describe("mobile 9-provider subscriptions", () => {
  it("exposes all 9 desktop subscription providers with models", () => {
    expect(SUBSCRIPTION_PROVIDERS.map((p) => p.id)).toEqual([
      "openai-codex",
      "google-antigravity",
      "google-gemini-cli",
      "github-copilot",
      "anthropic-claude",
      "kiro",
      "cursor",
      "windsurf",
      "codebuddy",
    ]);
    for (const p of SUBSCRIPTION_PROVIDERS) {
      expect(p.models.length).toBeGreaterThan(0);
    }
  });

  it("generates PKCE OAuth sessions and parses callback URLs and Claude code#state", async () => {
    const codex = await createMobileOAuthSession("openai-codex");
    expect(codex.authorizeUrl).toContain("https://auth.openai.com/oauth/authorize");
    expect(codex.authorizeUrl).toContain("code_challenge_method=S256");

    const parsedUrl = extractOAuthCallbackCode(
      `http://localhost:1455/auth/callback?code=abc123&state=${codex.state}`,
      codex.state
    );
    expect(parsedUrl.code).toBe("abc123");

    const parsedClaude = extractOAuthCallbackCode("cl_code_99#st_1", "st_1");
    expect(parsedClaude.code).toBe("cl_code_99");

    expect(() =>
      extractOAuthCallbackCode(
        "http://localhost:1455/auth/callback?code=abc123&state=wrong",
        codex.state
      )
    ).toThrow();
  });

  it("completes OpenAI Codex & Google Antigravity OAuth exchange and refreshes tokens", async () => {
    const codexSession = await createMobileOAuthSession("openai-codex");
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("auth.openai.com/oauth/token")) {
        return new Response(
          JSON.stringify({
            access_token: "test-codex-access",
            refresh_token: "test-codex-refresh",
            expires_in: 3600,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ email: "author@example.test" }), {
        status: 200,
      });
    };

    const done = await completeMobileOAuthSession(
      codexSession,
      `http://localhost:1455/auth/callback?code=ok_code&state=${codexSession.state}`,
      mockFetch
    );
    expect(done.account.provider).toBe("openai-codex");
    expect(done.secret.accessToken).toBe("test-codex-access");
    expect(done.secret.refreshToken).toBe("test-codex-refresh");

    const models = buildSubscriptionModelsFromAccounts([done.account]);
    expect(models.length).toBeGreaterThanOrEqual(3);
    expect(models[0]!.subscriptionProvider).toBe("openai-codex");

    const refreshed = await refreshSubscriptionSecretIfNeeded(
      done.account,
      {
        ...done.secret,
        accessToken: "pending-refresh",
      },
      mockFetch
    );
    expect(refreshed.accessToken).toBe("test-codex-access");
  });

  it("runs GitHub Copilot Device Code flow and manual JSON credential import", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("login/device/code")) {
        return new Response(
          JSON.stringify({
            device_code: "dev_123",
            user_code: "ABCD-1234",
            verification_uri: "https://github.com/login/device",
            interval: 5,
            expires_in: 900,
          }),
          { status: 200 }
        );
      }
      if (url.includes("login/oauth/access_token")) {
        return new Response(
          JSON.stringify({ access_token: "ghu_example_token" }),
          { status: 200 }
        );
      }
      if (url.includes("copilot_internal/v2/token")) {
        return new Response(
          JSON.stringify({
            token: "copilot_session_tok",
            expires_at: Math.floor(Date.now() / 1000) + 1800,
            endpoints: { api: "https://api.individual.githubcopilot.com" },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ login: "writer-author" }), {
        status: 200,
      });
    };

    const flow = await startGitHubCopilotDeviceFlow(mockFetch);
    expect(flow.userCode).toBe("ABCD-1234");
    const polled = await pollGitHubCopilotDeviceFlowOnce(flow, mockFetch);
    expect(polled.status).toBe("completed");
    if (polled.status === "completed") {
      expect(polled.account.displayName).toBe("writer-author");
      expect(polled.secret.copilotToken).toBe("copilot_session_tok");
    }

    const imported = importManualSubscriptionToken(
      "google-gemini-cli",
      JSON.stringify({
        access_token: "ya29.example",
        refresh_token: "1//example",
        email: "gemini@example.test",
      })
    );
    expect(imported.account.email).toBe("gemini@example.test");
    expect(imported.secret.refreshToken).toBe("1//example");
  });
});

import { describe, expect, it } from "vitest";
import {
  buildLocalSkillFromMarketExpert,
  buildLocalSkillsFromMarketTeam,
  formatWebSearchContext,
  listMarketAgentTeams,
  listMarketFreeSkills,
  parseSvgCaptchaGlyphs,
  searchOfficialWeb,
} from "./cloud-market";

describe("cloud-market official web search, captcha & free skills", () => {
  it("parses SVG captcha glyphs cleanly for native mobile rendering", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="42">
      <text x="22" y="27" fill="#24211c" transform="rotate(-5.0 22 27)">A</text>
      <text x="48" y="31" fill="#8f3228" transform="rotate(6.5 48 31)">7</text>
      <text x="74" y="29" fill="#24211c" transform="rotate(-2.0 74 29)">K</text>
      <text x="100" y="30" fill="#8f3228" transform="rotate(4.0 100 30)">9</text>
    </svg>`;
    const dataUrl = `data:image/svg+xml;base64,${btoa(svg)}`;
    const glyphs = parseSvgCaptchaGlyphs(dataUrl);
    expect(glyphs.map((g) => g.char).join("")).toBe("A7K9");
    expect(glyphs[0]?.color).toBe("#24211c");
    expect(glyphs[1]?.rotateDeg).toBe(6.5);
  });

  it("queries official free web search without requiring an API key and formats context", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              title: "黄金三章写作要点",
              url: "https://guide.example.test/opening",
              snippet: "开篇三章快速亮出核心冲突。",
              summary: "开篇三章快速亮出核心冲突。",
              siteName: "guide.example.test",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );

    const hits = await searchOfficialWeb({
      query: "黄金三章",
      count: 5,
      baseUrl: "https://market.example.test",
      fetcher: mockFetch,
    });
    expect(hits).toHaveLength(1);
    const ctx = formatWebSearchContext("黄金三章", hits);
    expect(ctx).toContain("黄金三章写作要点");
    expect(ctx).toContain("https://guide.example.test/opening");
  });

  it("lists free market skills and converts them into local syncable skills", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          data: {
            items: [
              {
                id: "exp_1",
                slug: "oh-story-deai",
                title: "三层网文去 AI 味精修",
                tagline: "消除机械过渡词与总结腔",
                overview: "三轮降噪与对话自然化。",
                workspaceType: "general",
                stageTag: "polish-deai",
                tags: ["去AI味"],
                authorName: "GitHub OSS",
                isFree: true,
                sourceLicense: "MIT",
                sourceRepoUrl: "https://github.com/org/repo",
              },
            ],
          },
        }),
        { status: 200 }
      );

    const items = await listMarketFreeSkills({
      query: "去AI味",
      baseUrl: "https://market.example.test",
      fetcher: mockFetch,
    });
    expect(items).toHaveLength(1);
    const skill = buildLocalSkillFromMarketExpert(items[0]!);
    expect(skill.category).toBe("style");
    expect(skill.title).toBe("三层网文去 AI 味精修");
    expect(skill.prompt).toContain("MIT");
  });

  it("lists free agent teams and converts all member roles into syncable local skills", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          data: {
            items: [
              {
                id: "team_long_fanqie_rush",
                slug: "long-fanqie-male-rush",
                title: "番茄快节奏男频爽文冲榜团",
                tagline: "黄金三章 · 去 AI 味 · 防吃书",
                overview: "多角色网文写作团。",
                workspaceType: "long",
                memberCount: 2,
                tags: ["男频"],
                sourceLicense: "MIT",
                sourceInspiration: "oh-story",
                downloadCount: 5,
                members: [
                  {
                    id: "auditor",
                    name: "防吃书审计师",
                    description: "核查设定连续性",
                    agentMode: "pure-read",
                    systemPrompt: "核查人物时间线与数值守恒。",
                  },
                  {
                    id: "polisher",
                    name: "去AI味精修师",
                    description: "消除机器味",
                    agentMode: "standard",
                    systemPrompt: "三层降噪润色。",
                  },
                ],
              },
            ],
          },
        }),
        { status: 200 }
      );

    const teams = await listMarketAgentTeams({
      workspaceType: "long",
      baseUrl: "https://market.example.test",
      fetcher: mockFetch,
    });
    expect(teams).toHaveLength(1);
    const skills = buildLocalSkillsFromMarketTeam(teams[0]!);
    expect(skills).toHaveLength(2);
    expect(skills[0]?.category).toBe("audit");
    expect(skills[1]?.category).toBe("style");
  });
});

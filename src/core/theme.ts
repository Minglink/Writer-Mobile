// Exact color derivation and eye-care theme presets matching Desktop Writer (`DESIGN.md` & `design/tokens.md`).

export type AppearanceMode = "system" | "light" | "dark";
export type ColorScheme = "light" | "dark";
export type ThemePresetId = "writer" | "paper" | "ocean" | "eye-care";
export type EditorFontFamilyId = "song" | "kai" | "sans";

export interface ThemeTriplet {
  accent: string;
  background: string;
  foreground: string;
}

export interface ThemePresetDefinition {
  id: ThemePresetId;
  label: string;
  subtitle: string;
  light: ThemeTriplet;
  dark: ThemeTriplet;
}

export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: "writer",
    label: "Writer 书页",
    subtitle: "宣纸微黄护眼 / 松烟暖炭黑",
    light: { accent: "#8B5E34", background: "#F6F1E4", foreground: "#2C2824" },
    dark: { accent: "#C49A6C", background: "#1B1A18", foreground: "#C8C2B6" },
  },
  {
    id: "paper",
    label: "暖纸",
    subtitle: "柔和羊皮暖白 / 深褐夜读",
    light: { accent: "#B5683B", background: "#FBF7EF", foreground: "#2E2823" },
    dark: { accent: "#E49B66", background: "#201C19", foreground: "#F7EFE5" },
  },
  {
    id: "ocean",
    label: "海雾",
    subtitle: "清冽微青纸面 / 深海夜色",
    light: { accent: "#257F8B", background: "#F4FAFA", foreground: "#193135" },
    dark: { accent: "#5CC3CF", background: "#102124", foreground: "#E5F3F4" },
  },
  {
    id: "eye-care",
    label: "豆沙护眼",
    subtitle: "低饱和豆沙绿 / 墨绿暗夜",
    light: { accent: "#2E7048", background: "#CCE8CF", foreground: "#233428" },
    dark: { accent: "#6FBF88", background: "#1B2620", foreground: "#D5E3D7" },
  },
] as const;

export interface AppearanceSettings {
  mode: AppearanceMode;
  presetId: ThemePresetId;
  uiFontSize: number; // 12 - 22 (default 14)
  editorFontSize: number; // 14 - 32 (default 17 on mobile for comfortable reading/writing)
  editorFontFamily: EditorFontFamilyId;
}

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  mode: "light",
  presetId: "writer",
  uiFontSize: 14,
  editorFontSize: 17,
  editorFontFamily: "song",
};

export interface WriterThemeTokens {
  scheme: ColorScheme;
  surfaceMain: string;
  surfaceRaised: string;
  sidebarSurface: string;
  surfaceMuted: string;
  surfaceHover: string;
  surfaceSelected: string;
  themeLineSoft: string;
  themeLine: string;
  textTertiary: string;
  textSecondary: string;
  textPrimary: string;
  accent: string;
  accentSoft: string;
  accentContrast: string;
  neutralSolid: string;
  neutralSolidContrast: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  dangerText: string;
  backdrop: string;
  uiScale: number;
  editorFontSize: number;
  editorFontFamily: string | undefined;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();
}

/** Mixes `fg` into `bg` by `ratio` (0..1), matching `design/tokens.md`. */
export function mixHex(bg: string, fg: string, ratio: number): string {
  const [br, bgG, bb] = hexToRgb(bg);
  const [fr, fgG, fb] = hexToRgb(fg);
  return rgbToHex(
    br + (fr - br) * ratio,
    bgG + (fgG - bgG) * ratio,
    bb + (fb - bb) * ratio
  );
}

function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function resolveEditorFontFamily(
  family: EditorFontFamilyId
): string | undefined {
  if (family === "song") return "serif";
  if (family === "kai") return "serif";
  return undefined;
}

export function resolveThemeTokens(
  settings: AppearanceSettings,
  systemScheme: ColorScheme = "light"
): WriterThemeTokens {
  const scheme: ColorScheme =
    settings.mode === "system" ? systemScheme : settings.mode;
  const preset =
    THEME_PRESETS.find((p) => p.id === settings.presetId) ?? THEME_PRESETS[0];
  const { background: B, foreground: F, accent } = preset[scheme];
  const isDark = scheme === "dark";

  const surfaceRaised = mixHex(B, F, isDark ? 0.055 : 0.018);
  const accentLuminance = relativeLuminance(accent);
  const darkContrast = (accentLuminance + 0.05) / (relativeLuminance("#17191C") + 0.05);
  const lightContrast = 1.05 / (accentLuminance + 0.05);
  const accentContrast = darkContrast > lightContrast ? "#17191C" : "#FFFFFF";

  // Per DESIGN.md: Primary button in light theme uses neutral dark solid; in dark theme uses accent solid.
  const neutralSolid = isDark ? accent : mixHex(B, F, 0.88);
  const neutralSolidContrast = isDark ? accentContrast : B;

  const success = isDark ? "#66B383" : "#40845A";
  const warning = isDark ? "#DFAA53" : "#C28B35";
  const danger = isDark ? "#D9756C" : "#A94F47";

  return {
    scheme,
    surfaceMain: B,
    surfaceRaised,
    sidebarSurface: mixHex(B, F, isDark ? 0.08 : 0.035),
    surfaceMuted: mixHex(B, F, isDark ? 0.09 : 0.045),
    themeLineSoft: mixHex(B, F, isDark ? 0.13 : 0.075),
    surfaceHover: mixHex(B, F, isDark ? 0.14 : 0.085),
    surfaceSelected: mixHex(B, F, isDark ? 0.2 : 0.12),
    themeLine: mixHex(B, F, isDark ? 0.2 : 0.14),
    textTertiary: mixHex(B, F, isDark ? 0.52 : 0.5),
    textSecondary: mixHex(B, F, isDark ? 0.72 : 0.67),
    textPrimary: F,
    accent,
    accentSoft: hexWithAlpha(accent, isDark ? 0.18 : 0.12),
    accentContrast,
    neutralSolid,
    neutralSolidContrast,
    success,
    successSoft: hexWithAlpha(success, isDark ? 0.18 : 0.12),
    warning,
    warningSoft: hexWithAlpha(warning, isDark ? 0.18 : 0.12),
    danger,
    dangerSoft: hexWithAlpha(danger, isDark ? 0.18 : 0.12),
    dangerText: isDark ? "#EA928A" : "#8F3E37",
    backdrop: isDark ? "rgba(0, 0, 0, 0.62)" : "rgba(32, 28, 24, 0.42)",
    uiScale: Math.max(12, Math.min(22, settings.uiFontSize)) / 14,
    editorFontSize: Math.max(14, Math.min(32, settings.editorFontSize)),
    editorFontFamily: resolveEditorFontFamily(settings.editorFontFamily),
  };
}

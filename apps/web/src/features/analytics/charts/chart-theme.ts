import type { VizThemeColors } from "#/lib/theme-colors";

export type AnalyticsChartTheme = {
  accent: string;
  accentSoft: string;
  secondary: string;
  tertiary: string;
  pass: string;
  fail: string;
  warn: string;
  info: string;
  muted: string;
  text: string;
  split: string;
  neutrals: string[];
};

export function analyticsChartTheme(colors: VizThemeColors): AnalyticsChartTheme {
  const dark = colors.mode === "dark";
  return {
    accent: colors.accent || (dark ? "#2dd4bf" : "#0d9488"),
    accentSoft: dark ? "#5eead4" : "#14b8a6",
    secondary: dark ? "#818cf8" : "#4f46e5",
    tertiary: dark ? "#fb7185" : "#e11d48",
    pass: dark ? "#34d399" : "#059669",
    fail: dark ? "#f87171" : "#dc2626",
    warn: dark ? "#fbbf24" : "#d97706",
    info: dark ? "#60a5fa" : "#2563eb",
    muted: colors.textSecondary,
    text: colors.text,
    split: dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)",
    neutrals: dark
      ? ["#2dd4bf", "#818cf8", "#fb7185", "#fbbf24", "#60a5fa", "#a3a3a3"]
      : ["#0d9488", "#4f46e5", "#e11d48", "#d97706", "#2563eb", "#737373"],
  };
}

export function chartTextStyle(theme: AnalyticsChartTheme) {
  return { color: theme.text };
}

export function chartAxisStyle(theme: AnalyticsChartTheme) {
  return {
    axisLabel: { color: theme.muted, hideOverlap: true },
    axisLine: { lineStyle: { color: theme.split } },
    splitLine: { lineStyle: { color: theme.split } },
  };
}

export function chartLegend(theme: AnalyticsChartTheme, data?: string[]) {
  return {
    ...(data ? { data } : {}),
    bottom: 0,
    textStyle: { color: theme.muted },
  };
}

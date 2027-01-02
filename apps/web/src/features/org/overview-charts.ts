import type { LazyChartOption } from "#/features/analytics/charts/lazy-chart";

const CHART_COLORS = {
  accent: "#2dd4bf",
  accentSoft: "#5eead4",
  pass: "#34d399",
  fail: "#f87171",
  neutral: "#a3a3a3",
  pending: "#fbbf24",
  high: "#f87171",
  medium: "#fbbf24",
  low: "#60a5fa",
  secondary: "#818cf8",
  tertiary: "#fb7185",
  text: "#d4d4d8",
  muted: "#a1a1aa",
  split: "rgba(255,255,255,0.08)",
};

function baseTextStyle() {
  return { color: CHART_COLORS.text };
}

function axisStyle() {
  return {
    axisLabel: { color: CHART_COLORS.muted, hideOverlap: true },
    axisLine: { lineStyle: { color: CHART_COLORS.split } },
    splitLine: { lineStyle: { color: CHART_COLORS.split } },
  };
}

export type ActivityPoint = {
  date: string;
  prsOpened: number;
  prsMerged: number;
  aiReviews: number;
};

export function prActivityOption(points: ActivityPoint[]): LazyChartOption {
  return {
    color: [CHART_COLORS.accent, CHART_COLORS.secondary, CHART_COLORS.tertiary],
    textStyle: baseTextStyle(),
    tooltip: { trigger: "axis" },
    legend: {
      data: ["PRs opened", "PRs merged", "AI reviews"],
      bottom: 0,
      textStyle: { color: CHART_COLORS.muted },
    },
    grid: { left: 40, right: 16, top: 20, bottom: 56 },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      ...axisStyle(),
    },
    yAxis: { type: "value", minInterval: 1, ...axisStyle() },
    series: [
      {
        name: "PRs opened",
        type: "line",
        smooth: true,
        areaStyle: { opacity: 0.12 },
        data: points.map((point) => point.prsOpened),
      },
      {
        name: "PRs merged",
        type: "line",
        smooth: true,
        areaStyle: { opacity: 0.1 },
        data: points.map((point) => point.prsMerged),
      },
      {
        name: "AI reviews",
        type: "line",
        smooth: true,
        data: points.map((point) => point.aiReviews),
      },
    ],
  };
}

export type VerdictCount = {
  outcome: string;
  count: number;
};

export function aiVerdictsOption(rows: VerdictCount[]): LazyChartOption {
  const colors: Record<string, string> = {
    success: CHART_COLORS.pass,
    failure: CHART_COLORS.fail,
    neutral: CHART_COLORS.neutral,
    cancelled: CHART_COLORS.pending,
    unknown: CHART_COLORS.muted,
  };
  return {
    color: rows.map((row) => colors[row.outcome] ?? CHART_COLORS.accent),
    textStyle: baseTextStyle(),
    tooltip: { trigger: "item" },
    legend: {
      bottom: 0,
      textStyle: { color: CHART_COLORS.muted },
    },
    series: [
      {
        name: "Verdicts",
        type: "pie",
        radius: ["42%", "68%"],
        center: ["50%", "44%"],
        avoidLabelOverlap: true,
        itemStyle: { borderRadius: 4, borderColor: "transparent", borderWidth: 2 },
        label: { color: CHART_COLORS.text, show: true },
        labelLine: { show: true },
        data: rows.map((row) => ({
          name: labelOutcome(row.outcome),
          value: row.count,
        })),
      },
    ],
    // Narrow 1-col tiles clip outer pie leaders; keep the legend and tooltip.
    media: [
      {
        query: { maxWidth: 380 },
        option: {
          series: [
            {
              label: { show: false },
              labelLine: { show: false },
            },
          ],
        },
      },
    ],
  };
}

function labelOutcome(outcome: string): string {
  if (outcome === "success") return "Pass";
  if (outcome === "failure") return "Fail";
  if (outcome === "neutral") return "Neutral";
  if (outcome === "cancelled") return "Cancelled";
  return outcome;
}

export type CiTrendPoint = {
  date: string;
  passed: number;
  failed: number;
  pending: number;
};

export function ciTrendOption(points: CiTrendPoint[]): LazyChartOption {
  return {
    color: [CHART_COLORS.pass, CHART_COLORS.fail, CHART_COLORS.pending],
    textStyle: baseTextStyle(),
    tooltip: { trigger: "axis" },
    legend: {
      data: ["Passed", "Failed", "Pending"],
      bottom: 0,
      textStyle: { color: CHART_COLORS.muted },
    },
    grid: { left: 40, right: 16, top: 20, bottom: 56 },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      ...axisStyle(),
    },
    yAxis: { type: "value", minInterval: 1, ...axisStyle() },
    series: [
      {
        name: "Passed",
        type: "bar",
        stack: "ci",
        data: points.map((point) => point.passed),
      },
      {
        name: "Failed",
        type: "bar",
        stack: "ci",
        data: points.map((point) => point.failed),
      },
      {
        name: "Pending",
        type: "bar",
        stack: "ci",
        data: points.map((point) => point.pending),
      },
    ],
  };
}

export type RepoActivityRow = {
  repoFullName: string;
  prs: number;
  reviews: number;
  findings: number;
};

export function topReposOption(rows: RepoActivityRow[]): LazyChartOption {
  const labels = rows.map((row) => {
    const parts = row.repoFullName.split("/");
    return parts[parts.length - 1] || row.repoFullName;
  });
  return {
    color: [CHART_COLORS.accent, CHART_COLORS.secondary, CHART_COLORS.tertiary],
    textStyle: baseTextStyle(),
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
    legend: {
      data: ["PRs", "AI reviews", "Findings"],
      bottom: 0,
      textStyle: { color: CHART_COLORS.muted },
    },
    grid: { left: 100, right: 16, top: 16, bottom: 56 },
    xAxis: { type: "value", minInterval: 1, ...axisStyle() },
    yAxis: {
      type: "category",
      data: labels,
      axisLabel: { color: CHART_COLORS.muted, width: 88, overflow: "truncate" },
      axisLine: { lineStyle: { color: CHART_COLORS.split } },
    },
    series: [
      { name: "PRs", type: "bar", data: rows.map((row) => row.prs) },
      { name: "AI reviews", type: "bar", data: rows.map((row) => row.reviews) },
      { name: "Findings", type: "bar", data: rows.map((row) => row.findings) },
    ],
  };
}

export type SeverityCount = {
  severity: string;
  count: number;
};

export function findingsSeverityOption(rows: SeverityCount[]): LazyChartOption {
  const order = ["high", "medium", "low"];
  const sorted = [...rows].sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
  const colorMap: Record<string, string> = {
    high: CHART_COLORS.high,
    medium: CHART_COLORS.medium,
    low: CHART_COLORS.low,
  };
  return {
    color: sorted.map((row) => colorMap[row.severity] ?? CHART_COLORS.accent),
    textStyle: baseTextStyle(),
    tooltip: { trigger: "axis" },
    grid: { left: 40, right: 16, top: 20, bottom: 40 },
    xAxis: {
      type: "category",
      data: sorted.map((row) => row.severity),
      ...axisStyle(),
    },
    yAxis: { type: "value", minInterval: 1, ...axisStyle() },
    series: [
      {
        name: "Findings",
        type: "bar",
        barMaxWidth: 48,
        data: sorted.map((row) => row.count),
      },
    ],
  };
}

export type AuthorActivityRow = {
  login: string;
  prs: number;
  reviews: number;
};

export function authorActivityOption(rows: AuthorActivityRow[]): LazyChartOption {
  return {
    color: [CHART_COLORS.accent, CHART_COLORS.secondary],
    textStyle: baseTextStyle(),
    tooltip: { trigger: "axis" },
    legend: {
      data: ["PRs authored", "Reviews"],
      bottom: 0,
      textStyle: { color: CHART_COLORS.muted },
    },
    grid: { left: 40, right: 16, top: 20, bottom: 56 },
    xAxis: {
      type: "category",
      data: rows.map((row) => row.login),
      ...axisStyle(),
    },
    yAxis: { type: "value", minInterval: 1, ...axisStyle() },
    series: [
      { name: "PRs authored", type: "bar", data: rows.map((row) => row.prs) },
      { name: "Reviews", type: "bar", data: rows.map((row) => row.reviews) },
    ],
  };
}

import {
  type AnalyticsChartTheme,
  chartAxisStyle,
  chartLegend,
  chartTextStyle,
} from "./chart-theme";
import type { LazyChartOption } from "./lazy-chart";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function heatmapOption(
  cells: Array<{ weekday: number; hour: number; value: number }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  const hours = Array.from({ length: 24 }, (_, hour) => `${hour}:00`);
  const data = cells.map((cell) => [cell.hour, cell.weekday, cell.value]);
  const max = cells.reduce((current, cell) => Math.max(current, cell.value), 0);
  return {
    textStyle: chartTextStyle(theme),
    tooltip: { position: "top" },
    grid: { left: 48, right: 16, top: 16, bottom: 48 },
    xAxis: {
      type: "category",
      data: hours,
      splitArea: { show: true },
      ...chartAxisStyle(theme),
    },
    yAxis: {
      type: "category",
      data: WEEKDAYS,
      splitArea: { show: true },
      ...chartAxisStyle(theme),
    },
    visualMap: {
      min: 0,
      max: Math.max(max, 1),
      calculable: true,
      orient: "horizontal",
      left: "center",
      bottom: 0,
      textStyle: { color: theme.muted },
      inRange: { color: [theme.split, theme.accent] },
    },
    series: [
      {
        type: "heatmap",
        data,
        emphasis: { itemStyle: { shadowBlur: 6, shadowColor: "rgba(0, 0, 0, 0.2)" } },
      },
    ],
  };
}

export function workloadOption(
  rows: Array<{ login: string; reviews: number; openAssigned: number }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.accent, theme.secondary],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    legend: chartLegend(theme, ["Reviews", "Open assigned"]),
    grid: { left: 48, right: 16, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: rows.map((row) => row.login),
      ...chartAxisStyle(theme),
    },
    yAxis: { type: "value", minInterval: 1, ...chartAxisStyle(theme) },
    series: [
      { name: "Reviews", type: "bar", data: rows.map((row) => row.reviews) },
      { name: "Open assigned", type: "bar", data: rows.map((row) => row.openAssigned) },
    ],
  };
}

export function throughputOption(
  points: Array<{ date: string; opened: number; merged: number; closed: number }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.accent, theme.secondary, theme.tertiary],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    legend: chartLegend(theme, ["Opened", "Merged", "Closed"]),
    grid: { left: 48, right: 16, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      ...chartAxisStyle(theme),
    },
    yAxis: { type: "value", minInterval: 1, ...chartAxisStyle(theme) },
    series: [
      {
        name: "Opened",
        type: "line",
        smooth: true,
        areaStyle: { opacity: 0.08 },
        data: points.map((point) => point.opened),
      },
      {
        name: "Merged",
        type: "line",
        smooth: true,
        areaStyle: { opacity: 0.08 },
        data: points.map((point) => point.merged),
      },
      {
        name: "Closed",
        type: "line",
        smooth: true,
        data: points.map((point) => point.closed),
      },
    ],
  };
}

export function churnOption(
  points: Array<{ date: string; additions: number; deletions: number }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.pass, theme.fail],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    legend: chartLegend(theme, ["Additions", "Deletions"]),
    grid: { left: 48, right: 16, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      ...chartAxisStyle(theme),
    },
    yAxis: { type: "value", minInterval: 1, ...chartAxisStyle(theme) },
    series: [
      {
        name: "Additions",
        type: "bar",
        stack: "churn",
        data: points.map((point) => point.additions),
      },
      {
        name: "Deletions",
        type: "bar",
        stack: "churn",
        data: points.map((point) => point.deletions),
      },
    ],
  };
}

export function ciTrendOption(
  points: Array<{
    date: string;
    successes: number;
    failures: number;
    passRate: number | null;
    avgDurationSeconds: number | null;
  }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.pass, theme.fail, theme.info],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    legend: chartLegend(theme, ["Pass rate", "Successes", "Failures"]),
    grid: { left: 48, right: 48, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      ...chartAxisStyle(theme),
    },
    yAxis: [
      {
        type: "value",
        min: 0,
        max: 1,
        axisLabel: {
          color: theme.muted,
          formatter: (value: number) => `${Math.round(value * 100)}%`,
        },
        splitLine: { lineStyle: { color: theme.split } },
      },
      {
        type: "value",
        minInterval: 1,
        ...chartAxisStyle(theme),
      },
    ],
    series: [
      {
        name: "Pass rate",
        type: "line",
        smooth: true,
        yAxisIndex: 0,
        data: points.map((point) => point.passRate),
      },
      {
        name: "Successes",
        type: "bar",
        yAxisIndex: 1,
        data: points.map((point) => point.successes),
      },
      {
        name: "Failures",
        type: "bar",
        yAxisIndex: 1,
        data: points.map((point) => point.failures),
      },
    ],
  };
}

export function namedCountBarOption(
  rows: Array<{ name: string; count: number }>,
  theme: AnalyticsChartTheme,
  seriesName = "Count",
): LazyChartOption {
  return {
    color: [theme.accent],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    grid: { left: 48, right: 16, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: rows.map((row) => row.name),
      ...chartAxisStyle(theme),
    },
    yAxis: { type: "value", minInterval: 1, ...chartAxisStyle(theme) },
    series: [{ name: seriesName, type: "bar", data: rows.map((row) => row.count) }],
  };
}

export function namedCountPieOption(
  rows: Array<{ name: string; count: number }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: theme.neutrals,
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "item" },
    legend: chartLegend(theme),
    series: [
      {
        type: "pie",
        radius: ["35%", "65%"],
        data: rows.map((row) => ({ name: row.name, value: row.count })),
        label: { color: theme.text },
      },
    ],
  };
}

export function aiUsageOption(
  points: Array<{ date: string; reviews: number; findings: number; costUsd: number }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.accent, theme.warn, theme.secondary],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    legend: chartLegend(theme, ["Reviews", "Findings", "Cost (USD)"]),
    grid: { left: 48, right: 56, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      ...chartAxisStyle(theme),
    },
    yAxis: [
      { type: "value", minInterval: 1, ...chartAxisStyle(theme) },
      {
        type: "value",
        axisLabel: { color: theme.muted, formatter: (value: number) => `$${value}` },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: "Reviews",
        type: "line",
        smooth: true,
        data: points.map((point) => point.reviews),
      },
      {
        name: "Findings",
        type: "line",
        smooth: true,
        data: points.map((point) => point.findings),
      },
      {
        name: "Cost (USD)",
        type: "bar",
        yAxisIndex: 1,
        data: points.map((point) => Number(point.costUsd.toFixed(4))),
      },
    ],
  };
}

export function bugTrendOption(
  points: Array<{ date: string; opened: number; resolved: number }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.fail, theme.pass],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    legend: chartLegend(theme, ["Opened", "Resolved"]),
    grid: { left: 48, right: 16, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: points.map((point) => point.date),
      ...chartAxisStyle(theme),
    },
    yAxis: { type: "value", minInterval: 1, ...chartAxisStyle(theme) },
    series: [
      { name: "Opened", type: "line", smooth: true, data: points.map((point) => point.opened) },
      {
        name: "Resolved",
        type: "line",
        smooth: true,
        data: points.map((point) => point.resolved),
      },
    ],
  };
}

export function contributorOption(
  rows: Array<{
    login: string;
    commits: number;
    prsOpened: number;
    prsMerged: number;
    reviews: number;
  }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.accent, theme.secondary, theme.pass, theme.info],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    legend: chartLegend(theme, ["Commits", "PRs opened", "PRs merged", "Reviews"]),
    grid: { left: 48, right: 16, top: 24, bottom: 72 },
    xAxis: {
      type: "category",
      data: rows.map((row) => row.login),
      ...chartAxisStyle(theme),
    },
    yAxis: { type: "value", minInterval: 1, ...chartAxisStyle(theme) },
    series: [
      { name: "Commits", type: "bar", stack: "activity", data: rows.map((row) => row.commits) },
      {
        name: "PRs opened",
        type: "bar",
        stack: "activity",
        data: rows.map((row) => row.prsOpened),
      },
      {
        name: "PRs merged",
        type: "bar",
        stack: "activity",
        data: rows.map((row) => row.prsMerged),
      },
      { name: "Reviews", type: "bar", stack: "activity", data: rows.map((row) => row.reviews) },
    ],
  };
}

export function workflowDurationOption(
  rows: Array<{ name: string; avgDurationSeconds: number | null }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.warn],
    textStyle: chartTextStyle(theme),
    tooltip: {
      trigger: "axis",
      valueFormatter: (value: number) => `${Math.round(value / 60)}m`,
    },
    grid: { left: 48, right: 16, top: 24, bottom: 96 },
    xAxis: {
      type: "category",
      data: rows.map((row) => row.name),
      axisLabel: { color: theme.muted, hideOverlap: true, rotate: 25 },
      axisLine: { lineStyle: { color: theme.split } },
    },
    yAxis: {
      type: "value",
      ...chartAxisStyle(theme),
      axisLabel: {
        color: theme.muted,
        formatter: (value: number) => `${Math.round(value / 60)}m`,
      },
    },
    series: [
      {
        name: "Avg duration",
        type: "bar",
        data: rows.map((row) => row.avgDurationSeconds ?? 0),
      },
    ],
  };
}

export function repoComparisonOption(
  rows: Array<{ repoFullName: string; prsMerged: number; commits: number; aiReviews: number }>,
  theme: AnalyticsChartTheme,
): LazyChartOption {
  return {
    color: [theme.accent, theme.secondary, theme.tertiary],
    textStyle: chartTextStyle(theme),
    tooltip: { trigger: "axis" },
    legend: chartLegend(theme, ["Merged PRs", "Commits", "AI reviews"]),
    grid: { left: 48, right: 16, top: 24, bottom: 96 },
    xAxis: {
      type: "category",
      data: rows.map((row) => row.repoFullName),
      axisLabel: { color: theme.muted, hideOverlap: true, rotate: 20 },
      axisLine: { lineStyle: { color: theme.split } },
    },
    yAxis: { type: "value", minInterval: 1, ...chartAxisStyle(theme) },
    series: [
      { name: "Merged PRs", type: "bar", data: rows.map((row) => row.prsMerged) },
      { name: "Commits", type: "bar", data: rows.map((row) => row.commits) },
      { name: "AI reviews", type: "bar", data: rows.map((row) => row.aiReviews) },
    ],
  };
}

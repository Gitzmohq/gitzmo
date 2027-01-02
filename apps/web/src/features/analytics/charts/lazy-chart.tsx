import { useEffect, useMemo, useRef, useState } from "react";
import { readVizThemeColors, subscribeThemeChange, type VizThemeColors } from "#/lib/theme-colors";
import { type AnalyticsChartTheme, analyticsChartTheme } from "./chart-theme";

export type LazyChartOption = Record<string, unknown>;

type ChartHandle = {
  setOption: (option: LazyChartOption, opts?: { notMerge?: boolean }) => void;
  resize: () => void;
  dispose: () => void;
};

let echartsLoader: Promise<{
  init: (el: HTMLElement) => ChartHandle;
}> | null = null;

async function loadEcharts() {
  if (!echartsLoader) {
    echartsLoader = (async () => {
      const echarts = await import("echarts/core");
      const { BarChart, HeatmapChart, LineChart, PieChart } = await import("echarts/charts");
      const { GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } = await import(
        "echarts/components"
      );
      const { CanvasRenderer } = await import("echarts/renderers");
      echarts.use([
        BarChart,
        HeatmapChart,
        LineChart,
        PieChart,
        GridComponent,
        LegendComponent,
        TooltipComponent,
        VisualMapComponent,
        CanvasRenderer,
      ]);
      return {
        init: (el: HTMLElement) => echarts.init(el) as unknown as ChartHandle,
      };
    })();
  }
  return echartsLoader;
}

export function useAnalyticsChartTheme(): AnalyticsChartTheme {
  const [colors, setColors] = useState<VizThemeColors>(() =>
    typeof window === "undefined" ? readVizThemeColors() : readVizThemeColors(),
  );

  useEffect(() => {
    const refresh = () => setColors(readVizThemeColors());
    refresh();
    return subscribeThemeChange(refresh);
  }, []);

  return useMemo(() => analyticsChartTheme(colors), [colors]);
}

export function LazyChart(props: {
  option: LazyChartOption;
  height?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ChartHandle | null>(null);
  const optionRef = useRef(props.option);
  const [failed, setFailed] = useState(false);
  const height = props.height ?? 280;
  optionRef.current = props.option;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let observer: ResizeObserver | undefined;

    void loadEcharts()
      .then((echarts) => {
        if (cancelled || !hostRef.current) return;
        const chart = echarts.init(hostRef.current);
        chartRef.current = chart;
        chart.setOption(optionRef.current, { notMerge: true });
        observer = new ResizeObserver(() => {
          window.requestAnimationFrame(() => {
            chart.resize();
          });
        });
        observer.observe(host);
        if (host.parentElement) observer.observe(host.parentElement);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(props.option, { notMerge: true });
    window.requestAnimationFrame(() => {
      chartRef.current?.resize();
    });
  }, [props.option]);

  if (failed) {
    return (
      <p className="muted" role="status">
        Chart failed to load.
      </p>
    );
  }

  return (
    <div
      ref={hostRef}
      className={props.className ?? "analytics-chart"}
      style={{ height, width: "100%" }}
      role="img"
      aria-label={props.ariaLabel ?? "Chart"}
    />
  );
}

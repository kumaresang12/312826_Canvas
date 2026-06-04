import React, { useMemo, useState } from "react";
import {
  FiAlertTriangle,
  FiDatabase,
  FiGitBranch,
  FiGrid,
  FiRefreshCcw,
} from "react-icons/fi";
import { HiSparkles } from "react-icons/hi2";

import {
  ENTERPRISE_MEMORY_OVERVIEW_DATA,
  type EnterpriseMemoryCollectionRow,
  type EnterpriseMemoryOverviewData,
  type EnterpriseMemoryQualitySeries,
  type EnterpriseMemorySubTabId,
  type EnterpriseMemoryTopTabId,
  type EnterpriseMemoryTrendPoint,
} from "./enterpriseMemoryAdminData";

type EnterpriseMemoryAdminDashboardProps = {
  data?: EnterpriseMemoryOverviewData;
};

const SUB_TAB_ICONS: Record<EnterpriseMemorySubTabId, React.ReactNode> = {
  overview: <FiGrid className="h-3.5 w-3.5" aria-hidden />,
  alerts: <FiAlertTriangle className="h-3.5 w-3.5" aria-hidden />,
  collections: <FiDatabase className="h-3.5 w-3.5" aria-hidden />,
  "knowledge-graph": <FiGitBranch className="h-3.5 w-3.5" aria-hidden />,
};

function toneBarClassName(tone: "teal" | "gold") {
  return tone === "gold" ? "bg-brand-gold" : "bg-brand-teal";
}

function buildSmoothPath(segments: Array<{ x: number; y: number }>) {
  if (segments.length === 0) return "";

  let result = `M ${segments[0].x.toFixed(2)} ${segments[0].y.toFixed(2)}`;

  for (let index = 1; index < segments.length; index += 1) {
    const previous = segments[index - 1];
    const current = segments[index];
    const beforePrevious = segments[index - 2] ?? previous;
    const afterCurrent = segments[index + 1] ?? current;

    const controlPoint1X = previous.x + (current.x - beforePrevious.x) / 6;
    const controlPoint1Y = previous.y + (current.y - beforePrevious.y) / 6;
    const controlPoint2X = current.x - (afterCurrent.x - previous.x) / 6;
    const controlPoint2Y = current.y - (afterCurrent.y - previous.y) / 6;

    result += ` C ${controlPoint1X.toFixed(2)} ${controlPoint1Y.toFixed(2)}, ${controlPoint2X.toFixed(2)} ${controlPoint2Y.toFixed(2)}, ${current.x.toFixed(2)} ${current.y.toFixed(2)}`;
  }

  return result;
}

function mapTrendPoints(
  points: EnterpriseMemoryTrendPoint[],
  width: number,
  height: number,
  horizontalPadding: number,
  topPadding: number,
  bottomPadding: number,
) {
  const min = Math.min(...points.map((point) => point.value));
  const max = Math.max(...points.map((point) => point.value));
  const range = Math.max(max - min, 1);
  const xStep = (width - horizontalPadding * 2) / Math.max(points.length - 1, 1);

  return points.map((point, index) => {
    const x = horizontalPadding + index * xStep;
    const y =
      height -
      bottomPadding -
      ((point.value - min) / range) * (height - topPadding - bottomPadding);
    return { ...point, index, x, y, min, max };
  });
}

function FreshnessDonut({
  centerPct,
  segments,
}: {
  centerPct: number;
  segments: EnterpriseMemoryOverviewData["knowledgeFreshness"]["segments"];
}) {
  let cumulativeOffset = 0;

  return (
    <div className="flex items-center gap-5">
      <div className="relative h-[88px] w-[88px] shrink-0">
        <svg viewBox="0 0 42 42" className="h-[88px] w-[88px] -rotate-90" aria-hidden>
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#EEF2F4" strokeWidth="5" />
          {segments.map((segment) => {
            const pct = Math.max(0, Math.min(segment.pct, 100));
            const circle = (
              <circle
                key={segment.id}
                cx="21"
                cy="21"
                r="15.915"
                fill="transparent"
                stroke={segment.color}
                strokeWidth="5"
                strokeDasharray={`${pct} ${100 - pct}`}
                strokeDashoffset={`-${cumulativeOffset}`}
              />
            );
            cumulativeOffset += pct;
            return circle;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-[22px] font-medium leading-none text-text-primary">{centerPct}%</span>
        </div>
      </div>
      <ul className="space-y-2">
        {segments.map((segment) => (
          <li key={segment.id} className="flex items-center gap-2 text-[13px] leading-none text-text-secondary">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: segment.color }} aria-hidden />
            <span>
              {segment.label}: <span className="font-medium text-text-primary">{segment.pct}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrustScoreTrendChart({
  points,
  goalPercent,
}: {
  points: EnterpriseMemoryTrendPoint[];
  goalPercent: number;
}) {
  const width = 420;
  const height = 120;
  const horizontalPadding = 10;
  const topPadding = 12;
  const bottomPadding = 16;

  const chartPoints = mapTrendPoints(points, width, height, horizontalPadding, topPadding, bottomPadding);
  const { min, max } = chartPoints[0] ?? { min: 0, max: 100 };
  const range = Math.max(max - min, 1);
  const goalY =
    height - bottomPadding - ((goalPercent - min) / range) * (height - topPadding - bottomPadding);

  const linePath = buildSmoothPath(chartPoints);
  const firstPoint = chartPoints[0];
  const lastPoint = chartPoints[chartPoints.length - 1];
  const areaBaselineY = height - bottomPadding + 2;
  const areaPath =
    firstPoint && lastPoint
      ? `${linePath} L ${lastPoint.x.toFixed(2)} ${areaBaselineY.toFixed(2)} L ${firstPoint.x.toFixed(2)} ${areaBaselineY.toFixed(2)} Z`
      : "";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-[120px] w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="enterprise-trust-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#46A39B" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#46A39B" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line
        x1={horizontalPadding}
        x2={width - horizontalPadding}
        y1={goalY}
        y2={goalY}
        stroke="#D1D5DB"
        strokeWidth="1"
        strokeDasharray="4 4"
      />
      <text x={width - horizontalPadding - 2} y={goalY - 4} textAnchor="end" className="fill-text-secondary text-[9px]">
        Goal {goalPercent}%
      </text>
      <path d={areaPath} fill="url(#enterprise-trust-fill)" />
      <path d={linePath} fill="none" stroke="#46A39B" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function MultiSeriesLineChart({ series }: { series: EnterpriseMemoryQualitySeries[] }) {
  const width = 420;
  const height = 120;
  const horizontalPadding = 10;
  const topPadding = 12;
  const bottomPadding = 16;

  const allValues = series.flatMap((item) => item.points.map((point) => point.value));
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const range = Math.max(max - min, 1);
  const pointCount = series[0]?.points.length ?? 1;
  const xStep = (width - horizontalPadding * 2) / Math.max(pointCount - 1, 1);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4">
        {series.map((item) => (
          <span key={item.id} className="inline-flex items-center gap-1.5 text-[12px] text-text-secondary">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} aria-hidden />
            {item.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[120px] w-full" preserveAspectRatio="none">
        {series.map((item) => {
          const chartPoints = item.points.map((point, index) => {
            const x = horizontalPadding + index * xStep;
            const y =
              height -
              bottomPadding -
              ((point.value - min) / range) * (height - topPadding - bottomPadding);
            return { x, y };
          });
          return (
            <path
              key={item.id}
              d={buildSmoothPath(chartPoints)}
              fill="none"
              stroke={item.color}
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    </div>
  );
}

function RiskAreaChart({ points }: { points: EnterpriseMemoryOverviewData["hallucinationRisk"]["trend"] }) {
  const width = 280;
  const height = 48;
  const chartPoints = mapTrendPoints(points, width, height, 4, 6, 8);
  const linePath = buildSmoothPath(chartPoints);
  const firstPoint = chartPoints[0];
  const lastPoint = chartPoints[chartPoints.length - 1];
  const areaBaselineY = height - 8;
  const areaPath =
    firstPoint && lastPoint
      ? `${linePath} L ${lastPoint.x.toFixed(2)} ${areaBaselineY.toFixed(2)} L ${firstPoint.x.toFixed(2)} ${areaBaselineY.toFixed(2)} Z`
      : "";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 h-12 w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id="enterprise-risk-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#C9A227" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#C9A227" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#enterprise-risk-fill)" />
      <path d={linePath} fill="none" stroke="#C9A227" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function IngestionBarChart({ days }: { days: EnterpriseMemoryOverviewData["ingestionThroughput"]["days"] }) {
  const max = Math.max(...days.map((day) => day.value), 1);

  return (
    <div className="mt-3">
      <div className="flex h-[88px] items-end gap-2">
        {days.map((day) => (
          <div key={day.day} className="flex flex-1 flex-col items-center gap-1">
            <div
              className="w-full rounded-sm bg-brand-teal/85"
              style={{ height: `${Math.max((day.value / max) * 100, 8)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-[12px] leading-none text-text-secondary">
        {days.map((day) => (
          <span key={day.day}>{day.day}</span>
        ))}
      </div>
    </div>
  );
}

function DeltaCell({ row }: { row: EnterpriseMemoryCollectionRow }) {
  const isDown = row.deltaDirection === "down";
  const isFlat = row.deltaDirection === "flat";
  const arrow = isFlat ? "↑" : isDown ? "↓" : "↑";
  const colorClass = isDown ? "text-brand-gold" : "text-brand-teal";

  return (
    <span className={`inline-flex items-center gap-0.5 text-[13px] font-medium ${colorClass}`}>
      {arrow} {row.delta7d}
    </span>
  );
}

export function EnterpriseMemoryAdminDashboard({
  data = ENTERPRISE_MEMORY_OVERVIEW_DATA,
}: EnterpriseMemoryAdminDashboardProps) {
  const [activeTopTab, setActiveTopTab] = useState<EnterpriseMemoryTopTabId>("dashboard");
  const [activeSubTab, setActiveSubTab] = useState<EnterpriseMemorySubTabId>("overview");

  const isOverviewActive = activeTopTab === "dashboard" && activeSubTab === "overview";

  const nonOverviewLabel = useMemo(() => {
    if (activeTopTab !== "dashboard") {
      const tab = data.topTabs.find((item) => item.id === activeTopTab);
      return tab?.label ?? "Section";
    }
    const subTab = data.subTabs.find((item) => item.id === activeSubTab);
    return subTab?.label ?? "Section";
  }, [activeSubTab, activeTopTab, data.subTabs, data.topTabs]);

  return (
    <section className="h-full min-h-0 overflow-auto bg-bg-default px-6 py-4">
      <header className="border-b border-border-light pb-4">
        <div className="flex flex-wrap items-center gap-6 border-b border-border-light">
          {data.topTabs.map((tab) => {
            const isActive = tab.id === activeTopTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTopTab(tab.id);
                  if (tab.id !== "dashboard") {
                    setActiveSubTab("overview");
                  }
                }}
                className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2 text-[14px] leading-none transition-colors ${
                  isActive
                    ? "border-brand-teal font-medium text-text-primary"
                    : "border-transparent text-text-secondary hover:text-text-primary"
                }`}
              >
                {tab.showSparkle ? <HiSparkles className="h-3.5 w-3.5 text-brand-teal" aria-hidden /> : null}
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-b border-border-light pb-3">
          {data.subTabs.map((tab) => {
            const isActive = tab.id === activeSubTab;
            const isDisabled = activeTopTab !== "dashboard";
            return (
              <button
                key={tab.id}
                type="button"
                disabled={isDisabled}
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] leading-none transition-colors ${
                  isDisabled
                    ? "cursor-not-allowed text-text-disabled"
                    : isActive
                      ? "bg-bg-muted font-medium text-text-primary"
                      : "text-text-secondary hover:bg-bg-muted/60 hover:text-text-primary"
                }`}
              >
                {SUB_TAB_ICONS[tab.id]}
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[30px] font-medium leading-[1.08] text-text-primary">{data.title}</h2>
            <p className="mt-1 text-[14px] font-normal leading-[1.35] text-text-secondary">{data.subtitle}</p>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-md border border-border-light bg-bg-white px-3 py-2 text-[13px] font-medium text-text-primary hover:bg-bg-muted"
          >
            <FiRefreshCcw className="h-4 w-4" aria-hidden />
            Sync All
          </button>
        </div>
      </header>

      {isOverviewActive ? (
        <div className="mt-4 space-y-4 pb-6">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {data.metrics.map((metric) => (
              <article key={metric.id} className="rounded-lg border border-border-light bg-bg-white px-4 py-3">
                <p className="text-[14px] font-normal leading-[1.2] text-text-secondary">{metric.label}</p>
                <p className="mt-1 text-[41px] font-medium leading-[1] tracking-[-0.01em] text-text-primary">
                  {metric.value}
                </p>
                <p className="mt-2 text-[13px] font-normal leading-[1.2] text-text-secondary">{metric.delta}</p>
              </article>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <article className="rounded-lg border border-border-light bg-bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h3 className="text-[14px] font-medium tracking-[0.14em] text-text-secondary">
                  TRUST SCORE TREND (30D)
                </h3>
                <div className="flex flex-wrap gap-4 text-[12px] leading-none text-text-secondary">
                  <span>
                    Current <span className="font-medium text-text-primary">{data.trustScoreTrendSummary.current}</span>
                  </span>
                  <span>
                    30d avg{" "}
                    <span className="font-medium text-text-primary">{data.trustScoreTrendSummary.average30d}</span>
                  </span>
                  <span>
                    Peak <span className="font-medium text-text-primary">{data.trustScoreTrendSummary.peak}</span>
                  </span>
                </div>
              </div>
              <TrustScoreTrendChart
                points={data.trustScoreTrend}
                goalPercent={data.trustScoreTrendSummary.goalPercent}
              />
            </article>

            <article className="rounded-lg border border-border-light bg-bg-white p-4">
              <h3 className="text-[14px] font-medium tracking-[0.14em] text-text-secondary">
                COLLECTION QUALITY INDEX (30D)
              </h3>
              <MultiSeriesLineChart series={data.collectionQualitySeries} />
            </article>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <article className="rounded-lg border border-border-light bg-bg-white p-4">
              <h3 className="text-[14px] font-medium tracking-[0.14em] text-text-secondary">KNOWLEDGE FRESHNESS</h3>
              <div className="mt-4">
                <FreshnessDonut
                  centerPct={data.knowledgeFreshness.centerPct}
                  segments={data.knowledgeFreshness.segments}
                />
              </div>
              <p className="mt-4 text-[13px] leading-[1.3] text-text-secondary">{data.knowledgeFreshness.footer}</p>
            </article>

            <article className="rounded-lg border border-border-light bg-bg-white p-4">
              <h3 className="text-[14px] font-medium tracking-[0.14em] text-text-secondary">
                HALLUCINATION &amp; PII RISK
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[13px] text-text-secondary">Hallucination rate</p>
                  <p className="mt-1 text-[28px] font-medium leading-none text-brand-gold">
                    {data.hallucinationRisk.hallucinationRate}
                  </p>
                  <p className="mt-1 text-[12px] text-text-secondary">{data.hallucinationRisk.hallucinationDelta}</p>
                </div>
                <div>
                  <p className="text-[13px] text-text-secondary">PII detections</p>
                  <p className="mt-1 text-[28px] font-medium leading-none text-text-primary">
                    {data.hallucinationRisk.piiDetections}
                  </p>
                  <p className="mt-1 text-[12px] text-text-secondary">{data.hallucinationRisk.piiSeverity}</p>
                </div>
              </div>
              <RiskAreaChart points={data.hallucinationRisk.trend} />
            </article>

            <article className="rounded-lg border border-border-light bg-bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[14px] font-medium tracking-[0.14em] text-text-secondary">
                  INGESTION THROUGHPUT (7D)
                </h3>
                <span className="text-[12px] text-text-secondary">{data.ingestionThroughput.totalLabel}</span>
              </div>
              <IngestionBarChart days={data.ingestionThroughput.days} />
            </article>
          </div>

          <article className="rounded-lg border border-border-light bg-bg-white p-4">
            <h3 className="text-[14px] font-medium tracking-[0.14em] text-text-secondary">COLLECTION HEALTH</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border-light text-[12px] uppercase tracking-[0.08em] text-text-secondary">
                    <th className="pb-3 pr-4 font-medium">Name</th>
                    <th className="pb-3 pr-4 font-medium">Documents</th>
                    <th className="pb-3 pr-4 font-medium">Trust</th>
                    <th className="pb-3 pr-4 font-medium">Quality</th>
                    <th className="pb-3 pr-4 font-medium">7d Δ</th>
                    <th className="pb-3 font-medium">Last sync</th>
                  </tr>
                </thead>
                <tbody>
                  {data.collectionHealthTable.map((row) => (
                    <tr key={row.id} className="border-b border-border-light last:border-b-0">
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-2 text-[13px] text-text-primary">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: row.bulletColor }}
                            aria-hidden
                          />
                          {row.name}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-[13px] text-text-secondary">{row.documents}</td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 rounded-full bg-bg-muted">
                            <div
                              className={`h-full rounded-full ${toneBarClassName(row.trustTone)}`}
                              style={{ width: `${row.trust}%` }}
                            />
                          </div>
                          <span className="text-[13px] font-medium text-text-primary">{row.trust}%</span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-[13px] font-medium text-text-primary">{row.quality}%</td>
                      <td className="py-3 pr-4">
                        <DeltaCell row={row} />
                      </td>
                      <td className="py-3 text-[13px] text-text-secondary">{row.lastSync}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </div>
      ) : (
        <div className="mt-6 rounded-lg border border-border-light bg-bg-white p-6 text-body-md text-text-secondary">
          {nonOverviewLabel} view will be plugged in next.
        </div>
      )}
    </section>
  );
}
 
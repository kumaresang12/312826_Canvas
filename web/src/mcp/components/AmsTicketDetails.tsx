import React, { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";

type IncidentActionItem = {
  label: string;
  prompt?: string;
  value?: string;
};

type KnowledgeArticleItem = {
  title: string;
  url?: string;
  summary?: string;
};

type SimilarIncidentItem = {
  incidentId: string;
  priority?: string;
  summary: string;
  closeCode?: string;
  resolution?: string;
  prUrl?: string;
  date?: string;
};

type ProblemRecordItem = {
  problemId: string;
  title: string;
  status?: string;
  url?: string;
};

type ServiceLevelMetric = {
  label?: string;
  percent?: number;
  remainingText?: string;
};

type RelatedIncidentItem = {
  incidentId: string;
  summary: string;
  date?: string;
};

type IncidentStepOutputData = {
  incidentId: string;
  summary: string;
  state?: string;
  priority?: string;
  applicationName?: string;
  category?: string;
  assignmentGroup?: string;
  assignedTo?: string;
  businessService?: string;
  affectedUsers?: string;
  linkedChange?: string;
  firstReported?: string;
  openedAt?: string;
  updatedAt?: string;
  description?: string;
  responseSla?: ServiceLevelMetric;
  resolutionSla?: ServiceLevelMetric;
  relatedIncidents?: RelatedIncidentItem[];
  relatedKnowledgeArticles?: KnowledgeArticleItem[];
  similarResolvedIncidents?: SimilarIncidentItem[];
  relatedProblemRecords?: ProblemRecordItem[];
  actions?: IncidentActionItem[];
};

export interface AmsTicketDetailsPayload {
  title?: string;
  data?: IncidentStepOutputData;
  [key: string]: unknown;
}

function formatHeaderDate(value?: string): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatPercent(value?: number): string | null {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return `${Math.max(0, Math.min(100, value)).toFixed(0)}%`;
}

function clampPercent(value?: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

const SectionShell: React.FC<{
  title: string;
  children: React.ReactNode;
}> = ({ title, children }) => (
  <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-5 py-5 shadow-sm">
    <div className="space-y-4">
      <div className="text-[11px] font-normal uppercase tracking-[0.18em] text-[var(--color-text-secondary)]">
        {title}
      </div>
      {children}
    </div>
  </section>
);

const ContextItem: React.FC<{
  label: string;
  value?: string;
  emptyValue: string;
}> = ({ label, value, emptyValue }) => (
  <div className="min-w-0">
    <div className="text-[12px] font-medium text-[var(--color-text-secondary)]">
      {label}
    </div>
    <div className="mt-1 text-[14px] font-normal text-[var(--color-text-default)]">
      {value ?? emptyValue}
    </div>
  </div>
);

const ServiceLevelBar: React.FC<{
  metric: ServiceLevelMetric;
  fallbackLabel: string;
  emptyValue: string;
}> = ({ metric, fallbackLabel, emptyValue }) => {
  const percent = clampPercent(metric.percent);
  const percentText = formatPercent(metric.percent);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-[13px]">
        <div className="font-medium text-[var(--color-text-secondary)]">
          {metric.label ?? fallbackLabel}
        </div>
        <div className="font-normal text-[var(--color-text-default)]">
          {percentText
            ? `${percentText}${metric.remainingText ? ` · ${metric.remainingText}` : ""}`
            : (metric.remainingText ?? emptyValue)}
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--color-bg-subtle)]">
        <div
          className="h-full rounded-full bg-brand-teal"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
};

export const AmsTicketDetails: React.FC<{
  payload: AmsTicketDetailsPayload;
}> = ({ payload }) => {
  const { t } = useTranslation('mcp');
  const data = payload.data;
  const emptyValue = t('amsTicketDetails?.emptyValue');

  const handleAction = useCallback((action: IncidentActionItem) => {
    const prompt =
      (action.prompt && action.prompt.trim()) || action.value || action.label;
    if (!prompt) return;
    window.dispatchEvent(
      new CustomEvent("send-user-prompt", { detail: { prompt } }),
    );
  }, []);

  if (!data || !data.incidentId || !data.summary) {
    return null;
  }

  const relatedIncidents = useMemo(() => {
    if (
      Array.isArray(data.relatedIncidents) &&
      data.relatedIncidents.length > 0
    ) {
      return data.relatedIncidents;
    }
    if (
      Array.isArray(data.similarResolvedIncidents) &&
      data.similarResolvedIncidents.length > 0
    ) {
      return data.similarResolvedIncidents.map((item) => ({
        incidentId: item.incidentId,
        summary: item.summary,
        date: item.date,
      }));
    }
    return [];
  }, [data.relatedIncidents, data.similarResolvedIncidents]);
  const actions = Array.isArray(data.actions) ? data.actions : [];
  const headerOpenedDate = formatHeaderDate(data.openedAt);
  const statusParts = [
    data.incidentId,
    data.priority,
    data.state,
    data.applicationName,
    headerOpenedDate ? t('amsTicketDetails?.opened', { date: headerOpenedDate }) : null,
  ].filter((part): part is string => Boolean(part && part.trim()));

  return (
    <article className="space-y-4 text-[var(--color-text-default)]">
      <header className="px-0.5">
        <h2 className="text-[15px] font-semibold text-[var(--color-text-default)]">
          {payload.title || t('amsTicketDetails?.title')}
        </h2>
      </header>

      <SectionShell title={t('amsTicketDetails?.sections?.status')}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-[var(--color-text-default)]">
          {statusParts.map((part, index) => (
            <React.Fragment key={`${part}-${index}`}>
              <span className="font-normal">{part}</span>
              {index < statusParts.length - 1 && (
                <span className="text-[var(--color-text-tertiary)]">·</span>
              )}
            </React.Fragment>
          ))}
        </div>
      </SectionShell>

      <SectionShell title={t('amsTicketDetails?.sections?.context')}>
        <div className="grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
          <ContextItem label={t('amsTicketDetails?.fields?.assignmentGroup')} value={data.assignmentGroup} emptyValue={emptyValue} />
          <ContextItem label={t('amsTicketDetails?.fields?.assignee')} value={data.assignedTo} emptyValue={emptyValue} />
          <ContextItem
            label={t('amsTicketDetails?.fields?.businessService')}
            value={data.businessService ?? data.applicationName}
            emptyValue={emptyValue}
          />
          <ContextItem label={t('amsTicketDetails?.fields?.affectedUsers')} value={data.affectedUsers} emptyValue={emptyValue} />
          <ContextItem label={t('amsTicketDetails?.fields?.linkedChange')} value={data.linkedChange} emptyValue={emptyValue} />
          <ContextItem
            label={t('amsTicketDetails?.fields?.firstReported')}
            value={data.firstReported ?? data.openedAt}
            emptyValue={emptyValue}
          />
        </div>
      </SectionShell>

      {data.description && (
        <SectionShell title={t('amsTicketDetails?.sections?.description')}>
          <p className="max-w-none text-[14px] font-normal leading-7 text-[var(--color-text-default)]">
            {data.description}
          </p>
        </SectionShell>
      )}

      {(data.responseSla || data.resolutionSla) && (
        <SectionShell title={t('amsTicketDetails?.sections?.serviceLevel')}>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {data.responseSla && (
              <ServiceLevelBar
                metric={data.responseSla}
                fallbackLabel={t('amsTicketDetails?.sla?.response')}
                emptyValue={emptyValue}
              />
            )}
            {data.resolutionSla && (
              <ServiceLevelBar
                metric={data.resolutionSla}
                fallbackLabel={t('amsTicketDetails?.sla?.resolution')}
                emptyValue={emptyValue}
              />
            )}
          </div>
        </SectionShell>
      )}

      {relatedIncidents.length > 0 && (
        <SectionShell title={t('amsTicketDetails?.sections?.relatedIncidents')}>
          <div className="overflow-hidden rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)]">
            {relatedIncidents.map((incident, index) => (
              <div
                key={`${incident.incidentId}-${index}`}
                className={`grid grid-cols-[144px_1fr_auto] items-center gap-4 px-5 py-4 text-[14px] ${index < relatedIncidents.length - 1 ? "border-b border-[var(--color-border-default)]" : ""}`}
              >
                <div className="text-[var(--color-text-default)]">
                  {incident.incidentId}
                </div>
                <div className="min-w-0 text-[var(--color-text-secondary)]">
                  {incident.summary}
                </div>
                <div className="whitespace-nowrap text-[var(--color-text-tertiary)]">
                  {incident.date ?? emptyValue}
                </div>
              </div>
            ))}
          </div>
        </SectionShell>
      )}

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2 px-0.5">
          {actions.map((action, index) => (
            <button
              key={`${action.label}-${index}`}
              type="button"
              onClick={() => handleAction(action)}
              className="rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-3 py-2 text-sm font-medium text-[var(--color-text-default)] transition-colors hover:bg-[var(--color-bg-hover)]"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </article>
  );
};

export default AmsTicketDetails;

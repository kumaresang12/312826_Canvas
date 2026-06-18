import 'github-markdown-css/github-markdown.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';

import type { VisualizationApiResponse } from '../api/session-api';
import { useBackfillCompletedSteps, useGetAgentPreviewInMarkdown } from '../api/session-api';
import { useTheme } from '../contexts/ThemeProvider';
import {
  useRightPanel,
  useStepProgress,
  useStrategyFlowStore,
  useTabContentStore,
} from '../stores';
import MermaidDiagram from './markdown/MermaidDiagram';
import { splitMarkdownByMermaid } from '../utils/mermaidMarkdown';
import '../styles/PreviewMarkdown.scss';
// interface PreviewStepInMarkdownProps {
//   stepUuid: string;
// }

interface Heading {
  id: string;
  text: string;
  level: number;
}

interface PreviewMarkdownProps {
  chatSessionId?: string;
}

function getMarkdownFromPreviewResponse(
  response: VisualizationApiResponse | null | undefined
): string {
  if (!response || typeof response !== 'object') {
    return '';
  }

  const data = response.data as Record<string, unknown> | undefined;
  const raw = response.raw_output as Record<string, unknown> | undefined;

  const fromData =
    (data?.visualization_output as string) ??
    (data?.markdown as string) ??
    (data?.content as string) ??
    (data?.output as string);
  if (typeof fromData === 'string' && fromData.length > 0) {
    return fromData;
  }

  const result = raw?.result as Record<string, unknown> | undefined;
  const fromRaw =
    (raw?.visualization_output as string) ??
    (raw?.markdown as string) ??
    (raw?.content as string) ??
    (raw?.output as string) ??
    (raw?.step_output as string) ??
    (result?.output as string);
  if (typeof fromRaw === 'string' && fromRaw.length > 0) {
    return fromRaw;
  }

  const fromRoot =
    (response as Record<string, unknown>)?.visualization_output ??
    (response as Record<string, unknown>)?.markdown ??
    (response as Record<string, unknown>)?.content;
  if (typeof fromRoot === 'string' && fromRoot.length > 0) {
    return fromRoot;
  }

  return '';
}


const PreviewMarkdown: React.FC<PreviewMarkdownProps> = ({ chatSessionId }) => {
  const { t } = useTranslation('emptyState');
  const { t: tStatus } = useTranslation('status');
  const { mode } = useTheme();
  const [apiMarkdown, _setApiMarkdown] = useState<VisualizationApiResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isFetchingPreview, setIsFetchingPreview] = useState(false);
  const [noPreview, setNoPreview] = useState(false);
  const lastFetchedStepIdRef = useRef<string | null>(null);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string>('');
  const [isResuming, setIsResuming] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const getAgentPreviewInMarkdown = useGetAgentPreviewInMarkdown();
  const backfillCompletedSteps = useBackfillCompletedSteps();
  const { currentStepId, stepUuidByStepKey, journeyInterrupted, setJourneyInterrupted } = useStepProgress();
  const { activeStepId } = useRightPanel();
  const { document: journeyDocument } = useStrategyFlowStore();
  const getMarkdownPreviewForStep = useTabContentStore((s) => s.getMarkdownPreviewForStep);
  const setMarkdownPreviewForStep = useTabContentStore((s) => s.setMarkdownPreviewForStep);
  const getNoMarkdownPreviewForStep = useTabContentStore((s) => s.getNoMarkdownPreviewForStep);
  const setNoMarkdownPreviewForStep = useTabContentStore((s) => s.setNoMarkdownPreviewForStep);
  const clearMarkdownPreviewForStep = useTabContentStore((s) => s.clearMarkdownPreviewForStep);
  const journeyId = useTabContentStore((s) =>
    chatSessionId ? (s.contentByChatId[chatSessionId]?.journeyId ?? null) : null
  );

  // When user clicks a step in the canvas, use that step's UUID.
  // Fall back to the last completed step UUID from StepProgress when no step is actively selected.
  const selectedStepUuid = useMemo(() => {
    if (!journeyDocument || !activeStepId) return null;
    const step = journeyDocument.steps.find((s) => s.id === activeStepId);
    if (!step) return null;

    const withUuid = step as { stepUuid?: string; stepIndex?: number; order?: number };
    // 1) Prefer UUID stored directly on the step (from API)
    if (withUuid.stepUuid) {
      return withUuid.stepUuid;
    }

    // 2) Fall back to UUID tracked in StepProgressContext using step key (e.g. "step-1")
    const index = withUuid.stepIndex ?? withUuid.order;
    if (index != null) {
      const key = `step-${index}`;
      const fromProgress = stepUuidByStepKey[key];
      if (fromProgress) {
        return fromProgress;
      }
    }

    return null;
  }, [journeyDocument, activeStepId, stepUuidByStepKey]);

  const effectiveStepId = selectedStepUuid || currentStepId || null;

  const markdownContent = useMemo(() => getMarkdownFromPreviewResponse(apiMarkdown), [apiMarkdown]);
  const markdownSegments = useMemo(
    () => splitMarkdownByMermaid(markdownContent),
    [markdownContent]
  );

  useEffect(() => {
    if (!effectiveStepId) {
      _setApiMarkdown(null);
      setNoPreview(false);
      setError(null);
      lastFetchedStepIdRef.current = null;
      return;
    }

    if (!chatSessionId) {
      return;
    }

    const cachedMarkdown = getMarkdownPreviewForStep(chatSessionId, effectiveStepId);
    if (cachedMarkdown) {
      _setApiMarkdown(cachedMarkdown);
      setNoPreview(false);
      setError(null);
      lastFetchedStepIdRef.current = effectiveStepId;
      return;
    }

    const cachedNoPreview = getNoMarkdownPreviewForStep(chatSessionId, effectiveStepId);
    if (cachedNoPreview) {
      _setApiMarkdown(null);
      setNoPreview(true);
      setError(null);
      lastFetchedStepIdRef.current = effectiveStepId;
      return;
    }

    // Avoid refetching the same step repeatedly (prevents infinite loop when the hook function changes identity)
    if (lastFetchedStepIdRef.current === effectiveStepId && (apiMarkdown || noPreview || error)) {
      return;
    }

    lastFetchedStepIdRef.current = effectiveStepId;

    const fetchData = async () => {
      try {
        setIsFetchingPreview(true);
        setError(null);
        setNoPreview(false);
        const markdown = await getAgentPreviewInMarkdown(effectiveStepId);
        _setApiMarkdown(markdown);
        setMarkdownPreviewForStep(chatSessionId, effectiveStepId, markdown);
        setNoMarkdownPreviewForStep(chatSessionId, effectiveStepId, false);
        const content = getMarkdownFromPreviewResponse(markdown);
        if (!content || content.trim().length === 0) {
          setNoPreview(true);
          setNoMarkdownPreviewForStep(chatSessionId, effectiveStepId, true);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : tStatus('preview?.unableToLoadMarkdown');
        // When backend has no markdown visualization for this step, show a friendly empty state
        if (message.toLowerCase().includes('no markdown visualization')) {
          setNoPreview(true);
          setError(null);
          setNoMarkdownPreviewForStep(chatSessionId, effectiveStepId, true);
        } else {
          setError(message);
        }
      } finally {
        setIsFetchingPreview(false);
      }
    };
    fetchData();
  }, [
    effectiveStepId,
    chatSessionId,
    getAgentPreviewInMarkdown,
    getMarkdownPreviewForStep,
    setMarkdownPreviewForStep,
    getNoMarkdownPreviewForStep,
    setNoMarkdownPreviewForStep,
  ]);

  const collectHeadings = useCallback(() => {
    if (!contentRef.current) return;
    const elements =
      contentRef.current.querySelectorAll<HTMLHeadingElement>('h1[id], h2[id], h3[id]');
    const newHeadings: Heading[] = [];
    elements.forEach((elem) => {
      newHeadings.push({
        id: elem.id,
        text: elem.textContent || '',
        level: Number(elem.tagName.substring(1)),
      });
    });
    setHeadings(newHeadings);
  }, []);

  useEffect(() => {
    collectHeadings();
  }, [apiMarkdown, collectHeadings]);

  // ✅ Scroll spy now listens to right section only
  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;

    const handleScroll = () => {
      const scrollPosition = container.scrollTop + 100;
      const containerHeight = container.scrollHeight;
      const visibleHeight = container.clientHeight;
      const isNearBottom = container.scrollTop + visibleHeight >= containerHeight - 20;

      let currentId = '';

      for (const heading of headings) {
        const elem = document.getElementById(heading.id);
        if (elem && elem.offsetTop <= scrollPosition) {
          currentId = heading.id;
        }
      }

      if (isNearBottom && headings.length > 0) {
        currentId = headings[headings.length - 1].id;
      }

      if (currentId !== activeId) {
        setActiveId(currentId);
      }
    };

    container.addEventListener('scroll', handleScroll);
    return () => container.removeEventListener('scroll', handleScroll);
  }, [headings, activeId]);

  const scrollToHeading = (id: string) => {
    const container = contentRef.current;
    const elem = document.getElementById(id);
    if (container && elem) {
      // Calculate the element's position relative to the scrollable container
      const containerRect = container.getBoundingClientRect();
      const elemRect = elem.getBoundingClientRect();
      const relativeTop = elemRect.top - containerRect.top + container.scrollTop;

      container.scrollTo({
        top: relativeTop - 20,
        behavior: 'smooth',
      });
    }
  };

  const handleResume = async () => {
    if (!journeyId || !chatSessionId || isResuming) return;
    setIsResuming(true);
    setResumeError(null);
    try {
      const result = await backfillCompletedSteps(journeyId);

      // Evict cached previews for backfilled steps so they re-fetch from DB
      if (result.backfilled_steps.length > 0 && journeyDocument) {
        for (const step of journeyDocument.steps) {
          const stepWithMeta = step as { step_id?: string; stepUuid?: string };
          if (stepWithMeta.step_id && result.backfilled_steps.includes(stepWithMeta.step_id)) {
            const uuid = stepWithMeta.stepUuid;
            if (uuid) {
              clearMarkdownPreviewForStep(chatSessionId, uuid);
            }
          }
        }
      }

      setJourneyInterrupted(false);

      if (result.remaining_steps.length > 0) {
        window.dispatchEvent(
          new CustomEvent('journey-resume-requested', {
            detail: { step_ids: result.remaining_steps },
          }),
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : tStatus('preview?.failedToResumeJourney');
      setResumeError(msg);
    } finally {
      setIsResuming(false);
    }
  };

  if (isFetchingPreview) {
    return (
      <div className="md-preview-loading">
        <span>{tStatus('preview?.loadingMarkdown')}</span>
      </div>
    );
  }
  if (error) {
    return (
      <div className="md-preview-error">
        <h4>{tStatus('preview?.markdownFailed')}</h4>
        <p>{error}</p>
        <small>{tStatus('preview?.selectAnotherStep')}</small>
      </div>
    );
  }

  const ResumeBanner = journeyInterrupted ? (
    <div className="flex items-start gap-3 rounded-lg border border-yellow-300 bg-yellow-50 px-4 py-3 mb-3 text-sm text-yellow-900">
      <span className="mt-0.5 shrink-0" aria-hidden>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M8 5.5V8.5M8 11H8.0075M14 8C14 11.3137 11.3137 14 8 14C4.68629 14 2 11.3137 2 8C2 4.68629 4.68629 2 8 2C11.3137 2 14 4.68629 14 8Z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </span>
      <div className="flex-1">
        <p className="font-medium">{tStatus('preview?.journeyInterruptedTitle')}</p>
        <p className="mt-0.5 text-yellow-800">{tStatus('preview?.journeyInterruptedMessage')}</p>
        {resumeError && <p className="mt-1 text-red-600 text-xs">{resumeError}</p>}
      </div>
      <button
        onClick={handleResume}
        disabled={isResuming || !journeyId}
        className="shrink-0 rounded-md bg-yellow-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-yellow-800 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isResuming ? tStatus('preview?.resuming') : tStatus('preview?.resumeJourney')}
      </button>
    </div>
  ) : null;

  if (!effectiveStepId || !apiMarkdown) {
    if (noPreview && effectiveStepId) {
      return (
        <div className="flex-1 min-h-0 overflow-auto flex flex-col p-spacing-xxl">
          {ResumeBanner}
          <div className="font-graphik font-normal text-body-sm flex items-center gap-2 rounded-lg border border-accent-gold-light bg-accent-gold-pale px-spacing-md py-spacing-xl text-text-primary w-full justify-center">
            <span className="text-xl leading-none" aria-hidden>
              <svg
                width="18"
                height="18"
                viewBox="0 0 18 18"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <g clipPath="url(#clip0_no_preview_md)">
                  <path
                    d="M9 6.00006L9 9.00006M9 12.0001L8.9925 12.0001M15.75 12.044L15.75 5.95614C15.75 5.69916 15.75 5.57067 15.7121 5.45607C15.6786 5.35469 15.6239 5.26163 15.5515 5.18311C15.4697 5.09436 15.3574 5.03196 15.1328 4.90715L9.58277 1.82382C9.37007 1.70565 9.26372 1.64657 9.15109 1.62341C9.05141 1.6029 8.9486 1.6029 8.84891 1.62341C8.73629 1.64657 8.62993 1.70565 8.41723 1.82382L2.86723 4.90715C2.64259 5.03196 2.53027 5.09436 2.44848 5.18311C2.37612 5.26163 2.32136 5.35469 2.28786 5.45607C2.25 5.57067 2.25 5.69916 2.25 5.95614L2.25 12.044C2.25 12.301 2.25 12.4294 2.28786 12.544C2.32136 12.6454 2.37612 12.7385 2.44848 12.817C2.53027 12.9058 2.64259 12.9682 2.86723 13.093L8.41723 16.1763C8.62993 16.2945 8.73628 16.3535 8.84891 16.3767C8.9486 16.3972 9.05141 16.3972 9.15109 16.3767C9.26372 16.3535 9.37007 16.2945 9.58277 16.1763L15.1328 13.093C15.3574 12.9682 15.4697 12.9058 15.5515 12.817C15.6239 12.7385 15.6786 12.6454 15.7121 12.544C15.75 12.4294 15.75 12.301 15.75 12.044Z"
                    stroke="var(--color-accent-gold)"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
                <defs>
                  <clipPath id="clip0_no_preview_md">
                    <rect
                      width="18"
                      height="18"
                      fill="white"
                      transform="translate(18 18) rotate(-180)"
                    />
                  </clipPath>
                </defs>
              </svg>
            </span>
            <span className="text-base">{t('preview?.noStepPreview')}</span>
          </div>
        </div>
      );
    }
    return (
      <div className="flex-1 min-h-0 overflow-auto flex flex-col p-spacing-xxl">
        {ResumeBanner}
        <div className="flex items-center justify-center flex-1">
          <div className="font-graphik font-normal text-body-sm flex items-center gap-2 rounded-lg border border-accent-gold-light bg-accent-gold-pale px-spacing-md py-spacing-xl text-text-primary w-full justify-center">
            <span className="text-xl leading-none" aria-hidden>
              <svg
                width="18"
                height="18"
                viewBox="0 0 18 18"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <g clipPath="url(#clip0_3401_10797)">
                  <path
                    d="M9 6.00006L9 9.00006M9 12.0001L8.9925 12.0001M15.75 12.044L15.75 5.95614C15.75 5.69916 15.75 5.57067 15.7121 5.45607C15.6786 5.35469 15.6239 5.26163 15.5515 5.18311C15.4697 5.09436 15.3574 5.03196 15.1328 4.90715L9.58277 1.82382C9.37007 1.70565 9.26372 1.64657 9.15109 1.62341C9.05141 1.6029 8.9486 1.6029 8.84891 1.62341C8.73629 1.64657 8.62993 1.70565 8.41723 1.82382L2.86723 4.90715C2.64259 5.03196 2.53027 5.09436 2.44848 5.18311C2.37612 5.26163 2.32136 5.35469 2.28786 5.45607C2.25 5.57067 2.25 5.69916 2.25 5.95614L2.25 12.044C2.25 12.301 2.25 12.4294 2.28786 12.544C2.32136 12.6454 2.37612 12.7385 2.44848 12.817C2.53027 12.9058 2.64259 12.9682 2.86723 13.093L8.41723 16.1763C8.62993 16.2945 8.73628 16.3535 8.84891 16.3767C8.9486 16.3972 9.05141 16.3972 9.15109 16.3767C9.26372 16.3535 9.37007 16.2945 9.58277 16.1763L15.1328 13.093C15.3574 12.9682 15.4697 12.9058 15.5515 12.817C15.6239 12.7385 15.6786 12.6454 15.7121 12.544C15.75 12.4294 15.75 12.301 15.75 12.044Z"
                    stroke="var(--color-accent-gold)"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
                <defs>
                  <clipPath id="clip0_3401_10797">
                    <rect
                      width="18"
                      height="18"
                      fill="white"
                      transform="translate(18 18) rotate(-180)"
                    />
                  </clipPath>
                </defs>
              </svg>
            </span>
            <span className="text-base">
              {effectiveStepId
                ? t('preview?.noStepPreview')
                : tStatus('preview?.noContentYet')}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-hidden px-spacing-md flex flex-col">
      {ResumeBanner}
      <div className="grid grid-cols-12 gap-4 flex-1 min-h-0">
        {/* Sidebar */}
        <aside className="col-span-3 border-r border-border-light pr-4 h-full min-h-0 flex flex-col">
          <div className="md-toc-title">{tStatus('preview?.tableOfContents')}</div>

          <nav className="flex-1 min-h-0 overflow-y-auto">
            <ul className="md-preview-toc-list">
              {headings.map(({ id, text, level }) => (
                <li
                  key={id}
                  className="md-preview-toc-item"
                  style={{ marginLeft: (level - 1) * 16 }}
                >
                  <button
                    onClick={() => scrollToHeading(id)}
                    className={
                      'flex items-center justify-between w-full py-1 text-left md-preview-toc-btn' +
                      (id === activeId ? ' active' : '')
                    }
                  >
                    <span className="truncate">{text}</span>
                    {id === activeId && (
                      <span className="md-preview-toc-arrow">
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M2.6665 7.9601H13.3332M13.3332 7.9601L9.33317 3.98047M13.3332 7.9601L9.33317 11.9397"
                            stroke="var(--color-text-secondary)"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* Main Content (Scrollable) */}
        <main
          ref={contentRef}
          className="col-span-9 pl-4 overflow-y-auto h-full md-preview-markdown markdown-body"
        >
          {markdownSegments.map((segment, index) => {
            if (segment.type === 'mermaid') {
              return (
                <MermaidDiagram
                  key={`mermaid-${index}`}
                  chart={segment.content}
                  theme={mode === 'dark' ? 'dark' : 'default'}
                />
              );
            }

            return (
              <ReactMarkdown
                key={`markdown-${index}`}
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeSanitize, rehypeSlug]}
              >
                {segment.content}
              </ReactMarkdown>
            );
          })}
        </main>
      </div>
    </div>
  );

};

export default PreviewMarkdown;

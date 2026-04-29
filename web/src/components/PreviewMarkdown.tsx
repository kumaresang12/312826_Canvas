import 'github-markdown-css/github-markdown.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';

import type { VisualizationApiResponse } from '../api/session-api';
import { useGetAgentPreviewInMarkdown, useSaveVisualizationByStepId } from '../api/session-api';
import {
  useRightPanel,
  useStepProgress,
  useStrategyFlowStore,
  useTabContentStore,
} from '../stores';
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

loader.config({ monaco });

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
  const [apiMarkdown, _setApiMarkdown] = useState<VisualizationApiResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editedMarkdown, setEditedMarkdown] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [isFetchingPreview, setIsFetchingPreview] = useState(false);
  const [noPreview, setNoPreview] = useState(false);
  const lastFetchedStepIdRef = useRef<string | null>(null);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string>('');

  const getAgentPreviewInMarkdown = useGetAgentPreviewInMarkdown();
  const saveVisualizationByStepId = useSaveVisualizationByStepId();
  const { currentStepId, stepUuidByStepKey } = useStepProgress();
  const { activeStepId } = useRightPanel();
  const { document: journeyDocument } = useStrategyFlowStore();
  const getMarkdownPreviewForStep = useTabContentStore((s) => s.getMarkdownPreviewForStep);
  const setMarkdownPreviewForStep = useTabContentStore((s) => s.setMarkdownPreviewForStep);
  const getNoMarkdownPreviewForStep = useTabContentStore((s) => s.getNoMarkdownPreviewForStep);
  const setNoMarkdownPreviewForStep = useTabContentStore((s) => s.setNoMarkdownPreviewForStep);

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

  useEffect(() => {
    if (!isEditMode) {
      setEditedMarkdown(markdownContent);
    }
  }, [markdownContent, isEditMode]);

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
        const message = err instanceof Error ? err.message : 'Unable to load markdown';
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

  const onEnterEditMode = useCallback(() => {
    setEditedMarkdown(markdownContent);
    setSaveMessage(null);
    setIsEditMode(true);
  }, [markdownContent]);

  const onCancelEdit = useCallback(() => {
    setEditedMarkdown(markdownContent);
    setSaveMessage(null);
    setIsEditMode(false);
  }, [markdownContent]);

  const onSaveEdit = useCallback(async () => {
    if (!apiMarkdown || !effectiveStepId) {
      return;
    }
    setIsSaving(true);
    setSaveMessage(null);

    try {
      const saved = await saveVisualizationByStepId(effectiveStepId, {
        content: editedMarkdown,
        version: Number(apiMarkdown.version ?? 0),
        journey_id: typeof apiMarkdown.journey_id === 'string' ? apiMarkdown.journey_id : undefined,
        message_id: typeof apiMarkdown.message_id === 'string' ? apiMarkdown.message_id : undefined,
      });

      _setApiMarkdown(saved);
      if (chatSessionId) {
        setMarkdownPreviewForStep(chatSessionId, effectiveStepId, saved);
      }

      setIsEditMode(false);
      setSaveMessage('Saved');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save markdown';
      setError(message);
    } finally {
      setIsSaving(false);
    }
  }, [
    apiMarkdown,
    chatSessionId,
    editedMarkdown,
    effectiveStepId,
    saveVisualizationByStepId,
    setMarkdownPreviewForStep,
  ]);

  if (isFetchingPreview) {
    return (
      <div className="md-preview-loading">
        <span>Loading markdown...</span>
      </div>
    );
  }
  if (error) {
    return (
      <div className="md-preview-error">
        <h4>Markdown failed</h4>
        <p>{error}</p>
        <small>Select another step or try again later.</small>
      </div>
    );
  }

  if (!effectiveStepId || !apiMarkdown) {
    if (noPreview && effectiveStepId) {
      return (
        <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-spacing-xxl">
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
            <span className="text-base">No preview found for this step</span>
          </div>
        </div>
      );
    }
    return (
      <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-spacing-xxl">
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
              ? 'No preview found for this step'
              : 'No content has been generated yet'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-hidden px-spacing-md">
      <div className="grid grid-cols-12 gap-4 h-full">
        {/* Sidebar */}
        <aside className="col-span-3 border-r border-border-light pr-4 h-full min-h-0 flex flex-col">
          <div className="md-toc-title">Table of Contents</div>

          {isEditMode && (
            <div className="md-edit-mode-note">Edit mode enabled</div>
          )}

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
          <div className="md-preview-toolbar">
            {!isEditMode ? (
              <button type="button" className="md-preview-btn md-preview-btn-primary" onClick={onEnterEditMode}>
                Edit
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="md-preview-btn md-preview-btn-secondary"
                  onClick={onCancelEdit}
                  disabled={isSaving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="md-preview-btn md-preview-btn-primary"
                  onClick={onSaveEdit}
                  disabled={isSaving}
                >
                  {isSaving ? 'Saving...' : 'Save'}
                </button>
              </>
            )}
          </div>

          {saveMessage ? <div className="md-preview-save-message">{saveMessage}</div> : null}

          {isEditMode ? (
            <div className="md-preview-editor-wrap">
              <Editor
                value={editedMarkdown}
                language="markdown"
                theme="vs-light"
                onChange={(value) => setEditedMarkdown(value ?? '')}
                options={{
                  minimap: { enabled: false },
                  wordWrap: 'on',
                  automaticLayout: true,
                  lineNumbers: 'on',
                  tabSize: 2,
                  fontSize: 14,
                  scrollBeyondLastLine: false,
                }}
              />
            </div>
          ) : (
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize, rehypeSlug]}>
              {markdownContent}
            </ReactMarkdown>
          )}
        </main>
      </div>
    </div>
  );
};

export default PreviewMarkdown;

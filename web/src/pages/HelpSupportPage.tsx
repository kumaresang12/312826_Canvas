import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import {
  LuArrowUpRight,
  LuChevronDown,
  LuChevronUp,
  LuCircleX,
  LuDownload,
  LuLightbulb,
  LuMaximize2,
  LuMinimize2,
  LuPlay,
} from 'react-icons/lu';
import {
  type FaqCategoryId,
  type ResourceCard,
  type SupportTabId,
  useHelpSupportData,
} from './helpSupportData';
import PdfPreview from '../components/PdfPreview';
import { useSupportVideoPreviewStore } from '../stores/supportVideoPreviewStore';
import { downloadFile } from '../utils/downloadFile';

const PptxPreview = lazy(() => import('../components/PptxPreview'));

const PDF_CONTENT_TYPES = new Set(['application/pdf']);
const PPTX_CONTENT_TYPES = new Set([
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const getFileExtension = (value?: string): string => {
  if (!value) {
    return '';
  }

  const normalizedValue = value.split('?')[0].toLowerCase();
  const extensionIndex = normalizedValue.lastIndexOf('.');
  return extensionIndex >= 0 ? normalizedValue.slice(extensionIndex) : '';
};

const getDocumentType = (resource: ResourceCard): 'pdf' | 'pptx' | 'unknown' => {
  const normalizedContentType = resource.contentType?.toLowerCase();
  if (normalizedContentType && PDF_CONTENT_TYPES.has(normalizedContentType)) {
    return 'pdf';
  }

  if (normalizedContentType && PPTX_CONTENT_TYPES.has(normalizedContentType)) {
    return 'pptx';
  }

  const extension =
    getFileExtension(resource.objectKey) ||
    getFileExtension(resource.title) ||
    getFileExtension(resource.previewUrl) ||
    getFileExtension(resource.downloadUrl);

  if (extension === '.pdf') {
    return 'pdf';
  }

  if (extension === '.ppt' || extension === '.pptx') {
    return 'pptx';
  }

  return 'unknown';
};

const HelpSupportPage: React.FC = () => {
  const { t: tDialog } = useTranslation('dialogs');
  const { t: tHelp } = useTranslation('help');
  const [activeTab, setActiveTab] = useState<SupportTabId>('user-guide');
  const [activeFaqCategory, setActiveFaqCategory] = useState<FaqCategoryId>('getting-started');
  const [expandedFaqId, setExpandedFaqId] = useState<string>('getting-started-access');
  const [previewResource, setPreviewResource] = useState<ResourceCard | null>(null);
  const [isPreviewFullscreen, setIsPreviewFullscreen] = useState<boolean>(false);
  const [visibleResourceCount, setVisibleResourceCount] = useState<number>(6);
  const previewDialogRef = useRef<HTMLDivElement>(null);
  const {
    bestPracticesMessage,
    busyResourceId,
    faqCategoryLabels,
    faqContent,
    initialVisibleResourceCount,
    isLoadingAssets,
    openResourcePreview,
    handleResourceDownload,
    supportResources,
    supportTabLabels,
  } = useHelpSupportData();
  const openVideoPreview = useSupportVideoPreviewStore((state) => state.openVideoPreview);

  const resources = supportResources[activeTab] ?? [];
  const faqItems = faqContent[activeFaqCategory];
  const visibleResources = resources.slice(0, visibleResourceCount);
  const hasMoreResources = resources.length > visibleResourceCount;
  const previewResourceDocumentType = previewResource ? getDocumentType(previewResource) : 'unknown';

  useEffect(() => {
    setVisibleResourceCount(initialVisibleResourceCount);
  }, [activeTab, initialVisibleResourceCount]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsPreviewFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (!previewResource) return;

    const handleEscape = (event: KeyboardEvent) => {
      // When fullscreen is active the browser exits it on Escape and fires
      // fullscreenchange, which already resets isPreviewFullscreen. Only close
      // the modal when we are not in fullscreen.
      if (event.key === 'Escape' && !document.fullscreenElement) {
        setPreviewResource(null);
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [previewResource]);

  const togglePreviewFullscreen = () => {
    if (!document.fullscreenElement) {
      previewDialogRef.current?.requestFullscreen();
    } else {
      void document.exitFullscreen();
    }
  };

  const closePreview = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    }
    setPreviewResource(null);
  };

  return (
    <section className="h-full w-full overflow-auto bg-transparent py-5">
      <div className="flex min-h-full w-full flex-col rounded-[28px] border border-[var(--color-border-default)] bg-[var(--color-bg-default)] shadow-[0_18px_60px_rgba(15,23,42,0.06)]">
        <div className="rounded-t-[28px] border-b border-[var(--color-border-light)] bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-bg-default)_94%,white)_0%,color-mix(in_srgb,var(--color-bg-muted)_72%,var(--color-bg-default))_100%)] px-6 py-16 sm:px-10 lg:px-16">
          <div className="mx-auto max-w-[920px] text-center">
            <h1 className="font-['Graphik'] text-[28px] font-[500] leading-[1.15] text-[var(--color-text-primary)] sm:text-[32px]">
              {tHelp('page?.title')}
            </h1>
            <p className="mt-4 text-[15px] leading-6 text-[var(--color-text-secondary)] sm:whitespace-nowrap">
              {tHelp('page?.subtitle')}
            </p>
          </div>
        </div>

        <style>{`
          @keyframes support-banner-marquee {
            0% {
              transform: translateX(0);
            }

            100% {
              transform: translateX(-50%);
            }
          }
        `}</style>

        <div className="border-b border-[var(--color-border-light)] bg-[rgba(70,175,184,0.15)] px-5 py-4 sm:px-8 lg:px-10">
          <div className="flex items-center gap-3 overflow-hidden text-[15px] leading-6 text-[var(--color-text-primary)]">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,#46AFB8_12%,transparent)] text-[#46AFB8]">
              <LuLightbulb className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div
                className="flex w-max whitespace-nowrap"
                style={{ animation: 'support-banner-marquee 24s linear infinite' }}
              >
                <p className="pr-12"><span className="font-bold">{tHelp('page?.bestPracticesLabel')}:</span> {bestPracticesMessage}</p>
                <p className="pr-12" aria-hidden="true">
                  <span className="font-bold">{tHelp('page?.bestPracticesLabel')}:</span> {bestPracticesMessage}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-10 sm:px-8 lg:px-10">
          <section>
            <div className="flex flex-wrap items-center justify-center gap-6 border-b border-[var(--color-border-light)]">
              {supportTabLabels.map((tab) => {
                const isActive = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative pb-4 text-[18px] transition-colors ${
                      isActive
                        ? 'font-medium text-[var(--color-text-primary)]'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full transition-opacity ${
                        isActive ? 'bg-[var(--color-border-focus)] opacity-100' : 'opacity-0'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="max-h-[720px] overflow-y-auto pr-2 pt-9 scrollbar-thin">
              {isLoadingAssets && resources.length === 0 ? (
                <div className="flex min-h-[240px] items-center justify-center px-6 text-center text-[15px] leading-6 text-[var(--color-text-secondary)]">
                  {tHelp('page?.loadingResources')}
                </div>
              ) : null}

              <div className="mx-auto flex max-w-[1068px] flex-wrap justify-center gap-6">
              {visibleResources.map((resource) => (
                <article
                  key={resource.id}
                  className="w-full max-w-[340px] rounded-[18px] p-3 shadow-[0_14px_36px_rgba(15,23,42,0.04)]"
                  style={{
                    border: '1px solid transparent',
                    background:
                      'linear-gradient(var(--color-bg-default), var(--color-bg-default)) padding-box, linear-gradient(180deg, #39BCD0 0%, #6EB792 48%, #D79A23 100%) border-box',
                  }}
                >
                  <div className="overflow-hidden rounded-[14px] border border-[var(--color-border-light)] bg-[var(--color-bg-white)]">
                    {resource.previewKind === 'video' ? (
                      resource.thumbnailUrl || resource.previewUrl ? (
                        <button
                          type="button"
                          aria-label={`Open ${resource.title} preview`}
                          onClick={async () => {
                            try {
                              const hydratedResource = await openResourcePreview(resource);
                              void openVideoPreview(hydratedResource);
                            } catch (error) {
                              console.error('Failed to open help asset preview', error);
                            }
                          }}
                          className="group relative block h-[136px] w-full overflow-hidden bg-[#0f172a] text-left"
                        >
                          {resource.thumbnailUrl ? (
                            <img
                              src={resource.thumbnailUrl}
                              alt=""
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                              loading="lazy"
                            />
                          ) : resource.previewUrl ? (
                            <video
                              src={resource.previewUrl}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                              autoPlay
                              muted
                              loop
                              playsInline
                              preload="metadata"
                            />
                          ) : null}
                          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,23,42,0.06)_0%,rgba(15,23,42,0.3)_100%)]" />
                          <div className="absolute inset-0 flex items-center justify-center">
                            <span className="inline-flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[rgba(166,173,173,0.82)] shadow-[0_18px_48px_rgba(15,23,42,0.24)] transition-transform duration-300 group-hover:scale-[1.04]">
                              <LuPlay className="ml-1 h-9 w-9 fill-white text-white" />
                            </span>
                          </div>
                        </button>
                      ) : (
                        <div className="flex h-[136px] items-center justify-center bg-[linear-gradient(180deg,#f6f9f8_0%,#eef6f4_100%)] px-5 text-center">
                          <div>
                            <p className="text-[15px] font-medium text-[var(--color-text-primary)]">{tHelp('page?.videoUnavailable')}</p>
                            <p className="mt-1 text-[12px] leading-5 text-[var(--color-text-secondary)]">{tHelp('page?.videoUnavailableHint')}</p>
                          </div>
                        </div>
                      )
                    ) : resource.thumbnailUrl ? (
                      <div className="relative h-[136px] overflow-hidden bg-[var(--color-bg-white)]">
                        <img
                          src={resource.thumbnailUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                        {/* <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-end bg-[linear-gradient(180deg,rgba(255,255,255,0.92)_0%,rgba(255,255,255,0)_100%)] px-4 py-3 text-[10px] uppercase tracking-[0.16em] text-[var(--color-text-tertiary)]">
                          Reinvention AI
                        </div> */}
                      </div>
                    ) : resource.previewUrl && getDocumentType(resource) === 'pdf' && !resource.objectKey ? (
                      <div className="relative h-[136px] overflow-hidden bg-[var(--color-bg-white)]">
                        <iframe
                          title={`${resource.title} preview`}
                          src={`${resource.previewUrl}#toolbar=0&navpanes=0&scrollbar=0&page=1&zoom=page-width`}
                          className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[160%] -translate-x-1/2 border-0 bg-white"
                        />
                        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-end bg-[linear-gradient(180deg,rgba(255,255,255,0.92)_0%,rgba(255,255,255,0)_100%)] px-4 py-3 text-[10px] uppercase tracking-[0.16em] text-[var(--color-text-tertiary)]">
                          Reinvention AI
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-[136px] items-stretch">
                        <div className="w-[74px] bg-[linear-gradient(180deg,#60AFA9_0%,#7DBB78_100%)]" />
                        <div className="flex flex-1 flex-col justify-between px-6 py-5">
                          <div className="flex items-center justify-end text-[11px] uppercase tracking-[0.16em] text-[var(--color-text-tertiary)]">
                            Reinvention AI
                          </div>
                          <div className="text-[24px] font-medium text-[var(--color-text-primary)]">
                            {resource.label}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="px-3 pb-2 pt-4">
                    <p className="text-[12px] uppercase tracking-[0.12em] text-[var(--color-text-tertiary)]">
                      {resource.date}
                    </p>
                    <h2 className="mt-2 text-[18px] leading-[1.35] font-medium text-[var(--color-text-primary)]">
                      {resource.title}
                    </h2>
                    <div className="mt-6 flex items-center gap-3 text-[15px] leading-none text-[var(--color-text-secondary)]">
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        disabled={busyResourceId === resource.id || (!resource.previewUrl && !resource.objectKey)}
                        onClick={async () => {
                          try {
                            const hydratedResource = await openResourcePreview(resource);
                            if (resource.previewKind === 'video') {
                              void openVideoPreview(hydratedResource);
                              return;
                            }

                            setPreviewResource(hydratedResource);
                          } catch (error) {
                            console.error('Failed to open help asset preview', error);
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-[10px] px-3 py-2 leading-none transition-colors hover:bg-accent-teal hover:text-white focus-visible:bg-accent-teal focus-visible:text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span>{tHelp('page?.openResource')}</span>
                        <LuArrowUpRight className="h-4 w-4 shrink-0" />
                      </button>
                      <span className="leading-none text-[var(--color-border-default)]">|</span>
                      <button
                        type="button"
                        disabled={busyResourceId === resource.id || (!resource.downloadUrl && !resource.objectKey)}
                        onClick={async () => {
                          try {
                            const downloadUrl = await handleResourceDownload(resource);
                            if (!downloadUrl) {
                              return;
                            }

                            await downloadFile(downloadUrl);
                          } catch (error) {
                            console.error('Failed to download help asset', error);
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-[10px] px-3 py-2 leading-none transition-colors hover:bg-accent-teal hover:text-white focus-visible:bg-accent-teal focus-visible:text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span>{tDialog('helpPreview?.download')}</span>
                        <LuDownload className="h-4 w-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
              </div>

              {!isLoadingAssets && resources.length === 0 ? (
                <div className="flex min-h-[240px] items-center justify-center px-6 text-center text-[15px] leading-6 text-[var(--color-text-secondary)]">
                  {tHelp('page?.noResources')}
                </div>
              ) : null}

              {hasMoreResources ? (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleResourceCount(resources.length)}
                    className="inline-flex items-center justify-center px-2 py-2 text-[18px] font-[500] leading-none text-[var(--color-text-primary)] transition-opacity hover:opacity-75"
                  >
                    {tHelp('page?.showMore')}
                  </button>
                </div>
              ) : null}
            </div>
          </section>

          <section className="pt-16">
            <div className="mx-auto max-w-[720px] text-center">
              <h2 className="font-['Graphik'] text-[28px] font-medium leading-[1.15] text-[var(--color-text-primary)] sm:text-[32px]">
                {tHelp('page?.faqTitle')}
              </h2>
              <p className="mt-3 text-[12px] leading-5 text-[var(--color-text-secondary)] sm:text-[13px]">
                {tHelp('page?.faqSubtitle')}
              </p>
            </div>

            <div className="mx-auto mt-10 grid w-full max-w-[980px] grid-cols-1 overflow-hidden rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-default)] lg:grid-cols-[220px_minmax(0,1fr)]">
              <aside className="border-b border-[var(--color-border-light)] bg-[var(--color-bg-default)] lg:border-b-0 lg:border-r">
                <nav className="flex flex-col">
                  {faqCategoryLabels.map((category) => {
                    const isActive = category.id === activeFaqCategory;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => {
                          setActiveFaqCategory(category.id);
                          setExpandedFaqId(faqContent[category.id][0]?.id ?? '');
                        }}
                        aria-pressed={isActive}
                        className={`w-full border-0 pl-4 pr-3 py-3 text-left text-sm transition-colors duration-200 focus:outline-none ${
                          isActive
                            ? 'bg-[color-mix(in_srgb,var(--color-bg-muted)_78%,var(--color-bg-default))] font-medium text-text-primary'
                            : 'bg-[var(--color-bg-default)] text-text-secondary hover:bg-[color-mix(in_srgb,var(--color-bg-muted)_78%,var(--color-bg-default))] hover:text-text-primary'
                        }`}
                      >
                        <span className="block whitespace-normal break-words">{category.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </aside>

              <div className="p-4 sm:p-5">
                <div className="space-y-3">
                  {faqItems.map((item) => {
                    const isExpanded = item.id === expandedFaqId;
                    return (
                      <div
                        key={item.id}
                        className="overflow-hidden rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)]"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedFaqId(isExpanded ? '' : item.id)}
                          className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left"
                          aria-expanded={isExpanded}
                        >
                          <span className="text-[17px] font-medium text-[var(--color-text-primary)]">
                            {item.question}
                          </span>
                          {isExpanded ? (
                            <LuChevronUp className="h-5 w-5 shrink-0 text-[var(--color-text-secondary)]" />
                          ) : (
                            <LuChevronDown className="h-5 w-5 shrink-0 text-[var(--color-text-secondary)]" />
                          )}
                        </button>
                        {isExpanded ? (
                          <div className="border-t border-[var(--color-border-light)] bg-[color-mix(in_srgb,var(--color-bg-muted)_50%,var(--color-bg-default))] px-5 py-4 text-[15px] leading-7 text-[var(--color-text-secondary)]">
                            {item.answer}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--color-border-light)] px-4 py-5 sm:px-5 lg:col-span-2">
                <p className="text-center text-[16px] leading-7 text-[var(--color-text-secondary)]">
                  {tHelp('page?.contactSupport')}{' '}
                  <a
                    href="mailto:reinvention@accenture.com"
                    className="font-medium text-[var(--color-text-primary)] underline-offset-4 hover:underline"
                  >
                    reinventionai.info@accenture.com
                  </a>
                </p>
              </div>
            </div>
          </section>
        </div>

      </div>

      <div className="px-5 pt-6 sm:px-8 lg:px-10">
        <p className="text-right text-[13px] leading-6 text-[var(--color-text-secondary)]">
          {tHelp('page?.copyright')}
        </p>
      </div>

      {previewResource && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[1400] flex items-center justify-center px-2 py-2 sm:px-4 sm:py-4">
              <div
                className="absolute inset-0 bg-[#0f172a]/40 backdrop-blur-[2px]"
                onClick={closePreview}
              />

              <div
                ref={previewDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="support-resource-preview-title"
                className="relative z-[1401] flex h-[96vh] w-[96vw] max-w-none flex-col overflow-hidden rounded-[24px] border border-[var(--color-border-default)] bg-[var(--color-bg-default)] shadow-[0_24px_80px_rgba(15,23,42,0.2)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--color-border-light)] px-5 py-4 sm:px-6">
                  <div>
                    <p className="text-[12px] uppercase tracking-[0.12em] text-[var(--color-text-tertiary)]">
                      {previewResourceDocumentType === 'pptx' ? tDialog('helpPreview?.presentation') : tDialog('helpPreview?.document')}
                    </p>
                    <h2
                      id="support-resource-preview-title"
                      className="mt-1 text-[22px] font-medium text-[var(--color-text-primary)]"
                    >
                      {previewResource.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-3">
                    {previewResourceDocumentType === 'pdf' && (activeTab === 'user-guide' || activeTab === 'training') ? (
                      <button
                        type="button"
                        aria-label={isPreviewFullscreen ? tDialog('helpPreview?.exitFullscreen') : tDialog('helpPreview?.enterFullscreen')}
                        onClick={togglePreviewFullscreen}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-border-default)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)]"
                      >
                        {isPreviewFullscreen
                          ? <LuMinimize2 className="h-5 w-5" />
                          : <LuMaximize2 className="h-5 w-5" />}
                      </button>
                    ) : null}

                    {previewResource.downloadUrl ? (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!previewResource.downloadUrl) return;
                          await downloadFile(previewResource.downloadUrl);
                        }}
                        className="inline-flex items-center gap-2 rounded-[10px] bg-accent-teal px-4 py-2 text-[14px] font-medium text-white transition-colors hover:bg-accent-teal-hover"
                      >
                        <span>{tDialog('helpPreview?.download')}</span>
                        <LuDownload className="h-4 w-4 shrink-0" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      aria-label={tDialog('helpPreview?.closeAria')}
                      onClick={closePreview}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-border-default)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)]"
                    >
                      <LuCircleX className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-hidden bg-[var(--color-bg-white)]">
                  <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--color-bg-white)]">
                    {previewResource.previewUrl && previewResourceDocumentType === 'pptx' ? (
                      <Suspense
                        fallback={
                          <div className="flex min-h-[70vh] items-center justify-center p-8 text-center text-[16px] leading-7 text-[var(--color-text-secondary)]">
                            {tDialog('helpPreview?.loadingPresentation')}
                          </div>
                        }
                      >
                        <PptxPreview
                          objectKey={previewResource.objectKey}
                          src={previewResource.previewUrl}
                          title={previewResource.title}
                        />
                      </Suspense>
                    ) : previewResource.previewUrl && previewResourceDocumentType === 'pdf' ? (
                      <PdfPreview
                        objectKey={previewResource.objectKey}
                        src={previewResource.previewUrl}
                        title={previewResource.title}
                      />
                    ) : (
                      <div className="flex min-h-[70vh] items-center justify-center p-8 text-center text-[16px] leading-7 text-[var(--color-text-secondary)]">
                        {tHelp('page?.previewUnavailable')}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </section>
  );
};

export default HelpSupportPage;
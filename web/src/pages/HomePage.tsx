import {
  ChatTextArea,
  EllipseLoader,
  Toast,
  Typography,
  type DropdownOption,
} from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import { LuArrowRight, LuArrowUp, LuMic, LuPlus } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

import { useCreateChatSession } from '../api/session-api';
import BrainModelMenu from '../components/BrainModelMenu';
import { useTheme } from '../contexts/ThemeProvider';
import { ROUTE_PATHS } from '../router/routes';
import '../styles/home-page.scss';

import Stars from '/images/stars.svg';

// Tailwind 'md' breakpoint
const BREAKPOINT_MD = 768;

type Feature = { text: string; highlight: string; suffix: string };
type Slide = { key: string; headline: string; features: Feature[] };

const slides: Slide[] = [
  {
    key: 'whats-next',
    headline: "WHAT'S NEXT.",
    features: [
      {
        text: 'Identify the ',
        highlight: 'next best move',
        suffix: ' for your client and account',
      },
      { text: 'Surface ', highlight: 'white-space and growth opportunities', suffix: '' },
      {
        text: 'Identify ',
        highlight: 'next-wave reinvention opportunities',
        suffix: ' in client processes',
      },
    ],
  },
  {
    key: 'future-of-work',
    headline: 'THE FUTURE OF WORK.',
    features: [
      { text: 'Design ', highlight: 'end-to-end solution architectures', suffix: ' in minutes' },
      { text: 'Build ', highlight: 'real applications, AI agents,', suffix: ' and workflows' },
      { text: 'Estimate ', highlight: 'cost, effort, and timelines', suffix: ' with confidence' },
    ],
  },
  {
    key: 'continuously-everywhere',
    headline: 'CONTINUOUSLY. EVERYWHERE.',
    features: [
      {
        text: 'Find other clients ',
        highlight: 'where this solution would deliver',
        suffix: ' value',
      },
      {
        text: 'Standardize this ',
        highlight: 'approach into a',
        suffix: ' reference architecture',
      },
      { text: 'Generate ', highlight: 'client specific narration', suffix: ' or insights' },
    ],
  },
];

const AGENT_OPTIONS: DropdownOption[] = [
  { id: 'Agent', label: 'Agent', value: 'Agent' },
  { id: 'Plan', label: 'Plan', value: 'Plan' },
  { id: 'Ask', label: 'Ask', value: 'Ask' },
];

const HomePage: React.FC = () => {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const itemRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = React.useState(0);
  const [inputValue, setInputValue] = useState('');
  const [homeSelectedFiles, setHomeSelectedFiles] = useState<File[]>([]);
  const [selectedAgent, setSelectedAgent] = useState('Agent');
  const [selectedModel, setSelectedModel] = useState('Auto');
  const [intelligentDigitalBrain, setIntelligentDigitalBrain] = useState(false);
  const [reinventionBrain, setReinventionBrain] = useState(true);
  const [isFullscreenLoading, setIsFullscreenLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<{ title: string; message: string } | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const createChatSession = useCreateChatSession();
  const { mode } = useTheme();

  const handleFileUploadClick = (): void => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const files = Array.from(e.target.files || []);
    setHomeSelectedFiles((prev) => [...prev, ...files]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveFile = (index: number): void => {
    setHomeSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleVoiceButtonClick = (): void => {
    // TODO: Implement voice button click handling.
  };

  const handleSubmit = async (): Promise<void> => {
    const trimmedValue = inputValue.trim();
    const hasContent = trimmedValue || homeSelectedFiles.length > 0;
    if (!hasContent || isFullscreenLoading) {
      return;
    }

    // Clear previous errors
    setErrorMessage(null);
    setIsFullscreenLoading(true);
    setErrorToast(null);
    try {
      // Create chat session (chat session id for URL; project_id kept in state for APIs)
      const response = await createChatSession();

      const hasFiles = homeSelectedFiles.length > 0;
      navigate(`/playground/${response.chat_id}`, {
        state: {
          initialMessage: trimmedValue || undefined,
          initialFiles: hasFiles ? homeSelectedFiles : undefined,
          combinedUserMessage: !!(trimmedValue && hasFiles),
        },
      });
    } catch (error) {
      console.error('Failed to create session:', error);
      // Stop loader and re-enable input
      setIsFullscreenLoading(false);
      // Show inline error message
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to create session. Please try again.'
      );
      setErrorToast({
        title: 'Failed to start session',
        message: 'Unable to create a new session. Please try again.',
      });
    }
    // Note: Don't set isFullscreenLoading to false on success - navigation will unmount component
  };

  /** Build full prompt from carousel card (text + highlight + suffix), same flow as home input submit */
  const getPromptFromFeature = (f: Feature): string => `${f.text}${f.highlight}${f.suffix}`.trim();

  const handleFeatureCardClick = async (feature: Feature): Promise<void> => {
    setIsFullscreenLoading(true);
    setErrorToast(null);
    try {
      const response = await createChatSession();
      const initialMessage = getPromptFromFeature(feature);
      navigate(`/playground/${response.chat_id}`, {
        state: {
          sessionId: response.chat_id,
          initialMessage,
        },
      });
    } catch (error) {
      console.error('Failed to create session:', error);
      setIsFullscreenLoading(false);
      setErrorToast({
        title: 'Failed to start session',
        message: 'Unable to create a new session. Please try again.',
      });
    }
  };

  const setItemRef = (index: number) => (el: HTMLDivElement | null) => {
    itemRefs.current[index] = el;
  };

  const updateActiveSlideOnScroll = React.useCallback(() => {
    const container = trackRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    if (cRect.width <= 0) return;
    const cMid = cRect.left + cRect.width / 2;
    let closestIdx = 0;
    let closestDist = Number.POSITIVE_INFINITY;
    itemRefs.current.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const eMid = r.left + r.width / 2;
      const d = Math.abs(eMid - cMid);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = i;
      }
    });
    setActive(closestIdx);
  }, []);

  const scrollToIndex = (i: number) => {
    const container = trackRef.current;
    const el = itemRefs.current[i];
    if (!container || !el) return;
    const left = el.offsetLeft - (container.clientWidth - el.clientWidth) / 2;
    container.scrollTo({ left, behavior: 'smooth' });
  };

  const goToSlide = (i: number) => {
    if (window.matchMedia(`(min-width: ${BREAKPOINT_MD}px)`).matches) {
      setActive(i);
    } else {
      scrollToIndex(i);
    }
  };

  React.useEffect(() => {
    updateActiveSlideOnScroll();
    const onResize = () => updateActiveSlideOnScroll();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  React.useEffect(() => {
    document.documentElement.classList.add('home-no-scroll');
    document.body.classList.add('home-no-scroll');
    return () => {
      document.documentElement.classList.remove('home-no-scroll');
      document.body.classList.remove('home-no-scroll');
    };
  }, []);

  const current = slides[active];

  return (
    <div className="home-page relative w-full h-full min-h-0 overflow-hidden flex flex-col">
      {isFullscreenLoading && (
        <div
          className="fixed top-0 left-0 w-screen h-screen z-modal flex flex-col items-center justify-center bg-bg-default"
          aria-busy="true"
          role="status"
          aria-label="Creating session..."
        >
          <EllipseLoader />
          <Typography variant="body-lg" className="mt-4">
            Creating session...
          </Typography>
        </div>
      )}
      <div
        className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none z-0"
        aria-hidden="true"
      >
        <img
          src={mode === 'dark' ? '/images/home-bg-dark.svg' : '/images/home-bg.svg'}
          alt=""
          className="max-w-full max-h-full w-auto h-auto object-contain"
        />
      </div>
      <div className="home-main relative z-10 mx-auto max-w-5xl w-full px-0 pb-0 flex-1 flex flex-col justify-center min-h-0">
        <header className="text-left mb-spacing-md sm:mb-spacing-lg">
          <div className="ml-0 pl-0 flex items-end justify-between gap-spacing-md">
            <div className="home-hero-row flex items-end">
              <Typography variant="hero" as="h1" className="font-light leading-none">
                <span className="home-hero-gradient tracking-hero">Reinvent</span>
              </Typography>
              <Typography
                as="p"
                variant="body-lg"
                className="home-hero-subtitle !text-text-primary font-normal whitespace-nowrap"
              >
                {current.headline}
              </Typography>
            </div>
            <button
              type="button"
              className="home-prompt-link text-text-primary hover:text-text-primary inline-flex items-center gap-spacing-xs prompt-lib-text"
              onClick={() => navigate(ROUTE_PATHS.PROMPT_LIBRARY)}
            >
              Prompt Library
              <LuArrowRight
                className="h-4 w-4"
                style={{ color: 'var(--prompt-library-arrow-color)' }}
                aria-hidden="true"
              />
            </button>
          </div>
        </header>

        {/* Carousel: one sheet per slide, with dots at bottom showing number of sheets */}
        <div
          className="flex flex-col mb-spacing-lg sm:mb-spacing-xl"
          aria-label="Features carousel"
        >
          {/* Desktop: single sheet (current slide) as grid */}
          <section
            className="hidden md:grid grid-cols-1 lg:grid-cols-3 gap-spacing-md lg:gap-spacing-lg"
            aria-roledescription="carousel"
            aria-label={`Slide ${active + 1} of ${slides.length}`}
          >
            {current.features.map((f, i) => (
              <FeatureCard
                key={`grid-${current.key}-${i}`}
                {...f}
                onClick={() => handleFeatureCardClick(f)}
              />
            ))}
          </section>

          {/* Mobile: horizontal scroll carousel */}
          <section
            ref={trackRef}
            className="md:hidden w-full flex gap-spacing-sm sm:gap-spacing-md overflow-x-auto px-spacing-sm sm:px-spacing-md snap-x snap-mandatory scroll-smooth
                         [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-roledescription="carousel"
            onScroll={updateActiveSlideOnScroll}
          >
            {slides.map((s, i) => (
              <div
                key={`slide-${s.key}`}
                ref={setItemRef(i)}
                className="snap-center shrink-0 basis-11/12 sm:basis-5/6"
              >
                <div className="grid grid-cols-1 gap-spacing-sm sm:gap-spacing-md">
                  {s.features.map((f, j) => (
                    <FeatureCard
                      key={`m-${s.key}-${j}`}
                      {...f}
                      onClick={() => handleFeatureCardClick(f)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </section>

          {/* Pagination dots: show number of carousel sheets (one dot per slide) */}
          <div className="flex items-center justify-center gap-spacing-xs sm:gap-spacing-sm mt-spacing-md sm:mt-spacing-lg">
            {slides.map((_, i) => (
              <PaginationDot
                key={`dot-${i}`}
                active={i === active}
                onClick={() => goToSlide(i)}
                label={`Go to slide ${i + 1}, ${slides[i].headline}`}
              />
            ))}
          </div>
        </div>

        <div className="home-chat-input relative z-10 mx-auto w-full px-0 flex justify-center">
          <div className="w-full max-w-2xl">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
              onChange={handleFileSelect}
              accept="*/*"
            />
            <ChatTextArea
              stackedLayout
              value={inputValue}
              onChange={(newValue) => {
                setInputValue(newValue);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              onSubmit={handleSubmit}
              disabled={isFullscreenLoading}
              textareaRef={textareaRef}
              placeholder="Ask anything"
              canSubmitWithFilesOnly
              selectedFiles={homeSelectedFiles}
              onRemoveFile={handleRemoveFile}
              disableAuxiliaryControls={false}
              leftButtons={[]}
              leftDropdowns={[
                {
                  label: 'Agent',
                  value: selectedAgent,
                  options: AGENT_OPTIONS,
                  onChange: (value) => setSelectedAgent(value),
                },
                {
                  label: 'Model',
                  value: selectedModel,
                  render: ({ disabled }) => (
                    <BrainModelMenu
                      value={selectedModel}
                      onChange={setSelectedModel}
                      intelligentDigitalBrain={intelligentDigitalBrain}
                      onIntelligentDigitalBrainChange={setIntelligentDigitalBrain}
                      reinventionBrain={reinventionBrain}
                      onReinventionBrainChange={setReinventionBrain}
                      disabled={disabled}
                      className="w-auto"
                      dropdownDirection="auto"
                    />
                  ),
                },
              ]}
              rightButtons={[
                {
                  icon: LuPlus,
                  ariaLabel: 'Attach file',
                  onClick: handleFileUploadClick,
                  className:
                    homeSelectedFiles.length > 0
                      ? '!ring-0 !ring-offset-0 focus:!ring-0 focus:!ring-offset-0 focus-visible:!ring-0 focus-visible:!ring-offset-0'
                      : undefined,
                },
                {
                  icon: LuMic,
                  ariaLabel: 'Voice',
                  onClick: handleVoiceButtonClick,
                },
              ]}
              submitButton={{
                icon: LuArrowUp,
                ariaLabel: 'Send',
              }}
              expandThreshold={60}
              textareaMaxHeight={120}
            />

            {errorMessage && (
              <p className="mt-spacing-sm text-body-sm text-danger text-center" role="alert">
                {errorMessage}
              </p>
            )}
          </div>
        </div>

        {/* Footer – fixed at viewport bottom right */}
        <footer className="fixed bottom-0 right-0 z-10 py-0 px-0">
          <div className="flex justify-end">
            <Typography variant="helper" className="text-text-caption">
              © 2026 Accenture. All rights reserved.
            </Typography>
          </div>
        </footer>

        {/* Error Toast */}
        {errorToast && (
          <Toast
            title={errorToast.title}
            message={errorToast.message}
            variant="error"
            onClose={() => setErrorToast(null)}
          />
        )}
      </div>
    </div>
  );
};

interface FeatureCardProps {
  text: string;
  highlight: string;
  suffix: string;
  onClick?: () => void;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ text, highlight, suffix, onClick }) => {
  return (
    <div className="home-feature-card-wrapper rounded-xl p-spacing-sm">
      <button
        onClick={onClick}
        className="home-feature-card relative h-full rounded-lg w-full transition-all hover:shadow-md"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && onClick) {
            e.preventDefault();
            onClick();
          }
        }}
      >
        <div className="home-feature-card-inner px-spacing-md py-spacing-md sm:px-spacing-lg sm:py-spacing-lg transition-all min-h-[var(--spacing-large)] max-h-[var(--spacing-xlarge)] flex flex-col justify-center">
          <div className="flex items-start gap-[var(--spacing-md)]">
            <img
              src={Stars}
              alt=""
              className="object-contain flex-shrink-0 mt-spacing-xs w-size-32 h-size-32"
              width={32}
              height={32}
            />
            <Typography
              variant="body-lg"
              className="home-feature-card-text !text-text-primary text-left min-w-0 w-[var(--size-feature-card-text-width)] max-w-[var(--size-feature-card-text-width)]"
            >
              {text}
              <span className="font-semibold">{highlight}</span>
              {suffix}
            </Typography>
          </div>
        </div>
      </button>
    </div>
  );
};

function PaginationDot({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'true' : undefined}
      className="home-pagination-dot transition-all duration-300 ease-out"
    />
  );
}

export default HomePage;

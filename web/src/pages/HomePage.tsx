import { ChatTextArea, EllipseLoader, Toast, Typography } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import { LuArrowUp, LuMic, LuPlus } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

import { useCreateProject } from '../api/session-api';

import ReinventBg from '/images/reinvent-bg.png';
import Stars from '/images/stars.svg';

// Tailwind 'md' breakpoint
const BREAKPOINT_MD = 768;

type Feature = { text: string; highlight: string; suffix: string };
type Slide = { key: string; title: string; tagline: string; features: Feature[] };

const slides: Slide[] = [
  {
    key: 'technology',
    title: 'Technology',
    tagline: "SEE WHAT'S NEXT. FIRST.",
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
    key: 'delivery',
    title: 'Delivery',
    tagline: 'THE FUTURE OF WORK, REINVENTED.',
    features: [
      { text: 'Design ', highlight: 'end-to-end solution architectures', suffix: ' in minutes' },
      { text: 'Build ', highlight: 'real applications, AI agents,', suffix: ' and workflows' },
      { text: 'Estimate ', highlight: 'cost, effort, and timelines', suffix: ' with confidence' },
    ],
  },
  {
    key: 'execution',
    title: 'Execution',
    tagline: 'REINVENT CONTINUOUSLY. REINVENT EVERYWHERE.',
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

const HomePage: React.FC = () => {
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const itemRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = React.useState(0);
  const [inputValue, setInputValue] = useState('');
  const [isFullscreenLoading, setIsFullscreenLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<{ title: string; message: string } | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const createProject = useCreateProject();

  const handleAddButtonClick = (): void => {
    // TODO: Implement add button click handling.
  };

  const handleVoiceButtonClick = (): void => {
    // TODO: Implement voice button click handling.
  };

  const handleSubmit = async (): Promise<void> => {
    const trimmedValue = inputValue.trim();
    if (!trimmedValue || isFullscreenLoading) {
      return;
    }

    // Clear previous errors
    setErrorMessage(null);
    setIsFullscreenLoading(true);
    setErrorToast(null);
    try {
      // Create project via API
      const response = await createProject();

      // Only navigate after project_id is received
      // Store message in navigation state (not URL)
      navigate(`/playground/${response.project_id}`, {
        state: { initialMessage: trimmedValue },
      });
    } catch (error) {
      console.error('Failed to create project:', error);
      // Stop loader and re-enable input
      setIsFullscreenLoading(false);
      // Show inline error message
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to create project. Please try again.'
      );
      setErrorToast({
        title: 'Failed to start project',
        message: 'Unable to create a new project. Please try again.',
      });
    }
    // Note: Don't set isFullscreenLoading to false on success - navigation will unmount component
  };

  const handleFeatureCardClick = async (_: Feature): Promise<void> => {
    setIsFullscreenLoading(true);
    setErrorToast(null);
    try {
      // Create project via API
      const response = await createProject();

      // Navigate to playground with project_id (no message for feature card clicks)
      navigate(`/playground/${response.project_id}`);
    } catch (error) {
      console.error('Failed to create project:', error);
      setIsFullscreenLoading(false);
      setErrorToast({
        title: 'Failed to start project',
        message: 'Unable to create a new project. Please try again.',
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

  const current = slides[active];

  return (
    <div className="relative h-full w-full overflow-hidden bg-bg-canvas flex flex-col">
      {isFullscreenLoading && (
        <div
          className="fixed top-0 left-0 w-screen h-screen z-[9999] flex flex-col items-center justify-center"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.4)',
            backdropFilter: 'blur(4px)',
          }}
          aria-busy="true"
          role="status"
          aria-label="Creating project..."
        >
          <EllipseLoader />
          <Typography variant="body-lg" className="mt-4">
            Creating project...
          </Typography>
        </div>
      )}
      <div
        className="pointer-events-none select-none absolute -top-10 left-[48%] w-[38.75rem] md:w-[47.5rem] lg:w-[51.25rem] z-0 opacity-90"
        aria-hidden="true"
      >
        <img src={ReinventBg} alt="" className="w-full h-auto object-contain mix-blend-screen" />
      </div>

      <div className="relative z-10 mx-auto max-w-[62rem] w-full px-4 sm:px-6 pt-4 sm:pt-6 md:pt-8 pb-4 sm:pb-6 flex-1 flex flex-col justify-center min-h-0">
        <header className="text-left mb-8 sm:mb-10">
          <Typography
            variant="hero"
            as="h1"
            className="mb-2 sm:mb-3 ml-0 pl-0 text-3xl sm:text-4xl md:text-5xl lg:text-hero leading-tight sm:leading-[1.1] md:leading-[1.2] font-light"
          >
            <span className="text-text-tertiary tracking-hero">Reinvent </span>
            <span className="bg-accent-teal bg-clip-text text-transparent tracking-hero">
              {current.title}
            </span>
          </Typography>
          <Typography
            variant="subheading"
            className="ml-0 pl-0 text-text-caption uppercase tracking-subheading sm:tracking-subheading text-xs sm:text-sm"
          >
            {current.tagline}
          </Typography>
        </header>

        {/* Desktop Cards Grid */}
        <section className="hidden md:grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 mb-4 sm:mb-6">
          {current.features.map((f, i) => (
            <FeatureCard
              key={`grid-${current.key}-${i}`}
              {...f}
              onClick={() => handleFeatureCardClick(f)}
            />
          ))}
        </section>

        {/* Mobile Carousel */}
        <section
          ref={trackRef}
          className="md:hidden w-full flex gap-3 sm:gap-4 overflow-x-auto px-2 sm:px-4 snap-x snap-mandatory scroll-smooth mb-4 sm:mb-6
                       [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Features carousel"
          onScroll={updateActiveSlideOnScroll}
        >
          {slides.map((s, i) => (
            <div
              key={`slide-${s.key}`}
              ref={setItemRef(i)}
              className="snap-center shrink-0 basis-[85%] sm:basis-[90%]"
            >
              <div className="grid grid-cols-1 gap-3 sm:gap-4">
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

        {/* Pagination Dots */}
        <div className="flex items-center justify-center gap-1.5 sm:gap-2 mb-6 sm:mb-8">
          {slides.map((_, i) => (
            <PaginationDot
              key={`dot-${i}`}
              active={i === active}
              onClick={() => goToSlide(i)}
              label={`Go to ${slides[i].title}`}
            />
          ))}
        </div>
      </div>

      {/* Chat Input */}
      <div className="relative z-10 mx-auto w-full max-w-[52rem] px-4 sm:px-6 pb-4 sm:pb-6">
        <ChatTextArea
          value={inputValue}
          onChange={(newValue) => {
            setInputValue(newValue);
            // Clear error when user starts typing
            if (errorMessage) {
              setErrorMessage(null);
            }
          }}
          onSubmit={handleSubmit}
          disabled={isFullscreenLoading}
          textareaRef={textareaRef}
          placeholder="Ask anything"
          leftButtons={[
            {
              icon: LuPlus,
              ariaLabel: 'Add',
              onClick: handleAddButtonClick,
            },
          ]}
          rightButtons={[
            {
              icon: LuMic,
              ariaLabel: 'Voice',
              onClick: handleVoiceButtonClick,
            },
          ]}
          submitButton={{
            icon: LuArrowUp,
            ariaLabel: 'Send',
            onClick: () => {}, // ChatTextArea handles submit internally via handleSubmitInternal
          }}
          expandThreshold={60}
        />
        {/* Inline error message */}
        {errorMessage && (
          <p className="mt-spacing-sm text-body-sm text-danger text-center" role="alert">
            {errorMessage}
          </p>
        )}
      </div>

      {/* Footer */}
      <footer className="relative z-10 py-2 px-6">
        <div className="mx-auto w-full flex justify-end">
          <Typography variant="helper" className="text-text-caption">
            © 2025 Accenture. All rights reserved.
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
    <button
      onClick={onClick}
      className="relative rounded-2xl border border-accent-teal focus:outline-none focus:ring-2 focus:ring-accent-teal-pale focus:ring-offset-2 w-full transition-all hover:shadow-md"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && onClick) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <div className="rounded-2xl bg-bg-canvas px-4 py-4 sm:px-5 sm:py-6 transition-all min-h-[4rem] max-h-[7rem] flex flex-col justify-center">
        <div className="flex items-start gap-2 sm:gap-3">
          <img
            src={Stars}
            alt=""
            className="w-5 h-5 sm:w-6 sm:h-6 object-contain flex-shrink-0 mt-0.5"
          />
          <Typography
            variant="body-lg"
            className="text-text-tertiary text-left leading-tight sm:leading-relaxed text-xs sm:text-sm md:text-base"
          >
            {text}
            <span className="text-text-primary font-semibold">{highlight}</span>
            {suffix}
          </Typography>
        </div>
      </div>
    </button>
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
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'true' : undefined}
      className={
        active
          ? 'h-2 w-6 rounded-full bg-accent-teal transition-all duration-300 ease-out'
          : 'h-2 w-2 rounded-full bg-pagination-inactive transition-all duration-300 ease-out'
      }
    />
  );
}

export default HomePage;

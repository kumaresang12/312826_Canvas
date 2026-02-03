import { Button, Typography } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import { LuArrowUp, LuMic, LuPlus } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

import { useCreateSession } from '../api/session-api';
import ReinventBg from '/images/reinvent-bg.png';
import Stars from '/images/stars.svg';

const CHAT_ACTION_BUTTON_CLASSES =
  '!h-8 !w-8 sm:!h-9 sm:!w-9 !min-w-0 !p-0 !rounded-full !border !border-border-light !text-text-caption !bg-transparent hover:!bg-none hover:!border-accent-teal hover:!text-accent-teal flex-shrink-0';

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
  const [isLoading, setIsLoading] = useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const createSession = useCreateSession();

  const handleAddButtonClick = (): void => {
    // TODO: Implement add button click handling.
  };

  const handleVoiceButtonClick = (): void => {
    // TODO: Implement voice button click handling.
  };

  const handleSendButtonClick = async (): Promise<void> => {
    await handleSubmit();
  };

  const handleSubmit = async (): Promise<void> => {
    const trimmedValue = inputValue.trim();
    if (!trimmedValue || isLoading) {
      return;
    }

    setIsLoading(true);
    try {
      const response = await createSession(trimmedValue);
      // Navigate to strategy page with session_id
      navigate(
        `/strategy?sessionId=${response.session_id}&initialMessage=${encodeURIComponent(trimmedValue)}`
      );
    } catch (error) {
      console.error('Failed to create session:', error);
      // TODO: Show error message to user
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>): void => {
    const newValue = e.target.value;
    const cursorPosition = e.target.selectionStart;
    setInputValue(newValue);

    // Auto-resize textarea
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const scrollHeight = textareaRef.current.scrollHeight;
      // Max height for 3 rows
      const maxHeight = 72;
      textareaRef.current.style.height = `${Math.min(scrollHeight, maxHeight)}px`;
    }

    // Restore focus and cursor position after state update causes re-render
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(cursorPosition, cursorPosition);
      }
    });
  };

  const handleFeatureCardClick = async (feature: Feature): Promise<void> => {
    const prompt = `${feature.text}${feature.highlight}${feature.suffix}`;
    setInputValue(prompt);

    setTimeout(async () => {
      setIsLoading(true);
      try {
        const response = await createSession(prompt);
        navigate(
          `/strategy?sessionId=${response.session_id}&initialMessage=${encodeURIComponent(prompt)}`
        );
      } catch (error) {
        console.error('Failed to create session:', error);
        // TODO: Show error message to user
      } finally {
        setIsLoading(false);
      }
    }, 0);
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
    <div className="relative h-full w-full overflow-hidden bg-white flex flex-col">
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
        <div
          className={`border border-border-light transition-all ${inputValue.trim() && (inputValue.includes('\n') || inputValue.length > 60) ? 'rounded-2xl' : 'rounded-full'}`}
        >
          <div
            className={`bg-white transition-all ${inputValue.trim() && (inputValue.includes('\n') || inputValue.length > 60) ? 'rounded-2xl px-5 sm:px-6 py-4' : 'rounded-full px-5 sm:px-6 py-3'}`}
          >
            {inputValue.trim() && (inputValue.includes('\n') || inputValue.length > 60) ? (
              <>
                {/* Text Area Row */}
                <div className="w-full">
                  <textarea
                    ref={textareaRef}
                    placeholder="Ask anything"
                    aria-label="Ask anything"
                    value={inputValue}
                    onChange={handleInputChange}
                    onKeyDown={handleInputKeyDown}
                    disabled={isLoading}
                    rows={1}
                    className="!px-0 !py-0 !border-none !bg-transparent !shadow-none focus:!ring-0 focus:!ring-offset-0 placeholder:!text-text-tertiary !text-text-primary !text-[15px] sm:!text-base !font-normal !outline-none !w-full resize-none overflow-hidden leading-[1.5]"
                    style={{ minHeight: '24px' }}
                  />
                </div>

                {/* Buttons Row */}
                <div className="flex items-center justify-between mt-3">
                  <Button
                    variant="outlined"
                    size="sm"
                    aria-label="Add"
                    onClick={handleAddButtonClick}
                    className={CHAT_ACTION_BUTTON_CLASSES}
                  >
                    <LuPlus size={16} className="sm:!w-[18px] sm:!h-[18px]" />
                  </Button>

                  <div className="flex items-center gap-2 sm:gap-3">
                    <Button
                      variant="outlined"
                      size="sm"
                      aria-label="Voice"
                      onClick={handleVoiceButtonClick}
                      className={CHAT_ACTION_BUTTON_CLASSES}
                    >
                      <LuMic size={16} className="sm:!w-[18px] sm:!h-[18px]" />
                    </Button>

                    <Button
                      variant="outlined"
                      size="sm"
                      aria-label="Send"
                      onClick={handleSendButtonClick}
                      disabled={isLoading || !inputValue.trim()}
                      className={CHAT_ACTION_BUTTON_CLASSES}
                    >
                      <LuArrowUp size={16} className="sm:!w-[18px] sm:!h-[18px]" />
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              /* Single Row Layout */
              <div className="flex items-center gap-3 sm:gap-4">
                <Button
                  variant="outlined"
                  size="sm"
                  aria-label="Add"
                  onClick={handleAddButtonClick}
                  className={CHAT_ACTION_BUTTON_CLASSES}
                >
                  <LuPlus size={16} className="sm:!w-[18px] sm:!h-[18px]" />
                </Button>

                <div className="flex-1 min-w-0">
                  <textarea
                    ref={textareaRef}
                    placeholder="Ask anything"
                    aria-label="Ask anything"
                    value={inputValue}
                    onChange={handleInputChange}
                    onKeyDown={handleInputKeyDown}
                    disabled={isLoading}
                    rows={1}
                    className="!px-0 !py-0 !border-none !bg-transparent !shadow-none focus:!ring-0 focus:!ring-offset-0 placeholder:!text-text-tertiary !text-text-primary !text-[15px] sm:!text-base !font-normal !outline-none !w-full resize-none overflow-hidden leading-[1.5]"
                    style={{ minHeight: '24px' }}
                  />
                </div>

                <div className="flex items-center gap-2 sm:gap-3">
                  <Button
                    variant="outlined"
                    size="sm"
                    aria-label="Voice"
                    onClick={handleVoiceButtonClick}
                    className={CHAT_ACTION_BUTTON_CLASSES}
                  >
                    <LuMic size={16} className="sm:!w-[18px] sm:!h-[18px]" />
                  </Button>

                  <Button
                    variant="outlined"
                    size="sm"
                    aria-label="Send"
                    onClick={handleSendButtonClick}
                    disabled={isLoading || !inputValue.trim()}
                    className={CHAT_ACTION_BUTTON_CLASSES}
                  >
                    <LuArrowUp size={16} className="sm:!w-[18px] sm:!h-[18px]" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="relative z-10 py-2 px-6">
        <div className="mx-auto w-full flex justify-end">
          <Typography variant="helper" className="text-text-caption">
            © 2025 Accenture. All rights reserved.
          </Typography>
        </div>
      </footer>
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
      <div className="rounded-2xl bg-white px-4 py-4 sm:px-5 sm:py-6 transition-all min-h-[4rem] max-h-[7rem] flex flex-col justify-center">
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

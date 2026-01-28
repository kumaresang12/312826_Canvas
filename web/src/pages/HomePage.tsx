import React from 'react';
import { LuArrowUp, LuMic, LuPlus } from 'react-icons/lu';

import { Button } from '../../../src/components/Button';
import { Input } from '../../../src/components/Input';
import { Typography } from '../../../src/components/Typography';
import ReinventBg from '/images/reinvent-bg.png';
import Stars from '/images/stars.svg';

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

  const setItemRef = (index: number) => (el: HTMLDivElement | null) => {
    itemRefs.current[index] = el;
  };

  const handleScroll = () => {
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
  };

  const scrollToIndex = (i: number) => {
    const container = trackRef.current;
    const el = itemRefs.current[i];
    if (!container || !el) return;
    const left = el.offsetLeft - (container.clientWidth - el.clientWidth) / 2;
    container.scrollTo({ left, behavior: 'smooth' });
  };

  const goToSlide = (i: number) => {
    if (window.matchMedia('(min-width: 768px)').matches) {
      setActive(i);
    } else {
      scrollToIndex(i);
    }
  };

  React.useEffect(() => {
    handleScroll();
    const onResize = () => handleScroll();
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

      <div className="relative z-10 mx-auto max-w-[62rem] w-full px-4 sm:px-6 pt-16 sm:pt-20 md:pt-24 pb-8 sm:pb-12 flex-grow flex flex-col justify-center">
        <header className="text-left mb-12 sm:mb-16">
          <Typography
            variant="hero"
            as="h1"
            className="mb-3 sm:mb-4 ml-0 pl-0 text-4xl sm:text-5xl md:text-6xl lg:text-hero leading-tight sm:leading-[1.1] md:leading-[5.1rem] font-light"
          >
            <span className="text-text-tertiary tracking-hero">Reinvent </span>
            <span className="bg-accent-teal bg-clip-text text-transparent tracking-hero">
              {current.title}
            </span>
          </Typography>
          <Typography
            variant="subheading"
            className="ml-0 pl-0 text-text-caption uppercase tracking-subheading sm:tracking-subheading text-sm sm:text-base"
          >
            {current.tagline}
          </Typography>
        </header>

        {/* Desktop Cards Grid */}
        <section className="hidden md:grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 mb-6 sm:mb-8">
          {current.features.map((f, i) => (
            <FeatureCard key={`grid-${current.key}-${i}`} {...f} />
          ))}
        </section>

        {/* Mobile Carousel */}
        <section
          ref={trackRef}
          onScroll={handleScroll}
          className="md:hidden w-full flex gap-3 sm:gap-4 overflow-x-auto px-2 sm:px-4 snap-x snap-mandatory scroll-smooth mb-6 sm:mb-8
                     [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Features carousel"
        >
          {slides.map((s, i) => (
            <div
              key={`slide-${s.key}`}
              ref={setItemRef(i)}
              className="snap-center shrink-0 basis-[85%] sm:basis-[90%]"
            >
              <div className="grid grid-cols-1 gap-3 sm:gap-4">
                {s.features.map((f, j) => (
                  <FeatureCard key={`m-${s.key}-${j}`} {...f} />
                ))}
              </div>
            </div>
          ))}
        </section>

        {/* Pagination Dots */}
        <div className="flex items-center justify-center gap-1.5 sm:gap-2 mb-8 sm:mb-12">
          {slides.map((_, i) => (
            <Dot
              key={`dot-${i}`}
              active={i === active}
              onClick={() => goToSlide(i)}
              label={`Go to ${slides[i].title}`}
            />
          ))}
        </div>
      </div>

      {/* Chat Input */}
      <div className="relative z-10 mx-auto w-full max-w-[52rem] px-4 sm:px-6 pb-6 sm:pb-8">
        <div className="rounded-full border border-border-light">
          <div className="flex items-center rounded-full bg-white px-3 sm:px-5 py-2.5 sm:py-3.5">
            <Button
              variant="outlined"
              size="sm"
              aria-label="Add"
              onClick={handleAddButtonClick}
              className="!h-8 !w-8 sm:!h-9 sm:!w-9 !min-w-0 !p-0 !rounded-full !border !border-border-light !text-text-caption !bg-transparent hover:!bg-transparent hover:!border-accent-teal hover:!text-accent-teal flex-shrink-0 mr-2 sm:mr-4"
            >
              <LuPlus size={16} className="sm:!w-[18px] sm:!h-[18px]" />
            </Button>

            <div className="flex-1 min-w-0">
              <Input
                type="text"
                placeholder="Ask anything"
                aria-label="Ask anything"
                className="!h-auto !px-0 !py-0 !border-none !bg-transparent !shadow-none focus:!ring-0 focus:!ring-offset-0 placeholder:!text-text-tertiary !text-text-primary !text-sm sm:!text-[0.9375rem] !font-normal !outline-none !w-full"
              />
            </div>

            <div className="flex items-center gap-1 sm:gap-2 ml-2 sm:ml-4">
              <Button
                variant="outlined"
                size="sm"
                aria-label="Voice"
                onClick={handleVoiceButtonClick}
                className="!h-8 !w-8 sm:!h-9 sm:!w-9 !min-w-0 !p-0 !rounded-full !border !border-border-light !text-text-caption !bg-transparent hover:!bg-transparent hover:!border-accent-teal hover:!text-accent-teal flex-shrink-0"
              >
                <LuMic size={16} className="sm:!w-[18px] sm:!h-[18px]" />
              </Button>

              <Button
                variant="outlined"
                size="sm"
                aria-label="Send"
                onClick={handleSendButtonClick}
                className="!h-8 !w-8 sm:!h-9 sm:!w-9 !min-w-0 !p-0 !rounded-full !border !border-border-light !text-text-caption !bg-transparent hover:!bg-transparent hover:!border-accent-teal hover:!text-accent-teal flex-shrink-0"
              >
                <LuArrowUp size={16} className="sm:!w-[18px] sm:!h-[18px]" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="relative z-10 py-4 px-6">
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
}

const FeatureCard: React.FC<FeatureCardProps> = ({ text, highlight, suffix }) => {
  return (
    <button
      onClick={() => handleFeatureCardClick({ text, highlight, suffix })}
      className="relative rounded-2xl border border-accent-teal focus:outline-none focus:ring-2 focus:ring-accent-teal-pale focus:ring-offset-2 w-full transition-all hover:shadow-md"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleFeatureCardClick({ text, highlight, suffix });
        }
      }}
    >
      <div className="rounded-2xl bg-white px-5 py-8 shadow-[0_1px_3px_rgba(0,0,0,0.05)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.1)] transition-all min-h-[4rem] max-h-[8rem] flex flex-col justify-center">
        <div className="flex items-start gap-2 sm:gap-3">
          <img src={Stars} alt="" className="w-6 h-6 object-contain flex-shrink-0 mt-0.5" />
          <Typography variant="body-lg" className="text-text-tertiary text-left leading-relaxed">
            {text}
            <span className="text-text-primary font-semibold">{highlight}</span>
            {suffix}
          </Typography>
        </div>
      </div>
    </button>
  );
};

function Dot({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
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

// Updated click handlers to include descriptive placeholder functions
const handleAddButtonClick = () => {
  console.log('Add button clicked');
};

const handleVoiceButtonClick = () => {
  console.log('Voice button clicked');
};

const handleSendButtonClick = () => {
  console.log('Send button clicked');
};

const handleFeatureCardClick = (feature: FeatureCardProps) => {
  console.log('Feature card clicked:', feature);
};

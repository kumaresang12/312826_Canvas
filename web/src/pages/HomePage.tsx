import React from 'react';
import { LuArrowUp, LuMic, LuPlus } from 'react-icons/lu';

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
    // Desktop: set state; Mobile: scroll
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
    <div className="relative h-dvh w-full overflow-hidden bg-bg-default flex flex-col justify-center">
      <div
        className="pointer-events-none select-none absolute -top-10 left-[48%] w-[38.75rem] md:w-[47.5rem] lg:w-[51.25rem] z-0 opacity-90"
        aria-hidden="true"
      >
        <img src={ReinventBg} alt="" className="w-full h-auto object-contain mix-blend-screen" />
      </div>

      <div className="relative z-10 mx-auto max-w-[65.625rem] w-full px-6 pt-14 pb-8 flex-grow flex flex-col justify-center">
        <header className="text-left mb-12">
          <Typography variant="hero" as="h1" className="mb-3">
            <span className="text-text-primary">Reinvent </span>
            <span className="bg-hero-gradient bg-clip-text text-transparent">{current.title}</span>
          </Typography>
          <Typography variant="subheading" className="text-text-secondary">
            {current.tagline}
          </Typography>
        </header>

        <section className="hidden md:grid grid-cols-3 gap-6">
          {current.features.map((f, i) => (
            <FeatureCard key={`grid-${current.key}-${i}`} {...f} />
          ))}
        </section>

        <section
          ref={trackRef}
          onScroll={handleScroll}
          className="md:hidden w-full flex gap-4 overflow-x-auto px-4 snap-x snap-mandatory scroll-smooth
                     [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Features carousel"
        >
          {slides.map((s, i) => (
            <div
              key={`slide-${s.key}`}
              ref={setItemRef(i)}
              className="snap-center shrink-0 basis-[90%]"
            >
              <div className="grid grid-cols-1 gap-4">
                {s.features.map((f, j) => (
                  <FeatureCard key={`m-${s.key}-${j}`} {...f} />
                ))}
              </div>
            </div>
          ))}
        </section>

        <div className="mt-6 flex items-center justify-center gap-3">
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

      <div className="relative z-10 mx-auto w-full max-w-[55rem] px-6 pb-8">
        <div className="rounded-full p-[1px] bg-input-border">
          <div className="flex items-center gap-3 rounded-full border border-transparent bg-bg-elevated px-4 py-3 shadow-md">
            <IconCircle
              ariaLabel="Add"
              onClick={() => {
                // Add functionality for adding items here
              }}
            >
              <LuPlus size={18} className="text-current" />
            </IconCircle>

            <input
              type="text"
              placeholder="Ask anything"
              aria-label="Ask anything"
              className="flex-1 bg-transparent outline-none placeholder:text-text-tertiary text-text-primary text-subheading font-regular"
            />

            <div className="flex items-center gap-2">
              <IconCircle
                ariaLabel="Voice"
                onClick={() => {
                  // Add voice functionality here
                }}
              >
                <LuMic size={18} className="text-current" />
              </IconCircle>
              <IconCircle
                ariaLabel="Send"
                onClick={() => {
                  // Add send functionality here
                }}
              >
                <LuArrowUp size={18} className="text-current" />
              </IconCircle>
            </div>
          </div>
        </div>
      </div>

      <footer className="relative z-10 py-6 px-6">
        <div className="mx-auto w-full flex justify-end">
          <Typography variant="helper" className="text-text-footer">
            © 2025 Accenture. All rights reserved.
          </Typography>
        </div>
      </footer>
    </div>
  );
};

function IconCircle({
  children,
  ariaLabel,
  onClick,
  disabled = false,
}: React.PropsWithChildren<{ ariaLabel: string; onClick?: () => void; disabled?: boolean }>) {
  return (
    <button
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
      className={`grid place-items-center h-8 w-8 rounded-full border border-border-light text-text-caption transition-colors ${
        disabled ? 'cursor-not-allowed opacity-50' : 'hover:text-primary hover:border-primary/40'
      }`}
    >
      {children}
    </button>
  );
}

interface FeatureCardProps {
  text: string;
  highlight: string;
  suffix: string;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ text, highlight, suffix }) => {
  const handleClick = () => {
    // Add your click handling logic here
  };

  return (
    <button
      onClick={handleClick}
      className="relative rounded-2xl p-[1px] bg-card-border focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      <div className="rounded-2xl border border-border-default bg-bg-elevated p-6 shadow-lg hover:shadow-xl transition-all h-[9rem] flex flex-col justify-center items-center">
        <div className="flex items-start gap-4">
          <img src={Stars} alt="" className="object-contain" />
          <Typography variant="body-lg" className="text-text-secondary">
            {text}
            <span className="text-text-primary font-semibold"> {highlight}</span>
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
          ? 'h-2 w-6 rounded-full bg-pagination-active transition-all duration-300 ease-out'
          : 'h-2 w-2 rounded-full bg-pagination-inactive transition-all duration-300 ease-out'
      }
    />
  );
}

export default HomePage;

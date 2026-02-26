import {
  ChatTextArea,
  EllipseLoader,
  Toast,
  Typography,
  type DropdownOption,
} from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import { LuArrowUp, LuMic, LuPlus } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';

import { useCreateChatSession } from '../api/session-api';
import BrainModelMenu from '../components/BrainModelMenu';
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
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="home-bg-stage absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-full w-full">
            <div className="absolute home-bg-blob home-bg-blob-1">
              <div className="absolute home-bg-blob-inset">
                <svg className="block h-full w-full" fill="none" viewBox="0 0 1096 1096">
                  <g filter="url(#filter0_f_1_450)" opacity="0.15">
                    <circle cx="548" cy="548" r="248" fill="var(--color-brand-gold-pale)" />
                  </g>
                  <defs>
                    <filter
                      id="filter0_f_1_450"
                      width="1096"
                      height="1096"
                      x="0"
                      y="0"
                      filterUnits="userSpaceOnUse"
                      colorInterpolationFilters="sRGB"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feGaussianBlur stdDeviation="150" result="effect1_foregroundBlur_1_450" />
                    </filter>
                  </defs>
                </svg>
              </div>
            </div>
            <div className="absolute home-bg-blob home-bg-blob-2">
              <div className="absolute home-bg-blob-inset">
                <svg className="block h-full w-full" fill="none" viewBox="0 0 1096 1096">
                  <g filter="url(#filter0_f_1_438)" opacity="0.54">
                    <circle cx="548" cy="548" r="248" fill="var(--color-brand-gold-light)" />
                  </g>
                  <defs>
                    <filter
                      id="filter0_f_1_438"
                      width="1096"
                      height="1096"
                      x="0"
                      y="0"
                      filterUnits="userSpaceOnUse"
                      colorInterpolationFilters="sRGB"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feGaussianBlur stdDeviation="150" result="effect1_foregroundBlur_1_438" />
                    </filter>
                  </defs>
                </svg>
              </div>
            </div>
            <div className="absolute home-bg-blob home-bg-blob-3">
              <div className="absolute home-bg-blob-inset">
                <svg className="block h-full w-full" fill="none" viewBox="0 0 1096 1096">
                  <g filter="url(#filter0_f_1_442)" opacity="0.1">
                    <circle cx="548" cy="548" r="248" fill="var(--color-accent-gold)" />
                  </g>
                  <defs>
                    <filter
                      id="filter0_f_1_442"
                      width="1096"
                      height="1096"
                      x="0"
                      y="0"
                      filterUnits="userSpaceOnUse"
                      colorInterpolationFilters="sRGB"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feGaussianBlur stdDeviation="150" result="effect1_foregroundBlur_1_442" />
                    </filter>
                  </defs>
                </svg>
              </div>
            </div>
            <div className="absolute home-bg-blob home-bg-blob-4">
              <div className="absolute home-bg-blob-inset">
                <svg className="block h-full w-full" fill="none" viewBox="0 0 1096 1096">
                  <g filter="url(#filter0_f_1_446)" opacity="0.55">
                    <circle cx="548" cy="548" r="248" fill="var(--color-brand-gold-pale)" />
                  </g>
                  <defs>
                    <filter
                      id="filter0_f_1_446"
                      width="1096"
                      height="1096"
                      x="0"
                      y="0"
                      filterUnits="userSpaceOnUse"
                      colorInterpolationFilters="sRGB"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feGaussianBlur stdDeviation="150" result="effect1_foregroundBlur_1_446" />
                    </filter>
                  </defs>
                </svg>
              </div>
            </div>
            <div className="absolute home-bg-blob home-bg-blob-5">
              <div className="absolute home-bg-blob-inset">
                <svg className="block h-full w-full" fill="none" viewBox="0 0 1096 1096">
                  <g filter="url(#filter0_f_1_380)" opacity="0.2">
                    <circle cx="548" cy="548" r="248" fill="var(--color-brand-teal-light)" />
                  </g>
                  <defs>
                    <filter
                      id="filter0_f_1_380"
                      width="1096"
                      height="1096"
                      x="0"
                      y="0"
                      filterUnits="userSpaceOnUse"
                      colorInterpolationFilters="sRGB"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feGaussianBlur stdDeviation="150" result="effect1_foregroundBlur_1_380" />
                    </filter>
                  </defs>
                </svg>
              </div>
            </div>
            <div className="absolute home-bg-line h-0">
              <div className="absolute home-bg-line-inset">
                <svg className="block h-full w-full" fill="none" viewBox="0 0 429 17">
                  <g filter="url(#filter0_f_1_440)" opacity="0.3">
                    <line
                      x1="7"
                      y1="8.5"
                      x2="422"
                      y2="8.5"
                      stroke="url(#paint0_linear_1_440)"
                      strokeWidth="3"
                    />
                  </g>
                  <defs>
                    <filter
                      id="filter0_f_1_440"
                      width="429"
                      height="17"
                      x="0"
                      y="0"
                      filterUnits="userSpaceOnUse"
                      colorInterpolationFilters="sRGB"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feGaussianBlur stdDeviation="3.5" result="effect1_foregroundBlur_1_440" />
                    </filter>
                    <linearGradient
                      id="paint0_linear_1_440"
                      x1="7"
                      y1="10.5"
                      x2="422"
                      y2="10.5"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop stopColor="var(--color-brand-teal-light)" stopOpacity="0" />
                      <stop offset="0.490385" stopColor="var(--color-brand-teal-pale)" />
                      <stop offset="1" stopColor="var(--color-brand-teal-light)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>
            <div className="absolute flex items-center justify-center home-bg-swoosh-1 home-bg-transform">
              <div className="flex-none rotate-[77.08deg]">
                <div className="relative home-bg-swoosh-canvas">
                  <div className="absolute home-bg-swoosh-inset">
                    <svg className="block h-full w-full" fill="none" viewBox="0 0 1874.52 1868.78">
                      <g filter="url(#filter0_f_1_412)" opacity="0.2">
                        <use
                          href="/images/home-bg-paths.svg#p151c3100"
                          fill="url(#paint0_linear_1_412)"
                        />
                      </g>
                      <defs>
                        <filter
                          id="filter0_f_1_412"
                          width="1874.52"
                          height="1868.78"
                          x="0"
                          y="0"
                          filterUnits="userSpaceOnUse"
                          colorInterpolationFilters="sRGB"
                        >
                          <feFlood floodOpacity="0" result="BackgroundImageFix" />
                          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                          <feGaussianBlur stdDeviation="67" result="effect1_foregroundBlur_1_412" />
                        </filter>
                        <linearGradient
                          id="paint0_linear_1_412"
                          x1="2045.92"
                          y1="404.473"
                          x2="241.537"
                          y2="1418.82"
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop stopColor="var(--color-brand-teal-pale)" />
                          <stop offset="1" stopColor="var(--color-brand-gold-pale)" />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute flex items-center justify-center home-bg-swoosh-2 home-bg-transform">
              <div className="flex-none rotate-[59.25deg]">
                <div className="relative home-bg-swoosh-canvas">
                  <div className="absolute home-bg-swoosh-inset">
                    <svg className="block h-full w-full" fill="none" viewBox="0 0 1874.52 1868.78">
                      <g filter="url(#filter0_f_1_428)" opacity="0.15">
                        <use
                          href="/images/home-bg-paths.svg#p151c3100"
                          fill="url(#paint0_linear_1_428)"
                        />
                      </g>
                      <defs>
                        <filter
                          id="filter0_f_1_428"
                          width="1874.52"
                          height="1868.78"
                          x="0"
                          y="0"
                          filterUnits="userSpaceOnUse"
                          colorInterpolationFilters="sRGB"
                        >
                          <feFlood floodOpacity="0" result="BackgroundImageFix" />
                          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                          <feGaussianBlur stdDeviation="67" result="effect1_foregroundBlur_1_428" />
                        </filter>
                        <linearGradient
                          id="paint0_linear_1_428"
                          x1="1346.5"
                          y1="319.801"
                          x2="996.192"
                          y2="572.163"
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop stopColor="var(--color-brand-teal-pale)" />
                          <stop
                            offset="1"
                            stopColor="var(--color-brand-teal-pale)"
                            stopOpacity="0.95"
                          />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute home-bg-arc">
              <div className="absolute home-bg-arc-inset">
                <svg className="block h-full w-full" fill="none" viewBox="0 0 1062.83 1059.99">
                  <g filter="url(#filter0_f_1_426)" opacity="0.2">
                    <use
                      href="/images/home-bg-paths.svg#p589f080"
                      fill="url(#paint0_linear_1_426)"
                    />
                  </g>
                  <defs>
                    <filter
                      id="filter0_f_1_426"
                      width="1062.83"
                      height="1059.99"
                      x="0"
                      y="0"
                      filterUnits="userSpaceOnUse"
                      colorInterpolationFilters="sRGB"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feGaussianBlur stdDeviation="67" result="effect1_foregroundBlur_1_426" />
                    </filter>
                    <linearGradient
                      id="paint0_linear_1_426"
                      x1="84.5"
                      y1="1085"
                      x2="929"
                      y2="220"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop stopColor="var(--color-brand-teal-pale)" />
                      <stop offset="1" stopColor="var(--color-brand-gold-pale)" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>
            <div className="absolute home-bg-orb">
              <div className="absolute home-bg-orb-inset">
                <svg className="block h-full w-full" fill="none" viewBox="0 0 783 783">
                  <g filter="url(#filter0_f_1_410)" opacity="0.54">
                    <circle cx="391.5" cy="391.5" r="91.5" fill="var(--color-brand-gold-light)" />
                  </g>
                  <defs>
                    <filter
                      id="filter0_f_1_410"
                      width="783"
                      height="783"
                      x="0"
                      y="0"
                      filterUnits="userSpaceOnUse"
                      colorInterpolationFilters="sRGB"
                    >
                      <feFlood floodOpacity="0" result="BackgroundImageFix" />
                      <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                      <feGaussianBlur stdDeviation="150" result="effect1_foregroundBlur_1_410" />
                    </filter>
                  </defs>
                </svg>
              </div>
            </div>
            <div className="absolute flex items-center justify-center home-bg-right-swoosh home-bg-transform">
              <div className="flex-none rotate-[77.08deg]">
                <div className="relative home-bg-right-swoosh-canvas">
                  <div className="absolute home-bg-right-swoosh-inset">
                    <svg className="block h-full w-full" fill="none" viewBox="0 0 894.071 662.771">
                      <g filter="url(#filter0_f_1_406)" opacity="0.1">
                        <use
                          href="/images/home-bg-paths.svg#p224ec200"
                          fill="var(--color-brand-teal-light)"
                        />
                      </g>
                      <defs>
                        <filter
                          id="filter0_f_1_406"
                          width="894.071"
                          height="662.771"
                          x="0"
                          y="0"
                          filterUnits="userSpaceOnUse"
                          colorInterpolationFilters="sRGB"
                        >
                          <feFlood floodOpacity="0" result="BackgroundImageFix" />
                          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                          <feGaussianBlur stdDeviation="67" result="effect1_foregroundBlur_1_406" />
                        </filter>
                      </defs>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute flex items-center justify-center home-bg-tilt-1 home-bg-transform">
              <div className="flex-none rotate-[24.67deg]">
                <div className="relative home-bg-tilt-1-canvas">
                  <div className="absolute home-bg-tilt-1-inset">
                    <svg className="block h-full w-full" fill="none" viewBox="0 0 445.55 585.611">
                      <g filter="url(#filter0_f_1_366)" opacity="0.2">
                        <use
                          href="/images/home-bg-paths.svg#p1e25c480"
                          fill="var(--color-brand-teal-pale)"
                        />
                      </g>
                      <defs>
                        <filter
                          id="filter0_f_1_366"
                          width="445.55"
                          height="585.611"
                          x="0"
                          y="0"
                          filterUnits="userSpaceOnUse"
                          colorInterpolationFilters="sRGB"
                        >
                          <feFlood floodOpacity="0" result="BackgroundImageFix" />
                          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                          <feGaussianBlur
                            stdDeviation="15.5"
                            result="effect1_foregroundBlur_1_366"
                          />
                        </filter>
                      </defs>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute flex items-center justify-center home-bg-tilt-2 home-bg-transform">
              <div className="flex-none rotate-[24.67deg]">
                <div className="relative home-bg-tilt-2-canvas">
                  <div className="absolute home-bg-tilt-2-inset">
                    <svg className="block h-full w-full" fill="none" viewBox="0 0 477.55 521.233">
                      <g filter="url(#filter0_f_1_404)">
                        <use href="/images/home-bg-paths.svg#p1f6b5100" fill="var(--color-white)" />
                      </g>
                      <defs>
                        <filter
                          id="filter0_f_1_404"
                          width="477.55"
                          height="521.233"
                          x="0"
                          y="0"
                          filterUnits="userSpaceOnUse"
                          colorInterpolationFilters="sRGB"
                        >
                          <feFlood floodOpacity="0" result="BackgroundImageFix" />
                          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                          <feGaussianBlur
                            stdDeviation="23.5"
                            result="effect1_foregroundBlur_1_404"
                          />
                        </filter>
                      </defs>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute flex items-center justify-center home-bg-tilt-3 home-bg-transform">
              <div className="flex-none rotate-[24.67deg]">
                <div className="relative home-bg-tilt-3-canvas">
                  <div className="absolute home-bg-tilt-3-inset">
                    <svg className="block h-full w-full" fill="none" viewBox="0 0 497.162 647.099">
                      <g filter="url(#filter0_f_1_398)" opacity="0.5">
                        <use
                          href="/images/home-bg-paths.svg#p350b7c00"
                          fill="none"
                          stroke="url(#paint0_linear_1_398)"
                          strokeWidth="8.46599"
                        />
                      </g>
                      <defs>
                        <filter
                          id="filter0_f_1_398"
                          width="497.162"
                          height="647.099"
                          x="0"
                          y="0"
                          filterUnits="userSpaceOnUse"
                          colorInterpolationFilters="sRGB"
                        >
                          <feFlood floodOpacity="0" result="BackgroundImageFix" />
                          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                          <feGaussianBlur
                            stdDeviation="12.699"
                            result="effect1_foregroundBlur_1_398"
                          />
                        </filter>
                        <linearGradient
                          id="paint0_linear_1_398"
                          x1="42.4545"
                          y1="133.428"
                          x2="141.977"
                          y2="446.397"
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop stopColor="var(--color-brand-teal-pale)" />
                          <stop
                            offset="1"
                            stopColor="var(--color-brand-gold-pale)"
                            stopOpacity="0"
                          />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute flex items-center justify-center home-bg-tilt-4 home-bg-transform">
              <div className="flex-none rotate-[24.67deg]">
                <div className="relative home-bg-tilt-4-canvas">
                  <div className="absolute home-bg-tilt-4-inset">
                    <svg className="block h-full w-full" fill="none" viewBox="0 0 487.228 612.097">
                      <g filter="url(#filter0_f_1_392)">
                        <use href="/images/home-bg-paths.svg#p1cb20000" fill="var(--color-white)" />
                      </g>
                      <defs>
                        <filter
                          id="filter0_f_1_392"
                          width="487.228"
                          height="612.097"
                          x="0"
                          y="0"
                          filterUnits="userSpaceOnUse"
                          colorInterpolationFilters="sRGB"
                        >
                          <feFlood floodOpacity="0" result="BackgroundImageFix" />
                          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                          <feGaussianBlur
                            stdDeviation="36.3193"
                            result="effect1_foregroundBlur_1_392"
                          />
                        </filter>
                      </defs>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute flex items-center justify-center home-bg-tilt-3 home-bg-transform">
              <div className="flex-none rotate-[24.67deg]">
                <div className="relative home-bg-tilt-3-canvas">
                  <div className="absolute home-bg-tilt-5-inset">
                    <svg className="block h-full w-full" fill="none" viewBox="0 0 446.366 596.303">
                      <use
                        href="/images/home-bg-paths.svg#p85b21f0"
                        fill="none"
                        stroke="url(#paint0_linear_1_384)"
                        strokeWidth="1.2"
                        opacity="0.5"
                      />
                      <defs>
                        <linearGradient
                          id="paint0_linear_1_384"
                          x1="268.328"
                          y1="7.6883"
                          x2="241.252"
                          y2="231.418"
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop stopColor="var(--color-brand-teal-pale)" />
                          <stop
                            offset="1"
                            stopColor="var(--color-brand-gold-pale)"
                            stopOpacity="0"
                          />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute home-bg-sparkle-1 mix-blend-overlay">
              <svg className="block h-full w-full" fill="none" viewBox="0 0 19.0485 19.0485">
                <g opacity="0.3" style={{ mixBlendMode: 'overlay' }}>
                  <circle cx="9.52424" cy="9.52424" r="9.52424" fill="var(--color-white)" />
                </g>
              </svg>
            </div>
            <div className="absolute home-bg-sparkle-group">
              <div className="absolute home-bg-sparkle-2">
                <div className="absolute home-bg-sparkle-2-inset">
                  <svg className="block h-full w-full" fill="none" viewBox="0 0 173.077 174.077">
                    <g filter="url(#filter0_f_1_394)" opacity="0.3">
                      <ellipse
                        cx="86.5387"
                        cy="87.0387"
                        rx="49.5"
                        ry="50"
                        fill="url(#paint0_linear_1_394)"
                      />
                    </g>
                    <defs>
                      <filter
                        id="filter0_f_1_394"
                        width="173.077"
                        height="174.077"
                        x="0"
                        y="0"
                        filterUnits="userSpaceOnUse"
                        colorInterpolationFilters="sRGB"
                      >
                        <feFlood floodOpacity="0" result="BackgroundImageFix" />
                        <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                        <feGaussianBlur
                          stdDeviation="18.5194"
                          result="effect1_foregroundBlur_1_394"
                        />
                      </filter>
                      <linearGradient
                        id="paint0_linear_1_394"
                        x1="40.8217"
                        y1="54.767"
                        x2="53.43"
                        y2="108.354"
                        gradientUnits="userSpaceOnUse"
                      >
                        <stop stopColor="var(--color-brand-teal-pale)" />
                        <stop offset="1" stopColor="var(--color-brand-gold-pale)" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
              </div>
              <div className="absolute home-bg-sparkle-3">
                <div className="absolute home-bg-sparkle-3-inset">
                  <svg className="block h-full w-full" fill="none" viewBox="0 0 125.077 126.077">
                    <g filter="url(#filter0_f_1_378)" opacity="0.3">
                      <ellipse
                        cx="62.5387"
                        cy="63.0387"
                        rx="25.5"
                        ry="26"
                        fill="url(#paint0_linear_1_378)"
                      />
                    </g>
                    <defs>
                      <filter
                        id="filter0_f_1_378"
                        width="125.077"
                        height="126.077"
                        x="0"
                        y="0"
                        filterUnits="userSpaceOnUse"
                        colorInterpolationFilters="sRGB"
                      >
                        <feFlood floodOpacity="0" result="BackgroundImageFix" />
                        <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                        <feGaussianBlur
                          stdDeviation="18.5194"
                          result="effect1_foregroundBlur_1_378"
                        />
                      </filter>
                      <linearGradient
                        id="paint0_linear_1_378"
                        x1="38.9875"
                        y1="46.2574"
                        x2="45.599"
                        y2="74.095"
                        gradientUnits="userSpaceOnUse"
                      >
                        <stop stopColor="var(--color-brand-teal-pale)" />
                        <stop offset="1" stopColor="var(--color-brand-gold-pale)" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
              </div>
              <div className="absolute home-bg-sparkle-4">
                <div className="absolute home-bg-sparkle-4-inset">
                  <svg className="block h-full w-full" fill="none" viewBox="0 0 95.0774 96.0774">
                    <g filter="url(#filter0_f_1_368)" opacity="0.3">
                      <ellipse
                        cx="47.5387"
                        cy="48.0387"
                        rx="10.5"
                        ry="11"
                        fill="url(#paint0_linear_1_368)"
                      />
                    </g>
                    <defs>
                      <filter
                        id="filter0_f_1_368"
                        width="95.0774"
                        height="96.0774"
                        x="0"
                        y="0"
                        filterUnits="userSpaceOnUse"
                        colorInterpolationFilters="sRGB"
                      >
                        <feFlood floodOpacity="0" result="BackgroundImageFix" />
                        <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                        <feGaussianBlur
                          stdDeviation="18.5194"
                          result="effect1_foregroundBlur_1_368"
                        />
                      </filter>
                      <linearGradient
                        id="paint0_linear_1_368"
                        x1="37.8412"
                        y1="40.9389"
                        x2="40.7066"
                        y2="52.6815"
                        gradientUnits="userSpaceOnUse"
                      >
                        <stop stopColor="var(--color-brand-teal-pale)" />
                        <stop offset="1" stopColor="var(--color-brand-gold-pale)" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
              </div>
              <div className="absolute home-bg-sparkle-5">
                <div className="absolute home-bg-sparkle-5-inset">
                  <svg className="block h-full w-full" fill="none" viewBox="0 0 146.038 146.038">
                    <g filter="url(#filter0_f_1_396)" opacity="0.2">
                      <circle
                        cx="73.0192"
                        cy="73.0192"
                        r="35.9805"
                        fill="url(#paint0_linear_1_396)"
                      />
                    </g>
                    <defs>
                      <filter
                        id="filter0_f_1_396"
                        width="146.038"
                        height="146.038"
                        x="0"
                        y="0"
                        filterUnits="userSpaceOnUse"
                        colorInterpolationFilters="sRGB"
                      >
                        <feFlood floodOpacity="0" result="BackgroundImageFix" />
                        <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                        <feGaussianBlur
                          stdDeviation="18.5194"
                          result="effect1_foregroundBlur_1_396"
                        />
                      </filter>
                      <linearGradient
                        id="paint0_linear_1_396"
                        x1="39.7885"
                        y1="49.7962"
                        x2="48.7802"
                        y2="88.3981"
                        gradientUnits="userSpaceOnUse"
                      >
                        <stop stopColor="var(--color-brand-teal-pale)" />
                        <stop offset="1" stopColor="var(--color-brand-gold-pale)" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
              </div>
              <div className="absolute home-bg-sparkle-6 mix-blend-overlay">
                <div className="absolute home-bg-sparkle-6-inset">
                  <svg className="block h-full w-full" fill="none" viewBox="0 0 78.34 79.34">
                    <g filter="url(#filter0_f_1_364)" style={{ mixBlendMode: 'overlay' }}>
                      <use
                        href="/images/home-bg-paths.svg#pb54df80"
                        fill="none"
                        stroke="var(--color-white)"
                        strokeWidth="8.46599"
                      />
                    </g>
                    <defs>
                      <filter
                        id="filter0_f_1_364"
                        width="78.34"
                        height="79.34"
                        x="0"
                        y="0"
                        filterUnits="userSpaceOnUse"
                        colorInterpolationFilters="sRGB"
                      >
                        <feFlood floodOpacity="0" result="BackgroundImageFix" />
                        <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                        <feGaussianBlur
                          stdDeviation="2.085"
                          result="effect1_foregroundBlur_1_364"
                        />
                      </filter>
                    </defs>
                  </svg>
                </div>
              </div>
              <div className="absolute home-bg-sparkle-7 mix-blend-overlay">
                <div className="absolute home-bg-sparkle-7-inset">
                  <svg className="block h-full w-full" fill="none" viewBox="0 0 32.34 32.34">
                    <g filter="url(#filter0_f_1_370)" style={{ mixBlendMode: 'overlay' }}>
                      <circle
                        cx="16.17"
                        cy="16.17"
                        r="11.265"
                        stroke="var(--color-white)"
                        strokeWidth="3.47"
                      />
                    </g>
                    <defs>
                      <filter
                        id="filter0_f_1_370"
                        width="32.34"
                        height="32.34"
                        x="0"
                        y="0"
                        filterUnits="userSpaceOnUse"
                        colorInterpolationFilters="sRGB"
                      >
                        <feFlood floodOpacity="0" result="BackgroundImageFix" />
                        <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                        <feGaussianBlur
                          stdDeviation="1.585"
                          result="effect1_foregroundBlur_1_370"
                        />
                      </filter>
                    </defs>
                  </svg>
                </div>
              </div>
              <div className="absolute home-bg-sparkle-8 mix-blend-overlay">
                <div className="absolute home-bg-sparkle-8-inset">
                  <svg className="block h-full w-full" fill="none" viewBox="0 0 14.3495 14.3495">
                    <g filter="url(#filter0_f_1_360)" style={{ mixBlendMode: 'overlay' }}>
                      <circle cx="7.17475" cy="7.17475" r="4" fill="var(--color-white)" />
                    </g>
                    <defs>
                      <filter
                        id="filter0_f_1_360"
                        width="14.3495"
                        height="14.3495"
                        x="0"
                        y="0"
                        filterUnits="userSpaceOnUse"
                        colorInterpolationFilters="sRGB"
                      >
                        <feFlood floodOpacity="0" result="BackgroundImageFix" />
                        <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
                        <feGaussianBlur
                          stdDeviation="1.58737"
                          result="effect1_foregroundBlur_1_360"
                        />
                      </filter>
                    </defs>
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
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
                className="home-hero-subtitle text-text-caption font-normal whitespace-nowrap"
              >
                {current.headline}
              </Typography>
            </div>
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

        {/* Chat Input */}
        <div className="home-chat-input relative z-10 mx-auto w-full px-0 pb-0 flex justify-center">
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
              className="object-contain flex-shrink-0 mt-spacing-xs w-8 h-8"
              width={32}
              height={32}
            />
            <Typography
              variant="body-lg"
              className="text-left min-w-0 w-[var(--size-feature-card-text-width)] max-w-[var(--size-feature-card-text-width)]"
            >
              {text}
              <span className="text-text-primary font-semibold">{highlight}</span>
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

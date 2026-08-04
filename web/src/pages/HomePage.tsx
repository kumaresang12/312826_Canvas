import {
  ChatTextArea,
  Typography,
  type DropdownOption,
} from "@reinvention-ai/canvas-core";
import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  LuArrowRight,
  LuArrowUp,
  LuFolderOpen,
  LuPlus,
  LuX,
} from "react-icons/lu";
import { useNavigate } from "react-router-dom";

import BrainModelMenu from "../components/BrainModelMenu";
import HomePlusMenu from "../components/HomePlusMenu";
import { useCreateChatSession } from "../api/session-api";
import { useTheme } from "../contexts/ThemeProvider";
import { ROUTE_PATHS } from "../router/paths";
import "../styles/home-page.scss";
import { img } from "../utils/assets";
import Stars from "/images/stars.svg";
import {
  normalizeHomeFeatures,
  type HomeFeature,
} from "./homePageFeatures";

// Tailwind 'md' breakpoint
const BREAKPOINT_MD = 768;

type Slide = { key: string; headline: string; features: HomeFeature[] };

const SLIDE_KEYS = ["whatsNext", "futureOfWork", "continuouslyEverywhere"] as const;

const HomePage: React.FC = () => {
  const { t: tPages } = useTranslation("pages");
  const { t: tCommon } = useTranslation("common");

  const slides = useMemo<Slide[]>(
    () =>
      SLIDE_KEYS.map((key) => ({
        key,
        headline: tPages(`home?.slides?.${key}?.headline`),
        features: normalizeHomeFeatures(
          tPages(`home?.slides?.${key}?.features`, {
            returnObjects: true,
          }),
        ),
      })),
    [tPages],
  );

  const agentOptions = useMemo<DropdownOption[]>(
    () => [
      {
        id: "Agent",
        label: tPages("home?.agentOptions?.agent"),
        value: "Agent",
      },
      {
        id: "Plan",
        label: tPages("home?.agentOptions?.plan"),
        value: "Plan",
        disabled: true,
      },
      {
        id: "Ask",
        label: tPages("home?.agentOptions?.ask"),
        value: "Ask",
      },
    ],
    [tPages],
  );
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const itemRefs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = React.useState(0);
  const [inputValue, setInputValue] = useState("");
  const [homeSelectedFiles, setHomeSelectedFiles] = useState<File[]>([]);
  const [selectedAgent, setSelectedAgent] = useState("Agent");
  const [selectedModel, setSelectedModel] = useState("auto");
  const [intelligentDigitalBrain, setIntelligentDigitalBrain] = useState(false);
  const [reinventionBrain, setReinventionBrain] = useState(true);
  const [selectedProject, setSelectedProject] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const createChatSession = useCreateChatSession();
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { mode } = useTheme();
  const hasHomeInputContent =
    inputValue.trim().length > 0 || homeSelectedFiles.length > 0;

  const handleFileUploadClick = (): void => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const files = Array.from(e.target.files || []);
    setHomeSelectedFiles((prev) => [...prev, ...files]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRemoveFile = (index: number): void => {
    setHomeSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (): void => {
    const trimmedValue = inputValue.trim();
    const hasContent = trimmedValue || homeSelectedFiles.length > 0;
    if (!hasContent) {
      return;
    }

    const hasFiles = homeSelectedFiles.length > 0;
    navigate(ROUTE_PATHS.PLAYGROUND, {
      state: {
        initialMessage: trimmedValue || undefined,
        initialFiles: hasFiles ? homeSelectedFiles : undefined,
        combinedUserMessage: !!(trimmedValue && hasFiles),
        chatInitiator: "home",
        model: selectedModel || "auto",
        askMode: selectedAgent === "Ask",
        ...(selectedProject
          ? { projectId: selectedProject.id, projectName: selectedProject.name }
          : {}),
      },
    });
  };

  /** Build full prompt from carousel card (text + highlight + suffix), same flow as home input submit */
  const getPromptFromFeature = (f: HomeFeature): string =>
    `${f.text}${f.highlight}${f.suffix}`.trim();

  const handleFeatureCardClick = (feature: HomeFeature): void => {
    const initialMessage = getPromptFromFeature(feature);
    navigate(ROUTE_PATHS.PLAYGROUND, {
      state: {
        initialMessage,
        chatInitiator: "home",
        askMode: false,
      },
    });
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
    container.scrollTo({ left, behavior: "smooth" });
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
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  React.useEffect(() => {
    document.documentElement.classList.add("home-no-scroll");
    document.body.classList.add("home-no-scroll");
    return () => {
      document.documentElement.classList.remove("home-no-scroll");
      document.body.classList.remove("home-no-scroll");
    };
  }, []);

  const current = slides[active];

  return (
    <div className="home-page relative w-full h-full min-h-0 overflow-hidden flex flex-col">
      <div
        className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none z-0"
        aria-hidden="true"
      >
        <img
          src={mode === "dark" ? img("home-bg-dark.svg") : img("home-bg.svg")}
          alt=""
          className="max-w-full max-h-full w-auto h-auto object-contain"
        />
      </div>
      <div className="home-main relative z-10 mx-auto max-w-5xl w-full px-0 pb-0 flex-1 flex flex-col justify-center min-h-0">
        <header className="text-left mb-spacing-md sm:mb-spacing-lg">
          <div className="ml-0 pl-0 flex items-end justify-between gap-spacing-md">
            <div className="home-hero-row flex items-end">
              <Typography
                variant="hero"
                as="h1"
                className="font-light leading-none"
              >
                <span className="home-hero-gradient tracking-hero">
                  {tPages("home?.heroTitle")}
                </span>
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
              className="home-prompt-link text-text-primary hover:text-text-primary inline-flex items-center gap-spacing-xs prompt-lib-text cursor-pointer"
              onClick={() => navigate(ROUTE_PATHS.PROMPT_LIBRARY)}
            >
              {tPages("home?.promptLibraryLink")}
              <LuArrowRight
                className="h-4 w-4"
                style={{ color: "var(--prompt-library-arrow-color)" }}
                aria-hidden="true"
              />
            </button>
          </div>
        </header>

        {/* Carousel: one sheet per slide, with dots at bottom showing number of sheets */}
        <div
          className="flex flex-col mb-spacing-lg sm:mb-spacing-xl"
          aria-label={tPages("home?.carouselAria")}
        >
          {/* Desktop: single sheet (current slide) as grid */}
          <section
            className="hidden md:grid grid-cols-1 lg:grid-cols-3 gap-spacing-md lg:gap-spacing-lg"
            aria-roledescription="carousel"
            aria-label={tPages("home?.slideAria", {
              current: active + 1,
              total: slides.length,
            })}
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
                label={tPages("home?.goToSlideAria", {
                  n: i + 1,
                  headline: slides[i].headline,
                })}
              />
            ))}
          </div>
        </div>

        <div className="home-chat-input relative z-10 mx-auto w-full px-0 flex justify-center">
          <div className="w-full max-w-2xl relative">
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
              onChange={(newValue) => setInputValue(newValue)}
              onSubmit={handleSubmit}
              textareaRef={textareaRef}
              placeholder={tPages("home?.inputPlaceholder")}
              canSubmitWithFilesOnly
              selectedFiles={homeSelectedFiles}
              onRemoveFile={handleRemoveFile}
              disableAuxiliaryControls={false}
              containerClassName={`mx-auto ${
                hasHomeInputContent
                  ? "!border-0 !bg-[linear-gradient(135deg,var(--color-brand-teal),var(--color-brand-gold))] !p-px"
                  : ""
              }`}
              buttonSize="sm"
              buttonVariant="outlined"
              leftButtons={[]}
              leftDropdowns={[
                {
                  label: tPages("home?.agentLabel"),
                  value: selectedAgent,
                  options: agentOptions,
                  onChange: (value) => setSelectedAgent(value),
                },
                {
                  label: tPages("home?.modelLabel"),
                  value: selectedModel,
                  render: ({ disabled }) => (
                    <BrainModelMenu
                      value={selectedModel}
                      onChange={setSelectedModel}
                      intelligentDigitalBrain={intelligentDigitalBrain}
                      onIntelligentDigitalBrainChange={
                        setIntelligentDigitalBrain
                      }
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
                ...(selectedProject
                  ? [
                      {
                        icon: LuFolderOpen,
                        ariaLabel: tPages("home?.projectChipAria", {
                          name: selectedProject.name,
                        }),
                        render: () => (
                          <span className="home-project-chip">
                            <span className="home-project-chip__name">
                              {selectedProject.name}
                            </span>
                            <button
                              type="button"
                              className="home-project-chip__remove"
                              aria-label={tPages("home?.removeProjectAria", {
                                name: selectedProject.name,
                              })}
                              onClick={() => setSelectedProject(null)}
                            >
                              <LuX className="h-3 w-3" />
                            </button>
                          </span>
                        ),
                      },
                    ]
                  : []),
                {
                  icon: LuPlus,
                  ariaLabel: tPages("home?.attachFileAria"),
                  render: () => (
                    <HomePlusMenu
                      onAddFiles={handleFileUploadClick}
                      onAddToProject={(projectId, projectName) => {
                        setSelectedProject({
                          id: projectId,
                          name: projectName,
                        });
                      }}
                      onStartNewProject={async () => {
                        if (isCreatingProject) return;
                        setIsCreatingProject(true);
                        try {
                          const created = await createChatSession();
                          const chatId = created.chat_id;
                          if (!chatId)
                            throw new Error("Chat session id missing");
                          navigate(ROUTE_PATHS.PLAYGROUND, {
                            replace: true,
                            state: {
                              sessionId: chatId,
                              chatInitiator: "home",
                              openProjectConfiguration: true,
                              projectConfigMode: "save",
                              initialMessage: tPages("home?.initialMessage"),
                              projectCreationTriggeredBy: "home_create_project",
                            },
                          });
                        } catch (error) {
                          console.error(
                            "[HomePage] Failed to start new project:",
                            error,
                          );
                        } finally {
                          setIsCreatingProject(false);
                        }
                      }}
                      onCreateAgent={() => {
                        navigate(ROUTE_PATHS.STRATEGY, { state: { openAgentCreation: true } });
                      }}
                    />
                  ),
                },
              ]}
              submitButton={{
                icon: LuArrowUp,
                ariaLabel: tPages("home?.sendAria"),
                className: "home-chat-send-btn",
              }}
              expandThreshold={60}
              textareaMaxHeight={120}
            />
          </div>
        </div>

        {/* Footer – fixed at viewport bottom right */}
        <footer className="fixed bottom-0 right-0 z-10 py-0 px-0">
          <div className="flex justify-end">
            <Typography variant="helper" className="text-text-caption">
              {tCommon("footer?.copyright")}
            </Typography>
          </div>
        </footer>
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

const FeatureCard: React.FC<FeatureCardProps> = ({
  text,
  highlight,
  suffix,
  onClick,
}) => {
  return (
    <div className="home-feature-card-wrapper rounded-xl p-spacing-sm">
      <button
        onClick={onClick}
        className="home-feature-card relative h-full rounded-lg w-full transition-all hover:shadow-md"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && onClick) {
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
      aria-current={active ? "true" : undefined}
      className="home-pagination-dot transition-all duration-300 ease-out"
    />
  );
}

export default HomePage;

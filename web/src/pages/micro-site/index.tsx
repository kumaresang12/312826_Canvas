import React from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import JourneyCTA from "./components/JourneyCTA";
import bannerImage from "./assert/Banner.png";
import bgSection1 from "./assert/BG_Section1_2.png";
import downArrowImage from "./assert/down_arrow.png";
import reinventionHomeImage from "./assert/re_invention_home_page.png";
import compassSvg from "./assert/compass_1.svg";
import checkCircleBroken from "./assert/check-circle-broken.svg";
import bgSection3 from "./assert/BG_Section3_4.svg";
import bgSection5 from "./assert/BG_Section_5_6.svg";
import bgSection_5 from "./assert/BG_Section_5.svg";
import strategyIcon from "./assert/strategy.svg";
import marketplaceIcon from "./assert/marketplace.svg";
import settingsIcon from "./assert/settings-01.svg";
import agentIcon from "./assert/agent_icon.svg";
import videoPlayerImage from "./assert/video_player.png";
import section3Person from "./assert/Section_3_person.png";
import homePage2Image from "./assert/home_page_2.png";
import cpuChipIcon from "./assert/cpu-chip-01.svg";
import cyberIcon from "./assert/cyber.svg";
import coinsIcon from "./assert/coins-03.svg";
import globeIcon from "./assert/globe.svg";
import "./microSite.css";
import useCapabilities from "./useCapabilities";

const capabilityIcons: Record<string, string> = {
  bulb: strategyIcon,
  agent: agentIcon,
  grid: marketplaceIcon,
  gear: settingsIcon,
};

const MicroSitePage: React.FC = () => {
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);
  const capabilitiesScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = React.useState(false);
  const [canScrollRight, setCanScrollRight] = React.useState(true);

  const handlePageScroll = (event: React.UIEvent<HTMLDivElement>) => {
    setIsHeaderScrolled(event.currentTarget.scrollTop > 0);
  };

  const updateCapabilitiesScrollState = React.useCallback(() => {
    const el = capabilitiesScrollRef.current;
    if (!el) {
      return;
    }

    const maxLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < maxLeft - 4);
  }, []);

  const scrollCapabilities = React.useCallback((direction: "left" | "right") => {
    const el = capabilitiesScrollRef.current;
    if (!el) {
      return;
    }

    const amount = Math.max(320, el.clientWidth * 0.72);
    el.scrollBy({
      left: direction === "left" ? -amount : amount,
      behavior: "smooth",
    });
  }, []);

  React.useEffect(() => {
    const el = capabilitiesScrollRef.current;
    if (!el) {
      return;
    }

    updateCapabilitiesScrollState();
    const onScroll = () => updateCapabilitiesScrollState();
    const onResize = () => updateCapabilitiesScrollState();

    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [updateCapabilitiesScrollState]);

  return (
    <div
      className="microsite-page min-h-screen bg-white dark:bg-gray-900 overflow-y-auto h-screen"
      onScroll={handlePageScroll}
    >
      <Header isScrolled={isHeaderScrolled} />

      {/* Hero Section */}
      <section
        id="home"
        className="microsite-hero"
        style={{
          backgroundImage: `url(${bgSection1})`,
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="container mx-auto px-6">
          <div style={{ position: "relative" }}>
            <img
              src={bannerImage}
              alt="Reinvention AI banner"
              className="microsite-hero-banner-img"
              loading="eager"
              style={{ width: "45em", margin: "auto 15rem" }}
            />
            {/* Left Side - Branding */}
            <div
              className="microsite-hero-left flex flex-col justify-center"
              style={{ position: "absolute", top: "5em", left: "5em" }}
            >
              <div className="microsite-branding-label">REINVENTION.AI</div>
              <h1 className="microsite-hero-title">Reinvent with AI</h1>
              <p className="microsite-hero-subtitle">
                BUILDING THE FUTURE TOGETHER
              </p>
            </div>

            {/* Right Side - Geometric Design with People */}
            <div className="microsite-hero-right">
              <div className="microsite-hero-right-content">
                <p className="microsite-hero-description mb-8">
                  Reinvention.AI transforms the way you work, the way you
                  deliver, and the way clients experience value. It is not
                  another tool. It is the operating system for reinvention.
                </p>
                <div className="flex gap-4">
                  <button className="microsite-cta-btn" type="button">
                    <span>Start Reinventing</span>
                    <span>
                      <svg
                        width="28"
                        height="8"
                        viewBox="0 0 28 20"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <rect
                          x="0"
                          y="7"
                          width="16"
                          height="6"
                          fill="currentColor"
                          rx="1"
                        />
                        <polygon
                          points="16,0 28,10 16,20"
                          fill="currentColor"
                        />
                      </svg>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="microsite-down-arrow-wrap">
          <img
            src={downArrowImage}
            alt="Scroll down"
            className="microsite-down-arrow"
          />
        </div>
        <div className="microsite-action-intro">
          <div className="microsite-action-intro-inner">
            <p className="microsite-action-kicker">
              SEE IT. FEEL IT. BELIEVE IT.
            </p>
            <h2 className="microsite-action-title">Reinvention.AI in action</h2>
          </div>
        </div>
        <div style={{ position: "relative" }}>
          <img
            src={reinventionHomeImage}
            alt="Reinvention.AI home page"
            className="microsite-action-showcase"
          />
          <div className="microsite-compass-circle">
            <img
              src={compassSvg}
              alt="Compass"
              className="microsite-compass-icon"
            />
          </div>
        </div>
      </section>

      {/* Section 3 - From work as tasks to work as orchestration */}
      <section
        style={{
          backgroundImage: `url(${bgSection3})`,
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="microsite-section-3 py-20">
          <div className="container mx-auto px-6">
            <div className="microsite-section-3-content flex items-center gap-12">
              {/* Left Side - Content */}
              <div className="microsite-section-3-left">
                <p className="microsite-action-kicker">
                  SEE IT. FEEL IT. BELIEVE IT.
                </p>
                <h2 className="microsite-section-3-title">
                  From work as tasks
                  <br />
                  to work as orchestration
                </h2>
                <p className="microsite-section-3-description">
                  <span className="microsite-section-3-description-highlight">
                    Reinvention.AI brings humans and AI together to create a new
                    rhythm of work:
                  </span>{" "}
                  Faster thinking, smarter creation, autonomous execution and
                  continuous improvement. Humans bring judgement, creativity,
                  empathy and accountability. AI brings speed, memory, pattern
                  recognition and execution at scale.
                </p>
                <div className="microsite-section-3-result">
                  <img
                    src={checkCircleBroken}
                    alt=""
                    className="microsite-result-icon"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="microsite-result-label">The result: </span>
                    <span className="microsite-result-text">
                      Teams stop chasing work. They start shaping outcomes.
                    </span>
                  </div>
                </div>
              </div>
              {/* Right Side - Image */}
              <div className="microsite-section-3-right">
                <img
                  src={section3Person}
                  alt="Section 3 Person"
                  className="microsite-section-3-image"
                />
              </div>
            </div>
            <div className="microsite-section-3-quote-wrap">
              <div className="microsite-section-3-quote-shell">
                <div className="circle-1"></div>
                <div
                  className="microsite-section-3-quote-frame"
                  style={{ padding: "0.1px", background: "none" }}
                >
                  <div className="microsite-section-3-quote-frame-1">
                    <div
                      className="microsite-section-3-quote-frame"
                      style={{ margin: "7px", background: "none" }}
                    >
                      <div className="microsite-section-3-quote-frame-1">
                        <p
                          className="microsite-section-3-quote-text"
                          style={{ padding: "1.6rem 5rem" }}
                        >
                          The next era of enterprise performance will not be
                          defined by people versus AI. It will be defined by
                          people who know how to lead AI.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="circle-2"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4 - Reinvention model */}
      <section
        className="microsite-model-section"
        style={{
          backgroundImage: `url(${bgSection_5})`,
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="container mx-auto px-6">
          <p className="microsite-model-kicker">THE REINVENTION.AI MODEL</p>
          <h2 className="microsite-model-title">
            Human + AI collaboration turn
            <br />
            reinvention into a continuous capability
          </h2>
          <div className="microsite-model-card-wrap">
            <div className="microsite-model-card">
              <h3 className="microsite-model-word">
                <span className="microsite-model-word-prefix">Co-</span>
                <span className="microsite-model-word-gradient">Execute</span>
              </h3>

              <div className="microsite-model-curves" aria-hidden="true">
                <span className="microsite-model-curve microsite-model-curve-gold"></span>
                <span className="microsite-model-curve microsite-model-curve-teal"></span>
              </div>

              <p className="microsite-model-description">
                AI agents orchestrate delivery across systems, tools and teams
                while humans govern decisions.
              </p>
            </div>

            <div className="microsite-model-dots" aria-hidden="true">
              <span></span>
              <span></span>
              <span className="is-active"></span>
              <span></span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5 - Next heading block */}
      {/* <section
        className="microsite-next-heading-section"
        style={{
          backgroundImage: `url(${bgSection5})`,
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
        }}
      >
       
      </section> */}

      {/* Section 6 - Capabilities intro */}
      <section
        className="microsite-capabilities-section"
        style={{
          backgroundImage: `url(${bgSection5})`,
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="container mx-auto px-6">
          <p className="microsite-model-kicker">STEP INTO REINVENTION.AI</p>
          <h2 className="microsite-model-title microsite-model-title-single">
            Human Imagination Meets AI
          </h2>
          <img
            src={videoPlayerImage}
            alt="Human imagination meets AI presentation"
            className="microsite-video-player-image"
          />
        </div>
        <div className="pl-12 pr-4 mt-24">
          <div className="container mx-auto px-6 microsite-capabilities-content">
            <p className="microsite-capabilities-kicker">
              5 CORE PLATFORM CAPABILITIES
            </p>
            <h2 className="microsite-capabilities-title">
              Bringing End-to-End AI-Led
              <br />
              Reinvention to the Enterprise
            </h2>
            <p className="microsite-capabilities-description">
              Five core capabilities working seamlessly together to help
              enterprises think smarter, act autonomously, and evolve
              continuously.
            </p>

            <div className="microsite-capabilities-scroll-wrap">
              <button
                type="button"
                className="microsite-cap-scroll-nav microsite-cap-scroll-nav-left"
                aria-label="Scroll capabilities left"
                onClick={() => scrollCapabilities("left")}
                disabled={!canScrollLeft}
              >
                <svg
                  className="microsite-cap-scroll-arrow"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                  style={{ transform: "rotate(180deg)" }}
                >
                  <path d="M3.5 12h15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                  <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              <div
                className="microsite-capabilities-scroll"
                role="list"
                ref={capabilitiesScrollRef}
              >
                {useCapabilities().map((cap, index) => (
                  <article
                    key={cap.id}
                    className={`microsite-capability-card ${cap.isActive ? "is-active" : ""}`}
                    data-cap-number={`${index + 1}`.padStart(2, "0")}
                    role="listitem"
                  >
                    <div className="microsite-capability-card-inner">
                      <div
                        className="microsite-capability-icon"
                        aria-hidden="true"
                      >
                        <img
                          src={capabilityIcons[cap.key]}
                          alt=""
                          loading="lazy"
                        />
                      </div>
                      <h3 className="microsite-capability-card-title">
                        {cap.title}
                      </h3>
                      <p className="microsite-capability-card-text">
                        {cap.description}
                      </p>
                    </div>
                  </article>
                ))}
              </div>

              <button
                type="button"
                className="microsite-cap-scroll-nav microsite-cap-scroll-nav-right"
                aria-label="Scroll capabilities right"
                onClick={() => scrollCapabilities("right")}
                disabled={!canScrollRight}
              >
                <svg
                  className="microsite-cap-scroll-arrow"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path d="M3.5 12h15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                  <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>
        <div className="microsite-capabilities-difference-block">
          <p className="microsite-capabilities-difference-kicker">
            WHY REINVENTION.AI IS DIFFERENT
          </p>
          <h2 className="microsite-capabilities-difference-title">
            When Humans and AI Lead Together, Enterprises Move Differently
          </h2>
          <p className="microsite-capabilities-difference-description">
            Reinvention.AI brings humans and AI together in a new operating
            model - where AI agents continuously sense, reason, execute, and
            improve across the enterprise. The result is not just faster work.
            It is a fundamentally different way to lead, operate, and deliver
            value.
          </p>
          <div className="microsite-home2-card-wrap">
            <div className="microsite-home2-card">
              <div className="microsite-home2-image-wrap">
                <img
                  src={homePage2Image}
                  alt="Reinvention AI multi-model intelligence"
                  className="microsite-home2-image"
                />
              </div>

              <div className="microsite-home2-content">
                <h2 className="microsite-home2-title">
                  Multi-model intelligence
                </h2>
                <p className="microsite-home2-description">
                  Reinvention.AI can orchestrate the best models for the work -
                  matching intelligence to outcome instead of locking teams into
                  one path.
                </p>
              </div>
            </div>

            <div className="microsite-home2-dots" aria-hidden="true">
              <span></span>
              <span className="is-active"></span>
              <span></span>
            </div>
          </div>

          <div className="microsite-capabilities-explore-block">
            <p className="microsite-capabilities-explore-kicker">
              EXPLORE THE WORLD OF REINVENTION.AI
            </p>
            <h2 className="microsite-capabilities-explore-title">
              One platform. Many futures.
            </h2>
            <p className="microsite-capabilities-explore-description">
              Reinvention.AI becomes the connective tissue across the
              enterprise - adapting to the domain, grounding in context and
              delivering outcomes at speed.
            </p>
          </div>
        </div>
      </section>

      {/* Section 7 - Domain Cards */}
      <section className="microsite-domains-section">
        <div className="container mx-auto px-6">
          <div className="microsite-domains-grid">
            <div className="microsite-domain-card">
              <div className="microsite-domain-card-inner">
                <div className="microsite-domain-icon" aria-hidden="true">
                  <img src={cpuChipIcon} alt="" loading="lazy" />
                </div>
                <h3 className="microsite-domain-title">Digital Core</h3>
                <p className="microsite-domain-description">
                  AI-native ERP, cloud, data and platform transformation.
                </p>
                <a href="#" className="microsite-domain-explore">
                  <span>Explore</span>
                  <svg
                    className="microsite-domain-explore-arrow"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M3.5 12h15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                    <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              </div>
            </div>

            <div className="microsite-domain-card">
              <div className="microsite-domain-card-inner">
                <div className="microsite-domain-icon" aria-hidden="true">
                  <img src={cyberIcon} alt="" loading="lazy" />
                </div>
                <h3 className="microsite-domain-title">Cybersecurity</h3>
                <p className="microsite-domain-description">
                  Zero-trust governance and non-human identity for agentic AI.
                </p>
                <a href="#" className="microsite-domain-explore">
                  <span>Explore</span>
                  <svg
                    className="microsite-domain-explore-arrow"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M3.5 12h15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                    <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              </div>
            </div>

            <div className="microsite-domain-card">
              <div className="microsite-domain-card-inner">
                <div className="microsite-domain-icon" aria-hidden="true">
                  <img src={coinsIcon} alt="" loading="lazy" />
                </div>
                <h3 className="microsite-domain-title">Finance</h3>
                <p className="microsite-domain-description">
                  Autonomous finance operations & real-time decision intelligence.
                </p>
                <a href="#" className="microsite-domain-explore">
                  <span>Explore</span>
                  <svg
                    className="microsite-domain-explore-arrow"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M3.5 12h15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                    <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              </div>
            </div>

            <div className="microsite-domain-card">
              <div className="microsite-domain-card-inner">
                <div className="microsite-domain-icon" aria-hidden="true">
                  <img src={globeIcon} alt="" loading="lazy" />
                </div>
                <h3 className="microsite-domain-title">Industry & Enterprise</h3>
                <p className="microsite-domain-description">
                  Domain-specific agents, ontologies, enterprise workflows.
                </p>
                <a href="#" className="microsite-domain-explore">
                  <span>Explore</span>
                  <svg
                    className="microsite-domain-explore-arrow"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M3.5 12h15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                    <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 8 - Journey CTA */}
      <JourneyCTA />

      {/* Footer */}
      <Footer />
    </div>
  );
};

export default MicroSitePage;

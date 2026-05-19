import React from "react";
import { Link } from "react-router-dom";
import { img } from "../../utils/assets";
import { useTheme } from "../../contexts/ThemeProvider";
import { ROUTE_PATHS } from "../../router/routes";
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
import lineDesign from "./assert/line_design.svg";
import "./microSite.css";
import useCapabilities from "./useCapabilities";

const capabilityIcons: Record<string, string> = {
  bulb: strategyIcon,
  agent: agentIcon,
  grid: marketplaceIcon,
  gear: settingsIcon,
};

const MicroSitePage: React.FC = () => {
  const { mode } = useTheme();
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);

  const handlePageScroll = (event: React.UIEvent<HTMLDivElement>) => {
    setIsHeaderScrolled(event.currentTarget.scrollTop > 0);
  };

  return (
    <div
      className="microsite-page min-h-screen bg-white dark:bg-gray-900 overflow-y-auto h-screen"
      onScroll={handlePageScroll}
    >
      {/* Header */}
      <header
        className={`microsite-header ${isHeaderScrolled ? "scrolled" : ""}`}
      >
        <div className="container microsite-header-inner py-4">
          <Link
            to="/microsite"
            className="microsite-brand-link flex items-center gap-2"
          >
            <img
              src={
                mode === "dark"
                  ? img("re-ai-full-logo-dark.svg")
                  : img("re-ai-full-logo.svg")
              }
              alt="REINVENTION.AI"
              className="h-5 w-auto"
            />
          </Link>
          <nav
            className="microsite-nav flex items-center gap-8"
            aria-label="Primary"
          >
            <a
              href="#home"
              className="active text-sm text-gray-700 dark:text-gray-300 transition-colors"
            >
              Home
            </a>
            <a
              href="#explore"
              className="text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-primary transition-colors"
            >
              Explore
            </a>
            <a
              href="#why"
              className="text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-primary transition-colors"
            >
              Why Reinvention.ai
            </a>
            <a
              href="#learn"
              className="text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-primary transition-colors"
            >
              Learn
            </a>
          </nav>
          <div className="microsite-header-cta">
            <Link
              to={ROUTE_PATHS.LOGIN}
              className="microsite-connect-btn rounded-sm border border-[#46AFB8] text-black font-medium hover:bg-primary hover:text-white transition-colors"
            >
              Let's Connect
            </Link>
          </div>
        </div>
      </header>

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
              <div className="microsite-capabilities-scroll" role="list">
                {useCapabilities().map((cap) => (
                  <article
                    key={cap.id}
                    className={`microsite-capability-card ${cap.isActive ? "is-active" : ""}`}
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
      <section className="microsite-journey-section">
        <img
          src={lineDesign}
          alt=""
          aria-hidden="true"
          className="microsite-journey-line-design"
        />
        <div className="container mx-auto px-6">
          <div className="microsite-journey-content">
            <div className="microsite-journey-copy">
              <p className="microsite-journey-kicker">START YOUR JOURNEY</p>
              <h2 className="microsite-journey-title">Let&apos;s Reinvent Together</h2>
            </div>
            <Link to={ROUTE_PATHS.LOGIN} className="microsite-journey-cta">
              <span>Connect With Us</span>
              <span className="microsite-journey-cta-arrow" aria-hidden="true">
                &rarr;
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="microsite-footer">
        <div className="container mx-auto px-6">
          <div className="microsite-footer-topline" aria-hidden="true"></div>

          <div className="microsite-footer-main">
            <div className="microsite-footer-brand-wrap">
              <span className="microsite-footer-chevron" aria-hidden="true">
                {'>'}
              </span>
              <span className="microsite-footer-brand-divider" aria-hidden="true"></span>
              <img
                src={img("re-ai-full-logo.svg")}
                alt="REINVENTION.AI"
                className="microsite-footer-brand-logo"
              />
            </div>

            <div className="microsite-footer-links-grid">
              <div className="microsite-footer-column">
                <h3 className="microsite-footer-heading">Quick Links</h3>
                <a href="#">Digital Core</a>
                <a href="#">Cybersecurity</a>
                <a href="#">Finance</a>
                <a href="#">Industry & Enterprise</a>
                <a href="#">Song</a>
                <a href="#">Supply Chain & Engineering</a>
                <a href="#">Talent</a>
              </div>

              <div className="microsite-footer-column">
                <h3 className="microsite-footer-heading">Company</h3>
                <a href="#">Learn</a>
                <a href="#">Why Reinvent.ai</a>
                <a href="#">Press</a>
                <a href="#">Contact</a>
              </div>

              <div className="microsite-footer-column">
                <h3 className="microsite-footer-heading">Support</h3>
                <a href="#">Help Center</a>
                <a href="#">Community</a>
                <a href="#">Technical Support</a>
                <a href="#">Accessibility</a>
              </div>

              <div className="microsite-footer-column">
                <h3 className="microsite-footer-heading">Legal</h3>
                <a href="#">Privacy Policy</a>
                <a href="#">Terms of Service</a>
                <a href="#">Cookie Policy</a>
              </div>
            </div>
          </div>

          <div className="microsite-footer-bottom">
            <p>© 2026 Reinvention.ai. All rights reserved.</p>
            <div className="microsite-footer-socials" aria-label="Social links">
              <a href="#" aria-label="Facebook">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h3V5h-3c-2.8 0-5 2.2-5 5v2H7v3h2v5h3v-5h3l1-3h-4v-2c0-1.1.9-2 2-2z" fill="currentColor"/></svg>
              </a>
              <a href="#" aria-label="X">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h3.6l4.3 6.1L17.6 4H20l-7 8 7 8h-3.6l-4.7-6.6L5.8 20H3.4l7-8L4 4z" fill="currentColor"/></svg>
              </a>
              <a href="#" aria-label="Instagram">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm0 2a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H7zm10.5 1.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" fill="currentColor"/></svg>
              </a>
              <a href="#" aria-label="LinkedIn">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm-1 6h3v10H4V10zm6 0h3v1.6c.5-.9 1.7-1.8 3.5-1.8 3 0 3.5 2 3.5 4.6V20h-3v-5c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V20h-3V10z" fill="currentColor"/></svg>
              </a>
              <a href="#" aria-label="Google">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.2c0-.7-.1-1.2-.2-1.8H12v3.4h5.1c-.2 1.1-.9 2.1-2 2.8v2.3h3.2c1.9-1.7 2.7-4.2 2.7-6.7z" fill="currentColor"/><path d="M12 21c2.4 0 4.5-.8 6-2.1l-3.2-2.3c-.9.6-1.9.9-2.8.9-2.2 0-4.1-1.5-4.8-3.5H3.9v2.3A9 9 0 0 0 12 21z" fill="currentColor"/><path d="M7.2 14c-.2-.6-.4-1.2-.4-2s.1-1.4.4-2V7.7H3.9A9 9 0 0 0 3 12c0 1.4.3 2.8.9 4l3.3-2z" fill="currentColor"/><path d="M12 6.5c1.3 0 2.5.5 3.4 1.3L18 5.3A8.8 8.8 0 0 0 12 3a9 9 0 0 0-8.1 4.7l3.3 2.3C7.9 8 9.8 6.5 12 6.5z" fill="currentColor"/></svg>
              </a>
              <a href="#" aria-label="YouTube">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 8.2a2.9 2.9 0 0 0-2-2c-1.8-.5-7.6-.5-7.6-.5s-5.8 0-7.6.5a2.9 2.9 0 0 0-2 2A30.7 30.7 0 0 0 2 12a30.7 30.7 0 0 0 .4 3.8 2.9 2.9 0 0 0 2 2c1.8.5 7.6.5 7.6.5s5.8 0 7.6-.5a2.9 2.9 0 0 0 2-2A30.7 30.7 0 0 0 22 12a30.7 30.7 0 0 0-.4-3.8zM10 15.2V8.8l5.2 3.2L10 15.2z" fill="currentColor"/></svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default MicroSitePage;

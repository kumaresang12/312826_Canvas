import React from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import JourneyCTA from "./components/JourneyCTA";
import ArrowButton from "./components/ArrowButton";
import ReinventionModelSection from "./components/ReinventionModelSection";
import DomainCardsSection from "./components/DomainCardsSection";
import IntroBlock from "./components/IntroBlock";
import Home2Card from "./components/Home2Card";
import CapabilityCardsRail from "./components/CapabilityCardsRail";
import DownArrowIndicator from "./components/DownArrowIndicator";
import bannerImage from "./assert/Banner.png";
import bgLanding from "./assert/BG_Landing 2.svg";
import downArrowImage from "./assert/down_arrow.png";
import reinventionHomeImage from "./assert/re_invention_home_page.png";
import compassSvg from "./assert/compass_1.svg";
import checkCircleBroken from "./assert/check-circle-broken.svg";
import strategyIcon from "./assert/strategy.svg";
import marketplaceIcon from "./assert/marketplace.svg";
import settingsIcon from "./assert/settings-01.svg";
import agentIcon from "./assert/agent_icon.svg";
import videoPlayerImage from "./assert/video_player.png";
import section3Person from "./assert/Section_3_person.png";
import homePage2Image from "./assert/home_page_2.png";
import "./microSite.css";
import useCapabilities from "./useCapabilities";

const capabilityIcons: Record<string, string> = {
  bulb: strategyIcon,
  agent: agentIcon,
  grid: marketplaceIcon,
  gear: settingsIcon,
};

const differenceCards = [
  {
    imageSrc: homePage2Image,
    imageAlt: "Reinvention AI multi-model intelligence",
    title: "Multi-model intelligence",
    description:
      "Reinvention.AI can orchestrate the best models for the work - matching intelligence to outcome instead of locking teams into one path.",
  },
  {
    imageSrc: homePage2Image,
    imageAlt: "Reinvention AI enterprise memory",
    title: "Enterprise memory",
    description:
      "Context, decisions and prior work stay grounded across teams so agents operate with continuity instead of starting cold every time.",
  },
  {
    imageSrc: homePage2Image,
    imageAlt: "Reinvention AI agentic execution",
    title: "Agentic execution",
    description:
      "From sensing to action, agents can move work forward with governance, escalation paths and continuous improvement built in.",
  },
];

const MicroSitePage: React.FC = () => {
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);
  const landingCapabilities = useCapabilities();

  const handlePageScroll = (event: React.UIEvent<HTMLDivElement>) => {
    setIsHeaderScrolled(event.currentTarget.scrollTop > 0);
  };

  const landingBackgroundStyle: React.CSSProperties = {
    backgroundImage: `url(${bgLanding})`,
    backgroundSize: "cover",
    backgroundRepeat: "no-repeat",
  };

  return (
    <div
      className="microsite-page min-h-screen bg-white dark:bg-gray-900 overflow-y-auto h-screen"
      onScroll={handlePageScroll}
    >
      <Header isScrolled={isHeaderScrolled} />

      <div style={landingBackgroundStyle}>
        {/* Hero Section */}
        <section
          id="home"
          className="microsite-hero"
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
                  <ArrowButton label="Start Reinventing" />
                </div>
              </div>
            </div>
          </div>
        </div>
        <DownArrowIndicator imageSrc={downArrowImage} />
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
        <section>
        <div className="microsite-section-3 pb-20">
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
        >
        <IntroBlock
          align="center"
          kicker="THE REINVENTION.AI MODEL"
          title={
            <>
              Human + AI collaboration turn
              <br />
              reinvention into a continuous capability
            </>
          }
        />
        <ReinventionModelSection />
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
          <div className="container mx-auto px-6">
            <IntroBlock
              kicker="5 CORE PLATFORM CAPABILITIES"
              title={
                <>
                  Bringing End-to-End AI-Led
                  <br />
                  Reinvention to the Enterprise
                </>
              }
              description="Five core capabilities working seamlessly together to help enterprises think smarter, act autonomously, and evolve continuously."
              align="left"
            />

            <CapabilityCardsRail
              items={landingCapabilities.map((cap, index) => ({
                id: cap.id,
                title: cap.title,
                description: cap.description,
                isActive: cap.isActive,
                number: `${index + 1}`.padStart(2, "0"),
                iconSrc: capabilityIcons[cap.key],
                iconAlt: "",
              }))}
            />
          </div>
        </div>
        <div className="microsite-capabilities-difference-block">
          <IntroBlock
            kicker="WHY REINVENTION.AI IS DIFFERENT"
            title="When Humans and AI Lead Together, Enterprises Move Differently"
            description="Reinvention.AI brings humans and AI together in a new operating model - where AI agents continuously sense, reason, execute, and improve across the enterprise. The result is not just faster work. It is a fundamentally different way to lead, operate, and deliver value."
            align="center"
          />
          <Home2Card
            items={differenceCards}
            showDots={true}
          />
        </div>
        {/* Section 7 - Domain Cards */}
        <div className="mt-20">
          <IntroBlock
            kicker="EXPLORE THE WORLD OF REINVENTION.AI"
            title="One platform. Many futures."
            description="Reinvention.AI becomes the connective tissue across the enterprise - adapting to the domain, grounding in context and delivering outcomes at speed."
            align="center"
          />
          <DomainCardsSection />
        </div>
        </section>
      </div>

      {/* Section 8 - Journey CTA */}
      <JourneyCTA />

      {/* Footer */}
      <Footer />
    </div>
  );
};

export default MicroSitePage;

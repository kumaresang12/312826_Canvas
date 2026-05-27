import React from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import JourneyCTA from "./components/JourneyCTA";
import ArrowButton from "./components/ArrowButton";
import IntroBlock from "./components/IntroBlock";
import DownArrowIndicator from "./components/DownArrowIndicator";
import StatsCardsSection from "./components/StatsCardsSection";
import useDigitalCorePageData from "./useDigitalCorePageData";
import { whyReinventionBackgroundImageSrc } from "./explorePageData.shared";
import quoteVectorSrc from "./assert/Vector.svg";
import bottomLineImageSrc from "./assert/Group 2147207413 (1).png";
import thesisModelDefaultIcon from "./assert/why-thesis-model-default.svg";
import thesisModelActiveIcon from "./assert/layers-three-01.svg";
import thesisGovernanceDefaultIcon from "./assert/why-thesis-governance-default.svg";
import thesisGovernanceActiveIcon from "./assert/why-thesis-governance-active.svg";
import thesisIntelligenceDefaultIcon from "./assert/why-thesis-intelligence-default.svg";
import thesisIntelligenceActiveIcon from "./assert/why-thesis-intelligence-active.svg";
import "./microSite.css";

type ThesisTabId = "model-fluid" | "glass-box" | "enterprise-aware";

type ThesisTab = {
  id: ThesisTabId;
  label: string;
  iconDefaultSrc: string;
  iconActiveSrc: string;
};

type ThesisContent = {
  title: React.ReactNode;
  description: React.ReactNode;
  contrarianKicker: string;
  contrarianCopy: React.ReactNode;
};

type EnterpriseChangeItem = {
  id: string;
  category: string;
  from: string;
  to: string;
};

const enterpriseChanges: EnterpriseChangeItem[] = [
  {
    id: "vendor-strategy",
    category: "VENDOR STRATEGY",
    from: "Multi-year commit to a single foundation model",
    to: "Models compete for your workloads, quarterly",
  },
  {
    id: "unit-economics",
    category: "UNIT ECONOMICS",
    from: "Flat model usage assumptions and static cost structures",
    to: "Dynamic model routing optimized for quality, latency, and unit cost",
  },
  {
    id: "time-to-adopt",
    category: "TIME-TO-ADOPT",
    from: "Quarterly adoption cycles tied to platform migrations",
    to: "Runtime model switching without re-platforming every workflow",
  },
  {
    id: "sovereignty",
    category: "SOVEREIGNTY",
    from: "Control concentrated in external model roadmaps",
    to: "Enterprise-owned orchestration, policies, and data-residency control",
  },
];

const whyReinventionStats = [
  {
    value: "0",
    description: "single-vendor lock-in",
  },
  {
    value: "30-70%",
    description: "reduction in inference unit cost",
  },
  {
    value: "Days",
    description: "to absorb the next frontier model",
  },
];

const thesisTabs: ThesisTab[] = [
  {
    id: "model-fluid",
    label: "Model Fluid Platform",
    iconDefaultSrc: thesisModelDefaultIcon,
    iconActiveSrc: thesisModelActiveIcon,
  },
  {
    id: "glass-box",
    label: "Glass-Box Governance",
    iconDefaultSrc: thesisGovernanceDefaultIcon,
    iconActiveSrc: thesisGovernanceActiveIcon,
  },
  {
    id: "enterprise-aware",
    label: "Enterprise-Aware Intelligence",
    iconDefaultSrc: thesisIntelligenceDefaultIcon,
    iconActiveSrc: thesisIntelligenceActiveIcon,
  },
];

const thesisContentByTab: Record<ThesisTabId, ThesisContent> = {
  "model-fluid": {
    title: "Models are depreciating assets. Orchestration is the appreciating one.",
    description:
      "Reinvention.AI treats models as interchangeable inputs to the system, not the system itself. Every task is routed in real time to the model best suited to it - by capability, latency, unit cost, data residency, and risk profile - across frontier, open-source, fine-tuned, and on-premise options. Procurement decisions decouple from architecture. Your investment compounds in the orchestration layer your enterprise owns, not in a single vendor's roadmap your enterprise rents.",
    contrarianKicker: "Contrarian View",
    contrarianCopy:
      "Most boards are being asked to standardize on a single model partner. We believe that is the most expensive decision an enterprise will make this decade. Picking the model should be a runtime decision, not a multi-year strategic commitment.",
  },
  "glass-box": {
    title: "Governance should be visible by design, not added after launch.",
    description:
      "Governance cannot be a static policy document when systems are autonomous and always-on. Reinvention.AI makes policy execution transparent at runtime - with traceability for each decision path, model invocation, and tool action. Compliance, risk, and audit teams move from reactive checkpoints to continuous assurance inside daily operations.",
    contrarianKicker: "Contrarian View",
    contrarianCopy:
      "Most enterprises are still trying to govern AI through manual approvals and periodic reviews. That model breaks at scale. Governance has to be embedded in the orchestration layer, so policy is enforced every time the system acts - not weeks later.",
  },
  "enterprise-aware": {
    title: "Intelligence wins only when it understands enterprise context.",
    description:
      "Raw model capability is not enough for business-critical decisions. Reinvention.AI grounds every workflow in enterprise realities - role boundaries, process intent, data lineage, and regulatory constraints. The result is intelligence that behaves with context, not just fluency, and produces outcomes the business can trust and operate at scale.",
    contrarianKicker: "Contrarian View",
    contrarianCopy:
      "Many teams assume frontier intelligence alone will produce enterprise-grade decisions. In practice, context is the moat. Without enterprise awareness, even strong models generate fragile outcomes that fail under real operational complexity.",
  },
};

const WhyReinventionPage: React.FC = () => {
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);
  const [activeThesisTab, setActiveThesisTab] =
    React.useState<ThesisTabId>("model-fluid");
  const [openChangeId, setOpenChangeId] =
    React.useState<string>("vendor-strategy");
  const pageData = useDigitalCorePageData();

  const handlePageScroll = (event: React.UIEvent<HTMLDivElement>) => {
    setIsHeaderScrolled(event.currentTarget.scrollTop > 0);
  };

  const backgroundStyle: React.CSSProperties = {
    backgroundImage: `url(${whyReinventionBackgroundImageSrc})`,
    backgroundSize: "cover",
    backgroundRepeat: "no-repeat",
  };

  const toggleChangeItem = (itemId: string) => {
    setOpenChangeId((current) => (current === itemId ? "" : itemId));
  };

  const activeThesisContent = thesisContentByTab[activeThesisTab];

  return (
    <div
      className="microsite-page min-h-screen bg-white dark:bg-gray-900 overflow-y-auto h-screen"
      onScroll={handlePageScroll}
    >
      <Header isScrolled={isHeaderScrolled} />

      <div className="digital-core-all-sections-bg" style={backgroundStyle}>
        <section className="digital-core-hero-section">
          <div className="container mx-auto digital-core-hero-container">
            <div className="digital-core-hero-copy">
              <IntroBlock
                align="left"
                kicker={pageData.hero.kicker}
                title={
                  <>
                    {pageData.hero.title}
                    {pageData.hero.subtitle ? (
                      <>
                        <br />
                        {pageData.hero.subtitle}
                      </>
                    ) : null}
                  </>
                }
                description={pageData.hero.description}
              />
              <div className="digital-core-hero-cta">
                <ArrowButton label={pageData.ctaLabel} />
              </div>
            </div>
            <div className="digital-core-hero-visual" aria-hidden="true">
              <img
                src={pageData.hero.bannerSrc}
                alt={pageData.hero.bannerAlt}
                className="digital-core-hero-image"
                loading="eager"
              />
            </div>
          </div>
        </section>

        <section className="pb-20">
          <DownArrowIndicator imageSrc={pageData.downArrowImageSrc} />
        </section>

        <section className="digital-core-agentic-section">
          <div className="container mx-auto px-12">
            <div className="mx-auto pb-20">
              <IntroBlock
                align="center"
                kicker={pageData.agentic.kicker}
                title={
                  <>
                    {pageData.agentic.title}
                    {pageData.agentic.subtitle ? (
                      <>
                        <br />
                        {pageData.agentic.subtitle}
                      </>
                    ) : null}
                  </>
                }
                description={pageData.agentic.description}
              />

              <div
                className="why-reinvention-thesis-strip"
                role="tablist"
                aria-label="Why Reinvention core pillars"
              >
                {thesisTabs.map((tab) => {
                  const isActive = activeThesisTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      className={`why-reinvention-thesis-item${isActive ? " is-active" : ""}`}
                      role="tab"
                      id={`why-reinvention-tab-${tab.id}`}
                      aria-selected={isActive}
                      aria-controls={`why-reinvention-panel-${tab.id}`}
                      onClick={() => setActiveThesisTab(tab.id)}
                    >
                      <span className="why-reinvention-thesis-icon" aria-hidden="true">
                        <img
                          src={isActive ? tab.iconActiveSrc : tab.iconDefaultSrc}
                          alt=""
                          className="why-reinvention-thesis-icon-img"
                          loading="lazy"
                        />
                      </span>
                      <span className="why-reinvention-thesis-label">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <section
                className="why-reinvention-argument-section"
                aria-label="Model orchestration point of view"
                role="tabpanel"
                id={`why-reinvention-panel-${activeThesisTab}`}
                aria-labelledby={`why-reinvention-tab-${activeThesisTab}`}
              >
                <h2 className="why-reinvention-argument-title">
                  {activeThesisContent.title}
                </h2>

                <div className="why-reinvention-argument-grid">
                  <div className="why-reinvention-argument-copy">
                    <p className="why-reinvention-argument-description">
                      {activeThesisContent.description}
                    </p>
                  </div>

                  <aside
                    className="why-reinvention-contrarian-card"
                    aria-label="Contrarian view"
                  >
                    <div className="microsite-section-3-quote-wrap why-reinvention-quote-wrap">
                      <div className="microsite-section-3-quote-shell">
                        <div className="circle-1"></div>
                        <div
                          className="microsite-section-3-quote-frame"
                          style={{ padding: "0.1px", background: "none" }}
                        >
                          <div className="microsite-section-3-quote-frame-1">
                            <div
                              className="microsite-section-3-quote-frame"
                              style={{ margin: "4px", background: "none" }}
                            >
                              <div className="microsite-section-3-quote-frame-1">
                                <p
                                  className="microsite-section-3-quote-text why-reinvention-contrarian-copy"
                                  style={{ padding: "1.6rem 2.25rem" }}
                                >
                                  <span className="why-reinvention-contrarian-kicker">
                                    {activeThesisContent.contrarianKicker}
                                  </span>
                                  {activeThesisContent.contrarianCopy}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="circle-2"></div>
                      </div>
                    </div>
                  </aside>
                </div>
              </section>

              <section
                className="why-reinvention-change-section"
                aria-label="What changes for the enterprise"
              >
                <h3 className="why-reinvention-change-title">
                  What changes for the enterprise
                </h3>

                <div className="why-reinvention-change-list">
                  {enterpriseChanges.map((item) => {
                    const isOpen = openChangeId === item.id;

                    return (
                      <article
                        key={item.id}
                        className={`why-reinvention-change-item${isOpen ? " is-open" : ""}`}
                        aria-expanded={isOpen}
                      >
                        <button
                          type="button"
                          className="why-reinvention-change-head why-reinvention-change-toggle"
                          onClick={() => toggleChangeItem(item.id)}
                          aria-expanded={isOpen}
                        >
                          <span className="why-reinvention-change-category">
                            {item.category}
                          </span>
                          <span
                            className="why-reinvention-change-icon"
                            aria-hidden="true"
                          >
                            {isOpen ? "−" : "+"}
                          </span>
                        </button>

                        {isOpen ? (
                          <div className="why-reinvention-change-content">
                            <div className="why-reinvention-change-col">
                              <p className="why-reinvention-change-label">
                                From
                              </p>
                              <p className="why-reinvention-change-value">
                                {item.from}
                              </p>
                            </div>
                            <div className="why-reinvention-change-col">
                              <p className="why-reinvention-change-label">To</p>
                              <p className="why-reinvention-change-value">
                                {item.to}
                              </p>
                            </div>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
                <StatsCardsSection
                  items={whyReinventionStats}
                  className="why-reinvention-stats"
                />
              </section>

              <section
                className="why-reinvention-portfolio-quote"
                aria-label="Strategic perspective quote"
              >
                <img
                  className="why-reinvention-portfolio-quote-mark is-left"
                  src={quoteVectorSrc}
                  alt=""
                  aria-hidden="true"
                />
                <p className="why-reinvention-portfolio-quote-text">
                  Your AI roadmap stops being a bet on one lab. It becomes a
                  portfolio you actively manage - and the optionality alone is
                  worth the platform.
                </p>
                <img
                  className="why-reinvention-portfolio-quote-mark is-right"
                  src={quoteVectorSrc}
                  alt=""
                  aria-hidden="true"
                />
              </section>

              <section
                className="why-reinvention-bottom-line-section"
                aria-label="The bottom line"
              >
                <div className="why-reinvention-bottom-line-card">
                  <div className="why-reinvention-bottom-line-copy">
                    <IntroBlock
                      align="left"
                      //   className="why-reinvention-bottom-line-intro"
                      //   kickerClassName="why-reinvention-bottom-line-kicker"
                      //   titleClassName="why-reinvention-bottom-line-title"
                      //   descriptionClassName="why-reinvention-bottom-line-description"
                      kicker="THE BOTTOM LINE"
                      title={
                        <>
                          What the frontier cannot give
                          <br />
                          you, we make yours.
                        </>
                      }
                      description="Every enterprise will soon rent the same intelligence. Very few will own the layer that makes it accountable, contextual, and theirs. Reinvention.AI is that layer - the part of your AI strategy that does not depreciate, does not lock you in, and does not belong to someone else's roadmap."
                    />
                    <div className="mt-8">
                      <ArrowButton label="See it in Action" />
                    </div>
                  </div>

                  <div
                    className="why-reinvention-bottom-line-visual"
                    aria-hidden="true"
                  >
                    <div className="why-reinvention-bottom-line-image-wrap">
                      <img
                        src={bottomLineImageSrc}
                        alt="Bottom line illustration"
                        className="why-reinvention-bottom-line-image"
                        loading="lazy"
                      />
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </section>
      </div>

      <JourneyCTA />
      <Footer />
    </div>
  );
};

export default WhyReinventionPage;

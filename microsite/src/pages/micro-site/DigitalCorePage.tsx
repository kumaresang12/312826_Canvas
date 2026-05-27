import React from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import JourneyCTA from "./components/JourneyCTA";
import ArrowButton from "./components/ArrowButton";
import IntroBlock from "./components/IntroBlock";
import Home2Card from "./components/Home2Card";
import StatsCardsSection from "./components/StatsCardsSection";
import OutcomeCardsSection from "./components/OutcomeCardsSection";
import ReinventionModelSection from "./components/ReinventionModelSection";
import DomainCardsSection from "./components/DomainCardsSection";
import "./microSite.css";
import BusinessCaseCardsSection from "./components/BusinessCaseCardsSection";
import CapabilityCardsRail from "./components/CapabilityCardsRail";
import DownArrowIndicator from "./components/DownArrowIndicator";
import useDigitalCorePageData from "./useDigitalCorePageData";

const DigitalCorePage: React.FC = () => {
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);
  const pageData = useDigitalCorePageData();

  const handlePageScroll = (event: React.UIEvent<HTMLDivElement>) => {
    setIsHeaderScrolled(event.currentTarget.scrollTop > 0);
  };

  const digitalCoreBackgroundStyle: React.CSSProperties = {
    backgroundImage: `url(${pageData.backgroundImageSrc})`,
    backgroundSize: "cover",
    backgroundRepeat: "no-repeat",
  };

  return (
    <div
      className="microsite-page min-h-screen bg-white dark:bg-gray-900 overflow-y-auto h-screen"
      onScroll={handlePageScroll}
    >
      <Header isScrolled={isHeaderScrolled} />

      <div
        className="digital-core-all-sections-bg"
        style={digitalCoreBackgroundStyle}
      >
        {/* Hero Section */}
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

        {/* Content Section */}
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
            </div>
            <StatsCardsSection items={pageData.agenticStats} />
          </div>
        </section>

        <section className="digital-core-rebuild-section">
          <div className="container mx-auto px-12 mb-20">
            <IntroBlock
              align="center"
              className="digital-core-rebuild-intro"
              titleClassName="digital-core-rebuild-title"
              descriptionClassName="digital-core-rebuild-description"
              kicker={pageData.rebuild.kicker}
              title={
                <>
                  {pageData.rebuild.title}
                  {pageData.rebuild.subtitle ? (
                    <>
                      <br />
                      {pageData.rebuild.subtitle}
                    </>
                  ) : null}
                </>
              }
              description={pageData.rebuild.description}
            />
          </div>
          <ReinventionModelSection model={pageData.rebuildModel} />
        </section>

        <section className="microsite-model-section">
          <IntroBlock
            align="center"
            kicker={pageData.offerings.kicker}
            title={pageData.offerings.title}
            description={pageData.offerings.description}
          />
          <DomainCardsSection items={pageData.offerings.cards} showExplore={false} />
        </section>
        <section className="digital-core-engage-section">
          <div className="container mx-auto px-12">
            <IntroBlock
              align="center"
              kicker={pageData.engage.kicker}
              title={pageData.engage.title}
              description={pageData.engage.description}
              className="digital-core-engage-intro"
            />

            <Home2Card
              imageSrc={pageData.engage.cardImageSrc}
              imageAlt={pageData.engage.cardImageAlt}
              title={pageData.engage.cardTitle}
              className="digital-core-engage-home2-wrap"
              body={
                <ul className="digital-core-engage-list">
                  {pageData.engage.bulletItems.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              }
            />
          </div>
        </section>

        <section className="digital-core-outcomes-section">
          <div className="container mx-auto px-12">
            <IntroBlock
              align="center"
              kicker={pageData.outcomes.kicker}
              title={
                <>
                  {pageData.outcomes.title}
                  {pageData.outcomes.subtitle ? (
                    <>
                      <br />
                      {pageData.outcomes.subtitle}
                    </>
                  ) : null}
                </>
              }
              description={pageData.outcomes.description}
              className="digital-core-outcomes-intro"
            />
          </div>

          <OutcomeCardsSection items={pageData.outcomes.cards} />
        </section>

        {/* Business Case Section */}
        <section className="digital-core-business-case-section">
          <div className="mx-20 px-20">
            <IntroBlock
              align="center"
              kicker={pageData.businessCase.kicker}
              title={pageData.businessCase.title}
              description={pageData.businessCase.description}
            />
            <BusinessCaseCardsSection
              items={pageData.businessCase.items}
              className="bc-cards-grid--section"
            />
          </div>
        </section>

        <section className="digital-core-next-step-section">
          <div className="mx-20 px-20">
            <IntroBlock
              align="left"
              descriptionClassName="digital-core-next-step-description"
              kicker={pageData.nextStep.kicker}
              title={pageData.nextStep.title}
              description={pageData.nextStep.description}
            />
            <CapabilityCardsRail
              items={pageData.nextStep.cards}
              layout="grid"
              gridOverlap
              className="digital-core-how-start-rail"
            />
          </div>
        </section>
      </div>

      <JourneyCTA />
      <Footer />
    </div>
  );
};

export default DigitalCorePage;

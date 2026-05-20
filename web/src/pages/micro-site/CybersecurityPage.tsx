import React from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import JourneyCTA from "./components/JourneyCTA";
import ReinventionModelSection from "./components/ReinventionModelSection";
import DomainCardsSection from "./components/DomainCardsSection";
import bgSection_5 from "./assert/BG_Section_5.svg";
import "./microSite.css";

const CybersecurityPage: React.FC = () => {
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);

  const handlePageScroll = (event: React.UIEvent<HTMLDivElement>) => {
    setIsHeaderScrolled(event.currentTarget.scrollTop > 0);
  };

  return (
    <div
      className="microsite-page min-h-screen bg-white dark:bg-gray-900 overflow-y-auto h-screen"
      onScroll={handlePageScroll}
    >
      <Header isScrolled={isHeaderScrolled} />

      {/* Hero Section */}
      <section className="microsite-hero" style={{ minHeight: "600px" }}>
        <div className="container mx-auto px-6 py-20">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold text-[#46AFB8] uppercase mb-4">Cybersecurity</p>
            <h1 className="text-5xl font-bold mb-6">
              Zero-Trust Governance and Non-Human Identity for Agentic AI
            </h1>
            <p className="text-xl text-gray-600 dark:text-gray-400 mb-8">
              Protect your enterprise with zero-trust security architecture designed for AI-powered operations.
            </p>
          </div>
        </div>
      </section>

      {/* Content Section */}
      <section className="py-20 bg-gray-50 dark:bg-gray-800">
        <div className="container mx-auto px-6">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl font-bold mb-8">Cybersecurity Capabilities</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <h3 className="text-xl font-semibold mb-4">Zero-Trust Architecture</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  Implement comprehensive zero-trust security models that verify every access request.
                </p>
              </div>
              <div>
                <h3 className="text-xl font-semibold mb-4">AI Agent Governance</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  Secure non-human identities and ensure AI agents operate within defined boundaries.
                </p>
              </div>
              <div>
                <h3 className="text-xl font-semibold mb-4">Threat Detection</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  AI-powered threat detection and response for real-time security monitoring.
                </p>
              </div>
              <div>
                <h3 className="text-xl font-semibold mb-4">Compliance & Audit</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  Maintain compliance with automated audit trails and governance reporting.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        className="microsite-model-section"
        style={{
          backgroundImage: `url(${bgSection_5})`,
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
        }}
      >
        <ReinventionModelSection />
      </section>

      <DomainCardsSection />
      <JourneyCTA />
      <Footer />
    </div>
  );
};

export default CybersecurityPage;

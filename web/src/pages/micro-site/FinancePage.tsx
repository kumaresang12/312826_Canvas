import React from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import JourneyCTA from "./components/JourneyCTA";
import ReinventionModelSection from "./components/ReinventionModelSection";
import DomainCardsSection from "./components/DomainCardsSection";
import bgSection_5 from "./assert/BG_Section_5.svg";
import "./microSite.css";

const FinancePage: React.FC = () => {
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
            <p className="text-sm font-semibold text-[#46AFB8] uppercase mb-4">Finance</p>
            <h1 className="text-5xl font-bold mb-6">
              Autonomous Finance Operations & Real-Time Decision Intelligence
            </h1>
            <p className="text-xl text-gray-600 dark:text-gray-400 mb-8">
              Transform financial operations with AI-driven automation and intelligent decision-making.
            </p>
          </div>
        </div>
      </section>

      {/* Content Section */}
      <section className="py-20 bg-gray-50 dark:bg-gray-800">
        <div className="container mx-auto px-6">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl font-bold mb-8">Finance Capabilities</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <h3 className="text-xl font-semibold mb-4">Autonomous Operations</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  Automate routine financial processes with intelligent agents that work 24/7.
                </p>
              </div>
              <div>
                <h3 className="text-xl font-semibold mb-4">Real-Time Analytics</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  Get instant insights into financial performance with AI-powered analytics.
                </p>
              </div>
              <div>
                <h3 className="text-xl font-semibold mb-4">Risk Management</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  Identify and mitigate financial risks with predictive AI models.
                </p>
              </div>
              <div>
                <h3 className="text-xl font-semibold mb-4">Forecast Accuracy</h3>
                <p className="text-gray-600 dark:text-gray-400">
                  Improve financial forecasting with machine learning-driven predictions.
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

export default FinancePage;

import React from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import IntroBlock from "./components/IntroBlock";
import ArrowButton from "./components/ArrowButton";
import { connectBackgroundImageSrc } from "./explorePageData.shared";
import circleCheckIcon from "./assert/check-circle-broken.svg";
import "./microSite.css";

const ConnectPage: React.FC = () => {
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);

  const handlePageScroll = (event: React.UIEvent<HTMLDivElement>) => {
    setIsHeaderScrolled(event.currentTarget.scrollTop > 0);
  };

  const connectBackgroundStyle: React.CSSProperties = {
    backgroundImage: `url(${connectBackgroundImageSrc})`,
    backgroundSize: "cover",
    backgroundRepeat: "no-repeat",
  };

  return (
    <div
      className="microsite-page min-h-screen bg-white dark:bg-gray-900 overflow-y-auto h-screen"
      onScroll={handlePageScroll}
    >
      <Header isScrolled={isHeaderScrolled} />

      <div className="digital-core-all-sections-bg" style={connectBackgroundStyle}>
        <main className="connect-page-main" aria-label="Connect with Reinvention.AI">
          <section className="connect-page-shell">
            <div className="connect-page-left">
              <IntroBlock
                align="left"
                // className="connect-page-intro"
                // kickerClassName="connect-page-kicker"
                // titleClassName="connect-page-title"
                // descriptionClassName="connect-page-description"
                kicker="LET'S CONNECT"
                title="Get access to the demo."
                description="See Reinvention.AI in your context - with your data shape, your governance posture, your industry. A short, working session with the platform team."
              />

              <ul className="connect-page-benefits" role="list">
                <li className="connect-page-benefit">
                  <img src={circleCheckIcon} alt="" aria-hidden="true" className="connect-page-benefit-icon" />
                  <span>30-minute working session, tailored to your industry</span>
                </li>
                <li className="connect-page-benefit">
                  <img src={circleCheckIcon} alt="" aria-hidden="true" className="connect-page-benefit-icon" />
                  <span>Live walkthrough - multi-model routing, governance, memory</span>
                </li>
                <li className="connect-page-benefit">
                  <img src={circleCheckIcon} alt="" aria-hidden="true" className="connect-page-benefit-icon" />
                  <span>Reference architecture for your first agentic use case</span>
                </li>
                <li className="connect-page-benefit">
                  <img src={circleCheckIcon} alt="" aria-hidden="true" className="connect-page-benefit-icon" />
                  <span>Follow-up access to the learning library</span>
                </li>
              </ul>

              <p className="connect-page-response">AVERAGE RESPONSE TIME • UNDER 24 HOURS</p>
            </div>

            <form className="connect-page-form-card" aria-label="Connect request form">
              <div className="connect-page-grid">
                <label className="connect-page-field">
                  <span>First Name</span>
                  <input type="text" name="firstName" />
                </label>
                <label className="connect-page-field">
                  <span>Last Name</span>
                  <input type="text" name="lastName" />
                </label>

                <label className="connect-page-field">
                  <span>Work email</span>
                  <input type="email" name="email" />
                </label>
                <label className="connect-page-field">
                  <span>Company</span>
                  <input type="text" name="company" />
                </label>

                <label className="connect-page-field">
                  <span>Job title</span>
                  <input type="text" name="jobTitle" />
                </label>
                <label className="connect-page-field">
                  <span>Company Size</span>
                  <input type="text" name="companySize" />
                </label>

                <label className="connect-page-field">
                  <span>Industry</span>
                  <input type="text" name="industry" />
                </label>
                <label className="connect-page-field">
                  <span>Primary interest</span>
                  <input type="text" name="primaryInterest" />
                </label>
              </div>

              <label className="connect-page-field connect-page-field--full">
                <span>What would you like to see in the demo? (optional)</span>
                <textarea name="notes" rows={4} />
              </label>

              <label className="connect-page-consent">
                <input type="checkbox" name="consent" />
                <span>
                  I agree to be contacted by the Reinvention.AI team about my demo request
                  and related updates.
                </span>
              </label>

              <div className="connect-page-actions">
                <p className="connect-page-privacy">
                  We&apos;ll never share your details. Read our privacy notice.
                </p>
                <ArrowButton
                  label="Request Demo Access"
                  type="submit"
                  className="connect-page-submit"
                />
              </div>
            </form>
          </section>
        </main>
      </div>

      <Footer />
    </div>
  );
};

export default ConnectPage;
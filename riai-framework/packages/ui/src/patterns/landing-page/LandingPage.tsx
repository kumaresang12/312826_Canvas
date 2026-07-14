import React, { useEffect, useState } from 'react';
import './styles.css';

export interface LandingPageProps {
  /** Product name — used in hero and as fallback logo text */
  appName: string;
  /**
   * Full-width header bar rendered at the top of the page.
   * When provided, replaces the built-in top-left brand text.
   * Pass `<HeaderBar left={<YourBrand />} />` for a visually consistent header.
   * The CanvasLandingPage (in @riai/canvas-shell) supplies this automatically.
   */
  header?: React.ReactNode;
  /** Top-left brand element used when `header` is not provided; defaults to appName text */
  logo?: React.ReactNode;
  /** Big left text; defaults to appName */
  heroTitle?: React.ReactNode;
  /** Below title; defaults to "Powered by AI" */
  heroSubtitle?: string;
  /** Pill badge above the title; defaults to "AI-POWERED" */
  heroBadgeText?: string;
  /** Card heading; defaults to "Get Started" */
  cardTitle?: string;
  /** Login button label; defaults to "Login with SSO" */
  loginButtonText?: string;
  /** Called when the login button is clicked */
  onLogin: () => void;
  /** If omitted, no support line is shown */
  supportHref?: string;
  /** Bottom-right footer copy */
  copyrightText?: string;
  /** Dims and disables the card (auth in progress) */
  isLoading?: boolean;
  /** Show session expired banner */
  sessionExpired?: boolean;
  /** Called when the session expired banner is dismissed */
  onDismissSessionExpired?: () => void;
}

/* Inline the stars SVG so there are no asset-path dependencies on the framework package. */
const StarsIcon: React.FC = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M8.66602 17.3332L9.71196 19.4251C10.0659 20.133 10.2429 20.487 10.4794 20.7938C10.6892 21.066 10.9332 21.31 11.2054 21.5198C11.5122 21.7562 11.8662 21.9332 12.5741 22.2872L14.666 23.3332L12.5741 24.3791C11.8662 24.7331 11.5122 24.9101 11.2054 25.1465C10.9332 25.3564 10.6892 25.6004 10.4794 25.8726C10.2429 26.1793 10.0659 26.5333 9.71196 27.2413L8.66602 29.3332L7.62007 27.2413C7.26609 26.5333 7.08909 26.1793 6.85264 25.8726C6.64283 25.6004 6.39881 25.3564 6.12661 25.1465C5.81986 24.9101 5.46588 24.7331 4.7579 24.3791L2.66602 23.3332L4.7579 22.2872C5.46588 21.9332 5.81986 21.7562 6.12661 21.5198C6.39881 21.31 6.64283 21.066 6.85264 20.7938C7.08909 20.487 7.26609 20.133 7.62007 19.4251L8.66602 17.3332Z"
      fill="#D9A439"
    />
    <path
      d="M19.9993 2.6665L21.5708 6.7524C21.9469 7.73004 22.1349 8.21885 22.4272 8.63003C22.6864 8.99444 23.0047 9.31283 23.3692 9.57195C23.7803 9.86432 24.2692 10.0523 25.2468 10.4283L29.3327 11.9998L25.2468 13.5713C24.2692 13.9473 23.7803 14.1354 23.3692 14.4277C23.0047 14.6868 22.6864 15.0052 22.4272 15.3696C22.1349 15.7808 21.9469 16.2696 21.5708 17.2473L19.9994 21.3332L18.4279 17.2473C18.0518 16.2696 17.8638 15.7808 17.5715 15.3696C17.3123 15.0052 16.994 14.6868 16.6295 14.4277C16.2184 14.1354 15.7295 13.9473 14.7519 13.5713L10.666 11.9998L14.7519 10.4283C15.7295 10.0523 16.2184 9.86432 16.6295 9.57195C16.994 9.31283 17.3123 8.99444 17.5715 8.63003C17.8638 8.21885 18.0518 7.73003 18.4279 6.75239L19.9993 2.6665Z"
      fill="#D9A439"
    />
  </svg>
);

/**
 * Dumb presentational landing / splash page.
 *
 * Zero auth, zero router, zero context. Ported from web/src/pages/LoginPage.tsx.
 * The smart wrapper is @riai/canvas-shell CanvasLandingPage.
 */
export const LandingPage: React.FC<LandingPageProps> = ({
  appName,
  header,
  logo,
  heroTitle,
  heroSubtitle = 'Powered by AI',
  heroBadgeText = 'AI-POWERED',
  cardTitle = 'Get Started',
  loginButtonText = 'Login with SSO',
  onLogin,
  supportHref,
  copyrightText,
  isLoading = false,
  sessionExpired = false,
  onDismissSessionExpired,
}) => {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add('canvas-landing-no-scroll');
    return () => {
      html.classList.remove('canvas-landing-no-scroll');
    };
  }, []);

  const [localDismissed, setLocalDismissed] = useState(false);
  const showBanner = sessionExpired && !localDismissed;

  const handleDismiss = () => {
    setLocalDismissed(true);
    onDismissSessionExpired?.();
  };

  return (
    <div
      className={['canvas-landing', isLoading ? 'canvas-landing--loading' : '']
        .filter(Boolean)
        .join(' ')}
    >
      {/* Session expired banner */}
      {showBanner && (
        <div className="canvas-landing__session-banner" role="alert">
          <span>Session expired — please sign in again.</span>
          <button
            type="button"
            className="canvas-landing__session-banner-close"
            aria-label="Dismiss"
            onClick={handleDismiss}
          >
            &#x2715;
          </button>
        </div>
      )}

      {/* Header — either the slot or the simple fallback brand mark */}
      {header ? (
        <div className="canvas-landing__header">{header}</div>
      ) : (
        <div className="canvas-landing__brand" aria-label={appName}>
          {logo ?? <span>{appName}</span>}
        </div>
      )}

      {/* Main centred content */}
      <main className="canvas-landing__main">
        <div className="canvas-landing__row">
          {/* Left hero */}
          <div className="canvas-landing__hero">
            <div className="canvas-landing__hero-inner">
              {/* Badge pill with sparkle stars top-right */}
              <div className="canvas-landing__badge-wrap">
                <span className="canvas-landing__badge" aria-hidden="true">
                  {heroBadgeText}
                </span>
                <div className="canvas-landing__badge-stars">
                  <StarsIcon />
                </div>
              </div>

              <h1 className="canvas-landing__title">{heroTitle ?? appName}</h1>
              <p className="canvas-landing__subtitle">{heroSubtitle}</p>
            </div>
          </div>

          {/* Right SSO card */}
          <div className="canvas-landing__card-wrap">
            <div className="canvas-landing__card">
              <div className="canvas-landing__card-glow" aria-hidden="true" />
              <div className="canvas-landing__card-border">
                <div className="canvas-landing__card-inner">
                  <h2 className="canvas-landing__card-title">{cardTitle}</h2>

                  <button
                    type="button"
                    className="canvas-landing__login-btn"
                    onClick={onLogin}
                    disabled={isLoading}
                  >
                    {loginButtonText}
                  </button>

                  {supportHref && (
                    <p className="canvas-landing__support">
                      Having trouble signing in?{' '}
                      <a href={supportHref} rel="noreferrer">
                        Contact IT Support
                      </a>
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {copyrightText && (
        <footer className="canvas-landing__footer" aria-label="Copyright">
          {copyrightText}
        </footer>
      )}
    </div>
  );
};

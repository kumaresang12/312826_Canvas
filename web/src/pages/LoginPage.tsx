import { Button, Toast, Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/hooks/useAuth";
import { STORAGE_KEYS } from "../auth/authUtils";
import AuthSkeletonScreen from "../auth/components/AuthSkeletonScreen";
import { useTheme } from "../contexts/ThemeProvider";
import { ROUTE_PATHS } from '../router/paths';
import { img } from "../utils/assets";

const AUTH_TRANSITION_LOADING_KEY = "auth_transition_loading";

const LoginPage: React.FC = () => {
  const { t: tPages } = useTranslation('pages');
  const { t: tCommon } = useTranslation('common');
  const { login, status, isAuthenticated, userInfo } = useAuth();
  const { mode } = useTheme();
  const [isSigningIn, setIsSigningIn] = React.useState(false);
  const [showSessionExpiredNotice, setShowSessionExpiredNotice] = React.useState(false);

  React.useEffect(() => {
    document.documentElement.classList.add("login-no-scroll");
    document.body.classList.add("login-no-scroll");
    return () => {
      document.documentElement.classList.remove("login-no-scroll");
      document.body.classList.remove("login-no-scroll");
    };
  }, []);

  React.useEffect(() => {
    const shouldShowNotice = sessionStorage.getItem(STORAGE_KEYS.SESSION_EXPIRED_TOAST) === "1";
    if (shouldShowNotice) {
      setShowSessionExpiredNotice(true);
    }
  }, []);

  const dismissSessionExpiredNotice = () => {
    setShowSessionExpiredNotice(false);
    sessionStorage.removeItem(STORAGE_KEYS.SESSION_EXPIRED_TOAST);
  };

  if (status === "loading") {
    return <AuthSkeletonScreen />;
  }

  if (isAuthenticated) {
    const redirectTo = userInfo?.roles?.length
      ? ROUTE_PATHS.HOME
      : ROUTE_PATHS.UNAUTHORIZED;
    return <Navigate to={redirectTo} replace />;
  }

  const handleLoginClick = () => {
    sessionStorage.removeItem(STORAGE_KEYS.SESSION_EXPIRED_TOAST);
    setIsSigningIn(true);
    sessionStorage.setItem(AUTH_TRANSITION_LOADING_KEY, "1");
    login();
  };

  if (isSigningIn) {
    return <AuthSkeletonScreen />;
  }

  return (
    <div className="login-page relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
      {showSessionExpiredNotice && (
        <Toast
          title={tPages('login?.sessionExpiredTitle')}
          message={tPages('login?.sessionExpiredMessage')}
          variant="error"
          onClose={dismissSessionExpiredNotice}
        />
      )}
      <div className="absolute left-spacing-xl top-spacing-lg z-20">
        <Link to={ROUTE_PATHS.LOGIN} className="login-brand flex items-center">
          <img
            src={
              mode === "dark"
                ? img("re-ai-full-logo-dark.svg")
                : img("re-ai-full-logo.svg")
            }
            alt={tPages('login?.brandAlt')}
            className="login-brand-logo h-6 w-auto"
          />
        </Link>
      </div>
      <div className="absolute inset-0" />
      <div className="login-page__main relative z-10 flex flex-1 flex-col items-center justify-center pb-spacing-2xl">
        <div className="login-page__row relative z-10 flex w-full flex-col items-center justify-center lg:flex-row">
          <div className="login-page__left items-center">
            <div className="flex w-full flex-col items-start justify-center text-center lg:w-1/2 lg:text-left">
              <div className="login-hero-badge-wrap relative inline-flex items-center">
                <Button
                  size="md"
                  variant="primary"
                  className="login-ai-driven-btn uppercase"
                >
                  {tPages('login?.aiDriven')}
                </Button>

                <div className="login-hero-stars right-6 top-4 absolute text-primary">
                  <img
                    src={img("re-ai-stars.svg")}
                    alt=""
                    className="svg-icon"
                    width={20}
                    height={20}
                    aria-hidden
                  />
                </div>
              </div>

              <h1 className="login-hero-title">{tPages('login?.heroTitle')}</h1>
              <p className="login-hero-subtitle whitespace-nowrap font-light">
                {tPages('login?.heroSubtitle')}
              </p>
            </div>
          </div>

          <div className="login-page__right flex items-center justify-center">
            <div className="login-sso-card">
              <div className="login-sso-card__glow" />

              <div className="login-sso-card__border">
                <div className="login-sso-card__inner">
                  <h2 className="login-card-title">{tPages('login?.cardTitle')}</h2>

                  <button
                    type="button"
                    onClick={handleLoginClick}
                    className="login-sso-btn w-full transition-all btn-login-gradient"
                  >
                    {tPages('login?.loginWithSso')}
                  </button>

                  <p className="mt-6 text-[13px] text-text-secondary">
                    {tPages('login?.havingTrouble')}{" "}
                    <a
                      href="mailto:riai.demo.support@accenture.com?subject=Reinvention.ai%20support"
                      className="font-medium text-primary hover:underline"
                    >
                      {tPages('login?.contactSupport')}
                    </a>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Typography
        variant="caption"
        className="login-footer fixed z-20 text-text-caption pointer-events-none"
      >
        {tCommon('footer?.copyright')}
      </Typography>
    </div>
  );
};

export default LoginPage;

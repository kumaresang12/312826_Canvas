import { Button, Typography } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';

import { useAuth } from '../auth/hooks/useAuth';
import Loader from '../components/Loader';
import { ROUTE_PATHS } from '../router/routes';
import Logo from '/images/reinventLogo.svg';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LoginPage: React.FC = () => {
  const { login, status, isAuthenticated } = useAuth();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (status === 'loading') {
    return <Loader text="Loading..." />;
  }

  if (isAuthenticated) {
    return <Navigate to={ROUTE_PATHS.HOME} replace />;
  }

  React.useEffect(() => {
    document.documentElement.classList.add('login-no-scroll');
    document.body.classList.add('login-no-scroll');
    return () => {
      document.documentElement.classList.remove('login-no-scroll');
      document.body.classList.remove('login-no-scroll');
    };
  }, []);

  const validateEmail = (value: string) => {
    if (!value) return 'Email is required';
    if (!EMAIL_REGEX.test(value)) return 'Please enter a valid work email';
    return null;
  };

  const isEmailValid = EMAIL_REGEX.test(email.trim());

  const handleSubmit = () => {
    const validationError = validateEmail(email);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    login();
  };

  return (
    <div className="login-page relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
      <div className="absolute left-spacing-xl top-spacing-lg z-20">
        <Link to={ROUTE_PATHS.LOGIN} className="flex items-center gap-spacing-sm">
          <img src={Logo} alt="Reinvention.AI" className="h-[28px] w-auto" />
          <span className="text-[18px] font-normal text-text-primary">
            <span className="font-semibold">RE</span>INVENTION.AI
          </span>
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
                  className="login-ai-driven-btn uppercase tracking-widest rounded-lg"
                >
                  AI-DRIVEN
                </Button>

                <div className="absolute -right-4 -top-2 text-primary">
                  <img
                    src="/images/re-ai-stars.svg"
                    alt=""
                    className="svg-icon"
                    width={20}
                    height={20}
                    aria-hidden
                  />
                </div>
              </div>

              <h1 className="login-hero-title">Reinvention</h1>
              <p className="login-hero-subtitle whitespace-nowrap font-light text-text-secondary">
                Reinvent Smarter with AI
              </p>
            </div>
          </div>

          <div className="login-page__right login-card-wrapper flex w-full items-center justify-center py-spacing-lg lg:w-auto">
            <div className="login-card-content relative">
              <div className="mb-spacing-xl">
                <Typography variant="h2" className="login-card-title">
                  Get Started with AI
                </Typography>
              </div>

              <form
                className="space-y-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSubmit();
                }}
              >
                <div>
                  <input
                    type="email"
                    value={email}
                    placeholder="Official Email"
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    onBlur={() => setError(validateEmail(email))}
                    className={`
                      login-input w-full rounded-lg border px-spacing-md py-2.5
                      text-base leading-snug text-text-primary
                      focus:outline-none focus:ring-1
                      ${
                        error
                          ? 'border-danger focus:ring-danger-light'
                          : 'border-border-default focus:border-border-focus focus:ring-primary/20'
                      }
                    `}
                  />

                  {error && (
                    <Typography variant="helper" className="mt-spacing-sm text-danger">
                      {error}
                    </Typography>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  disabled={!isEmailValid}
                  className="login-submit-btn w-full rounded-lg py-3 disabled:cursor-not-allowed"
                >
                  Login
                </Button>
                <Typography variant="caption" className="text-text-secondary">
                  Having trouble signing in?{' '}
                  <a href="#" className="font-medium text-accent-teal hover:underline">
                    Contact IT Support
                  </a>
                </Typography>
              </form>
            </div>
          </div>
        </div>
      </div>
      <Typography
        variant="caption"
        className="fixed bottom-[10px] right-[14px] z-20 text-text-caption pointer-events-none"
      >
        © 2026 Accenture. All rights reserved.
      </Typography>
    </div>
  );
};

export default LoginPage;

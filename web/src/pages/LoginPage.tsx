import { Button, Typography } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';

import { useAuth } from '../auth/hooks/useAuth';
import Loader from '../components/Loader';
import { ROUTE_PATHS } from '../router/routes';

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
    <div className="relative h-screen w-full min-w-0 overflow-hidden bg-bg-default flex items-center justify-center">
      <div className="absolute inset-0" />

      <div className="relative z-10 flex w-full flex-col items-center justify-center gap-spacing-3xl lg:flex-row lg:p-spacing-3xl">
        <div className="items-center">
          <div className="flex w-full flex-col items-start justify-center text-center lg:w-1/2 lg:text-left">
            <div className="login-hero-badge-wrap relative inline-flex items-center">
              <Button size="md" variant="primary" className="login-ai-driven-btn uppercase tracking-widest rounded-lg">
                AI-DRIVEN
              </Button>

              <div className="absolute -right-8 -top-2 text-primary">
                <img src="/images/re-ai-stars.svg" alt="" className="svg-icon" width={20} height={20} aria-hidden />
              </div>
            </div>

            <Typography variant="hero" className="login-hero-title mb-spacing-md font-light">
              Reinvention
            </Typography>
            <Typography variant="h2" className="login-hero-subtitle whitespace-nowrap font-light text-text-secondary">
              Reinvent Smarter with AI
            </Typography>
          </div>
        </div>

        <div className="flex w-full items-center justify-center py-spacing-xl lg:w-1/2">
          <div className="login-card-outer rounded-glass-lg border-2 border-login-card-border p-spacing-md">
            <div className="login-card-outer-inner rounded-glass-sm border-4 border-login-card-border p-spacing-md">
              <div className="login-card-content relative rounded-[20px] border-2 border-accent-teal px-spacing-3xl py-spacing-3xl shadow-none">
                <div className="mb-spacing-3xl">
                  <Typography variant="h2" className="mb-spacing-sm font-light !text-text-primary">
                    Get Started with AI
                  </Typography>

                  <Typography variant="body-md" className="text-text-secondary">
                    Sign In to Reinvent
                  </Typography>
                </div>

                <form
                  className="space-y-6"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSubmit();
                  }}
                >
                  <div>
                    <Typography
                      variant="caption"
                      as="label"
                      className="mb-spacing-sm block text-text-secondary"
                    >
                      Work Email
                    </Typography>

                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      onBlur={() => setError(validateEmail(email))}
                      className={`
                                            w-full rounded-lg border px-spacing-md py-3
                                            text-sm sm:text-base md:text-body-md text-text-primary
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
      </div>
      <Typography variant="caption" className="absolute bottom-6 right-8">
        © 2026 Accenture. All rights reserved.
      </Typography>
    </div>
  );
};

export default LoginPage;

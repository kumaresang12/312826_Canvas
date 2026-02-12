import { Button, Typography } from '@reinvention-ai/canvas-core';
import React, { useEffect, useState } from 'react';
import { VscSparkleFilled } from 'react-icons/vsc';
import { Navigate } from 'react-router-dom';

import { useAuth } from '../auth/hooks/useAuth';
import Loader from '../components/Loader';
import { ROUTE_PATHS } from '../router/routes';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LAYOUT_DESIGN_WIDTH_PX = 1558;

const LoginPage: React.FC = () => {
  const { login, status, isAuthenticated } = useAuth();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const value = `${LAYOUT_DESIGN_WIDTH_PX}px`;
    document.documentElement.style.minWidth = value;
    document.body.style.minWidth = value;
  }, []);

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
    <div className="relative h-screen w-full overflow-hidden bg-bg-default flex items-center justify-center">
      <div className="absolute inset-0 bg-login-glow" />

      <div className="relative z-10 flex w-full flex-col items-center justify-center gap-spacing-3xl lg:flex-row lg:p-spacing-3xl">
        <div className="items-center">
          <div className="flex w-full flex-col items-start justify-center text-center lg:w-1/2 lg:text-left">
            <div className="relative mb-spacing-lg inline-flex items-center">
              <Button size="md" variant="primary" className="uppercase tracking-widest rounded-lg">
                AI-DRIVEN
              </Button>

              <div className="absolute -right-4 -top-4 text-primary">
                <VscSparkleFilled size={24} />
              </div>
              <div className="absolute -right-8 -top-2 text-primary">
                <VscSparkleFilled size={20} />
              </div>
            </div>

            <Typography variant="hero" className="mb-spacing-md font-light">
              Reinvention
            </Typography>
            <Typography variant="h2" className="whitespace-nowrap font-light">
              Reinvent Smarter with AI
            </Typography>
          </div>
        </div>

        <div className="flex w-full items-center justify-center py-spacing-xl lg:w-1/2">
          <div className="rounded-glass-lg border-2 border-login-card-border p-spacing-md">
            <div className="rounded-glass-lg border-4 border-login-card-border p-spacing-md">
              <div className="relative rounded-glass-lg border-2 border-accent-teal px-spacing-3xl py-spacing-3xl shadow-none">
                <div className="mb-spacing-3xl">
                  <Typography variant="h2" className="mb-spacing-sm font-light text-text-primary">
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
                    className="w-full rounded-lg py-3 hover:opacity-90"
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
        © 2025 Accenture. All rights reserved.
      </Typography>
    </div>
  );
};

export default LoginPage;

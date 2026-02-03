import { Button, Typography } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import { VscSparkleFilled } from 'react-icons/vsc';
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

      <div className="relative z-10 flex w-full flex-col items-center justify-center gap-16 xl:flex-row xl:p-spacing-3xl">
        <div className="items-center">
          <div className="flex w-full flex-col items-start justify-center text-center xl:w-1/2">
            <div className="relative mb-6 inline-flex items-center">
              <Button
                size="md"
                variant="primary"
                className="uppercase tracking-widest rounded-full"
              >
                AI-DRIVEN
              </Button>

              <div className="absolute -right-6 -top-6 text-primary">
                <VscSparkleFilled size={32} />
              </div>
            </div>

            <Typography
              variant="hero"
              className="text-h2 mb-spacing-lg font-light text-accent-teal"
            >
              Reinvention
            </Typography>
            <Typography variant="h2" className="text-h3 text-text-primary font-light">
              Reinvent Smarter with AI
            </Typography>
          </div>
        </div>

        <div className="flex w-full items-center justify-center py-spacing-xl xl:w-1/2">
          <div className="rounded-glass-lg border-2 border-login-card-border p-spacing-lg">
            <div className="rounded-glass-lg border-4 border-login-card-border p-spacing-lg">
              <div className="relative rounded-glass-lg border-2 border-accent-teal px-12 py-16 shadow-none">
                <div className="mb-10">
                  <Typography variant="h2" className="mb-2 text-3xl font-light text-text-primary">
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
                    <label className="mb-2 block text-xs text-text-secondary">Work Email</label>

                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      onBlur={() => setError(validateEmail(email))}
                      className={`
                                            w-full rounded-lg border px-4 py-3.5
                                            text-text-primary
                                            focus:outline-none focus:ring-1
                                            ${
                                              error
                                                ? 'border-danger focus:ring-danger-light'
                                                : 'border-border-default focus:border-border-focus focus:ring-primary/20'
                                            }
                                          `}
                    />

                    {error && <p className="mt-2 text-xs text-danger">{error}</p>}
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    className="w-full rounded-lg bg-login-btn-bg py-3 text-login-btn-text hover:opacity-90"
                  >
                    Login
                  </Button>
                  <Typography variant="caption">
                    Having trouble signing in?{' '}
                    <a href="#" className="font-medium text-info hover:underline">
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

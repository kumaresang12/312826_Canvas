import { Button, Typography } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';
import { GoChevronRight } from 'react-icons/go';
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

  // Show loader while checking authentication status
  if (status === 'loading') {
    return <Loader text="Loading..." />;
  }

  // Redirect to home if user is already authenticated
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
    <div className="relative min-h-screen overflow-hidden bg-[#FBFBF8]">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(850px at 65% 45%, rgba(212,244,244,0.6), rgba(232,249,249,0.4) 50%, rgba(251,251,248,0.95) 70%, #FBFBF8 100%)',
        }}
      />

      <div className="relative z-10 flex min-h-screen items-center px-4 sm:px-6 lg:px-20 py-12">
        <div className="mx-auto flex w-full max-w-container-xl flex-col items-center gap-8 md:gap-10 xl:flex-row xl:gap-large">
          <div className="w-full xl:flex-1 text-center xl:text-left mb-4 xl:mb-0">
            <div className="mb-6 inline-flex items-center">
              <Button
                variant="gradient"
                size="sm"
                className="uppercase tracking-widest rounded-full"
              >
                AI-Driven
              </Button>
              <VscSparkleFilled
                size={24}
                color="var(--color-gradient-text-start)"
                className="ml-2 -translate-y-1"
              />
            </div>

            <Typography
              variant="h1"
              className="mb-3 font-light text-3xl sm:text-5xl lg:text-6xl
                         bg-gradient-to-r from-[var(--gradient-start)]
                         to-[var(--gradient-end)]
                         bg-clip-text text-transparent"
            >
              Reinvention
            </Typography>

            <Typography
              variant="h2"
              className="font-light text-text-primary text-base sm:text-lg lg:text-xl"
            >
              Reinvent Smarter with AI
            </Typography>
          </div>

          <div className="w-full max-w-md sm:max-w-lg md:max-w-xl xl:max-w-2xl mx-auto xl:mx-0">
            <div className="relative">
              <div
                className="absolute inset-[-1.25rem] sm:inset-[-1.75rem] md:inset-[-2rem] rounded-[2rem] sm:rounded-[3rem] pointer-events-none"
                style={{
                  border: '2px solid rgba(255, 255, 255, 0.9)',
                  background:
                    'linear-gradient(135deg, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.06))',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                  boxShadow: 'inset 0 0 30px rgba(255, 255, 255, 0.25)',
                }}
              />

              <div
                className="absolute inset-[-0.625rem] sm:inset-[-0.875rem] md:inset-[-1rem] rounded-[1.75rem] sm:rounded-[2.5rem] pointer-events-none"
                style={{
                  border: '3px solid rgba(255, 255, 255, 0.85)',
                  background:
                    'linear-gradient(135deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.1))',
                  backdropFilter: 'blur(25px)',
                  WebkitBackdropFilter: 'blur(25px)',
                  boxShadow: 'inset 0 0 40px rgba(255, 255, 255, 0.3)',
                }}
              />

              <div className="relative z-10">
                <div
                  className="rounded-[1.875rem] sm:rounded-[2.5rem] bg-white px-8 py-9 sm:px-10 sm:py-10 md:px-12 md:py-11"
                  style={{
                    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.12), 0 4px 16px rgba(0, 0, 0, 0.08)',
                  }}
                >
                  <div className="mb-7 text-center">
                    <Typography
                      variant="h3"
                      className="mb-1 text-xl sm:text-2xl font-medium text-text-primary"
                    >
                      Get Started with AI
                    </Typography>
                    <Typography variant="body-md" className="text-sm text-text-secondary">
                      Sign In to Reinvent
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
                      <label className="mb-2 block text-xs font-medium text-text-secondary">
                        Work Email
                      </label>

                      <input
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        onBlur={() => setError(validateEmail(email))}
                        className={`
                          w-full rounded-xl border px-4 py-3 text-sm
                          bg-white text-text-primary
                          placeholder:text-text-tertiary
                          focus:outline-none focus:ring-2
                          ${
                            error
                              ? 'border-danger focus:ring-danger-light'
                              : 'border-border-default focus:ring-border-focus/20'
                          }
                        `}
                        placeholder="your@company.com"
                      />

                      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
                    </div>

                    <Button
                      type="submit"
                      variant="outlined"
                      size="lg"
                      className="w-full"
                      icon={<GoChevronRight />}
                    >
                      Continue with SSO
                    </Button>

                    <Typography
                      variant="caption"
                      className="pt-3 text-center text-text-secondary text-xs"
                    >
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
      </div>
    </div>
  );
};

export default LoginPage;

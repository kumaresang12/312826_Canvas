import React, { useState } from 'react';
import { GoChevronRight } from 'react-icons/go';
import { VscSparkleFilled } from 'react-icons/vsc';

import { Button } from '../../../../canvas/src/components/Button';
import { Typography } from '../../../../canvas/src/components/Typography';
import { useAuth } from '../auth/hooks/useAuth';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LoginPage: React.FC = () => {
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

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
    <div className="min-h-screen w-full bg-bg-muted relative overflow-hidden">
      {/* Background Glow */}
      <div
        className="
          absolute right-0 top-1/2 -translate-y-1/2
          hidden md:block
          w-96 h-96
          lg:w-[600px] lg:h-[600px]
          xl:w-[900px] xl:h-[900px]
          bg-gradient-radial
          from-[var(--color-glow-start)]/50
          via-[var(--color-glow-mid)]/30
          to-transparent
          blur-3xl opacity-80
        "
      />

      <div className="flex min-h-screen items-center px-4 sm:px-6 lg:px-20 py-12 relative z-10">
        <div className="flex w-full max-w-[1400px] mx-auto flex-col lg:flex-row items-center gap-10 md:gap-14 lg:gap-32">
          <div className="w-full lg:w-1/2 px-2 sm:px-4 lg:px-8 text-center lg:text-left">
            <div className="mb-6 inline-flex justify-center lg:justify-start">
              <Button
                variant="gradient"
                size="sm"
                className="uppercase tracking-[0.15em] rounded-full"
              >
                AI-Driven
              </Button>
              <VscSparkleFilled
                size={26}
                color="var(--color-gradient-text-start)"
                className="-translate-y-1/2 ml-2"
              />
            </div>

            <Typography
              variant="h1"
              className="
                mb-3 font-extralight tracking-tight
                text-3xl sm:text-4xl md:text-5xl xl:text-[4.5rem]
                bg-[linear-gradient(to_right,var(--gradient-start),var(--gradient-end))]
                bg-clip-text text-transparent
              "
            >
              Reinvention
            </Typography>
            <Typography
              variant="h3"
              className="font-light text-text-primary text-base sm:text-lg xl:text-[1.5rem]"
            >
              Reinvent Smarter with AI
            </Typography>
          </div>

          {/* Right */}
          <div className="w-full max-w-sm sm:max-w-md md:max-w-lg lg:w-1/2">
            <div className="relative">
              <div
                className="
                  absolute -inset-6 sm:-inset-8
                  rounded-[3rem]
                  bg-gradient-to-br
                  from-[var(--color-glow-start)]/40
                  via-[var(--color-glow-mid)]/30
                  to-transparent
                  blur-3xl opacity-70
                "
              />

              <div
                className="
                  relative rounded-3xl
                  border-2 border-border-muted
                  bg-bg-elevated/80 backdrop-blur-md
                  shadow-2xl
                  p-6 sm:p-8 lg:p-10
                "
              >
                <div className="mb-8 text-center">
                  <Typography variant="h3" className="mb-2 text-xl sm:text-2xl text-text-primary">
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
                        bg-bg-default text-text-primary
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
                    <a className="font-medium text-info hover:underline">Contact IT Support</a>
                  </Typography>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;

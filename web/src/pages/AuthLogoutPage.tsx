import { Button, Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { ROUTE_PATHS } from '../router/paths';

export const AuthLogoutPage: React.FC = () => {
  const { t: tPages } = useTranslation('pages');
  const navigate = useNavigate();

  const handleBackToLogin = () => {
    navigate(ROUTE_PATHS.LOGIN);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(135deg,var(--color-bg-canvas),var(--color-bg-muted))]">
      <div className="w-full max-w-md p-spacing-32">
        <div className="rounded-2xl bg-bg-elevated p-spacing-32 shadow-xl border border-border-default">
          <div className="text-center">
            <div className="mb-6 flex justify-center">
              <div className="flex h-size-64 w-size-64 items-center justify-center rounded-full bg-[var(--color-success-light)]">
                <svg
                  className="svg-icon text-[var(--color-success)]"
                  width={20}
                  height={20}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
            </div>
            <Typography variant="h3" className="mb-2 text-[var(--color-success)]">
              {tPages('logout?.title')}
            </Typography>
            <Typography variant="body-md" className="text-text-secondary mb-6">
              {tPages('logout?.description')}
            </Typography>
            <Button variant="primary" onClick={handleBackToLogin} className="mt-4">
              {tPages('logout?.backToLogin')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthLogoutPage;

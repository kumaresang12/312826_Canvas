import { Dropdown } from '@reinvention-ai/canvas-core';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getConfig } from '../config/runtime';
import { authFetch } from '../api/auth-fetch';
import { parseAndThrowApiError } from '../errors';
import { img } from '../utils/assets';
import {
  BUSINESS_UNIT_OPTIONS,
  INDUSTRY_OPTIONS,
  INITIAL_FORM_STATE,
  LOCATION_OPTIONS,
  type EarlyPreviewFormState,
} from './earlyPreview.constants';

import '../styles/EarlyPreviewPage.scss';

const API_BASE_URL = getConfig('VITE_API_BASE_URL').trim();
const EARLY_ACCESS_REQUEST_URL = API_BASE_URL
  ? `${API_BASE_URL}/v1/early-access/request`
  : '/v1/early-access/request';

const DISALLOWED_SQL_TOKENS = [';', '--', "'", '"', '/*', '*/'];
const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function containsDisallowedSqlTokens(value: string): boolean {
  return DISALLOWED_SQL_TOKENS.some((token) => value.includes(token));
}

type ValidationTranslator = (key: string) => string;

function validateEarlyPreviewPayload(
  payload: EarlyPreviewFormState,
  t: ValidationTranslator,
): string | null {
  const email = payload.email.trim().toLowerCase();
  const businessAndRegions = payload.businessAndRegions.trim();
  const marketsIndustryDetails = payload.marketsIndustryDetails.trim();
  const location = payload.location.trim();

  if (!email || !businessAndRegions || !marketsIndustryDetails || !location) {
    return t('earlyPreview?.validation?.fillAllFields');
  }

  if (email.length > 254) {
    return t('earlyPreview?.validation?.emailMaxLength');
  }

  if (!EMAIL_PATTERN.test(email)) {
    return t('earlyPreview?.validation?.invalidEmail');
  }

  if (businessAndRegions.length > 255) {
    return t('earlyPreview?.validation?.businessUnitMaxLength');
  }

  if (marketsIndustryDetails.length > 1000) {
    return t('earlyPreview?.validation?.industryMaxLength');
  }

  if (location.length > 255) {
    return t('earlyPreview?.validation?.countryMaxLength');
  }

  if (
    [email, businessAndRegions, marketsIndustryDetails, location].some((value) =>
      containsDisallowedSqlTokens(value)
    )
  ) {
    return t('earlyPreview?.validation?.disallowedCharacters');
  }

  return null;
}

async function submitEarlyPreviewRequest(payload: EarlyPreviewFormState): Promise<boolean> {
  const requestPayload = {
    email: payload.email,
    business_and_regions: payload.businessAndRegions,
    markets_and_industry_details: payload.marketsIndustryDetails,
    location: payload.location,
  };

  try {
    const response = await authFetch(EARLY_ACCESS_REQUEST_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestPayload),
    });

    if (!response.ok) {
      await parseAndThrowApiError(response);
    }

    return true;
  } catch {
    return false;
  }
}

const EarlyPreviewPage: React.FC = () => {
  const { t: tPages } = useTranslation('pages');
  const { t: tCommon } = useTranslation('common');
  const [formState, setFormState] = useState<EarlyPreviewFormState>(INITIAL_FORM_STATE);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const updateField = useCallback(
    (field: keyof EarlyPreviewFormState) =>
      (event: React.ChangeEvent<HTMLInputElement>) => {
        setSubmitError(null);
        setFormState((prev) => ({
          ...prev,
          [field]: event.target.value,
        }));
      },
    []
  );

  const updateDropdownField = useCallback(
    (field: 'businessAndRegions' | 'marketsIndustryDetails' | 'location') => (value: string) => {
      setSubmitError(null);
      setFormState((prev) => ({
        ...prev,
        [field]: value,
      }));
    },
    []
  );

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();

      if (!formState.consentAccepted) {
        setSubmitError(tPages('earlyPreview?.validation?.consentRequired'));
        return;
      }

      const validationError = validateEarlyPreviewPayload(formState, (key) => tPages(key));
      if (validationError) {
        setSubmitError(validationError);
        return;
      }

      const isSuccessful = await submitEarlyPreviewRequest(formState);
      if (isSuccessful) {
        setSubmitError(null);
        setHasSubmitted(true);
        return;
      }

      setHasSubmitted(false);
      setSubmitError(tPages('earlyPreview?.validation?.submitFailed'));
    },
    [formState, tPages]
  );

  return (
    <div className="early-preview-page">
      <div className="early-preview-page__brand">
        <img
          src={img('re-ai-full-logo.svg')}
          alt={tPages('earlyPreview?.brandAlt')}
          className="early-preview-page__brand-logo"
        />
      </div>

      <main className="early-preview-page__main">
        <section className="early-preview-page__intro" aria-label={tPages('earlyPreview?.introAria')}>
          <h1
            aria-label={tPages('earlyPreview?.heroTitleAria')}
            className="early-preview-page__hero-title justify-start bg-clip-text text-transparent bg-gradient-to-r from-[#46AFB8] to-[#D9A439] font-['Inter'] tracking-[-0.04em]"
          >
            {tPages('earlyPreview?.heroTitle')}
          </h1>
          <p className="early-preview-page__tagline">{tPages('earlyPreview?.tagline')}</p>
          <p className="early-preview-page__description">{tPages('earlyPreview?.description')}</p>
        </section>

        <section
          className={`early-preview-page__card ${hasSubmitted ? 'early-preview-page__card--submitted' : ''}`}
          aria-label={tPages('earlyPreview?.formAria')}
        >
          <div className="early-preview-page__card-border">
            <div className="early-preview-page__card-inner">
              <header className="early-preview-page__card-header">
                <h2 className="early-preview-page__card-title">{tPages('earlyPreview?.cardTitle')}</h2>
                <p className="early-preview-page__card-subtitle">{tPages('earlyPreview?.cardSubtitle')}</p>
              </header>

              <form className="early-preview-page__form" onSubmit={handleSubmit}>
                {submitError ? (
                  <p className="early-preview-page__error-message" role="alert" aria-live="polite">
                    {submitError}
                  </p>
                ) : null}

                {!hasSubmitted ? (
                  <>
                    <div className="early-preview-page__fields">
                      <input
                        className="early-preview-page__input"
                        type="email"
                        name="email"
                        value={formState.email}
                        onChange={updateField('email')}
                        placeholder={tPages('earlyPreview?.placeholders?.email')}
                        aria-label={tPages('earlyPreview?.emailAria')}
                      />
                      <Dropdown
                        id="early-preview-business-unit"
                        className="early-preview-page__dropdown"
                        options={BUSINESS_UNIT_OPTIONS}
                        value={formState.businessAndRegions}
                        onChange={(value) => updateDropdownField('businessAndRegions')(value)}
                        placeholder={tPages('earlyPreview?.placeholders?.businessUnit')}
                        expandAllByDefault
                        dropdownDirection="below"
                      />
                      <Dropdown
                        id="early-preview-industry"
                        className="early-preview-page__dropdown"
                        options={INDUSTRY_OPTIONS}
                        value={formState.marketsIndustryDetails}
                        onChange={(value) => updateDropdownField('marketsIndustryDetails')(value)}
                        placeholder={tPages('earlyPreview?.placeholders?.industry')}
                      />
                      <Dropdown
                        id="early-preview-location"
                        className="early-preview-page__dropdown"
                        options={LOCATION_OPTIONS}
                        value={formState.location}
                        onChange={(value) => updateDropdownField('location')(value)}
                        placeholder={tPages('earlyPreview?.placeholders?.country')}
                        searchable
                      />
                      <label className="early-preview-page__consent-row">
                        <input
                          className="early-preview-page__consent-checkbox"
                          type="checkbox"
                          checked={formState.consentAccepted}
                          onChange={(event) => {
                            setSubmitError(null);
                            setFormState((prev) => ({
                              ...prev,
                              consentAccepted: event.target.checked,
                            }));
                          }}
                          aria-label={tPages('earlyPreview?.consentAria')}
                        />
                        <span className="early-preview-page__consent-copy">
                          {tPages('earlyPreview?.consentCopy')}
                        </span>
                      </label>
                    </div>
                  </>
                ) : (
                  <p className="early-preview-page__submitted-copy">
                    {tPages('earlyPreview?.submittedCopy')}
                  </p>
                )}

                {!hasSubmitted ? (
                  <button type="submit" className="early-preview-page__submit-button">
                    {tCommon('actions?.submit')}
                  </button>
                ) : null}
              </form>
            </div>
          </div>
        </section>
      </main>

      <p className="early-preview-page__footer">{tCommon('footer?.copyright')}</p>
    </div>
  );
};

export default EarlyPreviewPage;

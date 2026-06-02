import { Dropdown } from '@reinvention-ai/canvas-core';
import React, { useCallback, useMemo, useState } from 'react';

import { getConfig } from '../config/runtime';
import { authFetch } from '../api/auth-fetch';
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
const SAFE_TEXT_PATTERN = /^[A-Za-z0-9.,()&/\-\s]+$/;
const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function containsDisallowedSqlTokens(value: string): boolean {
  return DISALLOWED_SQL_TOKENS.some((token) => value.includes(token));
}

function validateEarlyPreviewPayload(payload: EarlyPreviewFormState): string | null {
  const email = payload.email.trim().toLowerCase();
  const businessAndRegions = payload.businessAndRegions.trim();
  const marketsIndustryDetails = payload.marketsIndustryDetails.trim();
  const location = payload.location.trim();

  if (!email || !businessAndRegions || !marketsIndustryDetails || !location) {
    return 'Please fill all required fields.';
  }

  if (email.length > 254) {
    return 'Email must be 254 characters or fewer.';
  }

  if (!EMAIL_PATTERN.test(email)) {
    return 'Please enter a valid email address.';
  }

  if (businessAndRegions.length > 255) {
    return 'Business Unit must be 255 characters or fewer.';
  }

  if (marketsIndustryDetails.length > 1000) {
    return 'Industry must be 1000 characters or fewer.';
  }

  if (location.length > 255) {
    return 'Country must be 255 characters or fewer.';
  }

  if (
    [email, businessAndRegions, marketsIndustryDetails, location].some((value) =>
      containsDisallowedSqlTokens(value)
    )
  ) {
    return 'Input contains disallowed characters.';
  }

  if (
    [businessAndRegions, marketsIndustryDetails, location].some(
      (value) => !SAFE_TEXT_PATTERN.test(value)
    )
  ) {
    return 'Please use only supported characters in form fields.';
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
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

const EarlyPreviewPage: React.FC = () => {
  const [formState, setFormState] = useState<EarlyPreviewFormState>(INITIAL_FORM_STATE);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const description = useMemo(
    () =>
      'Reinvention.AI is Accenture\'s unified, AI-powered platform to accelerate reinvention for clients. Platform integrates and orchestrates across the best of Accenture and Ecosystem assets to deliver a seamless reinvention journey',
    []
  );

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
        setSubmitError('Please accept the consent to continue.');
        return;
      }

      const validationError = validateEarlyPreviewPayload(formState);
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
      setSubmitError('We could not submit your request right now. Please check your details and try again.');
    },
    [formState]
  );

  return (
    <div className="early-preview-page">
      <div className="early-preview-page__brand">
        <img
          src={img('re-ai-full-logo.svg')}
          alt="REINVENTION.AI"
          className="early-preview-page__brand-logo"
        />
      </div>

      <main className="early-preview-page__main">
        <section className="early-preview-page__intro" aria-label="Early preview overview">
          <h1
            aria-label="Reinvention.AI"
            className="early-preview-page__hero-title justify-start bg-clip-text text-transparent bg-gradient-to-r from-[#46AFB8] to-[#D9A439] font-['Inter'] tracking-[-0.04em]"
          >
            Reinvention.AI
          </h1>
          <p className="early-preview-page__tagline">Make AI Reinvent for you</p>
          <p className="early-preview-page__description">{description}</p>
        </section>

        <section
          className={`early-preview-page__card ${hasSubmitted ? 'early-preview-page__card--submitted' : ''}`}
          aria-label="Early preview access form"
        >
          <div className="early-preview-page__card-border">
            <div className="early-preview-page__card-inner">
              <header className="early-preview-page__card-header">
                <h2 className="early-preview-page__card-title">Reinvention.AI Early Preview</h2>
                <p className="early-preview-page__card-subtitle">Submit the Form to Get Access</p>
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
                        placeholder="Email"
                        aria-label="Email"
                      />
                      <Dropdown
                        id="early-preview-business-unit"
                        className="early-preview-page__dropdown"
                        options={BUSINESS_UNIT_OPTIONS}
                        value={formState.businessAndRegions}
                        onChange={(value) => updateDropdownField('businessAndRegions')(value)}
                        placeholder="Business Unit"
                        expandAllByDefault
                        dropdownDirection="below"
                      />
                      <Dropdown
                        id="early-preview-industry"
                        className="early-preview-page__dropdown"
                        options={INDUSTRY_OPTIONS}
                        value={formState.marketsIndustryDetails}
                        onChange={(value) => updateDropdownField('marketsIndustryDetails')(value)}
                        placeholder="Industry"
                      />
                      <Dropdown
                        id="early-preview-location"
                        className="early-preview-page__dropdown"
                        options={LOCATION_OPTIONS}
                        value={formState.location}
                        onChange={(value) => updateDropdownField('location')(value)}
                        placeholder="Country"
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
                          aria-label="Consent to processing of personal data"
                        />
                        <span className="early-preview-page__consent-copy">
                          I consent to the processing of my personal data for managing my request for
                          early preview access to Reinvention.AI
                        </span>
                      </label>
                    </div>
                  </>
                ) : (
                  <p className="early-preview-page__submitted-copy">
                    Thank you for your submission. We&apos;ve received your request successfully.
                    Our team will review the details and get back to you with further information.
                  </p>
                )}

                {!hasSubmitted ? (
                  <button type="submit" className="early-preview-page__submit-button">
                    Submit
                  </button>
                ) : null}
              </form>
            </div>
          </div>
        </section>
      </main>

      <p className="early-preview-page__footer">© 2026 Accenture. All rights reserved.</p>
    </div>
  );
};

export default EarlyPreviewPage;
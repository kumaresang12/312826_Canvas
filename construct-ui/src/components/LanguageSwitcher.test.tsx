import React from 'react';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LanguageSwitcher } from './LanguageSwitcher';

const makeI18n = (lng: string) => {
  const inst = createInstance();
  void inst.use(initReactI18next).init({
    lng,
    fallbackLng: 'en',
    resources: { en: { 'canvas-shell': {} }, fr: { 'canvas-shell': {} } },
  });
  return inst;
};

function renderWithI18n(lng: string) {
  const i18n = makeI18n(lng);
  render(
    <I18nextProvider i18n={i18n}>
      <LanguageSwitcher />
    </I18nextProvider>,
  );
  return i18n;
}

describe('LanguageSwitcher', () => {
  it('renders EN and FR buttons', () => {
    renderWithI18n('en');
    expect(screen.getByRole('button', { name: 'Switch to EN' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to FR' })).toBeInTheDocument();
  });

  it('marks the active language as pressed', () => {
    renderWithI18n('fr');
    expect(screen.getByRole('button', { name: 'Switch to FR' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Switch to EN' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('calls changeLanguage when the inactive language is clicked', async () => {
    const i18n = renderWithI18n('en');
    const spy = vi.spyOn(i18n, 'changeLanguage');
    await userEvent.click(screen.getByRole('button', { name: 'Switch to FR' }));
    expect(spy).toHaveBeenCalledWith('fr');
  });
});

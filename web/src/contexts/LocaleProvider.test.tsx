import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DEFAULT_LOCALE } from '../i18n/types';
import { useLocale } from './LocaleProvider';

function Probe() {
  const { locale, supportedLocales } = useLocale();
  return (
    <div>
      <span>{locale}</span>
      <span>{supportedLocales.length}</span>
    </div>
  );
}

describe('LocaleProvider useLocale fallback', () => {
  it('returns a safe default when no provider is mounted', () => {
    render(<Probe />);

    expect(screen.getByText(DEFAULT_LOCALE)).toBeInTheDocument();
    expect(screen.getByText(/^[1-9]\d*$/)).toBeInTheDocument();
  });
});
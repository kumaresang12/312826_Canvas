import { describe, it, expect } from 'vitest';
import { mergeThemeWithApiTokens } from './mergeTheme';
import { reinventionTheme } from './themes';

describe('mergeThemeWithApiTokens', () => {
  it('returns a shallow copy of baseTheme when apiTokens is null', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, null);
    expect(result).toEqual(reinventionTheme);
    expect(result).not.toBe(reinventionTheme);
  });

  it('returns a shallow copy of baseTheme when apiTokens is undefined', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, undefined);
    expect(result).toEqual(reinventionTheme);
  });

  it('returns base colors unchanged when apiTokens.colors is empty', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, { colors: {} });
    expect(result.colors).toBe(reinventionTheme.colors);
  });

  it('merges color overrides into base colors', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, {
      colors: { primary: '#ff0000' },
    });
    expect(result.colors?.primary).toBe('#ff0000');
    expect(result.colors?.textPrimary).toBe(reinventionTheme.colors?.textPrimary);
  });

  it('merges typography fontFamily overrides', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, {
      typography: { fontFamily: { primary: 'Roboto, sans-serif' } },
    });
    expect(result.typography?.fontFamily?.primary).toBe('Roboto, sans-serif');
  });

  it('merges typography fontSize overrides', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, {
      typography: { fontSize: { h1: '2rem' } },
    });
    expect(result.typography?.fontSize?.h1).toBe('2rem');
    expect(result.typography?.fontSize?.h2).toBe(reinventionTheme.typography?.fontSize?.h2);
  });

  it('keeps base typography when api typography is absent', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, { colors: { primary: 'red' } });
    expect(result.typography).toEqual(reinventionTheme.typography);
  });

  it('merges spacing overrides', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, {
      spacing: { md: '2rem' },
    });
    expect(result.spacing?.md).toBe('2rem');
    expect(result.spacing?.lg).toBe(reinventionTheme.spacing?.lg);
  });

  it('keeps base spacing when api spacing is empty', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, { spacing: {} });
    expect(result.spacing).toBe(reinventionTheme.spacing);
  });

  it('merges borderRadius overrides', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, {
      borderRadius: { sm: '2px' },
    });
    expect(result.borderRadius?.sm).toBe('2px');
    expect(result.borderRadius?.md).toBe(reinventionTheme.borderRadius?.md);
  });

  it('sets customCSS from api tokens', () => {
    const result = mergeThemeWithApiTokens(reinventionTheme, {
      customCSS: '.foo { color: red; }',
    });
    expect(result.customCSS).toBe('.foo { color: red; }');
  });

  it('falls back to base customCSS when api does not provide it', () => {
    const base = { ...reinventionTheme, customCSS: '.existing {}' };
    const result = mergeThemeWithApiTokens(base, {});
    expect(result.customCSS).toBe('.existing {}');
  });
});

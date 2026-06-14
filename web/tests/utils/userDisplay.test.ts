import { describe, expect, it } from 'vitest';

import { getInitials, getUserInitials } from '../../src/utils/userDisplay';

describe('getInitials', () => {
  it('returns first and last initials for a full name', () => {
    expect(getInitials('Sergio Gonzalez')).toBe('SG');
  });

  it('uses the first two letters for a single-word name', () => {
    expect(getInitials('Sergio')).toBe('SE');
  });

  it('uses the first and last initials when there are middle names', () => {
    expect(getInitials('Ada Lovelace King')).toBe('AK');
  });

  it('uppercases the result regardless of input casing', () => {
    expect(getInitials('john doe')).toBe('JD');
  });

  it('collapses extra whitespace between and around names', () => {
    expect(getInitials('  John   Doe  ')).toBe('JD');
  });

  it('handles a single-character name without throwing', () => {
    expect(getInitials('x')).toBe('X');
  });

  it('returns an empty string for an empty or blank name', () => {
    expect(getInitials('')).toBe('');
    expect(getInitials('   ')).toBe('');
  });
});

describe('getUserInitials', () => {
  it('derives initials from the display name when present', () => {
    expect(getUserInitials({ name: 'Sergio Gonzalez', email: 'sergio@example.com' })).toBe('SG');
  });

  it('prefers the name over the email even when both are present', () => {
    expect(getUserInitials({ name: 'Zoe', email: 'aaa@example.com' })).toBe('ZO');
  });

  it('falls back to the email initial when the name is empty', () => {
    expect(getUserInitials({ name: '', email: 'kennedy@example.com' })).toBe('K');
  });

  it('falls back to the email initial when the name is only whitespace', () => {
    expect(getUserInitials({ name: '   ', email: 'malvika@example.com' })).toBe('M');
  });

  it('returns an empty string when both name and email are missing', () => {
    expect(getUserInitials({ name: '', email: '' })).toBe('');
  });

  it('returns an empty string for a null or undefined user', () => {
    expect(getUserInitials(null)).toBe('');
    expect(getUserInitials(undefined)).toBe('');
  });
});

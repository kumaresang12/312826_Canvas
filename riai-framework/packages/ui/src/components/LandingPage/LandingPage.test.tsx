// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { LandingPage } from './LandingPage';

const defaultProps = {
  appName: 'My App',
  onLogin: vi.fn(),
};

describe('LandingPage', () => {
  it('renders without crashing', () => {
    const { container } = render(<LandingPage {...defaultProps} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('displays the app name as hero title by default', () => {
    render(<LandingPage {...defaultProps} appName="Canvas" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Canvas');
  });

  it('uses custom heroTitle when provided', () => {
    render(<LandingPage {...defaultProps} heroTitle="Welcome to the future" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Welcome to the future');
  });

  it('renders the default Get Started card title', () => {
    render(<LandingPage {...defaultProps} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Get Started');
  });

  it('renders a custom cardTitle', () => {
    render(<LandingPage {...defaultProps} cardTitle="Sign In" />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Sign In');
  });

  it('renders the default login button text', () => {
    render(<LandingPage {...defaultProps} />);
    expect(screen.getByRole('button', { name: /login with sso/i })).toBeInTheDocument();
  });

  it('renders a custom loginButtonText', () => {
    render(<LandingPage {...defaultProps} loginButtonText="Sign in with Accenture" />);
    expect(screen.getByRole('button', { name: /sign in with accenture/i })).toBeInTheDocument();
  });

  it('calls onLogin when the login button is clicked', () => {
    const onLogin = vi.fn();
    render(<LandingPage {...defaultProps} onLogin={onLogin} />);
    fireEvent.click(screen.getByRole('button', { name: /login with sso/i }));
    expect(onLogin).toHaveBeenCalledOnce();
  });

  it('disables the login button when isLoading=true', () => {
    render(<LandingPage {...defaultProps} isLoading />);
    expect(screen.getByRole('button', { name: /login with sso/i })).toBeDisabled();
  });

  it('applies loading class to root when isLoading=true', () => {
    const { container } = render(<LandingPage {...defaultProps} isLoading />);
    expect(container.querySelector('.canvas-landing--loading')).toBeInTheDocument();
  });

  it('renders the heroSubtitle', () => {
    render(<LandingPage {...defaultProps} heroSubtitle="Built for enterprise" />);
    expect(screen.getByText('Built for enterprise')).toBeInTheDocument();
  });

  it('renders the heroBadgeText', () => {
    render(<LandingPage {...defaultProps} heroBadgeText="BETA" />);
    expect(screen.getByText('BETA')).toBeInTheDocument();
  });

  it('renders the support link when supportHref is provided', () => {
    render(<LandingPage {...defaultProps} supportHref="https://support.example.com" />);
    expect(screen.getByRole('link', { name: /contact it support/i })).toBeInTheDocument();
  });

  it('does not render the support link when supportHref is omitted', () => {
    render(<LandingPage {...defaultProps} />);
    expect(screen.queryByRole('link', { name: /contact it support/i })).not.toBeInTheDocument();
  });

  it('renders copyright text when provided', () => {
    render(<LandingPage {...defaultProps} copyrightText="© 2026 Accenture" />);
    expect(screen.getByRole('contentinfo')).toHaveTextContent('© 2026 Accenture');
  });

  it('does not render the footer when copyrightText is omitted', () => {
    render(<LandingPage {...defaultProps} />);
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
  });

  it('renders the custom header slot when provided', () => {
    render(<LandingPage {...defaultProps} header={<nav aria-label="Custom header" />} />);
    expect(screen.getByRole('navigation', { name: 'Custom header' })).toBeInTheDocument();
  });

  it('renders custom logo when provided and no header', () => {
    render(<LandingPage {...defaultProps} logo={<img alt="Brand logo" />} />);
    expect(screen.getByRole('img', { name: 'Brand logo' })).toBeInTheDocument();
  });

  it('shows the session expired banner when sessionExpired=true', () => {
    render(<LandingPage {...defaultProps} sessionExpired />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/session expired/i)).toBeInTheDocument();
  });

  it('does not show session expired banner by default', () => {
    render(<LandingPage {...defaultProps} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('dismisses the session expired banner when the X button is clicked', () => {
    render(<LandingPage {...defaultProps} sessionExpired />);
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('calls onDismissSessionExpired when the banner is dismissed', () => {
    const onDismiss = vi.fn();
    render(<LandingPage {...defaultProps} sessionExpired onDismissSessionExpired={onDismiss} />);
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

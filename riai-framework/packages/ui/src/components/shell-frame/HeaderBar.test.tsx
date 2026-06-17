import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, it, expect } from 'vitest';
import { HeaderBar } from './HeaderBar';

describe('HeaderBar', () => {
  it('renders as a nav landmark', () => {
    render(<HeaderBar />);
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  it('uses the default aria-label of "Primary navigation"', () => {
    render(<HeaderBar />);
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
  });

  it('accepts a custom aria-label', () => {
    render(<HeaderBar aria-label="App navigation" />);
    expect(screen.getByRole('navigation', { name: 'App navigation' })).toBeInTheDocument();
  });

  it('renders the left slot', () => {
    render(<HeaderBar left={<span>Logo</span>} />);
    expect(screen.getByText('Logo')).toBeInTheDocument();
  });

  it('renders the right slot', () => {
    render(<HeaderBar right={<button>Actions</button>} />);
    expect(screen.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
  });

  it('renders the center slot when provided', () => {
    render(<HeaderBar center={<input placeholder="Search" />} />);
    expect(screen.getByPlaceholderText('Search')).toBeInTheDocument();
  });

  it('does not render the center region when center is absent', () => {
    const { container } = render(<HeaderBar left={<span>l</span>} />);
    expect(container.querySelector('.canvas-header-bar__center')).not.toBeInTheDocument();
  });

  it('applies a custom className to the nav', () => {
    const { container } = render(<HeaderBar className="my-header" />);
    expect(container.querySelector('.my-header')).toBeInTheDocument();
  });

  it('includes the base canvas-header-bar class', () => {
    const { container } = render(<HeaderBar />);
    expect(container.querySelector('.canvas-header-bar')).toBeInTheDocument();
  });
});

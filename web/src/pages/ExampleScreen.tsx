import { Button, Input } from '@reinvention-ai/canvas-core';
import React, { useState } from 'react';

/**
 * Example Screen Component
 *
 * Demonstrates screen-level styling using Tailwind utilities.
 * No imports needed for styles - Tailwind classes work directly.
 *
 * This screen uses:
 * - Design system colors via Tailwind: bg-primary, text-text-primary, etc.
 * - Graphik font automatically via font-sans
 * - All tokens from the shared design system
 */
const ExampleScreen: React.FC = () => {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [emailSuccess, setEmailSuccess] = useState('');

  const validateEmail = (value: string) => {
    if (!value) {
      setEmailError('Email is required');
      setEmailSuccess('');
      return false;
    }

    const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Z0-9-]+\.)+[A-Z]{2,}$/i;
    if (!emailRegex.test(value)) {
      setEmailError('Enter a valid email address');
      setEmailSuccess('');
      return false;
    }

    setEmailError('');
    setEmailSuccess('Valid email address');
    return true;
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setEmail(value);
    validateEmail(value);
  };

  return (
    <div className="min-h-screen bg-bg-default">
      {/* Header Section */}
      <header className="bg-bg-elevated border-b border-border-default px-6 py-4">
        <h1 className="text-3xl font-bold text-text-primary">Example Screen</h1>
        <p className="text-base text-text-secondary mt-2">
          This screen uses Tailwind classes directly - no style imports needed
        </p>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-8">
        {/* CSS Variable Test */}
        <div className="bg-bg-elevated border border-border-default rounded-lg p-4 mb-4">
          <h3 className="text-lg font-semibold text-text-primary mb-2">CSS Variable Test</h3>
          <div
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-text-inverse)' }}
            className="px-4 py-2 rounded inline-block"
          >
            Direct CSS Variable (should be indigo/blue)
          </div>
        </div>

        {/* Card Example */}
        <div className="bg-bg-elevated border border-border-default rounded-lg p-6 mb-6 shadow-sm">
          <h2 className="text-2xl font-semibold text-text-primary mb-4">Design System Colors</h2>

          <div className="space-y-4">
            {/* Brand Colors */}
            <div>
              <h3 className="text-lg font-medium text-text-primary mb-2">Brand Colors</h3>
              <div className="flex gap-4">
                <div className="bg-primary text-text-inverse px-4 py-2 rounded">Primary</div>
                <div className="bg-secondary text-text-inverse px-4 py-2 rounded">Secondary</div>
              </div>
            </div>

            {/* Text Colors */}
            <div>
              <h3 className="text-lg font-medium text-text-primary mb-2">Text Colors</h3>
              <div className="space-y-2">
                <p className="text-text-primary">Primary text color</p>
                <p className="text-text-secondary">Secondary text color</p>
                <p className="text-text-tertiary">Tertiary text color</p>
              </div>
            </div>

            {/* Background Colors */}
            <div>
              <h3 className="text-lg font-medium text-text-primary mb-2">Background Colors</h3>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-bg-default border border-border-default p-4 rounded">
                  Default
                </div>
                <div className="bg-bg-muted border border-border-default p-4 rounded">Muted</div>
                <div className="bg-bg-elevated border border-border-default p-4 rounded">
                  Elevated
                </div>
              </div>
            </div>

            {/* Status Colors */}
            <div>
              <h3 className="text-lg font-medium text-text-primary mb-2">Status Colors</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-success-light text-success-text p-4 rounded">
                  Success message
                </div>
                <div className="bg-warning-light text-warning-text p-4 rounded">
                  Warning message
                </div>
                <div className="bg-danger-light text-danger-text p-4 rounded">Error message</div>
                <div className="bg-info-light text-info-text p-4 rounded">Info message</div>
              </div>
            </div>
          </div>
        </div>

        {/* Button Examples */}
        <div className="bg-bg-elevated border border-border-default rounded-lg p-6 mb-6">
          <h2 className="text-2xl font-semibold text-text-primary mb-4">Using Shared Components</h2>
          <div className="flex gap-4 flex-wrap">
            <Button variant="primary" size="md">
              Primary Button
            </Button>
            <Button variant="secondary" size="md">
              Secondary Button
            </Button>
            <Button variant="gradient" size="md">
              Gradient Button
            </Button>
            <Button variant="danger" size="md">
              Danger Button
            </Button>
            <Button variant="outlined" size="md">
              Outlined Button
            </Button>
          </div>
        </div>

        {/* Input Examples */}
        <div className="bg-bg-elevated border border-border-default rounded-lg p-6 mb-6">
          <h2 className="text-2xl font-semibold text-text-primary mb-4">
            Using Reusable Input Component
          </h2>

          <h3 className="text-lg font-medium text-text-primary mb-2">Normal Input (Static Demo)</h3>
          <div className="flex gap-4 flex-wrap">
            <Input
              className="w-60"
              id="normal-email"
              label="Email"
              type="email"
              placeholder="johndoe@example.com"
            />
          </div>

          <h3 className="text-lg font-medium text-text-primary mb-2 mt-2">
            Error and Success State (Static Demo)
          </h3>
          <div className="flex gap-4 flex-wrap">
            <Input
              id="error-email"
              className="w-60"
              label="Email"
              type="email"
              placeholder="johndoe@example.com"
              error="Enter valid email address"
            />
            <Input
              id="success-password"
              className="w-60"
              label="Password"
              type="password"
              placeholder="********"
              success="Strong password"
            />
          </div>

          <h3 className="text-lg font-medium text-text-primary mb-2 mt-4">
            Functional Input with Validation
          </h3>
          <div className="max-w-md">
            <Input
              id="functional-email"
              className="w-60"
              label="Email Address"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={handleEmailChange}
              error={emailError}
              success={emailSuccess}
            />
          </div>
        </div>

        {/* Direct Tailwind Usage */}
        <div className="bg-bg-elevated border border-border-default rounded-lg p-6">
          <h2 className="text-2xl font-semibold text-text-primary mb-4">Direct Tailwind Usage</h2>
          <p className="text-text-secondary mb-4">
            Screens can use Tailwind classes directly without importing styles. All design tokens
            are available via Tailwind utilities.
          </p>
          <button className="bg-primary text-text-inverse px-6 py-2 rounded-md hover:bg-primary-hover transition-colors font-medium">
            Custom Button (Direct Tailwind)
          </button>
        </div>
      </main>
    </div>
  );
};

export default ExampleScreen;

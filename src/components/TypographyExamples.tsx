import React from 'react';

import { Typography } from './Typography';

/**
 * Typography Examples - Complete usage guide for the Typography component
 *
 * This file demonstrates all available typography variants and their proper usage
 * according to the Figma design specifications.
 */

export const TypographyExamples: React.FC = () => {
  return (
    <div className="space-y-8 p-8 max-w-4xl">
      {/* Hero / Display Text */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Hero / Display</h2>
        <Typography variant="hero">Welcome to ReinventionAI</Typography>
        <p className="text-sm text-gray-600 mt-2">
          Hero text uses extra light weight (200), large size (83.23px), and gradient background
        </p>
      </section>

      {/* Page Headings */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Page Headings</h2>

        <div className="space-y-4">
          <Typography variant="h1">Main Page Heading</Typography>
          <p className="text-sm text-gray-600">Size: 31.19px, Weight: 300, Letter-spacing: -4%</p>

          <Typography variant="h2">Section Heading</Typography>
          <p className="text-sm text-gray-600">Size: 30px, Weight: 300, Line-height: 100%</p>

          <Typography variant="h3">Subsection Heading</Typography>
          <p className="text-sm text-gray-600">Size: 18px, Weight: 500, Letter-spacing: -1%</p>

          <Typography variant="h4">Small Heading</Typography>
          <p className="text-sm text-gray-600">
            Size: varies, Weight: 700 (inherited from previous)
          </p>
        </div>
      </section>

      {/* Subheadings / Labels */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Subheadings / Labels</h2>
        <Typography variant="subheading">Important Label</Typography>
        <p className="text-sm text-gray-600 mt-2">
          Size: 15.2px, Weight: 400, Letter-spacing: 32%, Uppercase
        </p>
      </section>

      {/* Body Text */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Body Text</h2>

        <div className="space-y-4">
          <Typography variant="body-lg">
            This is large body text. It provides comfortable reading with appropriate line height
            and letter spacing. Use this for main content paragraphs and important information that
            needs to be easily readable.
          </Typography>
          <p className="text-sm text-gray-600">
            Size: 14px, Weight: 400, Line-height: 20px, Letter-spacing: -1%
          </p>

          <Typography variant="body-md">
            This is medium body text. It's perfect for general content and maintains good
            readability while being more compact than body-lg.
          </Typography>
          <p className="text-sm text-gray-600">Size: 14px, Weight: 400, Line-height: 100%</p>

          <Typography variant="body-sm">
            This is small body text. Use it for secondary information, captions under images, or
            less important content that still needs to be readable.
          </Typography>
          <p className="text-sm text-gray-600">
            Size: 12px, Weight: 400, Line-height: 20px, Letter-spacing: -1%
          </p>
        </div>
      </section>

      {/* Helper / Caption */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Helper / Caption</h2>

        <div className="space-y-4">
          <Typography variant="caption">
            This is caption text. Perfect for image captions, table headers, or explanatory text.
          </Typography>
          <p className="text-sm text-gray-600">Size: 14px, Weight: 400, Line-height: 18px</p>

          <Typography variant="helper">
            This is helper text. Use for form field hints, tooltips, or additional guidance.
          </Typography>
          <p className="text-sm text-gray-600">
            Size: 12px, Weight: 400, Line-height: 100%, Opacity: 50%
          </p>
        </div>
      </section>

      {/* Semantic HTML Override Examples */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Semantic HTML Override</h2>
        <div className="space-y-4">
          <Typography variant="body-lg" as="blockquote">
            "This blockquote uses body-lg styling but renders as a blockquote element for better
            semantics."
          </Typography>

          <Typography variant="subheading" as="label" htmlFor="example-input">
            Form Label (subheading style)
          </Typography>
        </div>
      </section>

      {/* Custom ClassName Override */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Custom ClassName Override</h2>
        <Typography variant="h2" className="text-blue-600 hover:text-blue-800 transition-colors">
          Heading with Custom Styling
        </Typography>
        <p className="text-sm text-gray-600 mt-2">
          This heading maintains h2 typography but adds custom blue color and hover effects
        </p>
      </section>

      {/* Gradient Typography */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Gradient Typography</h2>
        <div className="space-y-4">
          <Typography variant="hero" className="text-gradient-primary">
            Reinvention using Linear Gradient
          </Typography>
          <p className="text-sm text-gray-600">Hero text with gradient using className</p>

          <Typography variant="h1" id="gradient-title">
            Reinvention using Linear Gradient
          </Typography>
          <p className="text-sm text-gray-600">H1 heading with gradient using id</p>

          <Typography variant="h2" className="text-gradient-primary">
            Reinvention using Linear Gradient
          </Typography>
          <p className="text-sm text-gray-600">
            H2 with gradient - works on any typography variant
          </p>
        </div>
      </section>
    </div>
  );
};

// Export individual examples for testing
export const HeroExample = () => <Typography variant="hero">Welcome to ReinventionAI</Typography>;

export const HeadingExamples = () => (
  <>
    <Typography variant="h1">H1 Heading</Typography>
    <Typography variant="h2">H2 Heading</Typography>
    <Typography variant="h3">H3 Heading</Typography>
  </>
);

export const BodyExamples = () => (
  <>
    <Typography variant="body-lg">Large body text for main content</Typography>
    <Typography variant="body-md">Medium body text</Typography>
    <Typography variant="body-sm">Small body text</Typography>
  </>
);

export const HelperExamples = () => (
  <>
    <Typography variant="caption">Caption text</Typography>
    <Typography variant="helper">Helper text with reduced opacity</Typography>
  </>
);

export const GradientExamples = () => (
  <>
    <Typography variant="hero" className="text-gradient-primary">
      Reinvention using Linear Gradient
    </Typography>
    <Typography variant="h1" id="gradient-title">
      Reinvention using Linear Gradient
    </Typography>
    <Typography variant="h2" className="text-gradient-primary">
      Reinvention using Linear Gradient
    </Typography>
  </>
);

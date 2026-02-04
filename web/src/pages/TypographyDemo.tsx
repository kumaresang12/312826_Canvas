import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';

const TypographyDemo: React.FC = () => {
  return (
    <div className="space-y-8 p-8 max-w-4xl">
      <section>
        <h2 className="text-lg font-semibold mb-4">Page Headings</h2>

        <div className="space-y-4">
          <Typography variant="h1">Main Page Heading</Typography>
          <p className="text-body-sm text-text-secondary">
            Size: 31.19px, Weight: 300, Letter-spacing: -4%
          </p>

          <Typography variant="h2">Section Heading</Typography>
          <p className="text-body-sm text-text-secondary">
            Size: 30px, Weight: 300, Line-height: 100%
          </p>

          <Typography variant="h3">Subsection Heading</Typography>
          <p className="text-body-sm text-text-secondary">
            Size: 18px, Weight: 500, Letter-spacing: -1%
          </p>

          <Typography variant="h4">Small Heading</Typography>
          <p className="text-body-sm text-text-secondary">
            Size: varies, Weight: 700 (inherited from previous)
          </p>

          <Typography variant="hero" className="font-thin">
            Welcome
          </Typography>
        </div>
      </section>
    </div>
  );
};

export default TypographyDemo;

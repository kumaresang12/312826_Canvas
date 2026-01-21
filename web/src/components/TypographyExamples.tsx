import React from 'react';

import { Typography } from '../../../src/components/Typography';
import '../../../src/styles/gradient.scss';

export const TypographyExamples: React.FC = () => {
  return (
    <div className="space-y-8 p-8 max-w-4xl">
      <section className="flex flex-col items-start gap-4 py-8">
        <Typography variant="hero" className="text-gradient-primary">
          Reinventionnnnnnnnnnnnnnnnnn
        </Typography>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-4">Hero / Display</h2>
        <Typography variant="hero" style={{ fontWeight: 100 }}>
          Welcome to ReinventionAI
        </Typography>
        <p className="text-sm text-gray-600 mt-2">
          Hero text uses extra light weight (200), large size (83.23px), and gradient background
        </p>
      </section>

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
    </div>
  );
};

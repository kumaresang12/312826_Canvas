import { SuccessToast } from '@reinvention-ai/canvas-core';
import React from 'react';

const SuccessToastExample: React.FC = () => {
  return (
    <div className="p-4">
      <SuccessToast
        title="Project Saved Successfully"
        projectName="Next best move"
        onClose={() => console.info('Toast closed')}
      />
    </div>
  );
};

export default SuccessToastExample;

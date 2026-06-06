import { Toast } from '@riai/reusable-components';
import React from 'react';

const SuccessToastExample: React.FC = () => {
  return (
    <div className="p-4">
      <Toast
        title="Project Saved Successfully"
        projectName="Next best move"
        onClose={() => console.info('Toast closed')}
        variant="success"
      />
    </div>
  );
};

export default SuccessToastExample;

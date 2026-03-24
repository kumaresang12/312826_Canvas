import React from 'react';

import Worklist from '../components/Worklist';

const WorklistPage: React.FC = () => {
  return (
    <div className="w-full h-full min-h-0 overflow-hidden bg-transparent">
      <Worklist />
    </div>
  );
};

export default WorklistPage;

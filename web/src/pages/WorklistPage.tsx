import React from 'react';

import WorklistCardView from '../components/Worklist';
import WorklistView from '../components/WorklistView';

const WorklistPage: React.FC = () => {
  const isCardView = false;
  return (
    <div className="w-full h-full min-h-0 overflow-hidden bg-transparent">
      {isCardView ? <WorklistCardView /> : <WorklistView />}
    </div>
  );
};

export default WorklistPage;

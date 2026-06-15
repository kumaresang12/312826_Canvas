import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { BsFillHandIndexThumbFill } from 'react-icons/bs';

type LoaderProps = {
  text?: string;
  showIcon?: boolean;
};

const Loader: React.FC<LoaderProps> = ({ text, showIcon = false }) => {
  const displayText = (() => {
    switch (text) {
      case undefined:
      case '':
        return 'Loading Client Context Assembly';
      default:
        return text;
    }
  })();

  return (
    <div className="flex flex-col items-center justify-center h-[80vh] bg-bg-default">
      <EllipseLoader />
      <Typography variant="body-lg">{displayText}</Typography>
      {showIcon && <BsFillHandIndexThumbFill className="text-black text-2xl mt-2" />}
    </div>
  );
};

export default Loader;

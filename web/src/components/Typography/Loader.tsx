import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { BsFillHandIndexThumbFill } from 'react-icons/bs';

type LoaderProps = {
  text?: string;
};

const Loader: React.FC<LoaderProps> = ({ text }) => {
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
    <div className="flex flex-col items-center justify-center h-[80vh] bg-white">
      <EllipseLoader />
      <Typography
        variant="body-lg"
        className="text-neutral-900 mt-4 font-normal text-lg tracking-tight"
      >
        {displayText}
      </Typography>
      <BsFillHandIndexThumbFill className="text-black text-2xl mt-2" />
    </div>
  );
};

export default Loader;

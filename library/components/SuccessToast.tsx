import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { BsCheck, BsX } from 'react-icons/bs';

interface SuccessToastProps {
  title: string;
  projectName: string;
  onClose: () => void;
}

const SuccessToast: React.FC<SuccessToastProps> = ({ title, projectName, onClose }) => {
  const [visible, setVisible] = React.useState(true);

  const handleClose = () => {
    setVisible(false);
    try {
      onClose();
    } catch (err) {
      console.error(err);
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-6 left-6 z-50 w-[536px] h-16 bg-white rounded-lg shadow-lg flex items-center justify-between px-4">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 bg-green-50 rounded-lg flex items-center justify-center flex-shrink-0">
          <div className="w-5 h-5 rounded-full border-2 border-[#27B17E] flex items-center justify-center">
            <BsCheck className="text-[#27B17E] text-sm" />
          </div>
        </div>

        <div className="flex flex-col">
          <Typography variant="body-lg">{title}</Typography>
          <Typography variant="body-sm">Project name: {projectName}</Typography>
        </div>
      </div>
      <button
        onClick={handleClose}
        className="w-5 h-5 flex items-center justify-center text-neutral-400 hover:text-neutral-600 transition-colors cursor-pointer"
        aria-label="Close notification"
      >
        <BsX className="text-lg" />
      </button>
    </div>
  );
};

export default SuccessToast;

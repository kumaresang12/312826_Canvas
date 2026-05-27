import React from "react";

interface DownArrowIndicatorProps {
  imageSrc: string;
  imageAlt?: string;
}

const DownArrowIndicator: React.FC<DownArrowIndicatorProps> = ({
  imageSrc,
  imageAlt = "Scroll down",
}) => {
  return (
    <div className="microsite-down-arrow-wrap">
      <img
        src={imageSrc}
        alt={imageAlt}
        className="microsite-down-arrow"
      />
    </div>
  );
};

export default DownArrowIndicator;
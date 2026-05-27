import React from "react";

interface ArrowButtonProps {
  label: string;
  type?: "button" | "submit" | "reset";
  className?: string;
  showArrow?: boolean;
  onClick?: () => void;
}

const ArrowButton: React.FC<ArrowButtonProps> = ({
  label,
  type = "button",
  className = "microsite-cta-btn",
  showArrow = true,
  onClick,
}) => {
  return (
    <button className={className} type={type} onClick={onClick}>
      <span>{label}</span>
      {showArrow && (
        <span>
          <svg
            width="28"
            height="8"
            viewBox="0 0 28 20"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            focusable="false"
          >
            <rect x="0" y="7" width="16" height="6" fill="currentColor" rx="1" />
            <polygon points="16,0 28,10 16,20" fill="currentColor" />
          </svg>
        </span>
      )}
    </button>
  );
};

export default ArrowButton;
import React, { useRef, useState, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';

interface ClampedTextProps {
  text: string;
  className?: string;
  lines?: number;
}

/**
 * Renders text clamped to `lines` lines.
 * Shows a portal tooltip on hover only when the text is actually overflowing.
 */
const ClampedText: React.FC<ClampedTextProps> = ({ text, className = '', lines = 2 }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [isClamped, setIsClamped] = useState(false);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setIsClamped(el.scrollHeight > el.clientHeight + 1);
  }, [text]);

  const handleMouseEnter = () => {
    if (!isClamped || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setTooltipPos({ x: rect.left, y: rect.top - 6 });
  };

  const handleMouseLeave = () => {
    setTooltipPos(null);
  };

  return (
    <span className="block">
      <span
        ref={ref}
        className={className}
        style={{
          display: '-webkit-box',
          WebkitLineClamp: lines,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {text}
      </span>
      {tooltipPos &&
        createPortal(
          <span
            role="tooltip"
            className="pointer-events-none fixed z-[9999] text-[11px] leading-[1.4] rounded-md px-2.5 py-1.5 whitespace-normal max-w-[220px] shadow-md"
            style={{
              left: tooltipPos.x,
              top: tooltipPos.y,
              transform: 'translateY(-100%)',
              background: 'rgba(255,255,255,0.15)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: '1px solid rgba(255,255,255,0.25)',
              color: 'var(--color-text-primary, #111)',
            }}
          >
            {text}
          </span>,
          document.body
        )}
    </span>
  );
};

export default ClampedText;

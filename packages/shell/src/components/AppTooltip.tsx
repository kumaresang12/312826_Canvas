import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FC, type ReactNode } from "react";
import { createPortal } from "react-dom";

type TooltipPlacement = "top" | "bottom" | "left" | "right";

interface AppTooltipProps {
  content?: ReactNode;
  children: ReactNode;
  placement?: TooltipPlacement;
  offset?: number;
  multiline?: boolean;
  wrapperClassName?: string;
  disabled?: boolean;
}

type TooltipPosition = {
  left: number;
  top: number;
};

const TOOLTIP_VIEWPORT_PADDING = 12;

const AppTooltip: FC<AppTooltipProps> = ({
  content,
  children,
  placement = "top",
  offset = 8,
  multiline = false,
  wrapperClassName = "inline-flex",
  disabled = false,
}) => {
  const tooltipId = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const tooltip = tooltipRef.current;
    if (!anchor || !tooltip) return;

    const anchorRect = anchor.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();

    let left = anchorRect.left + anchorRect.width / 2;
    let top = anchorRect.top;

    if (placement === "top") {
      top = anchorRect.top - offset;
    } else if (placement === "bottom") {
      top = anchorRect.bottom + offset;
    } else if (placement === "left") {
      left = anchorRect.left - offset;
      top = anchorRect.top + anchorRect.height / 2;
    } else {
      left = anchorRect.right + offset;
      top = anchorRect.top + anchorRect.height / 2;
    }

    const horizontalHalf = tooltipRect.width / 2;
    if (placement === "top" || placement === "bottom") {
      left = Math.min(
        window.innerWidth - TOOLTIP_VIEWPORT_PADDING - horizontalHalf,
        Math.max(TOOLTIP_VIEWPORT_PADDING + horizontalHalf, left),
      );
    }

    setPosition({ left, top });
  }, [offset, placement]);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();
    const handleReposition = () => updatePosition();
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  const openTooltip = useCallback(() => {
    if (disabled || content == null || content === "") return;
    setIsOpen(true);
  }, [content, disabled]);

  const closeTooltip = useCallback(() => {
    setIsOpen(false);
  }, []);

  const tooltipStyle = useMemo<CSSProperties | undefined>(() => {
    if (!position) return undefined;

    if (placement === "top") {
      return {
        left: position.left,
        top: position.top,
        transform: "translate(-50%, -100%)",
      };
    }

    if (placement === "bottom") {
      return {
        left: position.left,
        top: position.top,
        transform: "translate(-50%, 0)",
      };
    }

    if (placement === "left") {
      return {
        left: position.left,
        top: position.top,
        transform: "translate(-100%, -50%)",
      };
    }

    return {
      left: position.left,
      top: position.top,
      transform: "translate(0, -50%)",
    };
  }, [placement, position]);

  if (content == null || content === "") {
    return <>{children}</>;
  }

  return (
    <>
      <span
        ref={anchorRef}
        className={wrapperClassName}
        onMouseEnter={openTooltip}
        onMouseLeave={closeTooltip}
        onFocus={openTooltip}
        onBlur={closeTooltip}
        aria-describedby={isOpen ? tooltipId : undefined}
      >
        {children}
      </span>
      {isOpen &&
        createPortal(
          <span
            id={tooltipId}
            ref={tooltipRef}
            role="tooltip"
            className={`app-uniform-tooltip ${multiline ? "app-uniform-tooltip--multiline" : "app-uniform-tooltip--nowrap"} fixed pointer-events-none`}
            style={tooltipStyle}
          >
            {content}
          </span>,
          document.body,
        )}
    </>
  );
};

export default AppTooltip;

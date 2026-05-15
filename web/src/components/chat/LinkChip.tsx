import { useCallback, useEffect, useRef, useState, type FC } from "react";
import { createPortal } from "react-dom";

interface LinkChipProps {
  href: string;
  /** Markdown link text (e.g. the `Accenture` in `[Accenture](url)`). */
  linkText: string;
}

/** Derive a friendly site name from a hostname (capitalised second-level domain). */
const getSiteName = (hostname: string): string => {
  if (!hostname) return "";
  const parts = hostname.split(".");
  const sld = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
  return sld.charAt(0).toUpperCase() + sld.slice(1);
};

const POPOVER_OFFSET = 8;
const POPOVER_VIEWPORT_PADDING = 12;
const HOVER_CLOSE_DELAY = 120;

const LinkChip: FC<LinkChipProps> = ({ href, linkText }) => {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLAnchorElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(
    null,
  );

  let hostname = "";
  try {
    hostname = new URL(href).hostname.replace(/^www\./, "");
  } catch {
    hostname = href;
  }
  const trimmedText = linkText.trim();
  const isUrlOnly = !trimmedText || /^https?:\/\//i.test(trimmedText);
  const label = isUrlOnly ? hostname : trimmedText;
  const siteName = getSiteName(hostname);
  const faviconUrl = hostname
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=32`
    : "";

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    const popover = popoverRef.current;
    if (!anchor || !popover) return;

    const anchorRect = anchor.getBoundingClientRect();
    const half = popover.getBoundingClientRect().width / 2;
    const left = Math.min(
      window.innerWidth - POPOVER_VIEWPORT_PADDING - half,
      Math.max(
        POPOVER_VIEWPORT_PADDING + half,
        anchorRect.left + anchorRect.width / 2,
      ),
    );

    setPosition({ left, top: anchorRect.top - POPOVER_OFFSET });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const handler = () => updatePosition();
    window.addEventListener("resize", handler);
    window.addEventListener("scroll", handler, true);
    return () => {
      window.removeEventListener("resize", handler);
      window.removeEventListener("scroll", handler, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    },
    [],
  );

  const open = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsOpen(true);
  }, []);

  const scheduleClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setIsOpen(false);
      closeTimerRef.current = null;
    }, HOVER_CLOSE_DELAY);
  }, []);

  return (
    <>
      <span
        ref={anchorRef}
        className="markdown-link-chip-wrapper"
        onMouseEnter={open}
        onMouseLeave={scheduleClose}
      >
        <a
          href={href}
          className="markdown-link-chip"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="markdown-link-chip__label">{label}</span>
          <span className="markdown-link-chip__icon" aria-hidden="true">
            ↗
          </span>
        </a>
      </span>
      {isOpen &&
        createPortal(
          <a
            ref={popoverRef}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="link-chip-popover"
            style={
              position
                ? {
                    left: position.left,
                    top: position.top,
                    transform: "translate(-50%, -100%)",
                  }
                : undefined
            }
            onMouseEnter={open}
            onMouseLeave={scheduleClose}
          >
            <span className="link-chip-popover__title">{label}</span>
            <span className="link-chip-popover__source">
              {faviconUrl && (
                <img
                  className="link-chip-popover__favicon"
                  src={faviconUrl}
                  alt=""
                  width={16}
                  height={16}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              )}
              <span className="link-chip-popover__sitename">{siteName}</span>
            </span>
          </a>,
          document.body,
        )}
    </>
  );
};

export default LinkChip;

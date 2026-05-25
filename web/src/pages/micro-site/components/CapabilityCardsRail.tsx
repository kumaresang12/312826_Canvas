import React from "react";

export interface CapabilityRailItem {
  id: string;
  title: string;
  description: string;
  isActive?: boolean;
  number?: string;
  iconSrc?: string;
  iconAlt?: string;
  badge?: string;
}

interface CapabilityCardsRailProps {
  items: CapabilityRailItem[];
  className?: string;
  layout?: "scroll" | "grid";
  gridOverlap?: boolean;
}

const CapabilityCardsRail: React.FC<CapabilityCardsRailProps> = ({
  items,
  className,
  layout = "scroll",
  gridOverlap = false,
}) => {
  const isScroll = layout === "scroll";
  const [selectedCardId, setSelectedCardId] = React.useState<string | null>(null);
  const railWrapperRef = React.useRef<HTMLDivElement | null>(null);
  const capabilitiesScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = React.useState(false);
  const [canScrollRight, setCanScrollRight] = React.useState(true);

  const updateCapabilitiesScrollState = React.useCallback(() => {
    if (!isScroll) {
      return;
    }

    const el = capabilitiesScrollRef.current;
    if (!el) {
      return;
    }

    const maxLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < maxLeft - 4);
  }, [isScroll]);

  const scrollCapabilities = React.useCallback(
    (direction: "left" | "right") => {
      const el = capabilitiesScrollRef.current;
      if (!el) {
        return;
      }

      const amount = Math.max(320, el.clientWidth * 0.72);
      el.scrollBy({
        left: direction === "left" ? -amount : amount,
        behavior: "smooth",
      });
    },
    [],
  );

  React.useEffect(() => {
    if (!isScroll) {
      return;
    }

    const el = capabilitiesScrollRef.current;
    if (!el) {
      return;
    }

    updateCapabilitiesScrollState();
    const onScroll = () => updateCapabilitiesScrollState();
    const onResize = () => updateCapabilitiesScrollState();

    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [isScroll, updateCapabilitiesScrollState]);

  React.useEffect(() => {
    if (!selectedCardId) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const wrapper = railWrapperRef.current;
      if (!wrapper) {
        return;
      }

      if (!wrapper.contains(event.target as Node)) {
        setSelectedCardId(null);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [selectedCardId]);

  return (
    <div
      ref={railWrapperRef}
      className={[
        "microsite-capabilities-scroll-wrap",
        isScroll && canScrollLeft ? "has-left-fade" : "",
        isScroll && canScrollRight ? "has-right-fade" : "",
        layout === "grid" ? "is-grid" : "",
        layout === "grid" && gridOverlap ? "has-grid-overlap" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {isScroll ? (
        <button
          type="button"
          className="microsite-cap-scroll-nav microsite-cap-scroll-nav-left"
          aria-label="Scroll capabilities left"
          onClick={() => scrollCapabilities("left")}
          disabled={!canScrollLeft}
        >
          <svg
            className="microsite-cap-scroll-arrow"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            style={{ transform: "rotate(180deg)" }}
          >
            <path
              d="M3.5 12h15"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M13 6l6 6-6 6"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ) : null}

      <div
        className={[
          "microsite-capabilities-scroll",
          layout === "grid" ? "is-grid" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        role="list"
        ref={capabilitiesScrollRef}
      >
        {items.map((item, index) => {
          const isSelected = selectedCardId === item.id;

          return (
            <article
              key={item.id}
              className={[
                "microsite-capability-card",
                isSelected ? "is-active" : "",
                item.badge ? "has-badge" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              data-cap-number={item.number ?? String(index + 1).padStart(2, "0")}
              role="listitem"
              tabIndex={0}
              onClick={() => setSelectedCardId(item.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedCardId(item.id);
                }
              }}
            >
              <div className="microsite-capability-card-inner">
                {item.badge ? (
                  <p className="microsite-capability-badge">{item.badge}</p>
                ) : (
                  <div className="microsite-capability-icon" aria-hidden="true">
                    {item.iconSrc ? <img src={item.iconSrc} alt={item.iconAlt ?? ""} loading="lazy" /> : null}
                  </div>
                )}
                <h3 className="microsite-capability-card-title">{item.title}</h3>
                <p className="microsite-capability-card-text">{item.description}</p>
              </div>
            </article>
          );
        })}
      </div>

      {isScroll ? (
        <button
          type="button"
          className="microsite-cap-scroll-nav microsite-cap-scroll-nav-right"
          aria-label="Scroll capabilities right"
          onClick={() => scrollCapabilities("right")}
          disabled={!canScrollRight}
        >
          <svg
            className="microsite-cap-scroll-arrow"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M3.5 12h15"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M13 6l6 6-6 6"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ) : null}
    </div>
  );
};

export default CapabilityCardsRail;

import React from "react";

export interface Home2CardItem {
  imageSrc: string;
  imageAlt: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  body?: React.ReactNode;
}

interface Home2CardProps {
  imageSrc?: string;
  imageAlt?: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  body?: React.ReactNode;
  items?: Home2CardItem[];
  className?: string;
  cardClassName?: string;
  imageWrapClassName?: string;
  imageClassName?: string;
  contentClassName?: string;
  titleClassName?: string;
  descriptionClassName?: string;
  dotsClassName?: string;
  dotCount?: number;
  activeDotIndex?: number;
  showDots?: boolean;
}

const joinClasses = (...values: Array<string | undefined>): string => {
  return values.filter(Boolean).join(" ");
};

const Home2Card: React.FC<Home2CardProps> = ({
  items,
  imageSrc,
  imageAlt,
  title,
  description,
  body,
  className,
  cardClassName,
  imageWrapClassName,
  imageClassName,
  contentClassName,
  titleClassName,
  descriptionClassName,
  dotsClassName,
  dotCount = 3,
  activeDotIndex = 1,
  showDots = true,
}) => {
  const safeDotCount = Math.max(0, dotCount);
  const cardScrollRef = React.useRef<HTMLDivElement | null>(null);
  const isMultiCard = items && items.length > 0;
  const displayDotCount = isMultiCard ? items.length : safeDotCount;
  const [activeCardIndex, setActiveCardIndex] = React.useState(0);

  const handleCardWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!cardScrollRef.current) {
      return;
    }

    event.preventDefault();
    cardScrollRef.current.scrollBy({
      top: event.deltaY,
      behavior: "smooth",
    });
  };

  const handleCardScroll = () => {
    if (!cardScrollRef.current || !isMultiCard) {
      return;
    }

    const scrollTop = cardScrollRef.current.scrollTop;
    const firstItem = cardScrollRef.current.querySelector<HTMLElement>(".microsite-home2-card-slot");
    const itemHeight = firstItem?.offsetHeight ?? cardScrollRef.current.clientHeight;
    const index = Math.round(scrollTop / itemHeight);
    setActiveCardIndex(Math.min(index, items.length - 1));
  };

  return (
    <div className={joinClasses("microsite-home2-card-wrap", className)}>
      {isMultiCard ? (
        <div
          className="microsite-home2-card-rail"
          ref={cardScrollRef}
          onWheel={handleCardWheel}
          onScroll={handleCardScroll}
          role="list"
        >
          {items.map((item, idx) => (
            <div
              key={idx}
              className="microsite-home2-card-slot"
              role="listitem"
            >
              <div className={joinClasses("microsite-home2-card microsite-home2-card-item", cardClassName)}>
                <div className={joinClasses("microsite-home2-image-wrap", imageWrapClassName)}>
                  <img
                    src={item.imageSrc}
                    alt={item.imageAlt}
                    className={joinClasses("microsite-home2-image", imageClassName)}
                  />
                </div>

                <div className={joinClasses("microsite-home2-content", contentClassName)}>
                  <h2 className={joinClasses("microsite-home2-title", titleClassName)}>{item.title}</h2>
                  {item.body ? (
                    <div className={joinClasses("microsite-home2-description", descriptionClassName)}>{item.body}</div>
                  ) : (
                    <p className={joinClasses("microsite-home2-description", descriptionClassName)}>{item.description}</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
      <div className={joinClasses("microsite-home2-card", cardClassName)}>
        <div className={joinClasses("microsite-home2-image-wrap", imageWrapClassName)}>
          <img
            src={imageSrc}
            alt={imageAlt}
            className={joinClasses("microsite-home2-image", imageClassName)}
          />
        </div>

        <div className={joinClasses("microsite-home2-content", contentClassName)}>
          <h2 className={joinClasses("microsite-home2-title", titleClassName)}>{title}</h2>
          {body ? (
            <div className={joinClasses("microsite-home2-description", descriptionClassName)}>{body}</div>
          ) : (
            <p className={joinClasses("microsite-home2-description", descriptionClassName)}>{description}</p>
          )}
        </div>
      </div>
      )}

      {showDots ? (
        <div className={joinClasses("microsite-home2-dots", dotsClassName)} aria-hidden="true">
          {Array.from({ length: displayDotCount }).map((_, index) => (
            <span key={`dot-${index}`} className={index === (isMultiCard ? activeCardIndex : activeDotIndex) ? "is-active" : undefined}></span>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default Home2Card;

import React from "react";

interface Home2CardProps {
  imageSrc: string;
  imageAlt: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  body?: React.ReactNode;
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

  return (
    <div className={joinClasses("microsite-home2-card-wrap", className)}>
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

      {showDots ? (
        <div className={joinClasses("microsite-home2-dots", dotsClassName)} aria-hidden="true">
          {Array.from({ length: safeDotCount }).map((_, index) => (
            <span key={`dot-${index}`} className={index === activeDotIndex ? "is-active" : undefined}></span>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default Home2Card;

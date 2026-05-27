import React from "react";

interface IntroBlockProps {
  kicker?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  align?: "left" | "center" | "right";
  className?: string;
  kickerClassName?: string;
  titleClassName?: string;
  descriptionClassName?: string;
}

const IntroBlock: React.FC<IntroBlockProps> = ({
  kicker,
  title,
  description,
  align = "left",
  className,
  kickerClassName,
  titleClassName,
  descriptionClassName,
}) => {
  const alignmentClasses = {
    left: "is-left",
    center: "is-center",
    right: "is-right",
  } as const;

  const blockClass = "microsite-capabilities-explore-block";
  const kickerClass = "microsite-capabilities-explore-kicker";
  const titleClass = "microsite-capabilities-explore-title";
  const descriptionClass = "microsite-capabilities-explore-description";

  const alignClass = alignmentClasses[align];
  const wrapperClassName = [blockClass, alignClass, className]
    .filter(Boolean)
    .join(" ");
  const resolvedKickerClassName = [kickerClass, kickerClassName]
    .filter(Boolean)
    .join(" ");
  const resolvedTitleClassName = [titleClass, titleClassName]
    .filter(Boolean)
    .join(" ");
  const resolvedDescriptionClassName = [descriptionClass, descriptionClassName]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={wrapperClassName}>
      {kicker ? <p className={resolvedKickerClassName}>{kicker}</p> : null}
      {title ? <h2 className={resolvedTitleClassName}>{title}</h2> : null}
      {description ? <p className={resolvedDescriptionClassName}>{description}</p> : null}
    </div>
  );
};

export default IntroBlock;
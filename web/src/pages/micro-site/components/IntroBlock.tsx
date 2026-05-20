import React from "react";

interface IntroBlockProps {
  kicker: React.ReactNode;
  title: React.ReactNode;
  description: React.ReactNode;
  variant?: "explore" | "difference" | "capabilities";
  align?: "left" | "center" | "right";
}

const IntroBlock: React.FC<IntroBlockProps> = ({
  kicker,
  title,
  description,
  variant = "explore",
  align = "left",
}) => {
  const alignmentClasses = {
    left: "is-left",
    center: "is-center",
    right: "is-right",
  } as const;

  const blockClass =
    variant === "difference"
      ? "microsite-capabilities-difference-block"
      : variant === "capabilities"
        ? "microsite-capabilities-content"
        : "microsite-capabilities-explore-block";

  const kickerClass =
    variant === "difference"
      ? "microsite-capabilities-difference-kicker"
      : variant === "capabilities"
        ? "microsite-capabilities-kicker"
        : "microsite-capabilities-explore-kicker";

  const titleClass =
    variant === "difference"
      ? "microsite-capabilities-difference-title"
      : variant === "capabilities"
        ? "microsite-capabilities-title"
        : "microsite-capabilities-explore-title";

  const descriptionClass =
    variant === "difference"
      ? "microsite-capabilities-difference-description"
      : variant === "capabilities"
        ? "microsite-capabilities-description"
        : "microsite-capabilities-explore-description";

  const alignClass = alignmentClasses[align];

  return (
    <div className={`${blockClass} ${alignClass}`.trim()}>
      <p className={kickerClass}>{kicker}</p>
      <h2 className={titleClass}>{title}</h2>
      <p className={descriptionClass}>{description}</p>
    </div>
  );
};

export default IntroBlock;
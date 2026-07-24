import React from "react";

export interface SimpleBuildProgressProps {
  agentName: string;
  /** Live message from /build-stream (status.message or failed.error) */
  message: string | null;
  status: "building" | "warming" | "failed";
  timedOut?: boolean;
  onRetry?: () => void;
  onCheckStatus?: () => void;
  onDismiss?: () => void;
}

/**
 * Full-area loader shown after Simple builder "Save & Finish".
 * Displays SSE messages from GET /v1/agents/{id}/build-stream under the spinner.
 */
export const SimpleBuildProgress: React.FC<SimpleBuildProgressProps> = ({
  agentName,
  message,
  status,
  timedOut,
  onRetry,
  onCheckStatus,
  onDismiss,
}) => {
  const isFailed = status === "failed";
  const title =
    status === "warming"
      ? `Starting up ${agentName || "your agent"}…`
      : isFailed
        ? `Couldn't finish setting up ${agentName || "your agent"}`
        : `Setting up ${agentName || "your agent"}…`;

  const displayMessage =
    message?.trim() ||
    (timedOut
      ? "Taking longer than expected — still checking…"
      : isFailed
        ? "Build failed. Please try again."
        : "This usually takes a few minutes…");

  return (
    <div className="simple-build-progress" role="status" aria-live="polite">
      {!isFailed && (
        <div className="simple-build-progress__spinner" aria-hidden="true" />
      )}
      {isFailed && (
        <div className="simple-build-progress__error-icon" aria-hidden="true">
          !
        </div>
      )}
      <p className="simple-build-progress__title">{title}</p>
      <p
        className={`simple-build-progress__message${
          isFailed ? " simple-build-progress__message--error" : ""
        }`}
      >
        {displayMessage}
      </p>
      {(isFailed || timedOut) && (
        <div className="simple-build-progress__actions">
          {timedOut && onCheckStatus && (
            <button
              type="button"
              className="simple-build-progress__btn simple-build-progress__btn--primary"
              onClick={onCheckStatus}
            >
              Check Status
            </button>
          )}
          {isFailed && onRetry && (
            <button
              type="button"
              className="simple-build-progress__btn simple-build-progress__btn--primary"
              onClick={onRetry}
            >
              Retry Build
            </button>
          )}
          {isFailed && onDismiss && (
            <button
              type="button"
              className="simple-build-progress__btn simple-build-progress__btn--ghost"
              onClick={onDismiss}
            >
              Back to editor
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default SimpleBuildProgress;

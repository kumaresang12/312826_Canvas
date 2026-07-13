import React, { useEffect, useMemo, useRef, useState } from "react";
import { MdCheck } from "react-icons/md";
import { useTranslation } from "react-i18next";

import { type JourneyExecutionTimingResponse } from "../../api/session-api";
import clockStopwatchIcon from "../../icons/clock-stopwatch.svg";

interface JourneyElapsedTimerProps {
  journeyId?: string;
  journeyTiming?: JourneyExecutionTimingResponse | null;
  isExecutionCompleted?: boolean;
}

function parseApiDate(value: unknown): number | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const hasTimezone = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed);
  const normalized = hasTimezone ? trimmed : `${trimmed}Z`;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));

  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }

  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (totalMinutes < 60) {
    return seconds > 0 ? `${totalMinutes}m ${seconds}s` : `${totalMinutes}m`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

const JourneyElapsedTimer: React.FC<JourneyElapsedTimerProps> = ({
  journeyId,
  journeyTiming,
  isExecutionCompleted,
}) => {
  const { t } = useTranslation("journey");
  const [now, setNow] = useState<number>(() => Date.now());
  // Tracks the timer start moment (Date.now() when component mounts with a journeyId)
  const mountTimeRef = useRef<number>(Date.now());
  // Accumulates elapsed ms while running, frozen on completion
  const [frozenDuration, setFrozenDuration] = useState<number | null>(null);

  const startTimeMs = useMemo(
    () =>
      parseApiDate(journeyTiming?.execution_started_at) ??
      parseApiDate(journeyTiming?.created_at),
    [journeyTiming?.created_at, journeyTiming?.execution_started_at],
  );
  const endTimeMs = useMemo(
    () => parseApiDate(journeyTiming?.execution_ended_at),
    [journeyTiming?.execution_ended_at],
  );

  const normalizedStatus =
    typeof journeyTiming?.status === "string"
      ? journeyTiming.status.trim().toLowerCase()
      : "";
  const isCompleted =
    isExecutionCompleted === true ||
    endTimeMs !== null ||
    normalizedStatus === "completed" ||
    normalizedStatus === "execution_completed" ||
    normalizedStatus === "journey_completed";

  const frameIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (isCompleted || startTimeMs === null) {
      return;
    }

    const tick = () => {
      setNow(Date.now());
      frameIdRef.current = requestAnimationFrame(tick);
    };

    frameIdRef.current = requestAnimationFrame(tick);

    return () => {
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current);
      }
    };
  }, [isCompleted, startTimeMs]);

  // Compute the live duration (before freeze)
  const liveDurationMs = useMemo(() => {
    if (!journeyId) return null;

    const serverElapsed =
      typeof journeyTiming?.time_elapsed === "number" &&
      Number.isFinite(journeyTiming.time_elapsed) &&
      journeyTiming.time_elapsed >= 0
        ? journeyTiming.time_elapsed
        : null;

    if (startTimeMs === null) {
      if (serverElapsed !== null) {
        return serverElapsed;
      }
      // Fallback: compute from mount time so the timer is never stuck at 0 while running
      return Math.max(0, now - mountTimeRef.current);
    }

    const end = endTimeMs ?? now;
    const computed = Math.max(0, end - startTimeMs);

    // On completion, prefer whichever value is larger so we never display 0
    // when the server reports time_elapsed = 0 or stale data.
    if (isCompleted && serverElapsed !== null) {
      return Math.max(serverElapsed, computed);
    }

    return computed;
  }, [endTimeMs, isCompleted, journeyId, journeyTiming?.time_elapsed, now, startTimeMs]);

  // Track the last running duration so we can freeze it the moment isCompleted flips,
  // even if the server hasn't yet sent a final time_elapsed.
  const lastRunningDurationRef = useRef<number>(0);
  useEffect(() => {
    if (!isCompleted && liveDurationMs !== null && liveDurationMs > 0) {
      lastRunningDurationRef.current = liveDurationMs;
    }
  }, [isCompleted, liveDurationMs]);

  // Freeze the duration when execution completes. Seed with the last known running
  // value, then allow updates only if a later (larger) value arrives from the server.
  useEffect(() => {
    if (!isCompleted) {
      return;
    }
    const candidate = Math.max(
      liveDurationMs ?? 0,
      lastRunningDurationRef.current,
    );
    if (candidate > 0) {
      setFrozenDuration((prev) => (prev === null || candidate > prev ? candidate : prev));
    }
  }, [isCompleted, liveDurationMs]);

  // The final displayed duration: use frozen value once completed, otherwise live value
  const durationMs =
    isCompleted && frozenDuration !== null && frozenDuration > 0
      ? frozenDuration
      : liveDurationMs;

  if (!journeyId || durationMs === null || (durationMs === 0 && !journeyTiming)) {
    return null;
  }

  return (
    <div
      className="journey-elapsed-timer"
      style={{
        height: 40,
        borderRadius: 8,
        border: "1px solid #DFE7E8",
        background: "#F5F8F8",
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        padding: "0 12px",
      }}
      aria-label={isCompleted ? t("timer?.durationCompleted") : t("timer?.durationRunning")}
    >
      <img
        src={clockStopwatchIcon}
        alt=""
        aria-hidden
        width={20}
        height={20}
      />
      <span
        style={{
          color: "var(--color-text-default)",
          fontSize: 14,
          lineHeight: "20px",
          fontWeight: 600,
          letterSpacing: 0,
        }}
      >
        {formatDuration(durationMs)}
      </span>
      {isCompleted && (
        <span
          aria-label={t("timer?.completed")}
          style={{
            marginLeft: 6,
            width: 20,
            height: 20,
            borderRadius: 999,
            background: "#2ECC8A",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#FFFFFF",
          }}
        >
          <MdCheck size={14} />
        </span>
      )}
    </div>
  );
};

export default JourneyElapsedTimer;

import { LuChevronRight, LuEye } from "react-icons/lu";
import { EllipseLoader } from "@reinvention-ai/canvas-core";

import type { JourneyVersionItem } from "../api/session-api";
import chatIcon from "../icons/chat.svg";
import timeIcon from "../icons/time.svg";

function formatVersionDate(dateStr: string): string {
  let d = new Date(dateStr);
  if (
    dateStr &&
    !dateStr.endsWith("Z") &&
    !dateStr.includes("+") &&
    dateStr.includes("T")
  ) {
    const utcDate = new Date(dateStr + "Z");
    if (!isNaN(utcDate.getTime())) d = utcDate;
  }
  if (isNaN(d.getTime())) return "Invalid date";

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);
  if (diffHours < 1) return "Just now";
  if (diffHours < 24) return `${diffHours} hour${diffHours !== 1 ? "s" : ""} ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;

  const localDate = d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const localTime = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: true });
  return `${localDate} at ${localTime}`;
}

interface VersionListPanelProps {
  versions: JourneyVersionItem[];
  versionsLoading: boolean;
  activeVersionId: string | null;
  restoringVersionId: string | null;
  onViewVersion: (v: JourneyVersionItem) => void;
  onRestoreVersion: (v: JourneyVersionItem) => void;
  onSwitchToOC: () => void;
}

export default function VersionListPanel({
  versions,
  versionsLoading,
  activeVersionId,
  restoringVersionId,
  onViewVersion,
  onRestoreVersion,
  onSwitchToOC,
}: VersionListPanelProps) {
  return (
    <div className="flex flex-col gap-2 p-2">
      <p className="text-xs font-medium uppercase tracking-wider text-text-secondary mb-4">
        Version History
      </p>
      {versionsLoading ? (
        <div className="flex items-center justify-center py-8">
          <EllipseLoader size={48} speed={2} />
        </div>
      ) : versions.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-primary">
          No versions saved yet.
        </p>
      ) : (
        <>
          {/* Original Chat — always shown first when versions exist */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Switch to Original Chat"
            className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition-colors${
              activeVersionId === null
                ? " bg-bg-elevated border-border-active"
                : " bg-bg-elevated border-border-default hover:bg-bg-muted"
            }`}
            onClick={onSwitchToOC}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") onSwitchToOC();
            }}
          >
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-bg-muted" aria-hidden>
              <img src={chatIcon} alt="" width={18} height={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-text-primary">Original Chat</p>
              <p className="mt-0.5 text-xs text-text-secondary">Current working version</p>
            </div>
            <span className="flex-shrink-0 text-lg text-text-secondary" aria-hidden>
              <LuChevronRight className="w-4 h-4 text-text-secondary" />
            </span>
          </div>

          {versions.map((v) => {
            const isRestoring = restoringVersionId === v.journey_version_id;
            const isActive = activeVersionId === v.journey_version_id;

            return (
              <div
                key={v.journey_version_id}
                className={`flex items-center gap-3 rounded-xl bg-bg-elevated border px-3 py-3 transition-colors${
                  isActive ? " border-border-active" : " border-border-default"
                }${isRestoring ? " opacity-60" : ""}`}
              >
                {/* Loading spinner shown while fetching history + draft */}
                {isRestoring ? (
                  <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-bg-muted" aria-hidden>
                    <EllipseLoader size={20} speed={2} />
                  </div>
                ) : (
                  <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-bg-muted" aria-hidden>
                    <img src={timeIcon} alt="" width={18} height={18} />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-text-primary">
                    {v.label ?? `Version ${v.version_seq}`}
                  </p>
                  {v.label && (
                    <p className="mt-0.5 text-xs text-text-secondary">Version {v.version_seq}</p>
                  )}
                  <p className="text-xs text-text-tertiary">{formatVersionDate(v.created_at)}</p>
                </div>

                {/* Action buttons — hidden while restoring */}
                {!isRestoring && (
                  <div className="flex flex-shrink-0 items-center gap-1">
                    {/* View: load history + draft into playground without persisting active_version_id */}
                    <button
                      type="button"
                      aria-label={`View Version ${v.version_seq}`}
                      title="View"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        onViewVersion(v);
                      }}
                    >
                      <LuEye className="h-4 w-4" />
                    </button>

                    {/* Restore: load history + draft AND persist active_version_id on the journey */}
                    <button
                      type="button"
                      aria-label={`Restore Version ${v.version_seq}`}
                      title="Restore"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRestoreVersion(v);
                      }}
                    >
                      <LuChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

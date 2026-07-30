import { LuChevronRight, LuEye } from "react-icons/lu";
import { EllipseLoader } from "@reinvention-ai/canvas-core";

import type { JourneyVersionItem } from "../api/session-api";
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
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins} minute${diffMins !== 1 ? "s" : ""} ago`;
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
  /** The journey's original live active version ID — always shows "Active version" regardless of view mode. */
  liveActiveVersionId?: string | null;
  /** True when peeking a version (View) — distinct from live active version. */
  isVersionViewMode: boolean;
  restoringVersionId: string | null;
  /** The approved/published version for a template — shown with an "Active version" badge. */
  approvedVersionId?: string | null;
  templateStatus?: string | null;
  /** Templates expose historical versions for viewing only. */
  showRestoreAction?: boolean;
  onViewVersion: (v: JourneyVersionItem) => void;
  onRestoreVersion: (v: JourneyVersionItem) => void;
}

/** View disabled only while already peeking this version. */
export function isViewActionDisabled(
  activeVersionId: string | null,
  versionId: string,
  isVersionViewMode: boolean,
  restoringVersionId: string | null,
): boolean {
  if (restoringVersionId === versionId) return true;
  return isVersionViewMode && activeVersionId === versionId;
}

/** Restore disabled for the live active version, or the version currently being peeked. */
export function isRestoreActionDisabled(
  activeVersionId: string | null,
  versionId: string,
  restoringVersionId: string | null,
): boolean {
  if (restoringVersionId === versionId) return true;
  return activeVersionId === versionId;
}

export default function VersionListPanel({
  versions,
  versionsLoading,
  activeVersionId,
  liveActiveVersionId,
  isVersionViewMode,
  restoringVersionId,
  approvedVersionId,
  templateStatus,
  showRestoreAction = true,
  onViewVersion,
  onRestoreVersion,
}: VersionListPanelProps) {
  return (
    <div className="version-list-panel flex flex-col gap-2 p-2">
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
        versions.map((v) => {
          const isDisabledTemplate = templateStatus === "Disabled";
          const isRestoring = restoringVersionId === v.journey_version_id;
          const isThisVersion = activeVersionId === v.journey_version_id;
          const isLiveVersion = v.journey_version_id === (liveActiveVersionId ?? null);
          const isLiveActive = isLiveVersion || (isThisVersion && !isVersionViewMode);
          const isViewingThis = isThisVersion && isVersionViewMode && !isLiveVersion;
          const isApproved = Boolean(approvedVersionId) && approvedVersionId === v.journey_version_id;
          const isMarkedActive = !isDisabledTemplate && (
            approvedVersionId ? isApproved : isLiveActive
          );
          const viewDisabled = isViewActionDisabled(
            activeVersionId,
            v.journey_version_id,
            isVersionViewMode,
            restoringVersionId,
          );
          const restoreDisabled = isRestoreActionDisabled(
            activeVersionId,
            v.journey_version_id,
            restoringVersionId,
          );

          return (
            <div
              key={v.journey_version_id}
              className={`flex items-center gap-3 rounded-xl bg-bg-elevated border px-3 py-3 transition-colors${
                (isVersionViewMode ? isThisVersion : approvedVersionId ? isApproved : isLiveActive) ? " border-border-active" : " border-border-default"
              }${isRestoring ? " opacity-60" : ""}`}
            >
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
                {isMarkedActive && (
                  <p className="mt-0.5 text-xs text-text-secondary">Active version</p>
                )}
                {isViewingThis && (
                  <p className="mt-0.5 text-xs text-text-secondary">Currently viewing</p>
                )}
              </div>

              {!isRestoring && (
                <div className="flex flex-shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`View Version ${v.version_seq}`}
                    title={
                      viewDisabled
                        ? "Already viewing"
                        : isLiveActive
                          ? "View saved snapshot"
                          : "View"
                    }
                    disabled={viewDisabled}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!viewDisabled) onViewVersion(v);
                    }}
                  >
                    <LuEye className="h-4 w-4" />
                  </button>

                  {showRestoreAction && (
                    <button
                      type="button"
                      aria-label={`Restore Version ${v.version_seq}`}
                      title={
                        restoreDisabled
                          ? isLiveActive
                            ? "Already the active version"
                            : "Already viewing"
                          : "Restore"
                      }
                      disabled={restoreDisabled}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-muted hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!restoreDisabled) onRestoreVersion(v);
                      }}
                    >
                      <LuChevronRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

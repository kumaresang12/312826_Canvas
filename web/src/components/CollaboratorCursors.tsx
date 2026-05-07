import React, { useEffect, useRef, useState } from "react";

import type { CollabParticipant } from "../collaboration/types";

export interface CollaboratorCursorsProps {
  participants: CollabParticipant[];
  maxVisible?: number;
  onParticipantSelect?: (participant: CollabParticipant) => void;
  compact?: boolean;
  panelAlignment?: "left" | "right";
  containerStyle?: React.CSSProperties;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);

  if (parts.length === 0) return "U";
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
}

const avatarStyle: React.CSSProperties = {
  width: 22,
  height: 22,
  borderRadius: "9999px",
  border: "2px solid var(--color-bg-card)",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 10,
  fontWeight: 600,
  color: "#fff",
  boxSizing: "border-box",
  marginLeft: -8,
};

const liveDotStyle: React.CSSProperties = {
  width: 7,
  height: 7,
  borderRadius: "50%",
  background: "#22c55e",
  boxShadow: "0 0 0 4px rgba(34, 197, 94, 0.12)",
};

const compactPresenceBarStyle: React.CSSProperties = {
  display: "inline-flex",
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  padding: "7px 10px",
  borderRadius: 9999,
  border: "1px solid var(--color-border-default)",
  background: "var(--color-bg-card)",
  boxShadow: "0 10px 28px rgba(0, 0, 0, 0.12)",
  maxWidth: "min(100%, 520px)",
  whiteSpace: "nowrap",
};

const statusPillStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "3px 8px",
  borderRadius: 9999,
  background: "color-mix(in srgb, var(--color-bg-muted) 85%, transparent)",
  color: "var(--color-text-primary)",
  fontSize: 11,
  fontWeight: 700,
  whiteSpace: "nowrap",
};

const _locationPillStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  padding: "3px 8px",
  borderRadius: 9999,
  background: "var(--color-bg-muted)",
  color: "var(--color-text-primary)",
  fontSize: 10,
  fontWeight: 700,
  whiteSpace: "nowrap",
  letterSpacing: "0",
  border:
    "1px solid color-mix(in srgb, var(--color-border-default) 55%, transparent)",
};

const _presenceChipStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "3px 7px 3px 3px",
  borderRadius: 9999,
  border: "1px solid var(--color-border-default)",
  background: "var(--color-bg-card)",
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
  whiteSpace: "nowrap",
};

const presenceChipInitialsStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 20,
  height: 20,
  borderRadius: "50%",
  color: "#fff",
  fontSize: 9,
  fontWeight: 700,
  flexShrink: 0,
};

const overflowBadgeStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 24,
  height: 24,
  borderRadius: "50%",
  padding: "0 6px",
  background: "var(--color-bg-muted)",
  color: "var(--color-text-primary)",
  fontSize: 10,
  fontWeight: 700,
  flexShrink: 0,
};

const panelHeaderStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  padding: "4px 4px 8px",
  marginBottom: 4,
  borderBottom: "1px solid var(--color-border-default)",
};

const panelTitleStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  color: "var(--color-text-primary)",
};

const panelMetaStyle: React.CSSProperties = {
  fontSize: 11,
  color: "var(--color-text-secondary)",
};

const participantBadgeStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "2px 8px",
  borderRadius: 9999,
  background: "var(--color-bg-muted)",
  color: "var(--color-text-secondary)",
  fontSize: 10,
  fontWeight: 700,
};

function formatPosition(participant: CollabParticipant): string {
  if (
    typeof participant.cursorLine !== "number" ||
    typeof participant.cursorColumn !== "number"
  ) {
    return "Position syncing...";
  }

  const base = `L${participant.cursorLine}:C${participant.cursorColumn}`;
  return participant.hasSelection ? `${base} (selecting)` : base;
}

const CollaboratorCursors: React.FC<CollaboratorCursorsProps> = ({
  participants,
  maxVisible = 4,
  onParticipantSelect,
  compact = false,
  panelAlignment = "left",
  containerStyle,
}) => {
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current) return;
      if (
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setIsPanelOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  if (!participants.length) return null;

  const visible = participants.slice(0, maxVisible);
  const overflow = participants.length - visible.length;
  const positionSummary = participants
    .map(
      (participant) =>
        `${participant.userName}: ${formatPosition(participant)}`,
    )
    .join(" • ");
  const activeParticipants = participants.filter(
    (participant) =>
      typeof participant.cursorLine === "number" &&
      typeof participant.cursorColumn === "number",
  );
  const primaryActiveParticipant = activeParticipants[0];
  const _compactTitle = primaryActiveParticipant
    ? `${participants.map((participant) => participant.userName).join(", ")} • ${primaryActiveParticipant.userName} ${formatPosition(primaryActiveParticipant)}`
    : participants.map((participant) => participant.userName).join(", ");
  const activeCount = activeParticipants.length;
  const chipsToShow = activeParticipants.slice(0, 3);
  const _isSyncingLocation = !primaryActiveParticipant;
  return (
    <div
      ref={containerRef}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: compact ? 10 : 8,
        minWidth: 0,
        position: "relative",
        ...containerStyle,
      }}
    >
      <button
        type="button"
        onClick={() => setIsPanelOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={isPanelOpen}
        aria-label="Show collaborator positions"
        title={
          compact
            ? participants.map((participant) => participant.userName).join(", ")
            : positionSummary
        }
        style={compact ? compactPresenceBarStyle : undefined}
        onMouseEnter={(event) => {
          if (!compact) return;
          event.currentTarget.style.transform = "translateY(-1px)";
          event.currentTarget.style.boxShadow =
            "0 10px 28px rgba(0, 0, 0, 0.16)";
        }}
        onMouseLeave={(event) => {
          if (!compact) return;
          event.currentTarget.style.transform = "translateY(0)";
          event.currentTarget.style.boxShadow =
            "0 8px 24px rgba(0, 0, 0, 0.12)";
        }}
      >
        {compact ? (
          <>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "nowrap",
                padding: "6px 10px",
                borderRadius: "6px",
                background: "var(--color-bg-card)",
                border: "1px solid var(--color-border-default)",
              }}
            >
              {chipsToShow.map((participant) => (
                <div
                  key={participant.userId}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 8px",
                    borderRadius: "4px",
                    background:
                      "color-mix(in srgb, " +
                      participant.color +
                      " 12%, transparent)",
                  }}
                  title={`${participant.userName} - ${formatPosition(participant)}`}
                >
                  <span
                    aria-hidden
                    style={{
                      ...presenceChipInitialsStyle,
                      backgroundColor: participant.color,
                      width: 22,
                      height: 22,
                      fontSize: 9,
                    }}
                  >
                    {initials(participant.userName)}
                  </span>
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 600,
                      color: "var(--color-text-primary)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {formatPosition(participant)}
                  </span>
                </div>
              ))}
              {activeCount > 3 ? (
                <span
                  style={overflowBadgeStyle}
                  title={`${activeCount - 3} more collaborators actively editing`}
                  aria-label={`${activeCount - 3} more collaborators actively editing`}
                >
                  +{activeCount - 3}
                </span>
              ) : null}
              <span style={statusPillStyle}>
                <span aria-hidden style={liveDotStyle} />
                <span>Editing</span>
              </span>
            </span>
          </>
        ) : (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              marginLeft: 0,
            }}
          >
            {visible.map((participant, index) => (
              <span
                key={`${participant.userId}:${index}`}
                style={{
                  ...avatarStyle,
                  backgroundColor: participant.color,
                  marginLeft: index === 0 ? 0 : -8,
                  boxShadow: "0 0 0 1px rgba(255,255,255,0.18)",
                }}
                title={`${participant.userName} • ${formatPosition(participant)}`}
                aria-label={`${participant.userName} • ${formatPosition(participant)}`}
              >
                {initials(participant.userName)}
              </span>
            ))}
            {overflow > 0 ? (
              <span
                style={{
                  ...avatarStyle,
                  backgroundColor: "var(--color-bg-muted)",
                  color: "var(--color-text-primary)",
                  marginLeft: -8,
                  fontSize: 9,
                  fontWeight: 700,
                }}
                title={`${overflow} more collaborators`}
                aria-label={`${overflow} more collaborators`}
              >
                +{overflow}
              </span>
            ) : null}
          </span>
        )}
      </button>
      {!compact ? (
        <span
          style={{
            fontSize: 11,
            color: "var(--color-text-secondary)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            maxWidth: 420,
          }}
          title={positionSummary}
        >
          {positionSummary}
        </span>
      ) : null}
      {isPanelOpen ? (
        <div
          role="dialog"
          aria-label="Collaborator positions"
          style={{
            position: "absolute",
            top: 34,
            left: panelAlignment === "left" ? 0 : "auto",
            right: panelAlignment === "right" ? 0 : "auto",
            zIndex: 20,
            minWidth: 320,
            maxWidth: 420,
            maxHeight: 300,
            overflowY: "auto",
            border: "1px solid var(--color-border-default)",
            background: "var(--color-bg-card)",
            borderRadius: 12,
            boxShadow: "0 18px 48px rgba(0, 0, 0, 0.20)",
            padding: 10,
          }}
        >
          <div style={panelHeaderStyle}>
            <div>
              <div style={panelTitleStyle}>People editing this step</div>
              <div style={panelMetaStyle}>
                {participants.length} active collaborator
                {participants.length === 1 ? "" : "s"}
              </div>
            </div>
            <span style={participantBadgeStyle}>
              {activeCount}/{participants.length} active
            </span>
          </div>
          {participants.map((participant) => (
            <button
              key={participant.userId}
              type="button"
              onClick={() => {
                onParticipantSelect?.(participant);
                setIsPanelOpen(false);
              }}
              disabled={
                typeof participant.cursorLine !== "number" ||
                typeof participant.cursorColumn !== "number"
              }
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "8px 10px",
                borderRadius: 10,
                border: "none",
                background: "transparent",
                width: "100%",
                cursor:
                  typeof participant.cursorLine === "number" &&
                  typeof participant.cursorColumn === "number"
                    ? "pointer"
                    : "default",
                opacity:
                  typeof participant.cursorLine === "number" &&
                  typeof participant.cursorColumn === "number"
                    ? 1
                    : 0.8,
              }}
              title={`Jump to ${participant.userName}`}
              onMouseEnter={(event) => {
                event.currentTarget.style.background = "var(--color-bg-muted)";
              }}
              onMouseLeave={(event) => {
                event.currentTarget.style.background = "transparent";
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 0,
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    backgroundColor: participant.color,
                    flexShrink: 0,
                    boxShadow: `0 0 0 3px color-mix(in srgb, ${participant.color} 16%, transparent)`,
                  }}
                />
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--color-text-primary)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                  title={participant.userName}
                >
                  {participant.userName}
                </span>
              </div>
              <span
                style={{
                  fontSize: 12,
                  color: "var(--color-text-secondary)",
                  whiteSpace: "nowrap",
                }}
              >
                {formatPosition(participant)}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default CollaboratorCursors;

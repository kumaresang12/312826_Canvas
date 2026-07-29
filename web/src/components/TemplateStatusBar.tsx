import React from "react";
import { CgLoadbarDoc } from "react-icons/cg";
import { LuCalendar } from "react-icons/lu";

export type TemplateStatusBarStatus =
  | "Published"
  | "Pending Approval"
  | "Pending Removal"
  | "Rejected"
  | "Disabled";

export interface TemplateContext {
  templateId?: string;
  templateName: string;
  templateStatus: TemplateStatusBarStatus;
  creatorId?: string | null;
  approverId?: string | null;
  approvedJourneyVersionId?: string | null;
  /** Journey version ID currently submitted for approval (pending review). */
  pendingJourneyVersionId?: string | null;
  /** Sequential template version number shown as "V{n}" (mirrors library card badge). */
  version?: number | null;
  /** Immutable template snapshot to render in a worklist review tab. */
  reviewFlowJson?: Record<string, unknown> | null;
  creatorName?: string;
  createdAt?: string;
  templateDescription?: string;
  visibility?: string;
  buyerPersona?: Array<{
    group: string;
    cxo_level: string[];
    vp_level: string[];
  }>;
  role?: string[];
  industry?: string[];
  tags?: string[];
  ticket_type?: string[];
  tower?: string[];
  sub_type?: string[];
  tech_cluster?: string[];
  compliance?: string[];
  environment?: string[];
  support_tier?: string[];
  criticality?: string[];
  geography?: string[];
  autonomy_gate?: string[];
  sourceType?: string;
  sourceChatId?: string;
  chatSessionType?: string | null;
  sourceType?: string | null;
  approverComments?: string;
  /** True only when a previously rejected template is re-submitted for review. */
  isResubmission?: boolean;
  /** True when the template is opened from the worklist approval section (always read-only). */
  isWorklistView?: boolean;
}

interface TemplateStatusBarProps {
  context: TemplateContext;
  currentUserId?: string | null;
  activeVersionLabel?: string | null;
  onDiscard?: () => void;
  onWithdrawRemoval?: () => void;
  onViewDetails?: () => void;
  onEditTemplateClick?: () => void;
  onEnableTemplate?: () => void;
  onApproveTemplate?: () => void;
  onRejectTemplate?: () => void;
  onApproveRemoval?: () => void;
  onRejectRemoval?: () => void;
  commentsDisabled?: boolean;
  onViewComments?: () => void;
}

const STATUS_CHIP_STYLES: Record<TemplateStatusBarStatus, string> = {
  "Pending Approval": "bg-[#FFF4E5] text-[#B76E00] border border-[#FFD59E]",
  "Pending Removal": "bg-[#FFF4E5] text-[#B76E00] border border-[#FFD59E]",
  Published: "bg-[#E6F4EA] text-[#1E7E34] border border-[#A8D5B5]",
  Rejected: "bg-[#FDECEA] text-[#C62828] border border-[#F5AEAC]",
  Disabled: "bg-[#F5F5F5] text-[#666666] border border-[#CCCCCC]",
};

const formatDate = (iso?: string): string => {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "";
  }
};

const TemplateStatusBar: React.FC<TemplateStatusBarProps> = ({
  context,
  currentUserId,
  activeVersionLabel,
  onDiscard,
  onWithdrawRemoval,
  onViewDetails,
  onEditTemplateClick,
  onEnableTemplate,
  onApproveTemplate,
  onRejectTemplate,
  onApproveRemoval,
  onRejectRemoval,
  commentsDisabled,
  onViewComments,
}) => {
  const {
    templateName,
    templateStatus,
    creatorName,
    createdAt,
      creatorId,
      approverId,
      sourceType,
    } = context;
  const chipStyle =
    STATUS_CHIP_STYLES[templateStatus] ?? STATUS_CHIP_STYLES["Disabled"];
  const formattedDate = formatDate(createdAt);
  const sourceTypeLabel = sourceType?.trim() ?? "";
  const shouldShowCommentsButton =
    templateStatus === "Rejected" || templateStatus === "Pending Removal";
  const isCurrentUserCreator = Boolean(
    currentUserId && creatorId && currentUserId === creatorId,
  );

  const canShowReviewActions =
    templateStatus === "Pending Approval" &&
    (context.isWorklistView === true ||
      Boolean(
        creatorId &&
          approverId &&
          creatorId !== approverId &&
          !isCurrentUserCreator,
      ));

  const canShowRemovalReviewActions =
    templateStatus === "Pending Removal" &&
    (context.isWorklistView === true ||
      Boolean(
        creatorId &&
          approverId &&
          creatorId !== approverId &&
          !isCurrentUserCreator,
      ));

  const withdrawAction =
    templateStatus === "Pending Approval"
      ? context.isResubmission || context.approverComments || context.approvedJourneyVersionId
        ? { label: "Withdraw Request", handler: onWithdrawRemoval }
        : { label: "Discard Template", handler: onDiscard }
      : templateStatus === "Pending Removal"
        ? { label: "Withdraw Request", handler: onWithdrawRemoval }
        : templateStatus === "Rejected" && !context.isWorklistView
          ? { label: "Edit Template", handler: onEditTemplateClick }
          : null;

  const enableAction =
    templateStatus === "Disabled"
      ? { label: "Enable Template", handler: onEnableTemplate }
      : null;

  return (
    <div className="flex items-center justify-between px-6 py-4 bg-white border-t border-border-subtle shadow-[0_-2px_8px_rgba(0,0,0,0.06)] shrink-0">
      {/* Left: two rows */}
      <div className="flex flex-col gap-1 min-w-0">
        {/* Row 1: template name (black, 14px) + status chip */}
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-[#000000] truncate max-w-[400px]">
            {templateName} Template
          </span>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${chipStyle}`}
          >
            {templateStatus}
          </span>
        </div>

        {/* Row 2: creator · date · View Details (11px, muted) */}
        <div className="flex items-center gap-1 text-[11px] text-[#6b7280]">
          {creatorName && (
            <>
              <span>{creatorName}</span>
              <span className="mx-1">·</span>
            </>
          )}
          {formattedDate && (
            <>
              <LuCalendar className="w-3 h-3 shrink-0" />
              <span className="ml-0.5">Created on: {formattedDate}</span>
              <span className="mx-1">·</span>
            </>
          )}
          {sourceTypeLabel && (
            <>
              <span>{sourceTypeLabel}</span>
              <span className="mx-1">·</span>
            </>
          )}
          {shouldShowCommentsButton && (
            <button
              type="button"
              role="menuitem"
              className="flex items-center rounded-md text-left text-sm text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-subtle)]"
              disabled={commentsDisabled}
              onClick={onViewComments}
            >
              <CgLoadbarDoc />
            </button>
          )}
          {shouldShowCommentsButton && (
            <span className="mx-1">·</span>
          )}
          {templateStatus === "Rejected" ? (
            ""
          ) : (
            <span className="cursor-pointer underline" onClick={onViewDetails}>
              View Details »
            </span>
          )}
          {(activeVersionLabel ?? (context.version != null ? `V${context.version}` : null)) && (
            <>
              <span className="mx-1">·</span>
              <span>
                {activeVersionLabel ?? `V${context.version}`}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Generated by GitHub Copilot */}
      {canShowReviewActions && onApproveTemplate && onRejectTemplate ? (
        <div className="ml-6 flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onApproveTemplate}
            className="rounded-lg bg-reinvent-gradient px-5 py-2 text-sm font-medium text-white transition hover:opacity-90"
          >
            Approve
          </button>
          <button
            type="button"
            onClick={onRejectTemplate}
            className="rounded-lg border border-[#6BAFC1] bg-white px-5 py-2 text-sm font-medium text-[#1a1a1a] transition hover:bg-gray-50"
          >
            Reject
          </button>
        </div>
      ) : canShowRemovalReviewActions && onApproveRemoval && onRejectRemoval ? (
        <div className="ml-6 flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onApproveRemoval}
            className="rounded-lg bg-reinvent-gradient px-5 py-2 text-sm font-medium text-white transition hover:opacity-90"
          >
            Approve Removal
          </button>
          <button
            type="button"
            onClick={onRejectRemoval}
            className="rounded-lg border border-[#6BAFC1] bg-white px-5 py-2 text-sm font-medium text-[#1a1a1a] transition hover:bg-gray-50"
          >
            Reject
          </button>
        </div>
      ) : (
        enableAction?.handler ? (
          <button
            type="button"
            onClick={enableAction.handler}
            className="ml-6 shrink-0 px-4 py-2 rounded-lg bg-white border border-[#1a1a1a] text-[#1a1a1a] text-sm font-medium hover:bg-gray-50 transition-colors whitespace-nowrap"
          >
            {enableAction.label}
          </button>
        ) : withdrawAction?.handler && (
          <button
            type="button"
            onClick={withdrawAction.handler}
            className="ml-6 shrink-0 px-4 py-2 rounded-lg bg-white border border-[#1a1a1a] text-[#1a1a1a] text-sm font-medium hover:bg-gray-50 transition-colors whitespace-nowrap"
          >
            {withdrawAction.label}
          </button>
        )
      )}
    </div>
  );
};

export default TemplateStatusBar;

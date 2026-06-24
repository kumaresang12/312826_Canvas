import React from "react";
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
  creatorName?: string;
  createdAt?: string;
  templateDescription?: string;
  visibility?: string;
  buyerPersona?: Array<{ group: string; cxo_level: string[]; vp_level: string[] }>;
  role?: string[];
  industry?: string[];
  tags?: string[];
  approverName?: string;
  approverComments?: string;
}

interface TemplateStatusBarProps {
  context: TemplateContext;
  onWithdrawApproval?: () => void;
  onWithdrawRemoval?: () => void;
  onEditTemplate?: () => void;
  onViewDetails?: () => void;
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
  onWithdrawApproval,
  onWithdrawRemoval,
  onEditTemplate,
  onViewDetails,
}) => {
  const { templateName, templateStatus, creatorName, createdAt } = context;
  const chipStyle = STATUS_CHIP_STYLES[templateStatus] ?? STATUS_CHIP_STYLES["Disabled"];
  const formattedDate = formatDate(createdAt);

  const withdrawAction =
    templateStatus === "Pending Approval"
      ? { label: "Withdraw Approval", handler: onWithdrawApproval }
      : templateStatus === "Pending Removal"
        ? { label: "Withdraw Removal", handler: onWithdrawRemoval }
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
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${chipStyle}`}>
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
          <span
            className={onViewDetails ? "cursor-pointer underline" : "cursor-default opacity-50"}
            onClick={onViewDetails}
          >
            View Details »
          </span>
        </div>
      </div>

      {/* Right: action button */}
      {withdrawAction?.handler && (
        <button
          type="button"
          onClick={withdrawAction.handler}
          className="ml-6 shrink-0 px-4 py-2 rounded-lg bg-white border border-[#1a1a1a] text-[#1a1a1a] text-sm font-medium hover:bg-gray-50 transition-colors whitespace-nowrap"
        >
          {withdrawAction.label}
        </button>
      )}
      {templateStatus === "Rejected" && onEditTemplate && (
        <button
          type="button"
          onClick={onEditTemplate}
          className="ml-6 shrink-0 px-4 py-2 rounded-lg bg-white border border-[#1a1a1a] text-[#1a1a1a] text-sm font-medium hover:bg-gray-50 transition-colors whitespace-nowrap"
        >
          Edit Template
        </button>
      )}
    </div>
  );
};

export default TemplateStatusBar;

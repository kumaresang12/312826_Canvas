import { Typography } from "@reinvention-ai/canvas-core";
import React from "react";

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
}

interface TemplateStatusBarProps {
  context: TemplateContext;
  onWithdrawApproval?: () => void;
  onWithdrawRemoval?: () => void;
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
    <div className="flex items-center justify-between px-6 py-3 bg-white border-t border-border-subtle shadow-[0_-2px_8px_rgba(0,0,0,0.06)] shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <Typography
          variant="body-sm"
          className="font-semibold text-text-primary truncate max-w-[320px]"
        >
          {templateName} Template
        </Typography>
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${chipStyle}`}
        >
          {templateStatus}
        </span>
      </div>

      <div className="flex items-center gap-4 shrink-0">
        <div className="flex items-center gap-2">
          {creatorName && (
            <Typography variant="body-sm" className="text-text-secondary">
              {creatorName}
            </Typography>
          )}
          {formattedDate && (
            <Typography variant="body-sm" className="text-text-secondary">
              · Created on: {formattedDate}
            </Typography>
          )}
          <Typography
            variant="body-sm"
            className="text-text-secondary cursor-pointer underline ml-1"
          >
            View Details »
          </Typography>
        </div>

        {withdrawAction?.handler && (
          <button
            type="button"
            onClick={withdrawAction.handler}
            className="px-4 py-2 rounded-lg border border-border-default text-text-primary bg-white hover:bg-bg-subtle text-sm font-medium transition-colors"
          >
            {withdrawAction.label}
          </button>
        )}
      </div>
    </div>
  );
};

export default TemplateStatusBar;

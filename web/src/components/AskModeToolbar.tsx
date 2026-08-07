import { useState } from "react";
import { LuShare2 } from "react-icons/lu";
import { BsCheck } from "react-icons/bs";

import copyIcon from "../icons/copy.svg";
import menuIcon from "../icons/three-dots-menu.svg";
import timeIcon from "../icons/time.svg";
import { img } from "../utils/assets";
import { useTranslation } from "react-i18next";

import AppTooltip from "./AppTooltip";

const projectSettingsIcon = img("file-explorer-journey.svg");
const journeySaveIcon = img("journey-save.svg");

interface AskModeToolbarProps {
  isCopied?: boolean;
  isProjectLinked?: boolean;
  isSaveAsProjectEnabled?: boolean;
  isAskMode?: boolean;
  onCopy?: () => void;
  onHistory?: () => void;
  onOpenProject?: () => void;
  onSaveAsProject?: () => void;
  onMenu?: () => void;
  onShare?: () => void;
  isShareDisabled?: boolean;
}

type ActionKey = "copy" | "history" | "open-project" | "save-as-project" | "menu";

export function AskModeToolbar({
  isCopied = false,
  isProjectLinked = false,
  isSaveAsProjectEnabled = true,
  isAskMode = true,
  onCopy,
  onHistory,
  onOpenProject,
  onSaveAsProject,
  onMenu,
  onShare,
  isShareDisabled = false,
}: AskModeToolbarProps) {
  const { t } = useTranslation("tooltips");

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const allToolbarActions: {
    key: ActionKey;
    src: string;
    ariaLabel: string;
    disabled?: boolean;
    askModeOnly?: boolean;
  }[] = [
    { key: "copy", src: copyIcon, ariaLabel: t("chat?.copyMessage") },
    { key: "history", src: timeIcon, ariaLabel: t("chat?.history"), disabled: true },
    {
      key: "open-project",
      src: projectSettingsIcon,
      ariaLabel: t("journey?.projectSettings"),
      disabled: !isProjectLinked || !onOpenProject,
      askModeOnly: true,
    },
    {
      key: "save-as-project",
      src: journeySaveIcon,
      ariaLabel: t("journey?.save"),
      disabled: !isSaveAsProjectEnabled,
      askModeOnly: true,
    },
    ...(onShare
      ? [{ key: "menu" as const, src: menuIcon, ariaLabel: t("journey?.menu") }]
      : []),
  ];
  const toolbarActions = allToolbarActions.filter(
    (action) => !action.askModeOnly || isAskMode,
  );

  const handleClick = (key: ActionKey) => {
    if (key === "copy") onCopy?.();
    else if (key === "history") onHistory?.();
    else if (key === "open-project") onOpenProject?.();
    else if (key === "save-as-project") onSaveAsProject?.();
    else if (key === "menu") {
      onMenu?.();
      setIsMenuOpen((open) => !open);
    }
  };

  return (
    <div className="app-canvas__content-actions app-canvas__content-actions--ask-mode">
      <div className="app-canvas__ask-mode-icon-group relative">
        {toolbarActions.map(({ key, src, ariaLabel, disabled }) => (
          <AppTooltip
            key={key}
            content={key === "copy" && isCopied ? t("chat?.copied") : ariaLabel}
            wrapperClassName="app-canvas__ask-mode-icon-slot"
          >
            <button
              type="button"
              className="app-canvas__ask-mode-icon-btn"
              aria-label={key === "copy" && isCopied ? t("chat?.copied") : ariaLabel}
              disabled={disabled}
              onClick={() => handleClick(key)}
            >
              {key === "copy" && isCopied ? (
                <BsCheck
                  className="app-canvas__ask-mode-icon-check"
                  aria-hidden
                  size={18}
                />
              ) : (
                <img
                  src={src}
                  alt=""
                  aria-hidden
                  className="app-canvas__ask-mode-icon-img"
                />
              )}
            </button>
          </AppTooltip>
        ))}
        {isMenuOpen && onShare ? (
          <div className="absolute right-0 top-full z-50 mt-1 min-w-36 rounded-md border border-gray-200 bg-white p-1 shadow-lg">
            <AppTooltip
              content={
                isShareDisabled
                  ? "Sharing is unavailable while the chat is processing."
                  : ""
              }
            >
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-[#1d163d] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={isShareDisabled}
                onClick={() => {
                  if (!isShareDisabled) onShare();
                  setIsMenuOpen(false);
                }}
              >
                <LuShare2 size={15} aria-hidden />
                <span>Share</span>
              </button>
            </AppTooltip>
          </div>
        ) : null}
      </div>
    </div>
  );
}

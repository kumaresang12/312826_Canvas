import { BsCheck } from "react-icons/bs";

import copyIcon from "../icons/copy.svg";
import menuIcon from "../icons/three-dots-menu.svg";
import timeIcon from "../icons/time.svg";
import { img } from "../utils/assets";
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
}: AskModeToolbarProps) {
  const allToolbarActions: {
    key: ActionKey;
    src: string;
    ariaLabel: string;
    disabled?: boolean;
    askModeOnly?: boolean;
  }[] = [
    { key: "copy", src: copyIcon, ariaLabel: "Copy" },
    { key: "history", src: timeIcon, ariaLabel: "History", disabled: true },
    {
      key: "open-project",
      src: projectSettingsIcon,
      ariaLabel: "Project Settings",
      disabled: !isProjectLinked || !onOpenProject,
      askModeOnly: true,
    },
    {
      key: "save-as-project",
      src: journeySaveIcon,
      ariaLabel: "Save",
      disabled: !isSaveAsProjectEnabled,
      askModeOnly: true,
    },
    { key: "menu", src: menuIcon, ariaLabel: "Menu", disabled: true },
  ];
  const toolbarActions = allToolbarActions.filter(
    (action) => !action.askModeOnly || isAskMode,
  );

  const handleClick = (key: ActionKey) => {
    if (key === "copy") onCopy?.();
    else if (key === "history") onHistory?.();
    else if (key === "open-project") onOpenProject?.();
    else if (key === "save-as-project") onSaveAsProject?.();
    else if (key === "menu") onMenu?.();
  };

  return (
    <div className="app-canvas__content-actions app-canvas__content-actions--ask-mode">
      <div className="app-canvas__ask-mode-icon-group">
        {toolbarActions.map(({ key, src, ariaLabel, disabled }) => (
          <AppTooltip
            key={key}
            content={key === "copy" && isCopied ? "Copied" : ariaLabel}
            wrapperClassName="app-canvas__ask-mode-icon-slot"
          >
            <button
              type="button"
              className="app-canvas__ask-mode-icon-btn"
              aria-label={key === "copy" && isCopied ? "Copied" : ariaLabel}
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
      </div>
    </div>
  );
}

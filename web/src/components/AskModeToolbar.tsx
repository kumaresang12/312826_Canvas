import { BsCheck } from "react-icons/bs";

import copyIcon from "../icons/copy.svg";
import folderOpenIcon from "../icons/folderOpen.svg";
import menuIcon from "../icons/three-dots-menu.svg";
import timeIcon from "../icons/time.svg";
import AppTooltip from "./AppTooltip";

interface AskModeToolbarProps {
  isCopied?: boolean;
  isProjectLinked?: boolean;
  onCopy?: () => void;
  onHistory?: () => void;
  onOpenProject?: () => void;
  onMenu?: () => void;
}

type ActionKey = "copy" | "history" | "open-project" | "menu";

export function AskModeToolbar({
  isCopied = false,
  isProjectLinked = false,
  onCopy,
  onHistory,
  onOpenProject,
  onMenu,
}: AskModeToolbarProps) {
  const toolbarActions: {
    key: ActionKey;
    src: string;
    ariaLabel: string;
    disabled?: boolean;
  }[] = [
    { key: "copy", src: copyIcon, ariaLabel: "Copy" },
    { key: "history", src: timeIcon, ariaLabel: "History", disabled: true },
    {
      key: "open-project",
      src: folderOpenIcon,
      ariaLabel: isProjectLinked ? "Open Project" : "Save as Project",
      disabled: !onOpenProject,
    },
    { key: "menu", src: menuIcon, ariaLabel: "Menu", disabled: true },
  ];

  const handleClick = (key: ActionKey) => {
    if (key === "copy") onCopy?.();
    else if (key === "history") onHistory?.();
    else if (key === "open-project") onOpenProject?.();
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

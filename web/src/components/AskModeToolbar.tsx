import copyIcon from "../icons/copy.svg";
import folderOpenIcon from "../icons/folderOpen.svg";
import menuIcon from "../icons/three-dots-menu.svg";
import saveIcon from "../icons/save-02.svg";
import timeIcon from "../icons/time.svg";

interface AskModeToolbarProps {
  onCopy?: () => void;
  onHistory?: () => void;
  onOpenProject?: () => void;
  onSave?: () => void;
  onMenu?: () => void;
}

type ActionKey = "copy" | "history" | "open-project" | "save" | "menu";

const TOOLBAR_ACTIONS: {
  key: ActionKey;
  src: string;
  ariaLabel: string;
  disabled?: boolean;
}[] = [
  { key: "copy", src: copyIcon, ariaLabel: "Copy" },
  { key: "history", src: timeIcon, ariaLabel: "History" },
  { key: "open-project", src: folderOpenIcon, ariaLabel: "Open Project", disabled: true },
  { key: "save", src: saveIcon, ariaLabel: "Save" },
  { key: "menu", src: menuIcon, ariaLabel: "Menu" },
];

export function AskModeToolbar({
  onCopy,
  onHistory,
  onOpenProject,
  onSave,
  onMenu,
}: AskModeToolbarProps) {
  const handleClick = (key: ActionKey) => {
    if (key === "copy") onCopy?.();
    else if (key === "history") onHistory?.();
    else if (key === "open-project") onOpenProject?.();
    else if (key === "save") onSave?.();
    else if (key === "menu") onMenu?.();
  };

  return (
    <div className="app-canvas__content-actions app-canvas__content-actions--ask-mode">

      <div className="app-canvas__ask-mode-icon-group">
        {TOOLBAR_ACTIONS.map(({ key, src, ariaLabel, disabled }) => (
          <button
            key={key}
            type="button"
            className="app-canvas__ask-mode-icon-btn"
            aria-label={ariaLabel}
            title={ariaLabel}
            disabled={disabled}
            onClick={() => handleClick(key)}
          >
            <img
              src={src}
              alt=""
              aria-hidden
              className="app-canvas__ask-mode-icon-img"
            />
          </button>
        ))}
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import {
  LuChevronRight,
  LuCpu,
  LuFileImage,
  LuFolderOpen,
  LuPlug,
  LuPlus,
} from 'react-icons/lu';

import { useProjects } from '../contexts/ProjectsContext';

export interface HomePlusMenuProps {
  /** Called when user picks "Add files or photos" */
  onAddFiles: () => void;
  /** Called when user picks "Add to project → <project>" */
  onAddToProject?: (projectId: string, projectName: string) => void;
  /** Called when user picks "Start a new project" */
  onStartNewProject?: () => void;
  /** Called when user picks "Add Agents" */
  onAddAgents?: () => void;
  /** Called when user picks "Add Connectors" */
  onAddConnectors?: () => void;
}

const HomePlusMenu: React.FC<HomePlusMenuProps> = ({
  onAddFiles,
  onAddToProject,
  onStartNewProject,
  onAddAgents,
  onAddConnectors,
}) => {
  const [open, setOpen] = useState(false);
  const [submenuOpen, setSubmenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { projects } = useProjects();

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSubmenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setSubmenuOpen(false);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  const handleItemClick = (action: (() => void) | undefined) => {
    if (action) action();
    setOpen(false);
    setSubmenuOpen(false);
  };

  return (
    <div ref={menuRef} className="home-plus-menu">
      <button
        type="button"
        className="home-plus-menu__trigger"
        aria-label="Attach file"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
          setSubmenuOpen(false);
        }}
      >
        <LuPlus className="h-4 w-4" />
      </button>

      {open && (
        <div className="home-plus-menu__dropdown" role="menu">
          {/* Add files or photos */}
          <button
            type="button"
            className="home-plus-menu__item"
            role="menuitem"
            onClick={() => handleItemClick(onAddFiles)}
          >
            <LuFileImage className="home-plus-menu__icon" />
            <span>Add files or photos</span>
          </button>

          {/* Add to project — with submenu on click */}
          <div
            className="home-plus-menu__item home-plus-menu__item--has-submenu"
            role="menuitem"
            aria-haspopup="true"
            aria-expanded={submenuOpen}
          >
            <button
              type="button"
              className="home-plus-menu__item-inner"
              onClick={() => setSubmenuOpen((prev) => !prev)}
            >
              <LuFolderOpen className="home-plus-menu__icon" />
              <span>Add to project</span>
              <LuChevronRight className="home-plus-menu__chevron" />
            </button>

            {submenuOpen && (
              <div className="home-plus-menu__submenu" role="menu">
                {projects.map((project) => (
                  <button
                    key={project.project_id}
                    type="button"
                    className="home-plus-menu__item"
                    role="menuitem"
                    onClick={() =>
                      handleItemClick(() =>
                        onAddToProject?.(project.project_id, project.project_name),
                      )
                    }
                  >
                    <LuFolderOpen className="home-plus-menu__icon" />
                    <span>{project.project_name}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="home-plus-menu__item home-plus-menu__item--new-project"
                  role="menuitem"
                  onClick={() => handleItemClick(onStartNewProject)}
                >
                  <LuPlus className="home-plus-menu__icon" />
                  <span>Start a new project</span>
                </button>
              </div>
            )}
          </div>

          {/* Add Agents */}
          <button
            type="button"
            className="home-plus-menu__item"
            role="menuitem"
            onClick={() => handleItemClick(onAddAgents)}
          >
            <LuCpu className="home-plus-menu__icon" />
            <span>Add Agents</span>
          </button>

          {/* Add Connectors */}
          <button
            type="button"
            className="home-plus-menu__item"
            role="menuitem"
            onClick={() => handleItemClick(onAddConnectors)}
          >
            <LuPlug className="home-plus-menu__icon" />
            <span>Add Connectors</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default HomePlusMenu;

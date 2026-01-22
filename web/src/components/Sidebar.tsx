import {
  AddCommentOutlined,
  AssignmentOutlined,
  AutoAwesome,
  ChevronLeft,
  ChevronRight,
  ExpandMore,
  ExploreOutlined,
  GridViewOutlined,
  HomeOutlined,
  LightbulbOutlined,
  SyncOutlined,
} from '@mui/icons-material';
import React, { useState } from 'react';

import avatarImage from '../assets/avatar.svg';
import reinventionLogo from '../assets/reinventionLogo.svg';

const Sidebar: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeItem, setActiveItem] = useState('AI Starters');

  const menuItems = [
    { id: 'AI Starters', label: 'AI Starters', icon: AutoAwesome },
    { id: 'Dashboard', label: 'Dashboard', icon: HomeOutlined },
    { id: 'Actions', label: 'Actions', icon: AssignmentOutlined },
    { id: 'Reinvent', label: 'Reinvent', icon: LightbulbOutlined },
    { id: 'Discover', label: 'Discover', icon: ExploreOutlined },
    { id: 'AI Build', label: 'AI Build', icon: SyncOutlined },
    { id: 'Agent Store', label: 'Agent Store', icon: GridViewOutlined },
    { id: 'Start Chat', label: 'Start Chat', icon: AddCommentOutlined },
  ];

  return (
    <div
      data-testid="sidebar-container"
      className={`
        sidebar-container group
        h-screen flex flex-col relative font-sans text-text-secondary py-[var(--spacing-lg)] box-border
        transition-all duration-300 ease-in-out rounded-[1rem]
        ${
          isCollapsed
            ? 'w-[5.625rem] border-none bg-transparent overflow-visible'
            : 'w-[16.25rem] bg-bg-default border-r border-border-default'
        }
      `}
    >
      <div
        className={`
          h-[2.5rem] flex items-center px-[var(--spacing-lg)] mb-[var(--spacing-lg)] transition-all duration-300
          ${isCollapsed ? 'w-[16.25rem]' : ''}
        `}
      >
        <div className="flex items-center gap-[var(--spacing-sm)] cursor-pointer">
          <img
            src={reinventionLogo}
            alt="Reinvention AI"
            className="h-[var(--logo-height)] flex-shrink-0"
          />
        </div>
      </div>

      <div
        className={`
          flex-1 flex flex-col transition-all duration-300
          ${
            isCollapsed
              ? 'py-[var(--spacing-md)] mx-[var(--spacing-sm)] my-0 border border-border-special rounded-[2.5rem] bg-bg-default h-[calc(100%-5rem)] overflow-hidden items-center'
              : 'px-[var(--spacing-md)]'
          }
        `}
      >
        <div className="flex-1 flex flex-col gap-[var(--spacing-xs)] w-full">
          {menuItems.map((item) => (
            <div
              key={item.id}
              className={`
                flex items-center gap-[var(--spacing-sm)] rounded-lg cursor-pointer h-[1.9375rem]
                transition-all duration-200
                ${isCollapsed ? 'justify-center p-0 w-[3rem] self-center py-[var(--spacing-xs)]' : 'px-[var(--spacing-sm)]'}
                ${activeItem === item.id ? 'bg-transparent' : 'hover:bg-bg-muted'}
              `}
              onClick={() => setActiveItem(item.id)}
            >
              <div
                className={`
                  flex items-center justify-center w-[2rem] h-[2rem] flex-shrink-0
                  transition-all duration-200
                  ${
                    activeItem === item.id
                      ? 'rounded-full bg-gradient-to-b from-[var(--color-gradient-start)] to-[var(--color-gradient-end)] text-text-inverse shadow-sm'
                      : 'text-text-secondary'
                  }
                `}
              >
                <item.icon sx={{ fontSize: '1.25rem' }} />
              </div>
              <span
                className={`
                  text-[var(--font-size-body-sm)] whitespace-nowrap transition-opacity duration-200
                  ${activeItem === item.id ? 'font-semibold text-text-accent' : 'font-normal'}
                  ${isCollapsed ? 'w-0 hidden' : 'opacity-100'}
                `}
              >
                {item.label}
              </span>
            </div>
          ))}

          {!isCollapsed && (
            <div className="mt-[var(--spacing-lg)] border-t border-bg-muted pt-[var(--spacing-md)]">
              <div className="flex justify-between items-center px-[var(--spacing-sm)] text-[0.8125rem] text-text-tertiary cursor-pointer">
                <span>Recent Chats</span>
                <ExpandMore sx={{ fontSize: '1rem' }} />
              </div>
            </div>
          )}
        </div>

        <div
          className={`
            pt-[var(--spacing-md)] mt-auto w-full flex
            ${isCollapsed ? 'justify-center' : 'justify-start border-t border-bg-muted'}
          `}
        >
          <div
            className={`
              flex items-center gap-[var(--spacing-sm)] p-[var(--spacing-xs)] px-[var(--spacing-sm)] cursor-pointer rounded-lg
              transition-all duration-200 hover:bg-bg-muted
              ${isCollapsed ? 'justify-center p-0 w-auto' : 'w-full'}
            `}
          >
            <div className="w-[2.25rem] h-[2.25rem] rounded-full bg-bg-muted relative overflow-hidden flex-shrink-0">
              <img src={avatarImage} alt="User" className="w-full h-full object-cover" />
              <div className="absolute bottom-[0.125rem] right-[0.125rem] w-[0.5rem] h-[0.5rem] bg-success border border-bg-default rounded-full" />
            </div>
            <div
              className={`
                flex flex-col transition-opacity duration-200
                ${isCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}
              `}
            >
              <div className="text-[var(--font-size-body-sm)] font-semibold text-text-primary whitespace-nowrap">
                Matthew Hogger
              </div>
              <div className="text-[var(--font-size-caption)] text-text-secondary whitespace-nowrap">
                Solution Architect
              </div>
            </div>
          </div>
        </div>
      </div>

      <button
        className={`
          collapse-toggle
          absolute top-[20.9375rem] w-[1.5rem] h-[1.5rem] bg-bg-default border border-border-default
          rounded-full flex items-center justify-center cursor-pointer
          text-text-secondary shadow-sm z-10
          transition-opacity duration-200 ease-in-out
          ${isCollapsed ? '-right-[0.625rem]' : '-right-[0.75rem]'}
        `}
        onClick={() => setIsCollapsed(!isCollapsed)}
        title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
      >
        {isCollapsed ? (
          <ChevronRight sx={{ fontSize: '1rem' }} />
        ) : (
          <ChevronLeft sx={{ fontSize: '1rem' }} />
        )}
      </button>
    </div>
  );
};

export default Sidebar;

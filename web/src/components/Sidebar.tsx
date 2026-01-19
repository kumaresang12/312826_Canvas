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

interface SidebarProps {}

const Sidebar: React.FC<SidebarProps> = () => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeItem, setActiveItem] = useState('AI Starters');

  const menuItems = [
    { id: 'AI Starters', label: 'AI Starters', icon: AutoAwesome, isSpecial: true },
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
      className={`
                sidebar-container
                h-screen flex flex-col relative font-sans text-text-secondary py-6 box-border
                transition-all duration-300 ease-in-out rounded-[15px]
                ${
                  isCollapsed
                    ? 'w-[90px] border-none bg-transparent overflow-visible'
                    : 'w-[260px] bg-white border-r border-border-default'
                }
            `}
    >
      <div
        className={`
                h-10 flex items-center px-6 mb-6 transition-all duration-300
                ${isCollapsed ? 'w-[260px]' : ''}
            `}
      >
        <div className="flex items-center gap-3 cursor-pointer">
          <img src={reinventionLogo} alt="Reinvention AI" className="h-6 flex-shrink-0" />
        </div>
      </div>

      <div
        className={`
                flex-1 flex flex-col transition-all duration-300
                ${
                  isCollapsed
                    ? 'py-5 mx-2.5 my-0 border border-[#CFE5E7] rounded-[40px] bg-white h-[calc(100%-80px)] overflow-hidden items-center'
                    : 'px-4'
                }
            `}
      >
        <div className="flex-1 flex flex-col gap-2 w-full">
          {menuItems.map((item) => (
            <div
              key={item.id}
              className={`
                                flex items-center gap-3 rounded-lg cursor-pointer h-[31px]
                                transition-all duration-200
                                ${
                                  isCollapsed
                                    ? 'justify-center p-0 w-12 self-center py-1.5'
                                    : 'px-2.5'
                                }
                                ${activeItem === item.id ? 'bg-transparent' : 'hover:bg-bg-muted'}
                            `}
              onClick={() => setActiveItem(item.id)}
            >
              <div
                className={`
                                flex items-center justify-center w-8 h-8 flex-shrink-0
                                transition-all duration-200
                                ${
                                  activeItem === item.id
                                    ? 'rounded-full bg-gradient-to-b from-[#4AA0B5] to-[#D4B667] text-white shadow-sm'
                                    : 'text-text-secondary'
                                }
                            `}
              >
                <item.icon sx={{ fontSize: 20 }} />
              </div>
              <span
                className={`
                                text-sm whitespace-nowrap transition-opacity duration-200
                                ${activeItem === item.id ? 'font-bold text-[#1D163D]' : 'font-normal'}
                                ${isCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}
                            `}
              >
                {item.label}
              </span>
            </div>
          ))}

          {!isCollapsed && (
            <div className="mt-6 border-t border-bg-muted pt-4">
              <div className="flex justify-between items-center px-3 text-[13px] text-text-tertiary cursor-pointer">
                <span>Recent Chats</span>
                <ExpandMore sx={{ fontSize: 16 }} />
              </div>
            </div>
          )}
        </div>

        <div
          className={`
                    pt-4 mt-auto w-full flex
                    ${isCollapsed ? 'justify-center' : 'justify-start border-t border-bg-muted'}
                `}
        >
          <div
            className={`
                        flex items-center gap-3 p-2 px-3 cursor-pointer rounded-lg
                        transition-all duration-200 hover:bg-bg-muted
                        ${isCollapsed ? 'justify-center p-0 w-auto' : 'w-full'}
                    `}
          >
            <div className="w-9 h-9 rounded-full bg-bg-muted relative overflow-hidden flex-shrink-0">
              <img src={avatarImage} alt="User" className="w-full h-full object-cover" />
              <div className="absolute bottom-6 right-0.5 w-2 h-2 bg-[#10B981] border border-white rounded-full" />
            </div>
            <div
              className={`
                            flex flex-col transition-opacity duration-200
                            ${isCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}
                        `}
            >
              <div className="text-sm font-semibold text-text-primary whitespace-nowrap">
                Matthew Hogger
              </div>
              <div className="text-xs text-text-secondary whitespace-nowrap">
                Solution Architect
              </div>
            </div>
          </div>
        </div>
      </div>

      <button
        className={`
                    collapse-toggle
                    absolute top-[335px] w-6 h-6 bg-white border border-border-default
                    rounded-full flex items-center justify-center cursor-pointer
                    text-text-secondary shadow-sm z-10
                    transition-opacity duration-200 ease-in-out
                    ${isCollapsed ? '-right-2.5' : '-right-3'}
                `}
        onClick={() => setIsCollapsed(!isCollapsed)}
        title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
      >
        {isCollapsed ? (
          <ChevronRight sx={{ fontSize: 16 }} />
        ) : (
          <ChevronLeft sx={{ fontSize: 16 }} />
        )}
      </button>

      <style>{`
                .sidebar-container .collapse-toggle {
                    opacity: 0;
                    pointer-events: none;
                }
                .sidebar-container:hover .collapse-toggle {
                    opacity: 1;
                    pointer-events: auto;
                }
            `}</style>
    </div>
  );
};

export default Sidebar;

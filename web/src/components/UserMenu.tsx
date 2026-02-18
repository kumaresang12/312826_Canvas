import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { AiOutlineLogout, AiOutlineQuestionCircle, AiOutlineSetting } from 'react-icons/ai';

import { useAuth } from '../auth/hooks/useAuth';

const AVATAR_IMAGE = '/images/avatar.svg';

interface UserMenuProps {
  position: { x: number; y: number };
  onClose: () => void;
  onLogout: () => void;
  onSettings: () => void;
  onHelpSupport: () => void;
}

const UserMenu: React.FC<UserMenuProps> = ({
  position,
  onClose,
  onLogout,
  onSettings,
  onHelpSupport,
}) => {
  const { user } = useAuth();
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClose]);

  const menuItems = [
    {
      id: 'settings',
      label: 'Settings',
      icon: <AiOutlineSetting className="text-[var(--font-size-body-lg)] flex-shrink-0" />,
      onClick: onSettings,
      hasDivider: false,
    },
    {
      id: 'help',
      label: 'Help & Support',
      icon: <AiOutlineQuestionCircle className="text-[var(--font-size-body-lg)] flex-shrink-0" />,
      onClick: onHelpSupport,
      hasDivider: true,
    },
    {
      id: 'logout',
      label: 'Logout',
      icon: <AiOutlineLogout className="text-[var(--font-size-body-lg)] flex-shrink-0" />,
      onClick: onLogout,
      hasDivider: false,
    },
  ];

  return (
    <div
      ref={menuRef}
      className="fixed bg-[var(--color-bg-default)] rounded-2xl overflow-hidden z-[100] w-[var(--size-user-menu-width)] shadow-dropdown border border-[color:var(--color-border-light)]"
      style={{ left: position.x, top: position.y }}
      role="menu"
      aria-label="User menu"
    >
      <div className="px-[var(--spacing-md)] py-[var(--spacing-md)] border-b border-b-[color:var(--color-border-light)]">
        <div className="flex items-center gap-[var(--spacing-sm)]">
          <div className="w-[var(--size-user-menu-avatar)] h-[var(--size-user-menu-avatar)] rounded-full bg-[var(--color-bg-muted)] relative overflow-hidden flex-shrink-0">
            <img
              src={AVATAR_IMAGE}
              alt="User"
              className="svg-icon object-cover"
              width={20}
              height={20}
            />
            <div className="absolute bottom-0 right-0 w-[var(--size-user-menu-status)] h-[var(--size-user-menu-status)] bg-[var(--color-success)] border border-[color:var(--color-bg-default)] rounded-full" />
          </div>
          <div className="flex-1 min-w-0">
            <Typography
              variant="body-sm"
              className="font-semibold text-[var(--color-text-primary)] whitespace-nowrap truncate"
              as="p"
            >
              {user?.name || 'Matthew Hogger'}
            </Typography>
            <Typography
              variant="caption"
              className="text-[var(--color-text-tertiary)] whitespace-nowrap truncate"
              as="p"
            >
              Solution Architect
            </Typography>
          </div>
        </div>
      </div>

      <div className="py-[var(--spacing-xs)]">
        {menuItems.map((item) => (
          <React.Fragment key={item.id}>
            <button
              type="button"
              onClick={() => {
                item.onClick();
                onClose();
              }}
              className="w-full px-[var(--spacing-md)] py-[var(--spacing-sm)] flex items-center gap-[var(--spacing-sm)] text-left bg-transparent border-none cursor-pointer
                         transition-colors duration-[var(--transition-base)]
                         hover:bg-[var(--color-bg-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              role="menuitem"
              aria-label={item.label}
            >
              <span className="flex-shrink-0">{item.icon}</span>
              <Typography variant="body-sm" className="font-normal" as="span">
                {item.label}
              </Typography>
            </button>
            {item.hasDivider && (
              <div className="mx-[var(--spacing-md)] my-[var(--spacing-xs)] border-t border-t-[color:var(--color-border-light)]" />
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

export default UserMenu;

import React from 'react';
import { AiOutlineLogout, AiOutlineQuestionCircle, AiOutlineSetting } from 'react-icons/ai';

import { Typography } from '../../../library/components/Typography';
import avatarImage from '../assets/avatar.svg';
import { useAuth } from '../auth/hooks/useAuth';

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
      className="fixed bg-bg-default rounded-[var(--radius-2xl)] overflow-hidden z-[100] w-[14rem]"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        boxShadow: '0 0.25rem 1rem rgba(0, 0, 0, 0.1), 0 0.125rem 0.5rem rgba(0, 0, 0, 0.06)',
        border: '1px solid var(--color-border-light)',
      }}
      role="menu"
      aria-label="User menu"
    >
      <div className="px-[var(--spacing-md)] py-[var(--spacing-md)] border-b border-border-light">
        <div className="flex items-center gap-[var(--spacing-sm)]">
          <div className="w-[2.5rem] h-[2.5rem] rounded-full bg-bg-muted relative overflow-hidden flex-shrink-0">
            <img src={avatarImage} alt="User" className="w-full h-full object-cover" />
            <div className="absolute bottom-0 right-0 w-[0.625rem] h-[0.625rem] bg-success border border-bg-default rounded-full" />
          </div>
          <div className="flex-1 min-w-0">
            <Typography
              variant="body-sm"
              className="font-semibold text-text-primary whitespace-nowrap truncate"
              as="p"
            >
              {user?.name || 'Matthew Hogger'}
            </Typography>
            <Typography
              variant="caption"
              className="text-text-tertiary whitespace-nowrap truncate"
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
                         transition-colors duration-200
                         hover:bg-bg-muted text-text-secondary hover:text-text-primary"
              role="menuitem"
              aria-label={item.label}
            >
              <span className="flex-shrink-0">{item.icon}</span>
              <Typography variant="body-sm" className="font-normal" as="span">
                {item.label}
              </Typography>
            </button>
            {item.hasDivider && (
              <div className="mx-[var(--spacing-md)] my-[var(--spacing-xs)] border-t border-border-light" />
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

export default UserMenu;

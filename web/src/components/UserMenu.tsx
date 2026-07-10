import { Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { AiOutlineLogout, AiOutlineSetting } from 'react-icons/ai';
import reinventionAiIcon from '../icons/reinvention_ai.svg';

import { useAuth } from '../auth/hooks/useAuth';
import { img } from '../utils/assets';
import { getRoleByEmail } from '../utils/userRoles';
import ClampedText from './ClampedText';

const AVATAR_IMAGE = img('user_avatar.svg');
const ELLIPSE_BORDER_IMAGE = img('user-ellipse.svg');

interface UserMenuProps {
  position: { x: number; y: number };
  onClose: () => void;
  onLogout: () => void;
  onSettings: () => void;
  onAboutReinvention: () => void;
}

const VIEWPORT_PADDING = 12;

const clampToViewport = (value: number, min: number, max: number) => {
  if (max <= min) {
    return min;
  }

  return Math.min(Math.max(value, min), max);
};

const UserMenu: React.FC<UserMenuProps> = ({
  position,
  onClose,
  onLogout,
  onSettings,
  onAboutReinvention,
}) => {
  const { t } = useTranslation('navigation');
  const { user } = useAuth();
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [resolvedPosition, setResolvedPosition] = React.useState(position);

  React.useLayoutEffect(() => {
    const updatePosition = () => {
      if (typeof window === 'undefined') {
        return;
      }

      const menuElement = menuRef.current;
      if (!menuElement) {
        setResolvedPosition(position);
        return;
      }

      const { width, height } = menuElement.getBoundingClientRect();
      const nextPosition = {
        x: clampToViewport(
          position.x,
          VIEWPORT_PADDING,
          window.innerWidth - width - VIEWPORT_PADDING
        ),
        y: clampToViewport(
          position.y,
          VIEWPORT_PADDING,
          window.innerHeight - height - VIEWPORT_PADDING
        ),
      };

      setResolvedPosition((current) => {
        if (current.x === nextPosition.x && current.y === nextPosition.y) {
          return current;
        }

        return nextPosition;
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);

    return () => {
      window.removeEventListener('resize', updatePosition);
    };
  }, [position]);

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
      id: 'about-reinvention',
      label: 'About Reinvention',
      icon: (
        <img
          src={reinventionAiIcon}
          alt=""
          aria-hidden
          className="h-[var(--font-size-body-lg)] w-[var(--font-size-body-lg)] flex-shrink-0 object-contain"
        />
      ),
      onClick: onAboutReinvention,
      hasDivider: false,
    },
    {
      id: 'settings',
      label: t('userMenu?.settings'),
      icon: <AiOutlineSetting className="text-[var(--font-size-body-lg)] flex-shrink-0" />,
      onClick: onSettings,
      hasDivider: false,
    },
    {
      id: 'logout',
      label: t('userMenu?.logout'),
      icon: <AiOutlineLogout className="text-[var(--font-size-body-lg)] flex-shrink-0" />,
      onClick: onLogout,
      hasDivider: false,
    },
  ];

  return createPortal(
    <div
      ref={menuRef}
      className="fixed bg-[var(--color-bg-default)] rounded-2xl overflow-hidden z-[100] w-[var(--size-user-menu-card-width)] shadow-dropdown border border-[color:var(--color-border-light)]"
      style={{ left: resolvedPosition.x, top: resolvedPosition.y, height: 'auto' }}
      role="menu"
      aria-label={t('userMenu?.aria')}
    >
      <div className="px-[var(--spacing-md)] py-[var(--spacing-md)] border-b border-b-[color:var(--color-border-light)]">
        <div className="flex items-center gap-[var(--spacing-sm)]">
          <div className="relative flex items-center justify-center p-0 w-[var(--size-avatar-outer)] h-[var(--size-avatar-outer)] rounded-full flex-shrink-0">
            <div
              className="p-[var(--size-hairline)] rounded-full border border-transparent box-border"
              style={{
                backgroundImage:
                  'linear-gradient(#fff, #fff), linear-gradient(180deg, rgba(183, 168, 249, 1), rgba(255, 210, 212, 1))',
                backgroundOrigin: 'padding-box, border-box',
                backgroundClip: 'padding-box, border-box',
              }}
            >
              <div className="w-[var(--size-avatar-ring)] h-[var(--size-avatar-ring)] rounded-full bg-[var(--color-bg-muted)] relative flex items-center justify-center overflow-hidden">
                <img
                  src={AVATAR_IMAGE}
                  alt={t('userMenu?.avatarAlt')}
                  className="absolute inset-0 w-full h-full object-cover rounded-full block"
                />
                <img
                  src={ELLIPSE_BORDER_IMAGE}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 w-full h-full object-contain rounded-full pointer-events-none"
                />
              </div>
            </div>
            <div
              className="absolute right-0 w-[var(--size-user-menu-status)] h-[var(--size-user-menu-status)] bg-[var(--color-success)] border border-[color:var(--color-bg-default)] rounded-full z-10"
              style={{ top: 'var(--spacing-sm)', transform: 'translate(25%, 0)' }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <Typography
              variant="body-sm"
              className="font-semibold text-[var(--color-text-primary)] whitespace-nowrap truncate"
              as="p"
            >
              {user?.name || 'Matthew Hogger'}
            </Typography>
            <ClampedText
              text={getRoleByEmail(user?.email)}
              className="text-[var(--color-text-tertiary)] !text-[12px] leading-[1.3]"
              lines={2}
            />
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
              className="group w-full px-[var(--spacing-md)] py-[var(--spacing-sm)] flex items-center gap-[var(--spacing-sm)] text-left bg-transparent border-none cursor-pointer
                         transition-colors duration-[var(--transition-base)]
                         hover:bg-[var(--color-bg-muted)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              role="menuitem"
              aria-label={item.label}
            >
              <span className="flex-shrink-0">{item.icon}</span>
              <Typography
                variant="body-sm"
                className="font-normal text-text-secondary transition-colors group-hover:text-text-primary"
                as="span"
              >
                {item.label}
              </Typography>
            </button>
            {item.hasDivider && (
              <div className="mx-[var(--spacing-md)] my-[var(--spacing-xs)] border-t border-t-[color:var(--color-border-light)]" />
            )}
          </React.Fragment>
        ))}
      </div>
    </div>,
    document.body
  );
};

export default UserMenu;

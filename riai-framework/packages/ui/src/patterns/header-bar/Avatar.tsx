import React from 'react';
import { img } from '../../assets';

export interface AvatarProps {
  /** Avatar image URL; falls back to the bundled user_avatar.svg */
  src?: string;
  /** Used for the alt text */
  name?: string;
  /** CSS size (defaults to the avatar token) */
  size?: string | number;
  className?: string;
}

/**
 * Round user avatar. Presentational only — falls back to the bundled
 * user_avatar.svg when no src is given.
 */
export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'var(--size-avatar-inner)',
  className,
}) => (
  <img
    src={src || img('user_avatar.svg')}
    alt={name ? `${name} avatar` : 'User avatar'}
    className={className}
    style={{
      width: size,
      height: size,
      borderRadius: 'var(--radius-full)',
      objectFit: 'cover',
      background: 'var(--color-avatar-bg)',
      flexShrink: 0,
    }}
  />
);

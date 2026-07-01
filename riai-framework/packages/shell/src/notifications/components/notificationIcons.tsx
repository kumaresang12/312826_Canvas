/**
 * Maps backend `icon` API keys to canvas-ui icon components.
 * All four icon primitives (task, people, clock, alert) live in @riai/canvas-ui.
 */
import { ClipboardIcon, UsersIcon, ClockIcon, AlertIcon } from '@riai/canvas-ui';
import type { IconProps } from '@riai/canvas-ui';

export const iconKeyToComponent: Record<string, React.FC<IconProps>> = {
  task:   ClipboardIcon,
  people: UsersIcon,
  clock:  ClockIcon,
  alert:  AlertIcon,
};

/** Resolves the backend `icon` key to the correct component, defaulting to ClipboardIcon. */
export function NotificationIcon({ iconKey, ...props }: { iconKey?: string } & IconProps) {
  const Icon = (iconKey && iconKeyToComponent[iconKey]) || ClipboardIcon;
  return <Icon {...props} />;
}

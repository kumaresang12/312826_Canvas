import React from 'react';

/**
 * Icon library — inline SVG components ported from the real RIAI web app
 * (web/src/icons + web/public/images). They tint via `currentColor`, so the
 * sidebar's active gradient badge (white) and default (grey) states work by
 * setting `color`. Part of @riai/canvas-ui so apps/plugins get real icons instead
 * of emoji.
 *
 * Reference an icon from a plugin's RouteManifest by name, e.g.
 *   navIcon: 'dashboard'
 * (see ICONS map / resolveIcon). Unknown names fall back to the raw string.
 */

export interface IconProps {
  /** Pixel size (width = height). Defaults to 22. */
  size?: number | string;
  className?: string;
  title?: string;
}

const svgProps = (size: number | string, className?: string, title?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 22 22',
  fill: 'none',
  xmlns: 'http://www.w3.org/2000/svg',
  className,
  role: title ? ('img' as const) : ('presentation' as const),
  'aria-hidden': title ? undefined : true,
  'aria-label': title,
});

const stroke = {
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export const HomeIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M11.9 2.534c-.322-.25-.483-.376-.66-.424a.86.86 0 0 0-.48 0c-.178.048-.339.174-.66.424L3.882 7.37c-.415.323-.623.485-.773.687a1.5 1.5 0 0 0-.288.598c-.068.242-.068.505-.068 1.032v6.632c0 1.027 0 1.54.2 1.932.176.345.456.626.8.802.393.2.906.2 1.933.2H7.52c.257 0 .385 0 .48-.05a.45.45 0 0 0 .2-.2c.05-.098.05-.226.05-.483v-6.05c0-.513 0-.77.1-.966a.92.92 0 0 1 .4-.4c.196-.1.453-.1.966-.1h2.567c.513 0 .77 0 .966.1a.92.92 0 0 1 .4.4c.1.196.1.453.1.966v6.05c0 .257 0 .385.05.483a.45.45 0 0 0 .2.2c.098.05.226.05.483.05h1.834c1.026 0 1.54 0 1.932-.2a1.83 1.83 0 0 0 .8-.802c.2-.392.2-.905.2-1.932V9.687c0-.527 0-.79-.068-1.032a1.5 1.5 0 0 0-.288-.598c-.15-.202-.358-.364-.773-.687L11.9 2.534Z"
      {...stroke}
    />
  </svg>
);

export const ClipboardIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M14.664 3.667c.853 0 1.279 0 1.629.093a2.06 2.06 0 0 1 1.445 1.445c.093.35.093.776.093 1.629v8.433c0 1.54 0 2.31-.3 2.899a2.75 2.75 0 0 1-1.202 1.202c-.588.3-1.358.3-2.899.3H8.064c-1.54 0-2.31 0-2.899-.3a2.75 2.75 0 0 1-1.202-1.202c-.3-.589-.3-1.359-.3-2.899V7.334c0-.853 0-1.279.094-1.629a2.06 2.06 0 0 1 1.445-1.445c.35-.093.776-.093 1.629-.093M8.247 13.75l1.834 1.834 4.125-4.125M8.797 5.5h4.4c.514 0 .77 0 .966-.1a.92.92 0 0 0 .4-.4c.1-.196.1-.453.1-.967v-.733c0-.513 0-.77-.1-.966a.92.92 0 0 0-.4-.4c-.196-.1-.452-.1-.966-.1h-4.4c-.513 0-.77 0-.966.1a.92.92 0 0 0-.4.4c-.1.196-.1.453-.1.966v.733c0 .514 0 .771.1.967a.92.92 0 0 0 .4.4c.196.1.453.1.966.1Z"
      {...stroke}
    />
  </svg>
);

export const GridIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M7.7 2.75H4.217c-.513 0-.77 0-.966.1a.92.92 0 0 0-.4.4c-.1.196-.1.453-.1.967V7.7c0 .513 0 .77.1.966a.92.92 0 0 0 .4.4c.196.1.453.1.966.1H7.7c.513 0 .77 0 .966-.1a.92.92 0 0 0 .4-.4c.1-.196.1-.453.1-.966V4.217c0-.514 0-.771-.1-.967a.92.92 0 0 0-.4-.4c-.196-.1-.453-.1-.966-.1Z"
      {...stroke}
    />
    <path
      d="M17.783 2.75H14.3c-.513 0-.77 0-.966.1a.92.92 0 0 0-.4.4c-.1.196-.1.453-.1.967V7.7c0 .513 0 .77.1.966a.92.92 0 0 0 .4.4c.196.1.453.1.966.1h3.483c.514 0 .77 0 .966-.1a.92.92 0 0 0 .4-.4c.1-.196.1-.453.1-.966V4.217c0-.514 0-.771-.1-.967a.92.92 0 0 0-.4-.4c-.196-.1-.452-.1-.966-.1ZM17.783 12.833H14.3c-.513 0-.77 0-.966.1a.92.92 0 0 0-.4.4c-.1.196-.1.453-.1.967V17.783c0 .514 0 .77.1.966a.92.92 0 0 0 .4.4c.196.1.453.1.966.1h3.483c.514 0 .77 0 .966-.1a.92.92 0 0 0 .4-.4c.1-.196.1-.452.1-.966V14.3c0-.513 0-.77-.1-.966a.92.92 0 0 0-.4-.4c-.196-.1-.452-.1-.966-.1Z"
      {...stroke}
    />
    <path
      d="M7.7 12.833H4.217c-.513 0-.77 0-.966.1a.92.92 0 0 0-.4.4c-.1.196-.1.453-.1.967V17.783c0 .514 0 .77.1.966a.92.92 0 0 0 .4.4c.196.1.453.1.966.1H7.7c.513 0 .77 0 .966-.1a.92.92 0 0 0 .4-.4c.1-.196.1-.452.1-.966V14.3c0-.513 0-.77-.1-.966a.92.92 0 0 0-.4-.4c-.196-.1-.453-.1-.966-.1Z"
      {...stroke}
    />
  </svg>
);

export const SparklesIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M5.96 11.917l.72 1.438c.243.487.365.73.527.94.145.188.313.356.5.5.211.163.454.285.94.529l1.439.719-1.438.72c-.487.243-.73.365-.94.527a2.6 2.6 0 0 0-.5.5c-.163.21-.285.454-.529.94l-.719 1.438-.72-1.438c-.243-.486-.365-.73-.527-.94a2.6 2.6 0 0 0-.5-.5c-.21-.162-.454-.284-.94-.527l-1.438-.72 1.438-.72c.486-.243.73-.365.94-.528.187-.144.356-.312.5-.5.162-.21.284-.453.527-.94l.72-1.438Z"
      strokeWidth={1.375}
      {...{ stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' }}
    />
    <path
      d="M13.753 1.833l1.08 2.81c.259.671.388 1.007.589 1.29.178.25.397.469.648.647.282.2.618.33 1.29.589l2.81 1.08-2.81 1.08c-.672.26-1.008.388-1.29.59-.251.177-.47.396-.648.647-.2.282-.33.618-.589 1.29l-1.08 2.81-1.08-2.81c-.259-.672-.388-1.008-.589-1.29a2.6 2.6 0 0 0-.648-.648c-.282-.2-.618-.33-1.29-.589l-2.81-1.08 2.81-1.08c.672-.259 1.008-.388 1.29-.589.251-.178.47-.397.648-.648.2-.282.33-.618.589-1.29l1.08-2.81Z"
      strokeWidth={1.375}
      {...{ stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' }}
    />
  </svg>
);

export const FolderIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <path
      d="M18.336 18.333c.486 0 .952-.193 1.296-.537.344-.343.537-.81.537-1.296V7.333c0-.486-.193-.952-.537-1.296a1.833 1.833 0 0 0-1.296-.537h-7.242c-.306.003-.609-.071-.88-.215a1.833 1.833 0 0 1-.669-.61l-.742-1.1a1.833 1.833 0 0 0-1.531-.825H3.669c-.486 0-.952.193-1.296.537a1.833 1.833 0 0 0-.537 1.296V16.5c0 .486.193.953.537 1.296.344.344.81.537 1.296.537h14.667Z"
      {...stroke}
    />
    <path d="M8.25 11.917l1.833 1.833 3.667-3.666" {...stroke} />
  </svg>
);

export const BotIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)}>
    <rect x="6" y="2.5" width="10" height="5" rx="2.5" {...stroke} />
    <rect x="4" y="11" width="14" height="8.5" rx="3.5" {...stroke} />
    <rect x="8.5" y="5" width="1.7" height="1.7" rx="0.85" fill="currentColor" />
    <rect x="11.8" y="5" width="1.7" height="1.7" rx="0.85" fill="currentColor" />
  </svg>
);

export const BookmarkIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 20 20">
    <path
      d="M15.144 6.499c0-.711 0-1.204-.031-1.586-.031-.374-.088-.582-.166-.736a1.38 1.38 0 0 0-.792-.59c-.154-.078-.361-.135-.735-.166-.382-.031-.875-.031-1.586-.031H8.167c-.711 0-1.204 0-1.586.031-.374.031-.581.088-.735.166a1.38 1.38 0 0 0-.61.59c-.078.154-.135.362-.166.736-.031.382-.031.875-.031 1.586v9.81l4.8-2.743.082-.04a.5.5 0 0 1 .457 0l4.8 2.743V6.499ZM16.523 17.499a.69.69 0 0 1-.688.597.69.69 0 0 1-.344-.099L10 14.96l-5.49 3.137a.69.69 0 0 1-.69-.002.69.69 0 0 1-.344-.597V6.499c0-.689 0-1.247.037-1.698.037-.46.116-.87.31-1.25a3.06 3.06 0 0 1 1.395-1.395c.38-.194.79-.273 1.25-.31.451-.037 1.01-.037 1.698-.037h3.667c.688 0 1.247 0 1.698.037.46.038.87.117 1.25.31a3.06 3.06 0 0 1 1.394 1.395c.194.38.274.79.311 1.25.037.451.037 1.01.037 1.698V17.499Z"
      fill="currentColor"
    />
  </svg>
);

export const ChatIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 20 20">
    <path
      d="M17.5 12.5a1.667 1.667 0 0 1-1.667 1.667h-10L2.5 17.5V4.167A1.667 1.667 0 0 1 4.167 2.5h11.666A1.667 1.667 0 0 1 17.5 4.167V12.5Z"
      {...stroke}
    />
  </svg>
);

export const ShieldIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 20 20">
    <path
      d="M16.667 10.833c0 4.167-2.917 6.25-6.384 7.459a.833.833 0 0 1-.558 0c-3.475-1.2-6.392-3.292-6.392-7.459V5c0-.221.088-.433.244-.59a.833.833 0 0 1 .59-.243c1.666 0 3.75-1 5.2-2.267a.833.833 0 0 1 1.266 0c1.459 1.275 3.534 2.267 5.2 2.267.221 0 .433.088.59.244a.833.833 0 0 1 .244.59v5.832Z"
      {...stroke}
    />
  </svg>
);

export const LayersIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 14 14">
    <path
      d="M3.953 6.777L1.129 8.19l5.446 2.723c.074.037.111.055.15.063a.32.32 0 0 0 .104 0c.039-.008.076-.026.15-.063l5.446-2.723-2.824-1.412M1.129 5.365l5.446-2.723c.074-.037.111-.055.15-.062a.32.32 0 0 1 .104 0c.039.007.076.025.15.062l5.446 2.723-5.446 2.723c-.074.037-.111.055-.15.062a.32.32 0 0 1-.104 0c-.039-.007-.076-.025-.15-.062L1.129 5.365Z"
      {...stroke}
      strokeWidth={1.13}
    />
  </svg>
);

export const UsersIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 20 20">
    <path
      d="M13.333 17.5v-1.667c0-.884-.351-1.732-.976-2.357a3.333 3.333 0 0 0-2.357-.976H5a3.333 3.333 0 0 0-3.333 3.333V17.5"
      {...stroke}
    />
    <path
      d="M7.5 9.167a3.333 3.333 0 1 0 0-6.667 3.333 3.333 0 0 0 0 6.667ZM18.333 17.5v-1.667a3.333 3.333 0 0 0-2.5-3.225M13.333 2.608a3.333 3.333 0 0 1 0 6.459"
      {...stroke}
    />
  </svg>
);

export const DoubleChevronLeftIcon: React.FC<IconProps> = ({ size = 18, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 24 24">
    <path d="M11 7l-5 5 5 5M18 7l-5 5 5 5" {...stroke} strokeWidth={2} />
  </svg>
);

export const ChevronDownIcon: React.FC<IconProps> = ({ size = 16, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 16 16">
    <path d="M4 6l4 4 4-4" {...stroke} strokeWidth={1.5} />
  </svg>
);

export const PlusIcon: React.FC<IconProps> = ({ size = 16, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 16 16">
    <path d="M8 3v10M3 8h10" {...stroke} strokeWidth={1.5} />
  </svg>
);

export const EllipsisIcon: React.FC<IconProps> = ({ size = 16, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 16 16">
    <circle cx="3" cy="8" r="1.2" fill="currentColor" />
    <circle cx="8" cy="8" r="1.2" fill="currentColor" />
    <circle cx="13" cy="8" r="1.2" fill="currentColor" />
  </svg>
);

export const AlertTriangleIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 24 24">
    <path
      d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
      {...stroke}
      strokeWidth={2}
    />
  </svg>
);

export const ArchiveIcon: React.FC<IconProps> = ({ size = 22, className, title }) => (
  <svg {...svgProps(size, className, title)} viewBox="0 0 24 24">
    <path
      d="M21 8v13H3V8M1 3h22v5H1V3Zm9 7h4"
      {...stroke}
      strokeWidth={2}
    />
  </svg>
);

/** Named icon registry — reference these names from RouteDefinition.navIcon. */
export const ICONS = {
  home: HomeIcon,
  dashboard: HomeIcon,
  clipboard: ClipboardIcon,
  worklist: ClipboardIcon,
  grid: GridIcon,
  marketplace: GridIcon,
  sparkles: SparklesIcon,
  folder: FolderIcon,
  projects: FolderIcon,
  bot: BotIcon,
  agents: BotIcon,
  bookmark: BookmarkIcon,
  favorites: BookmarkIcon,
  chat: ChatIcon,
  shield: ShieldIcon,
  admin: ShieldIcon,
  layers: LayersIcon,
  users: UsersIcon,
} as const;

export type IconName = keyof typeof ICONS;

/**
 * Resolve a named icon to a rendered element. Returns null if `name` isn't a
 * known icon (callers can then fall back to rendering the raw string/emoji).
 */
export function resolveIcon(
  name: string | undefined,
  props?: IconProps,
): React.ReactElement | null {
  if (!name) return null;
  const Comp = (ICONS as Record<string, React.FC<IconProps>>)[name];
  return Comp ? <Comp {...props} /> : null;
}

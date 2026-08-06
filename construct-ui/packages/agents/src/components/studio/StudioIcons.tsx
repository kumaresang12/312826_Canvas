import React from 'react';

/**
 * Local SVG icons for studio chrome (`Button` iconLeading / inline affordances).
 * Kept as exact studio SVGs (not swapped to canvas-ui icon set) to preserve visual parity.
 * Agent avatars use `studioAgentIcons` / `resolveIcon`. Colors are tokenized; no Tailwind.
 */
type IconFc = React.FC<{ className?: string }>;

export const PlayIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path d="M8 5.14v13.72L19 12 8 5.14z" fill="currentColor" />
  </svg>
);

export const SaveIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path d="M7 21v-8h10v8M7 3v5h8" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
  </svg>
);

export const RocketIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ChevronDownIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M6 9l6 6 6-6"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const CheckIcon: IconFc = ({ className }) => (
  <svg className={className} width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M20 6L9 17l-5-5"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const PlusIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12 5v14M5 12h14"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const InfoIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" />
    <path d="M12 10v6M12 7.5v.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

export const UploadIcon: IconFc = ({ className }) => (
  <svg className={className} width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12 16V4M12 4l-4 4M12 4l4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const FileTextIcon: IconFc = ({ className }) => (
  <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <path d="M14 2v6h6M8 13h8M8 17h6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

export const LoaderIcon: IconFc = ({ className }) => (
  <svg className={className} width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" opacity="0.25" />
    <path
      d="M21 12a9 9 0 0 0-9-9"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    >
      <animateTransform
        attributeName="transform"
        type="rotate"
        from="0 12 12"
        to="360 12 12"
        dur="0.8s"
        repeatCount="indefinite"
      />
    </path>
  </svg>
);

export const CloseIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

export const RefreshIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const SearchIcon: IconFc = ({ className }) => (
  <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.75" />
    <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

export const CloudUploadIcon: IconFc = ({ className }) => (
  <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12 16V9m0 0l-3 3m3-3l3 3"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M19.35 14.05A4.5 4.5 0 0 0 16 7h-.7A6.5 6.5 0 1 0 5 13.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const TrashIcon: IconFc = ({ className }) => (
  <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BarChartIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M4 19V11M10 19V5M16 19v-7M22 19H2"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const WarningTriangleIcon: IconFc = ({ className }) => (
  <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
      fill="var(--color-fg-warning-primary, #f79009)"
    />
    <path
      d="M12 9v4M12 17h.01"
      stroke="var(--color-fg-white, #ffffff)"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export const ChevronRightIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M9 18l6-6-6-6"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const CopyIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <rect
      x="9"
      y="9"
      width="13"
      height="13"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path
      d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
      stroke="currentColor"
      strokeWidth="1.75"
    />
  </svg>
);

export const PencilIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const DownloadIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const SparkleIcon: IconFc = ({ className }) => (
  <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12 3l1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3z"
      fill="var(--color-fg-brand-primary, #46afb8)"
    />
    <path
      d="M18 14l.75 2.25L21 17l-2.25.75L18 20l-.75-2.25L15 17l2.25-.75L18 14z"
      fill="var(--color-fg-brand-primary, #46afb8)"
    />
  </svg>
);

export const ArrowLeftIcon: IconFc = ({ className }) => (
  <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M19 12H5M12 19l-7-7 7-7"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ArrowUpIcon: IconFc = ({ className }) => (
  <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M12 19V5M5 12l7-7 7 7"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

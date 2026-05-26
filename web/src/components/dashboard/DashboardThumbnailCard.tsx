import React, { useMemo } from 'react';
import { MdArrowForward } from 'react-icons/md';

import { useAuth } from '../../auth/hooks/useAuth';
import type { DashboardGalleryItem } from './DashboardGallery';

function formatRelativeTime(iso: string): string {
  if (!iso.trim()) return '';
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return 'just now';
  const diffMs = Date.now() - timestamp;
  const minutes = Math.max(1, Math.floor(diffMs / (60 * 1000)));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function ThumbnailMock({ kind }: { kind: DashboardGalleryItem['thumbnailKind'] }) {
  if (kind === 'ams') {
    return (
      <div className="h-full w-full rounded-lg border border-border-light bg-bg-white p-3">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="mb-1 h-2.5 w-24 rounded bg-bg-muted/70" />
            <div className="h-1.5 w-20 rounded bg-bg-muted/45" />
          </div>
          <div className="rounded-md bg-red-50 px-2 py-1 text-[10px] font-medium text-red-600">
            Active
          </div>
        </div>

        <div className="mb-3 grid grid-cols-3 gap-2">
          <div className="rounded-md bg-emerald-50 p-2">
            <div className="mb-1 h-1.5 w-8 rounded bg-emerald-200" />
            <div className="h-4 w-10 rounded bg-emerald-300/80" />
          </div>
          <div className="rounded-md bg-amber-50 p-2">
            <div className="mb-1 h-1.5 w-8 rounded bg-amber-200" />
            <div className="h-4 w-8 rounded bg-amber-300/80" />
          </div>
          <div className="rounded-md bg-rose-50 p-2">
            <div className="mb-1 h-1.5 w-8 rounded bg-rose-200" />
            <div className="h-4 w-6 rounded bg-rose-300/80" />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-red-400" />
            <div className="h-1.5 w-full rounded bg-bg-muted/35" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-amber-400" />
            <div className="h-1.5 w-11/12 rounded bg-bg-muted/35" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-emerald-400" />
            <div className="h-1.5 w-10/12 rounded bg-bg-muted/35" />
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'worklist') {
    return (
      <div className="h-full w-full rounded-lg border border-border-light bg-bg-white p-3">
        <div className="mb-3 h-2.5 w-32 rounded bg-bg-muted/70" />
        <div className="space-y-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex items-center justify-between">
              <div className="h-1.5 w-32 rounded bg-bg-muted/50" />
              <div className="h-1.5 w-12 rounded bg-bg-muted/35" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full rounded-lg border border-border-light bg-bg-white p-3">
      <div className="mb-4 h-2.5 w-20 rounded bg-bg-muted/70" />
      <div className="mb-2 h-2 w-32 rounded bg-bg-muted/60" />
      <div className="mb-2 h-2 w-24 rounded bg-bg-muted/45" />
      <div className="h-2 w-16 rounded bg-bg-muted/35" />
    </div>
  );
}

type DashboardThumbnailCardProps = {
  item: DashboardGalleryItem;
  onOpen: (item: DashboardGalleryItem) => void;
};

export function DashboardThumbnailCard({ item, onOpen }: DashboardThumbnailCardProps) {
  const { user } = useAuth();
  const displayOwnerName = item.ownerName.trim() || user?.name?.trim() || '';
  const hasRelativeTime = item.updatedAt.trim().length > 0;
  const relativeTime = hasRelativeTime ? formatRelativeTime(item.updatedAt) : '';

  const initials = useMemo(
    () => (displayOwnerName ? getInitials(displayOwnerName) : ''),
    [displayOwnerName],
  );

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="group flex h-80 flex-col overflow-hidden rounded-xl border border-border-light bg-bg-white transition-all duration-200 hover:border-brand-teal hover:shadow-lg"
    >
      {/* Thumbnail Preview */}
      <div className="flex-1 overflow-hidden bg-bg-light p-3">
        <ThumbnailMock kind={item.thumbnailKind} />
      </div>

      {/* Card Footer */}
      <div className="border-t border-border-light p-4">
        <div className="mb-1 flex items-start justify-between gap-2">
          <div className="flex-1 text-left">
            <h3 className="text-body-md font-medium text-text-primary line-clamp-2">
              {item.title}
            </h3>
          </div>
          <MdArrowForward className="mt-0.5 flex-shrink-0 text-text-secondary transition-all group-hover:text-brand-teal group-hover:translate-x-1" />
        </div>

        {/* Owner + Update Time */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {displayOwnerName && (
              <>
                <div className="flex-shrink-0 flex h-6 w-6 items-center justify-center rounded-full bg-brand-teal text-[11px] font-semibold text-white">
                  {initials}
                </div>
                <p className="text-xs font-medium text-text-secondary truncate">
                  {displayOwnerName}
                </p>
              </>
            )}
          </div>
          {hasRelativeTime && (
            <p className="flex-shrink-0 text-xs text-text-tertiary">{relativeTime}</p>
          )}
        </div>
      </div>
    </button>
  );
}

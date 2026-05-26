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
            <div className="mb-1 h-2.5 w-24 rounded bg-bg-muted/85" />
            <div className="h-1.5 w-20 rounded bg-bg-muted/65" />
          </div>
          <div className="rounded-md bg-red-50 px-2 py-1 text-[10px] font-medium text-red-600">
            Active
          </div>
        </div>

        <div className="mb-3 grid grid-cols-3 gap-2">
          <div className="rounded-md bg-emerald-50 p-2">
            <div className="mb-1 h-1.5 w-8 rounded bg-emerald-200" />
            <div className="h-4 w-10 rounded bg-emerald-300/90" />
          </div>
          <div className="rounded-md bg-amber-50 p-2">
            <div className="mb-1 h-1.5 w-8 rounded bg-amber-200" />
            <div className="h-4 w-8 rounded bg-amber-300/90" />
          </div>
          <div className="rounded-md bg-rose-50 p-2">
            <div className="mb-1 h-1.5 w-8 rounded bg-rose-200" />
            <div className="h-4 w-6 rounded bg-rose-300/90" />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-red-400" />
            <div className="h-1.5 w-full rounded bg-bg-muted/55" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-amber-400" />
            <div className="h-1.5 w-11/12 rounded bg-bg-muted/55" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-emerald-400" />
            <div className="h-1.5 w-10/12 rounded bg-bg-muted/55" />
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'worklist') {
    return (
      <div className="h-full w-full rounded-lg border border-border-light bg-bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="h-2.5 w-14 rounded bg-bg-muted/80" />
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-sm border border-border-light bg-bg-white" />
            <div className="h-3 w-3 rounded-sm border border-border-light bg-bg-white" />
            <div className="h-3 w-3 rounded-sm border border-border-light bg-bg-white" />
          </div>
        </div>

        <div className="mb-2 flex items-center gap-2 border-b border-border-light pb-2">
          <div className="h-4 w-12 rounded bg-bg-muted/75" />
          <div className="h-4 w-10 rounded bg-bg-muted/45" />
        </div>

        <div className="mb-2 flex items-center gap-2 rounded-md border border-border-light px-2 py-1.5">
          <div className="h-2.5 w-2.5 rounded-full bg-bg-muted/55" />
          <div className="h-1.5 w-[58%] rounded bg-bg-muted/45" />
          <div className="ml-auto h-3 w-3 rounded-sm border border-border-light bg-bg-white" />
          <div className="h-3 w-3 rounded-sm border border-border-light bg-bg-white" />
        </div>

        <div className="space-y-1.5 rounded-md border border-border-light bg-bg-muted/20 p-2">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="grid grid-cols-[12px_1fr_68px] items-center gap-2">
              <div className="h-3 w-3 rounded-sm border border-border-light bg-bg-white" />
              <div className="flex items-center gap-1.5">
                <div className={`h-1.5 rounded bg-bg-muted/80 ${i === 0 ? 'w-[56%]' : i === 1 ? 'w-[62%]' : i === 2 ? 'w-[48%]' : 'w-[58%]'}`} />
                <div className={`h-1.5 rounded bg-bg-muted/55 ${i === 0 ? 'w-[34%]' : i === 1 ? 'w-[28%]' : i === 2 ? 'w-[38%]' : 'w-[30%]'}`} />
              </div>
              <div className="flex justify-end">
                <div className={`h-4 rounded-full ${i === 0 ? 'w-14 bg-emerald-100' : i === 1 ? 'w-12 bg-bg-muted/50' : i === 2 ? 'w-10 bg-sky-100' : 'w-14 bg-amber-100'}`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full rounded-lg border border-border-light bg-bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="mb-1 h-2.5 w-28 rounded bg-bg-muted/85" />
          <div className="h-1.5 w-20 rounded bg-bg-muted/55" />
        </div>
        <div className="h-5 w-12 rounded-full bg-amber-100" />
      </div>

      <div className="mb-2 grid grid-cols-[1.2fr_0.8fr] gap-2">
        <div className="rounded-md bg-amber-50 p-2">
          <div className="mb-2 flex items-end gap-1">
            <div className="h-3 w-1.5 rounded-full bg-amber-300" />
            <div className="h-5 w-1.5 rounded-full bg-amber-300" />
            <div className="h-7 w-1.5 rounded-full bg-amber-300" />
            <div className="h-5 w-1.5 rounded-full bg-amber-300" />
            <div className="h-3 w-1.5 rounded-full bg-amber-300" />
          </div>
          <div className="h-1.5 w-20 rounded bg-amber-200" />
        </div>
        <div className="space-y-2 rounded-md border border-border-light p-2">
          <div className="flex items-end justify-between gap-1">
            <div className="h-2 w-4 rounded-full bg-amber-200" />
            <div className="h-3 w-4 rounded-full bg-amber-300" />
            <div className="h-4 w-4 rounded-full bg-amber-300" />
            <div className="h-5 w-4 rounded-full bg-amber-400/80" />
          </div>
          <div className="h-1.5 w-full rounded bg-bg-muted/55" />
        </div>
      </div>

      <div className="rounded-md border border-border-light p-2">
        <div className="mb-2 grid grid-cols-3 gap-2">
          <div className="h-1.5 rounded bg-bg-muted/45" />
          <div className="h-1.5 rounded bg-bg-muted/45" />
          <div className="h-1.5 rounded bg-bg-muted/45" />
        </div>

        <div className="space-y-1.5">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-amber-300" />
              <div className={`h-1.5 rounded bg-bg-muted/50 ${i === 0 ? 'w-[90%]' : i === 1 ? 'w-[84%]' : 'w-[92%]'}`} />
            </div>
          ))}
        </div>
      </div>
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
  const displayProjectName = item.projectName.trim();

  const initials = useMemo(
    () => (displayOwnerName ? getInitials(displayOwnerName) : ''),
    [displayOwnerName],
  );

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="group flex h-auto min-h-[300px] w-full flex-col overflow-hidden rounded-lg border border-border-light bg-bg-white p-3 text-left transition-all duration-200 hover:border-brand-teal/60 hover:shadow-md sm:min-h-[320px]"
    >
      {/* Thumbnail Preview */}
      <div className="relative aspect-[16/9] overflow-hidden rounded-md border border-border-light bg-bg-muted">
        <ThumbnailMock kind={item.thumbnailKind} />
        <span className="pointer-events-none absolute right-3 top-3 inline-flex h-8 w-8 scale-95 items-center justify-center rounded-full border border-white/70 bg-[linear-gradient(135deg,var(--color-brand-teal),var(--color-brand-gold))] text-white shadow-md opacity-0 transition-all duration-200 group-hover:scale-100 group-hover:opacity-100">
          <MdArrowForward className="h-4 w-4" />
        </span>
      </div>

      {/* Card Footer */}
      <div className="mt-3 flex flex-1 flex-col justify-between">
        {displayProjectName && (
          <p className="mb-0.5 truncate text-body-sm text-text-secondary">{displayProjectName}</p>
        )}
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="flex-1 text-left">
            <h3 className="line-clamp-1 text-body-md font-medium leading-snug text-text-primary">
              {item.title}
            </h3>
          </div>
        </div>

        {/* Owner + Update Time */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {displayOwnerName && (
              <>
                <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-bg-muted text-[11px] font-medium text-text-secondary">
                  {initials}
                </div>
                <p className="truncate text-body-sm font-medium text-text-primary">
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

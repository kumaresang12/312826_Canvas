import React from "react";
import { useTranslation } from "react-i18next";
import { MdArrowForward } from "react-icons/md";

import type { DashboardGalleryItem } from "./DashboardGallery";
import { getAssetUrl } from "@/utils/assets";

const DASHBOARD_THUMBNAIL_IMAGE_BY_KIND: Partial<
  Record<DashboardGalleryItem["thumbnailKind"], string>
> = {
  ams: "/images/dashboard-thumbnails/ams.png",
  worklist: "/images/dashboard-thumbnails/worklist.png",
  marketplace: "/images/dashboard-thumbnails/user-dashboard.png",
  "enterprise-memory-admin":
    "/images/dashboard-thumbnails/enterprise-memory-admin.png",
};

function ThumbnailMock({
  kind,
  activeLabel,
}: {
  kind: DashboardGalleryItem["thumbnailKind"];
  activeLabel: string;
}) {
  if (kind === "ams") {
    return (
      <div className="h-full w-full rounded-lg border border-border-light bg-bg-white p-3">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="mb-1 h-2.5 w-24 rounded bg-bg-muted/85" />
            <div className="h-1.5 w-20 rounded bg-bg-muted/65" />
          </div>
          <div className="rounded-md bg-red-50 px-2 py-1 text-[10px] font-medium text-red-600">
            {activeLabel}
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

  if (kind === "enterprise-memory-admin") {
    return (
      <div className="h-full w-full rounded-lg border border-border-light bg-bg-white p-3">
        <div className="mb-2 flex gap-2">
          <div className="w-8 shrink-0 space-y-1.5">
            <div className="h-1.5 w-full rounded bg-bg-muted/70" />
            <div className="h-1.5 w-full rounded bg-bg-muted/55" />
            <div className="h-1.5 w-full rounded bg-bg-muted/55" />
            <div className="h-1.5 w-full rounded bg-bg-muted/45" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-2 w-20 rounded bg-bg-muted/80" />
            <div className="space-y-1.5">
              {[72, 58, 44, 31].map((width) => (
                <div key={width} className="flex items-center gap-1.5">
                  <div className="h-1.5 w-8 rounded bg-bg-muted/45" />
                  <div
                    className="h-2 rounded-full bg-brand-teal/70"
                    style={{ width: `${width}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="h-8 rounded-md border border-border-light bg-bg-muted/25" />
              <div className="h-8 rounded-md border border-border-light bg-bg-muted/25" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (kind === "worklist") {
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
            <div
              key={i}
              className="grid grid-cols-[12px_1fr_68px] items-center gap-2"
            >
              <div className="h-3 w-3 rounded-sm border border-border-light bg-bg-white" />
              <div className="flex items-center gap-1.5">
                <div
                  className={`h-1.5 rounded bg-bg-muted/80 ${i === 0 ? "w-[56%]" : i === 1 ? "w-[62%]" : i === 2 ? "w-[48%]" : "w-[58%]"}`}
                />
                <div
                  className={`h-1.5 rounded bg-bg-muted/55 ${i === 0 ? "w-[34%]" : i === 1 ? "w-[28%]" : i === 2 ? "w-[38%]" : "w-[30%]"}`}
                />
              </div>
              <div className="flex justify-end">
                <div
                  className={`h-4 rounded-full ${i === 0 ? "w-14 bg-emerald-100" : i === 1 ? "w-12 bg-bg-muted/50" : i === 2 ? "w-10 bg-sky-100" : "w-14 bg-amber-100"}`}
                />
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
              <div
                className={`h-1.5 rounded bg-bg-muted/50 ${i === 0 ? "w-[90%]" : i === 1 ? "w-[84%]" : "w-[92%]"}`}
              />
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

export function DashboardThumbnailCard({
  item,
  onOpen,
}: DashboardThumbnailCardProps) {
  const { t } = useTranslation('dashboard');
  const thumbnailImagePath =
    DASHBOARD_THUMBNAIL_IMAGE_BY_KIND[item.thumbnailKind];
  const thumbnailImageSrc = thumbnailImagePath
    ? getAssetUrl(thumbnailImagePath)
    : undefined;

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className="group flex h-auto min-h-[300px] w-full flex-col overflow-hidden rounded-lg border border-border-light bg-bg-white p-3 text-left transition-all duration-200 hover:border-brand-teal/60 hover:shadow-md sm:min-h-[320px]"
    >
      {/* Thumbnail Preview */}
      <div className="relative aspect-[16/9] overflow-hidden rounded-md border border-border-light bg-bg-muted">
        {thumbnailImageSrc ? (
          <img
            src={thumbnailImageSrc}
            alt={t('thumbnail?.previewAlt', { title: item.title })}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <ThumbnailMock kind={item.thumbnailKind} activeLabel={t('thumbnail?.active')} />
        )}
        <span className="pointer-events-none absolute right-3 top-3 inline-flex h-8 w-8 scale-95 items-center justify-center rounded-full border border-white/70 bg-[linear-gradient(135deg,var(--color-brand-teal),var(--color-brand-gold))] text-white shadow-md opacity-0 transition-all duration-200 group-hover:scale-100 group-hover:opacity-100">
          <MdArrowForward className="h-4 w-4" />
        </span>
      </div>

      {/* Card Footer */}
      <div className="mt-3 flex flex-1 flex-col justify-between">
        <div className="mb-2 flex flex-col gap-1 text-left">
          {item.projectLabel ? (
            <p className="line-clamp-1 text-[12px] text-text-secondary">{item.projectLabel}</p>
          ) : null}
          <h3 className="line-clamp-1 text-body-md font-medium leading-snug text-text-primary">
            {item.title}
          </h3>
        </div>
        {item.ownerName || item.updatedAtLabel ? (
          <div className="flex items-center justify-between gap-2 border-t border-border-light pt-3">
            {item.ownerName ? (
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[11px] font-medium text-violet-700"
                  aria-hidden
                >
                  {item.ownerInitials ?? item.ownerName.slice(0, 2).toUpperCase()}
                </span>
                <span className="truncate text-body-sm text-text-primary">{item.ownerName}</span>
              </div>
            ) : (
              <span />
            )}
            {item.updatedAtLabel ? (
              <span className="shrink-0 text-[12px] text-text-secondary">{item.updatedAtLabel}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </button>
  );
}

import React from 'react';

import { useTheme } from '../contexts/ThemeProvider';
import { shouldUseMockBrandingOnly } from '../mocks/clientBrandingFixtures';
import { CLIENT_BRANDING_PRESET_LIST } from '../theme/clientBrandingPresets';
import type { TenantId } from '../theme/types';

const TENANT_OPTIONS: { tenantId: TenantId; label: string; hint: string }[] = [
  { tenantId: 'default', label: 'Default', hint: 'Gradient' },
  { tenantId: 'client', label: 'Client', hint: 'Flat' },
];

/** TEMP: dev-only switcher. Remove before production. */
export function BrandingDevToggle() {
  if (!import.meta.env.DEV) {
    return null;
  }

  const {
    tenantId,
    brandingStyle,
    clientBrandingPresetId,
    setTheme,
    setClientBrandingPreset,
  } = useTheme();

  const isClientBranding = brandingStyle === 'flat';

  return (
    <div
      className="fixed bottom-4 right-4 z-[9999] flex max-w-[220px] flex-col gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] p-2 shadow-md"
      role="group"
      aria-label="Temporary branding switcher"
    >
      <span className="px-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
        Temp branding
      </span>
      <div className="flex gap-1">
        {TENANT_OPTIONS.map((option) => {
          const isActive =
            option.tenantId === 'client'
              ? isClientBranding
              : brandingStyle === 'gradient';
          return (
            <button
              key={option.tenantId}
              type="button"
              onClick={() => setTheme(option.tenantId)}
              aria-pressed={isActive}
              className={`rounded-md px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                isActive
                  ? option.tenantId === 'client'
                    ? 'bg-[var(--color-brand-gold)] text-[var(--color-text-primary)]'
                    : 'bg-[var(--color-brand-teal)] text-[var(--color-white)]'
                  : 'bg-[var(--color-bg-muted)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]'
              }`}
            >
              <span className="block leading-tight">{option.label}</span>
              <span
                className={`block text-[9px] font-normal leading-tight ${
                  isActive ? 'opacity-80' : 'text-[var(--color-text-tertiary)]'
                }`}
              >
                {option.hint}
              </span>
            </button>
          );
        })}
      </div>

      {isClientBranding && (
        <>
          <span className="px-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
            Client palette
          </span>
          <div className="flex flex-col gap-1">
            {CLIENT_BRANDING_PRESET_LIST.map((preset) => {
              const isActive = clientBrandingPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setClientBrandingPreset(preset.id)}
                  aria-pressed={isActive}
                  className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition-colors ${
                    isActive
                      ? 'bg-[var(--color-primary)] text-[var(--color-text-inverse)]'
                      : 'bg-[var(--color-bg-muted)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]'
                  }`}
                >
                  <span className="flex shrink-0 gap-0.5">
                    {[
                      preset.swatches.primary,
                      preset.swatches.muted,
                      preset.swatches.cream,
                      preset.swatches.secondary,
                    ].map((color) => (
                      <span
                        key={color}
                        className="h-3 w-3 rounded-full border border-black/10"
                        style={{ backgroundColor: color }}
                        aria-hidden
                      />
                    ))}
                  </span>
                  <span>
                    <span className="block font-medium leading-tight">{preset.label}</span>
                    <span
                      className={`block text-[9px] leading-tight ${
                        isActive ? 'opacity-85' : 'text-[var(--color-text-tertiary)]'
                      }`}
                    >
                      {preset.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <span className="px-1 text-[9px] text-[var(--color-text-tertiary)]">
        {brandingStyle} · {tenantId}
        {isClientBranding ? ` · ${clientBrandingPresetId}` : ''}
        {shouldUseMockBrandingOnly() ? ' · mock' : ''}
      </span>
    </div>
  );
}

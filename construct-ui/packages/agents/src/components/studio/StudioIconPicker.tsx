import React, { useState } from 'react';
import { Button } from '@riai/canvas-ui';
import {
  AGENT_ICON_ACCEPT,
  AGENT_ICON_ACCEPT_HINT,
  AGENT_ICON_MAX_BYTES,
  STUDIO_AGENT_ICON_OPTIONS,
  customAgentIconIndex,
  isCustomAgentIcon,
  type StudioAgentIconId,
  type StudioAgentIconValue,
} from '../../types/studio';
import { ImagePlusIcon, resolveStudioAgentIcon } from './studioAgentIcons';
import { fieldHintStyle, fieldLabelStyle } from './studioFieldStyles';

export type StudioIconPickerProps = {
  value: StudioAgentIconValue;
  customIcons: string[];
  onChange: (icon: StudioAgentIconValue) => void;
  /** Apply icons + selection in one state update (avoids lost custom icons). */
  onUploaded: (icons: string[], selected: StudioAgentIconValue) => void;
};

const tileBase = {
  width: 32,
  height: 32,
  minWidth: 32,
  padding: 0,
  borderRadius: 6,
} as const;

const ICON_SIZE = 16;
/** Uploaded photo fills most of the tile so it reads as an icon. */
const CUSTOM_IMG_SIZE = 28;

const ALLOWED_ICON_TYPES = new Set(['image/png', 'image/jpeg', 'image/svg+xml']);

function isAllowedIconFile(file: File): boolean {
  if (ALLOWED_ICON_TYPES.has(file.type)) return true;
  const ext = file.name.split('.').pop()?.toLowerCase();
  return ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'svg';
}

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read image'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image'));
    reader.readAsDataURL(file);
  });
}

/**
 * Identity icon row — presets + uploaded images (before dashed upload tile).
 * Upload uses a native label+file input so the OS file explorer always opens.
 */
export const StudioIconPicker: React.FC<StudioIconPickerProps> = ({
  value,
  customIcons,
  onChange,
  onUploaded,
}) => {
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setUploadError(null);
    if (!file) return;

    if (!isAllowedIconFile(file)) {
      setUploadError(`Unsupported format. Use ${AGENT_ICON_ACCEPT_HINT}.`);
      return;
    }
    if (file.size > AGENT_ICON_MAX_BYTES) {
      setUploadError('Image must be 100 MB or smaller.');
      return;
    }

    try {
      const dataUrl = await readImageAsDataUrl(file);
      const nextIcons = [...customIcons, dataUrl];
      onUploaded(nextIcons, `custom:${nextIcons.length - 1}`);
    } catch {
      setUploadError('Could not read that image. Try another file.');
    }
  };

  const selectedStyle = (selected: boolean): React.CSSProperties => ({
    ...tileBase,
    border: selected
      ? '1.5px solid var(--color-border-brand, var(--color-fg-brand-primary, #46afb8))'
      : '1px solid var(--color-border-primary, #e2e8f0)',
    background: selected
      ? 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.12))'
      : 'var(--color-bg-secondary, #f8fafc)',
    color: selected
      ? 'var(--color-fg-brand-primary, #46afb8)'
      : 'var(--color-text-secondary, #475569)',
    overflow: 'hidden',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%', minWidth: 0 }}>
      <span style={fieldLabelStyle} id="studio-icon-label">
        Icon
      </span>
      <div
        role="listbox"
        aria-labelledby="studio-icon-label"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--spacing-md, 10px)',
          alignItems: 'center',
        }}
      >
        {STUDIO_AGENT_ICON_OPTIONS.map((icon: StudioAgentIconId) => {
          const selected = value === icon;
          return (
            <Button
              key={icon}
              type="button"
              color="tertiary"
              aria-label={`Select ${icon} icon`}
              aria-pressed={selected}
              onPress={() => onChange(icon)}
              style={selectedStyle(selected)}
            >
              {resolveStudioAgentIcon(icon, { size: ICON_SIZE })}
            </Button>
          );
        })}

        {customIcons.map((src, index) => {
          const iconValue = `custom:${index}` as const;
          const selected = isCustomAgentIcon(value) && customAgentIconIndex(value) === index;
          return (
            <button
              key={iconValue}
              type="button"
              aria-label={`Select uploaded icon ${index + 1}`}
              aria-pressed={selected}
              onClick={() => onChange(iconValue)}
              style={{
                ...selectedStyle(selected),
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxSizing: 'border-box',
                cursor: 'pointer',
              }}
            >
              <img
                src={src}
                alt=""
                width={CUSTOM_IMG_SIZE}
                height={CUSTOM_IMG_SIZE}
                style={{
                  width: CUSTOM_IMG_SIZE,
                  height: CUSTOM_IMG_SIZE,
                  objectFit: 'cover',
                  borderRadius: 4,
                  display: 'block',
                }}
              />
            </button>
          );
        })}

        <label
          aria-label="Upload custom icon"
          data-testid="studio-icon-upload"
          title={AGENT_ICON_ACCEPT_HINT}
          style={{
            ...tileBase,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxSizing: 'border-box',
            border: '1.5px dashed var(--color-border-primary, #cbd5e1)',
            background: 'var(--color-bg-primary, #ffffff)',
            color: 'var(--color-text-tertiary, #94a3b8)',
            cursor: 'pointer',
          }}
        >
          <input
            type="file"
            accept={AGENT_ICON_ACCEPT}
            data-testid="studio-icon-file-input"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <ImagePlusIcon size={ICON_SIZE} />
        </label>
      </div>
      <p style={{ ...fieldHintStyle, margin: '6px 0 0' }}>
        {AGENT_ICON_ACCEPT_HINT}
      </p>
      {uploadError ? (
        <p
          role="alert"
          style={{
            margin: '4px 0 0',
            fontSize: 12,
            color: 'var(--color-fg-error-primary, #d92d20)',
          }}
        >
          {uploadError}
        </p>
      ) : null}
    </div>
  );
};

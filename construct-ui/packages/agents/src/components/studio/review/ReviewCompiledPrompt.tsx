import React, { useState } from 'react';
import {
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  SparkleIcon,
} from '../StudioIcons';

export type ReviewCompiledPromptProps = {
  prompt: string;
  onEdit: () => void;
};

const outlineBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  margin: 0,
  height: 32,
  padding: '0 10px',
  borderRadius: 8,
  border: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-primary, #ffffff)',
  color: 'var(--color-text-primary, #1e293b)',
  font: 'inherit',
  fontSize: 12,
  fontWeight: 500,
  cursor: 'pointer',
};

/**
 * Lovable compiled system prompt card — copy / edit / download.
 */
export const ReviewCompiledPrompt: React.FC<ReviewCompiledPromptProps> = ({
  prompt,
  onEdit,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  const handleDownload = () => {
    const blob = new Blob([prompt], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'compiled-system-prompt.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      data-testid="studio-review-compiled-prompt"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        width: '100%',
        boxSizing: 'border-box',
        padding: '18px 20px',
        borderRadius: 12,
        border: '1px solid var(--color-border-secondary, #e5e7eb)',
        background: 'var(--color-bg-primary, #ffffff)',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
          <span style={{ display: 'inline-flex', marginTop: 2 }}>
            <SparkleIcon />
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <h3
              style={{
                margin: 0,
                fontSize: 15,
                fontWeight: 700,
                color: 'var(--color-text-primary, #1e293b)',
              }}
            >
              Compiled system prompt
            </h3>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
              Auto-generated from your configuration.
            </p>
          </div>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" style={outlineBtn} onClick={() => void handleCopy()}>
            <CopyIcon />
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" style={outlineBtn} onClick={onEdit}>
            <PencilIcon />
            Edit
          </button>
          <button type="button" style={outlineBtn} onClick={handleDownload}>
            <DownloadIcon />
            Download
            <ChevronRightIcon />
          </button>
        </div>
      </header>

      <pre
        style={{
          margin: 0,
          padding: 14,
          borderRadius: 10,
          border: '1px solid var(--color-border-secondary, #e5e7eb)',
          background: 'var(--color-bg-secondary, #f9fafb)',
          fontSize: 12,
          lineHeight: 1.55,
          color: 'var(--color-text-primary, #1e293b)',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          maxHeight: 280,
          overflow: 'auto',
        }}
      >
        {prompt}
      </pre>
    </section>
  );
};

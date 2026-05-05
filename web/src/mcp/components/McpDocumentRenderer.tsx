import React, { useMemo, useState } from "react";

export interface DocumentItem {
  heading?: string;
  url: string;
  fileName?: string;
  mimeType?: string;
}

export interface McpDocumentRendererProps {
  title?: string;
  documents: DocumentItem[];
}

type ViewerMode = "direct" | "office" | "google";

function getUrlExtension(url: string): string {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split(".");
    if (segments.length < 2) return "";
    return segments[segments.length - 1].toLowerCase();
  } catch {
    return "";
  }
}

function isPdfDocument(item: DocumentItem): boolean {
  const mime = item.mimeType?.toLowerCase() ?? "";
  if (mime.includes("pdf")) return true;
  return getUrlExtension(item.url) === "pdf";
}

function isWordDocument(item: DocumentItem): boolean {
  const mime = item.mimeType?.toLowerCase() ?? "";
  if (mime.includes("word") || mime.includes("officedocument.wordprocessingml")) {
    return true;
  }
  const ext = getUrlExtension(item.url);
  return ext === "doc" || ext === "docx";
}

function officeViewerUrl(fileUrl: string): string {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(fileUrl)}`;
}

function googleViewerUrl(fileUrl: string): string {
  return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(fileUrl)}`;
}

const DocumentFrame: React.FC<{ item: DocumentItem; index: number }> = ({
  item,
  index,
}) => {
  const initialMode: ViewerMode = useMemo(() => {
    if (isPdfDocument(item)) return "google";
    if (isWordDocument(item)) return "office";
    return "direct";
  }, [item]);

  const [mode, setMode] = useState<ViewerMode>(initialMode);

  const src = useMemo(() => {
    if (mode === "office") return officeViewerUrl(item.url);
    if (mode === "google") return googleViewerUrl(item.url);
    return item.url;
  }, [item.url, mode]);

  const onFrameError = () => {
    if (mode === "office") {
      setMode("google");
      return;
    }
    if (mode === "direct") {
      setMode("google");
    }
  };

  const showGoogleSwitch = mode !== "google";

  return (
    <div className="mcp-document-renderer__item">
      {item.heading && (
        <p className="mcp-document-renderer__heading text-sm font-medium mb-2">
          {item.heading}
        </p>
      )}
      <iframe
        title={item.heading ?? item.fileName ?? `Document ${index + 1}`}
        src={src}
        className="mcp-document-renderer__frame w-full rounded-md border border-[var(--color-border-default)]"
        style={{ minHeight: 600 }}
        onError={onFrameError}
      />
      <div className="mt-2 flex flex-wrap gap-3">
        {showGoogleSwitch && (
          <button
            type="button"
            onClick={() => setMode("google")}
            className="text-sm underline"
          >
            Open with Google Viewer
          </button>
        )}
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm underline"
        >
          Open or download file
        </a>
      </div>
    </div>
  );
};

export const McpDocumentRenderer: React.FC<McpDocumentRendererProps> = ({
  title,
  documents,
}) => {
  if (!documents || documents.length === 0) {
    return (
      <div className="mcp-document-renderer mcp-document-renderer--empty">
        No documents available.
      </div>
    );
  }

  return (
    <div className="mcp-document-renderer">
      {title && (
        <h2 className="mcp-document-renderer__title text-base font-semibold mb-3">
          {title}
        </h2>
      )}
      <ul className="mcp-document-renderer__list flex flex-col gap-6 list-none p-0 m-0">
        {documents.map((item, index) => (
          <li
            key={`${item.url}-${index}`}
            className="mcp-document-renderer__list-item"
          >
            <DocumentFrame item={item} index={index} />
          </li>
        ))}
      </ul>
    </div>
  );
};

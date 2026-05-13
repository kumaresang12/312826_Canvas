import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { downloadFile } from "../../utils/downloadFile";

type ViewerMode = "auto" | "office" | "google";

export interface McpDocumentViewerProps {
  label?: string;
  url?: string;
  fileName?: string;
  fileType?: string;
  viewer?: ViewerMode;
  height?: number;
  downloadUrl?: string;
  documents?: Array<{
    label?: string;
    url?: string;
    fileName?: string;
    fileType?: string;
    viewer?: ViewerMode;
    height?: number;
    downloadUrl?: string;
  }>;
}

interface NormalizedDocumentItem {
  key: string;
  label?: string;
  url: string;
  fileName?: string;
  fileType?: string;
  viewer: ViewerMode;
  height?: number;
  downloadUrl?: string;
}

interface RenderedDocumentItem extends NormalizedDocumentItem {
  previewUrl: string;
  showPreview: boolean;
  frameTitle: string;
  effectiveDownloadUrl: string;
  canEditInOffice: boolean;
  editInOfficeUrl: string;
  editInOfficeLabel: string;
}

const WORD_EXTENSIONS = new Set(["doc", "docx", "dot", "dotx", "rtf"]);
const EXCEL_EXTENSIONS = new Set(["xls", "xlsx", "xlsm", "xlsb", "csv"]);
const POWERPOINT_EXTENSIONS = new Set(["ppt", "pptx"]);

const OFFICE_VIEWER_EXTENSIONS = new Set([
  ...WORD_EXTENSIONS,
  ...EXCEL_EXTENSIONS,
  ...POWERPOINT_EXTENSIONS,
]);

function resolveOfficeEditLink(
  ext: string,
  url: string,
): {
  href: string;
  label: string;
} | null {
  if (WORD_EXTENSIONS.has(ext)) {
    return {
      href: `ms-word:ofe|u|${url}`,
      label: "Edit in Word",
    };
  }
  if (EXCEL_EXTENSIONS.has(ext)) {
    return {
      href: `ms-excel:ofe|u|${url}`,
      label: "Edit in Excel",
    };
  }
  if (POWERPOINT_EXTENSIONS.has(ext)) {
    return {
      href: `ms-powerpoint:ofe|u|${url}`,
      label: "Edit in PowerPoint",
    };
  }
  return null;
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function inferFileExtension(url: string, fileType?: string): string {
  const type = (fileType ?? "").trim().toLowerCase();
  if (type) {
    return type.startsWith(".") ? type.slice(1) : type;
  }
  try {
    const parsedUrl = new URL(url);
    const path = parsedUrl.pathname;
    const dotIndex = path.lastIndexOf(".");
    if (dotIndex === -1 || dotIndex === path.length - 1) {
      return "";
    }
    return path.slice(dotIndex + 1).toLowerCase();
  } catch {
    return "";
  }
}

function resolveViewerUrl(
  url: string,
  ext: string,
  viewer: ViewerMode,
): string {
  const selectedViewer =
    viewer === "office" || viewer === "google"
      ? viewer
      : OFFICE_VIEWER_EXTENSIONS.has(ext)
        ? "office"
        : "google";

  if (selectedViewer === "office") {
    return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
  }
  return `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(url)}`;
}

export const McpDocumentViewer: React.FC<McpDocumentViewerProps> = ({
  label,
  url,
  fileName,
  fileType,
  viewer = "auto",
  height,
  downloadUrl,
  documents,
}) => {
  const normalizedDocuments = useMemo<NormalizedDocumentItem[]>(() => {
    const fromArray = Array.isArray(documents)
      ? documents
          .map((doc, index) => {
            const normalizedUrl = (doc?.url ?? "").trim();
            if (!normalizedUrl) return null;
            return {
              key: `doc-${index}-${normalizedUrl}`,
              label: typeof doc?.label === "string" ? doc.label : undefined,
              url: normalizedUrl,
              fileName:
                typeof doc?.fileName === "string" ? doc.fileName : undefined,
              fileType:
                typeof doc?.fileType === "string" ? doc.fileType : undefined,
              viewer:
                doc?.viewer === "auto" ||
                doc?.viewer === "office" ||
                doc?.viewer === "google"
                  ? doc.viewer
                  : viewer,
              height: typeof doc?.height === "number" ? doc.height : height,
              downloadUrl:
                typeof doc?.downloadUrl === "string"
                  ? doc.downloadUrl
                  : undefined,
            } as NormalizedDocumentItem;
          })
          .filter((doc): doc is NormalizedDocumentItem => doc !== null)
      : [];

    if (fromArray.length > 0) {
      return fromArray;
    }

    const normalizedUrl = (url ?? "").trim();
    if (!normalizedUrl) return [];

    return [
      {
        key: `doc-single-${normalizedUrl}`,
        label,
        url: normalizedUrl,
        fileName,
        fileType,
        viewer,
        height,
        downloadUrl,
      },
    ];
  }, [documents, downloadUrl, fileName, fileType, height, label, url, viewer]);

  const renderedDocuments = useMemo<RenderedDocumentItem[]>(() => {
    return normalizedDocuments.map((doc) => {
      const normalizedUrl = doc.url;
      const effectiveDownloadUrl = (doc.downloadUrl ?? normalizedUrl).trim();
      const frameTitle =
        doc.fileName?.trim() || doc.label?.trim() || "Document preview";

      if (!normalizedUrl || !isHttpUrl(normalizedUrl)) {
        return {
          ...doc,
          previewUrl: "",
          showPreview: false,
          frameTitle,
          effectiveDownloadUrl,
          canEditInOffice: false,
          editInOfficeUrl: "",
          editInOfficeLabel: "",
        };
      }

      const extension = inferFileExtension(normalizedUrl, doc.fileType);
      const isPdf = extension === "pdf";
      const previewUrl = isPdf
        ? normalizedUrl
        : resolveViewerUrl(normalizedUrl, extension, doc.viewer ?? viewer);
      const officeEditLink = resolveOfficeEditLink(
        extension,
        effectiveDownloadUrl,
      );

      return {
        ...doc,
        previewUrl,
        showPreview: true,
        frameTitle,
        effectiveDownloadUrl,
        canEditInOffice: officeEditLink != null,
        editInOfficeUrl: officeEditLink?.href ?? "",
        editInOfficeLabel: officeEditLink?.label ?? "",
        isPdf,
      };
    });
  }, [normalizedDocuments, viewer]);

  // For PDF documents: fetch the file client-side and create a blob URL so the
  // iframe never has to point at a raw presigned URL (which browsers block due to
  // Content-Disposition: attachment / X-Frame-Options headers).
  const blobUrlsRef = useRef<Record<string, string>>({});
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});

  const fetchBlobUrl = useCallback(async (key: string, src: string) => {
    if (blobUrlsRef.current[key]) return; // already fetched
    try {
      const res = await fetch(src, { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      blobUrlsRef.current[key] = objectUrl;
      setBlobUrls((prev) => ({ ...prev, [key]: objectUrl }));
    } catch {
      // leave blobUrls[key] undefined — falls back to raw URL with error message
    }
  }, []);

  useEffect(() => {
    for (const doc of renderedDocuments) {
      if (
        (doc as RenderedDocumentItem & { isPdf?: boolean }).isPdf &&
        doc.previewUrl
      ) {
        void fetchBlobUrl(doc.key, doc.previewUrl);
      }
    }
  }, [renderedDocuments, fetchBlobUrl]);

  // Revoke object URLs on unmount to avoid memory leaks.
  useEffect(() => {
    const captured = blobUrlsRef.current;
    return () => {
      Object.values(captured).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleDownload = useCallback(
    async (downloadUrl: string, fileName?: string) => {
      try {
        await downloadFile(downloadUrl, fileName);
      } catch (error) {
        console.error("Download failed:", error);
      }
    },
    [],
  );

  return (
    <div className="mcp-field mcp-document-viewer">
      {label && <div className="mcp-field__label">{label}</div>}

      {renderedDocuments.map((doc, index) => {
        const showDocumentTitle = renderedDocuments.length > 1;
        const documentTitle =
          doc.fileName?.trim() || doc.label?.trim() || `Document ${index + 1}`;
        const shouldFillAvailableHeight = renderedDocuments.length === 1;

        return (
          <div
            key={doc.key}
            className={`mcp-document-viewer__document ${shouldFillAvailableHeight ? "mcp-document-viewer__document--fill" : ""}`}
            style={{ marginBottom: shouldFillAvailableHeight ? 0 : 16 }}
          >
            {showDocumentTitle && (
              <div className="mcp-field__helper" style={{ marginBottom: 8 }}>
                {documentTitle}
              </div>
            )}

            {doc.showPreview ? (
              <div className="mcp-document-viewer__frame-wrap">
                {(doc as RenderedDocumentItem & { isPdf?: boolean }).isPdf &&
                !blobUrls[doc.key] ? (
                  <div className="mcp-field__helper">Loading preview…</div>
                ) : (
                  <iframe
                    src={
                      (doc as RenderedDocumentItem & { isPdf?: boolean }).isPdf
                        ? blobUrls[doc.key]
                        : doc.previewUrl
                    }
                    className="mcp-document-viewer__frame"
                    title={doc.frameTitle}
                    loading="lazy"
                    style={{
                      height: shouldFillAvailableHeight
                        ? "100%"
                        : `${Math.max(doc.height ?? height ?? 560, 320)}px`,
                    }}
                  />
                )}
              </div>
            ) : (
              <div className="mcp-field__helper">
                Preview is unavailable for this document. Use the links below to
                open or download it.
              </div>
            )}

            {doc.effectiveDownloadUrl &&
              isHttpUrl(doc.effectiveDownloadUrl) && (
                <div className="mcp-document-viewer__links">
                  <button
                    className="mcp-document-viewer__link"
                    onClick={() =>
                      handleDownload(doc.effectiveDownloadUrl, doc.fileName)
                    }
                    type="button"
                  >
                    Download
                  </button>
                  {doc.canEditInOffice && (
                    <a
                      className="mcp-document-viewer__link"
                      href={doc.editInOfficeUrl}
                    >
                      {doc.editInOfficeLabel}
                    </a>
                  )}
                </div>
              )}
          </div>
        );
      })}
    </div>
  );
};

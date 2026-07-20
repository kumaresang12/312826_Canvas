import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { downloadFile } from "../../utils/downloadFile";
import { parseAndThrowApiError } from "../../errors";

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
  isText?: boolean;
  isCsv?: boolean;
  isBpmn?: boolean;
}

const WORD_EXTENSIONS = new Set(["doc", "docx", "dot", "dotx", "rtf"]);
const EXCEL_EXTENSIONS = new Set(["xls", "xlsx", "xlsm", "xlsb"]);
const POWERPOINT_EXTENSIONS = new Set(["ppt", "pptx"]);
const CSV_EXTENSIONS = new Set(["csv"]);
const TEXT_EXTENSIONS = new Set(["txt"]);
const BPMN_EXTENSIONS = new Set(["bpmn"]);

const OFFICE_VIEWER_EXTENSIONS = new Set([
  ...WORD_EXTENSIONS,
  ...EXCEL_EXTENSIONS,
  ...POWERPOINT_EXTENSIONS,
]);

function resolveOfficeEditLink(
  ext: string,
  url: string,
  t: TFunction<'mcp'>,
): {
  href: string;
  label: string;
} | null {
  if (WORD_EXTENSIONS.has(ext)) {
    return {
      href: `ms-word:ofe|u|${url}`,
      label: t('documentViewer?.editInWord'),
    };
  }
  if (EXCEL_EXTENSIONS.has(ext) || CSV_EXTENSIONS.has(ext)) {
    return {
      href: `ms-excel:ofe|u|${url}`,
      label: t('documentViewer?.editInExcel'),
    };
  }
  if (POWERPOINT_EXTENSIONS.has(ext)) {
    return {
      href: `ms-powerpoint:ofe|u|${url}`,
      label: t('documentViewer?.editInPowerPoint'),
    };
  }
  return null;
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    if (line.trim() === "") continue;
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cells.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current);
    rows.push(cells);
  }
  return rows;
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
  if (!ext) {
    return "";
  }

  const selectedViewer =
    viewer === "office" || viewer === "google"
      ? viewer
      : OFFICE_VIEWER_EXTENSIONS.has(ext)
        ? "office"
        : "google";

  // Do not try iframe previews for unknown file types/URLs. This prevents
  // repeated CSP frame-src violations when non-document links are provided.
  if (
    selectedViewer === "google" &&
    !OFFICE_VIEWER_EXTENSIONS.has(ext) &&
    !CSV_EXTENSIONS.has(ext) &&
    !TEXT_EXTENSIONS.has(ext) &&
    !BPMN_EXTENSIONS.has(ext) &&
    ext !== "pdf"
  ) {
    return "";
  }

  if (selectedViewer === "office") {
    return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
  }
  return `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(url)}`;
}

const BpmnViewerPanel: React.FC<{ xml: string; height: number | string }> = ({
  xml,
  height,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current || !xml) return;

    let viewer: {
      importXML: (xml: string) => Promise<{ warnings: unknown[] }>;
      get: (name: string) => { zoom: (fit: string) => void };
      destroy: () => void;
    } | null = null;

    const render = async () => {
      const BpmnJS = (await import("bpmn-js/lib/NavigatedViewer")).default;
      viewer = new BpmnJS({
        container: containerRef.current!,
      }) as typeof viewer;
      try {
        await viewer!.importXML(xml);
        viewer!.get("canvas").zoom("fit-viewport");
      } catch {
        // diagram may still render partially
      }
    };

    void render();

    return () => {
      viewer?.destroy();
    };
  }, [xml]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height,
        border: "1px solid #e0e0e0",
        borderRadius: "4px",
        backgroundColor: "#fff",
      }}
    />
  );
};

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
  const { t } = useTranslation('mcp');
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
        doc.fileName?.trim() || doc.label?.trim() || t('documentViewer?.preview');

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
      const isText = TEXT_EXTENSIONS.has(extension);
      const isCsv = CSV_EXTENSIONS.has(extension);
      const isBpmn = BPMN_EXTENSIONS.has(extension);
      const previewUrl =
        isPdf || isText || isCsv || isBpmn
          ? normalizedUrl
          : resolveViewerUrl(normalizedUrl, extension, doc.viewer ?? viewer);
      const officeEditLink = resolveOfficeEditLink(
        extension,
        effectiveDownloadUrl,
        t,
      );

      return {
        ...doc,
        previewUrl,
        showPreview: previewUrl !== "",
        frameTitle,
        effectiveDownloadUrl,
        canEditInOffice: officeEditLink != null,
        editInOfficeUrl: officeEditLink?.href ?? "",
        editInOfficeLabel: officeEditLink?.label ?? "",
        isPdf,
        isText,
        isCsv,
        isBpmn,
      };
    });
  }, [normalizedDocuments, viewer, t]);

  // For PDF documents: fetch the file client-side and create a blob URL so the
  // iframe never has to point at a raw presigned URL (which browsers block due to
  // Content-Disposition: attachment / X-Frame-Options headers).
  const blobUrlsRef = useRef<Record<string, string>>({});
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});

  // For text files: fetch and store the text content
  const textContentsRef = useRef<Record<string, string>>({});
  const [textContents, setTextContents] = useState<Record<string, string>>({});

  const fetchBlobUrl = useCallback(async (key: string, src: string) => {
    if (blobUrlsRef.current[key]) return; // already fetched
    try {
      const res = await fetch(src, { credentials: "include" });
      if (!res.ok) {
        await parseAndThrowApiError(res);
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      blobUrlsRef.current[key] = objectUrl;
      setBlobUrls((prev) => ({ ...prev, [key]: objectUrl }));
    } catch {
      // leave blobUrls[key] undefined — falls back to raw URL with error message
    }
  }, []);

  const fetchTextContent = useCallback(async (key: string, src: string) => {
    if (textContentsRef.current[key]) return; // already fetched
    try {
      const res = await fetch(src, { credentials: "include" });
      if (!res.ok) {
        await parseAndThrowApiError(res);
      }
      const text = await res.text();
      textContentsRef.current[key] = text;
      setTextContents((prev) => ({ ...prev, [key]: text }));
    } catch {
      // leave textContents[key] undefined — will show error message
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
      if (doc.isText && doc.previewUrl) {
        void fetchTextContent(doc.key, doc.previewUrl);
      }
      if (doc.isCsv && doc.previewUrl) {
        void fetchTextContent(doc.key, doc.previewUrl);
      }
      if (doc.isBpmn && doc.previewUrl) {
        void fetchTextContent(doc.key, doc.previewUrl);
      }
    }
  }, [renderedDocuments, fetchBlobUrl, fetchTextContent]);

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
          doc.fileName?.trim() || doc.label?.trim() || t('documentViewer?.documentNumber', { number: index + 1 });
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
                  <div className="mcp-field__helper">{t('documentViewer?.loadingPreview')}</div>
                ) : (doc as RenderedDocumentItem & { isCsv?: boolean })
                    .isCsv ? (
                  !textContents[doc.key] ? (
                    <div className="mcp-field__helper">{t('documentViewer?.loadingPreview')}</div>
                  ) : (
                    <div
                      style={{
                        height: shouldFillAvailableHeight
                          ? "100%"
                          : `${Math.max(doc.height ?? height ?? 560, 320)}px`,
                        overflow: "auto",
                        border: "1px solid #e0e0e0",
                        borderRadius: "4px",
                      }}
                    >
                      <table
                        className="mcp-document-viewer__csv-table"
                        style={{
                          width: "100%",
                          borderCollapse: "collapse",
                          fontSize: "13px",
                          fontFamily: "inherit",
                        }}
                      >
                        <tbody>
                          {parseCsv(textContents[doc.key]).map((row, rowIdx) =>
                            rowIdx === 0 ? (
                              <tr key={rowIdx}>
                                {row.map((cell, colIdx) => (
                                  <th
                                    key={colIdx}
                                    style={{
                                      padding: "8px 12px",
                                      textAlign: "left",
                                      backgroundColor: "#f0f0f0",
                                      borderBottom: "2px solid #d0d0d0",
                                      borderRight: "1px solid #e0e0e0",
                                      fontWeight: 600,
                                      whiteSpace: "nowrap",
                                      position: "sticky",
                                      top: 0,
                                    }}
                                  >
                                    {cell}
                                  </th>
                                ))}
                              </tr>
                            ) : (
                              <tr
                                key={rowIdx}
                                style={{
                                  backgroundColor:
                                    rowIdx % 2 === 0 ? "#fff" : "#fafafa",
                                }}
                              >
                                {row.map((cell, colIdx) => (
                                  <td
                                    key={colIdx}
                                    style={{
                                      padding: "6px 12px",
                                      borderBottom: "1px solid #e8e8e8",
                                      borderRight: "1px solid #e8e8e8",
                                    }}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ),
                          )}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : (doc as RenderedDocumentItem & { isBpmn?: boolean })
                    .isBpmn ? (
                  !textContents[doc.key] ? (
                    <div className="mcp-field__helper">{t('documentViewer?.loadingPreview')}</div>
                  ) : (
                    <BpmnViewerPanel
                      xml={textContents[doc.key]}
                      height={
                        shouldFillAvailableHeight
                          ? "100%"
                          : `${Math.max(doc.height ?? height ?? 560, 320)}px`
                      }
                    />
                  )
                ) : (doc as RenderedDocumentItem & { isText?: boolean })
                    .isText ? (
                  !textContents[doc.key] ? (
                    <div className="mcp-field__helper">{t('documentViewer?.loadingPreview')}</div>
                  ) : (
                    <pre
                      className="mcp-document-viewer__text"
                      style={{
                        height: shouldFillAvailableHeight
                          ? "100%"
                          : `${Math.max(doc.height ?? height ?? 560, 320)}px`,
                        overflow: "auto",
                        padding: "16px",
                        backgroundColor: "#f5f5f5",
                        fontFamily: "monospace",
                        fontSize: "13px",
                        lineHeight: "1.5",
                        margin: 0,
                        whiteSpace: "pre-wrap",
                        wordWrap: "break-word",
                      }}
                    >
                      {textContents[doc.key]}
                    </pre>
                  )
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
                {t('documentViewer?.previewUnavailable')}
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
                    {t('documentViewer?.download')}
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

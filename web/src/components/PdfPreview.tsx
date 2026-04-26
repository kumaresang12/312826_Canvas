import React, { useEffect, useState } from 'react';

import { getHelpAssetStreamObjectUrl } from '../api/help-assets-api';

interface PdfPreviewProps {
  objectKey?: string;
  src?: string;
  title: string;
}

const PdfPreview: React.FC<PdfPreviewProps> = ({ objectKey, src, title }) => {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let isCancelled = false;
    let nextPdfUrl: string | null = null;

    const loadPdf = async () => {
      setIsLoading(true);
      setErrorMessage('');

      try {
        if (objectKey) {
          nextPdfUrl = await getHelpAssetStreamObjectUrl(objectKey);
        } else if (src) {
          const response = await fetch(src);
          if (!response.ok) {
            throw new Error(`HTTP error ${response.status}`);
          }

          const pdfBlob = await response.blob();
          nextPdfUrl = URL.createObjectURL(pdfBlob);
        } else {
          throw new Error('PDF preview source is missing.');
        }

        if (!isCancelled) {
          setPdfUrl(nextPdfUrl);
        }
      } catch (error) {
        if (!isCancelled) {
          setPdfUrl(null);
          setErrorMessage(error instanceof Error ? error.message : 'Unable to load PDF preview.');
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    void loadPdf();

    return () => {
      isCancelled = true;
      if (nextPdfUrl) {
        URL.revokeObjectURL(nextPdfUrl);
      }
    };
  }, [objectKey, src]);

  if (isLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-8 text-center text-[16px] leading-7 text-[var(--color-text-secondary)]">
        Loading PDF preview...
      </div>
    );
  }

  if (!pdfUrl) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-8 text-center text-[16px] leading-7 text-[var(--color-text-secondary)]">
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">Preview unavailable for this PDF.</p>
          <p className="mt-2">{errorMessage || `Open ${title} from the download button instead.`}</p>
        </div>
      </div>
    );
  }

  return (
    <iframe
      title={title}
      src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=1&page=1&zoom=page-width`}
      className="h-full min-h-[70vh] w-full bg-white"
    />
  );
};

export default PdfPreview;
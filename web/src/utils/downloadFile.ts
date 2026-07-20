import { parseAndThrowApiError } from '../errors';

const getFileNameFromUrl = (url: string): string => {
  const [pathWithoutHash] = url.split('#');
  const [pathWithoutQuery] = pathWithoutHash.split('?');
  const segments = pathWithoutQuery.split('/').filter(Boolean);
  return segments[segments.length - 1] ?? 'download';
};

export const downloadFile = async (url: string, fileName?: string): Promise<void> => {
  const response = await fetch(url, { credentials: 'include' });

  if (!response.ok) {
    await parseAndThrowApiError(response);
  }

  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = objectUrl;
  link.download = fileName || getFileNameFromUrl(url);
  document.body.append(link);
  link.click();
  link.remove();

  window.URL.revokeObjectURL(objectUrl);
};
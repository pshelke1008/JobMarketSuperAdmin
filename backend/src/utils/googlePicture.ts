import { logger } from './logger';
import { detectFileType, UploadedFile } from './uploadTypes';

const MAX_BYTES = 2 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** Google serves profile pictures only from this domain, over HTTPS. */
export const isGooglePictureUrl = (value: unknown): value is string => {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      url.hostname.toLowerCase().endsWith('.googleusercontent.com');
  } catch {
    return false;
  }
};

/**
 * Downloads a Google profile picture. The server never fetches any other address: only Google's picture
 * domain, with no redirects, a time limit and a size limit, and only if the bytes are really an image.
 */
export const downloadGooglePicture = async (url: string): Promise<UploadedFile | null> => {
  if (!isGooglePictureUrl(url)) return null;
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (!response.ok || !response.body) return null;
    if (Number(response.headers.get('content-length') || 0) > MAX_BYTES) return null;

    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response.body as any) {
      size += chunk.length;
      if (size > MAX_BYTES) return null; // Leaving the loop closes the connection
      chunks.push(Buffer.from(chunk));
    }
    const buffer = Buffer.concat(chunks);
    const contentType = detectFileType(buffer);
    const extension = contentType && EXTENSIONS[contentType];
    return contentType && extension ? { buffer, contentType, extension } : null;
  } catch (error: any) {
    logger.warn(`Could not download Google profile picture: ${error?.message || error}`);
    return null;
  }
};

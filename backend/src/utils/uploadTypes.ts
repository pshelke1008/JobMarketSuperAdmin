import { BadRequestError } from '../errors/AppError';

export type UploadKind = 'image' | 'document';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const DOCUMENT_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  [DOCX]: 'docx',
};

/** Works out the type from the file's own bytes. What the sender calls it is not trusted. */
export const detectFileType = (bytes: Buffer): string | null => {
  const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  const text = (start: number, end: number) => bytes.subarray(start, end).toString('latin1');

  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (startsWith(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
  if (text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a') return 'image/gif';
  if (startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return 'application/msword';
  // A .docx is a zip archive that contains a word/ folder. Other archives are refused.
  if (startsWith(0x50, 0x4b, 0x03, 0x04) && bytes.includes('word/')) return DOCX;
  if (bytes.subarray(0, 1024).includes('%PDF-')) return 'application/pdf';
  return null;
};

export interface UploadedFile {
  buffer: Buffer;
  contentType: string;
  extension: string;
}

/** Reads a base64 data URI and refuses anything that is not a safe file type, such as SVG or HTML. */
export const readUpload = (data: unknown, kind: UploadKind, maxBytes = MAX_UPLOAD_BYTES): UploadedFile => {
  const match = typeof data === 'string' ? /^data:[^,]{0,200};base64,/i.exec(data) : null;
  if (!match) throw new BadRequestError('The uploaded file could not be read. Please choose it again.', 'INVALID_FILE');

  const encoded = (data as string).slice(match[0].length);
  const maxMb = Math.floor(maxBytes / (1024 * 1024));
  if (encoded.length > Math.ceil(maxBytes / 3) * 4 + 1024) {
    throw new BadRequestError(`The file is larger than the ${maxMb} MB limit.`, 'FILE_TOO_LARGE');
  }
  const buffer = Buffer.from(encoded, 'base64');
  if (buffer.length === 0) throw new BadRequestError('The uploaded file is empty.', 'INVALID_FILE');
  if (buffer.length > maxBytes) {
    throw new BadRequestError(`The file is larger than the ${maxMb} MB limit.`, 'FILE_TOO_LARGE');
  }

  const contentType = detectFileType(buffer);
  const extension = contentType && (kind === 'image' ? IMAGE_TYPES : DOCUMENT_TYPES)[contentType];
  if (!contentType || !extension) {
    throw new BadRequestError(
      kind === 'image'
        ? 'Unsupported image. Please use PNG, JPG, WebP or GIF.'
        : 'Unsupported file. Please use PDF, Word (.doc, .docx), PNG, JPG, WebP or GIF.',
      'UNSUPPORTED_FILE_TYPE'
    );
  }
  return { buffer, contentType, extension };
};

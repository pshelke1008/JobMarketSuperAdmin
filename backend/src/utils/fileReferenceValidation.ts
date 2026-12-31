import { BadRequestError } from '../errors/AppError';
import { getStoredFileKey, isPublicFileKey, isStoredFile, ownsFile, withoutSignature } from './fileOwnership';

const RESUME_LINK_FIELDS = ['url', 'fileUrl', 'uri', 'path'] as const;

/**
 * Checks a picture or logo link supplied by a client. A link into our storage must point at a public
 * folder, so a private file can never be published by saving it as someone's logo.
 */
export const validateImageReference = <T>(value: T): T | string => {
  if (value === undefined || value === null || value === '') return value;
  if (typeof value !== 'string') throw new BadRequestError('Image link must be text.');
  if (value.startsWith('data:')) {
    if (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(value)) {
      throw new BadRequestError('Unsupported image. Please use PNG, JPG, WebP or GIF.');
    }
    return value;
  }
  if (!isStoredFile(value)) {
    if (!/^https?:\/\//i.test(String(value).trim())) throw new BadRequestError('Image link must be a web address.');
    return value;
  }

  const key = getStoredFileKey(value);
  if (!key || !isPublicFileKey(key)) {
    throw new BadRequestError('Image link does not point to an uploaded image.');
  }
  return withoutSignature(value);
};

/**
 * Checks a resume supplied by a client. A link into our storage must be the user's own resume, or the
 * one already saved on their profile (older records use other names).
 */
export const validateResumeReference = (value: unknown, userId: string, currentResume?: any): any => {
  if (value === undefined || value === null || value === '') return value === undefined ? undefined : null;

  let resume: any = value;
  if (typeof value === 'string') {
    try {
      resume = JSON.parse(value);
    } catch {
      resume = { url: value, name: 'Candidate_Resume.pdf' };
    }
  }
  if (!resume || typeof resume !== 'object' || Array.isArray(resume)) {
    throw new BadRequestError('Resume details are invalid.');
  }

  const currentKeys = RESUME_LINK_FIELDS
    .map((field) => getStoredFileKey(currentResume?.[field]))
    .filter((key): key is string => key !== null);

  const checked = { ...resume };
  for (const field of RESUME_LINK_FIELDS) {
    const link = checked[field];
    if (link === undefined || link === null || link === '') continue;
    if (typeof link !== 'string') throw new BadRequestError('Resume link must be text.');
    if (/^\s*(javascript|vbscript|blob):/i.test(link) || /^\s*data:(text|image\/svg)/i.test(link)) {
      throw new BadRequestError('Resume link is not allowed.');
    }
    if (link.startsWith('data:') || !isStoredFile(link)) continue;

    const key = getStoredFileKey(link);
    const isCurrent = key !== null && currentKeys.includes(key);
    if (!isCurrent && !ownsFile({ kind: 'resume', userId }, link)) {
      throw new BadRequestError('Resume link does not point to a resume you uploaded.');
    }
    checked[field] = withoutSignature(link);
  }
  return checked;
};

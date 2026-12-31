import { env } from '../config/env';

/**
 * Decides which stored files a given owner may have signed or deleted.
 *
 * File references come from database columns that users can write to, so a reference on its own proves
 * nothing. Ownership is read from the object key, which only the server chooses at upload time.
 */

export type FileOwner =
  | { kind: 'resume'; userId: string }
  | { kind: 'profileImage'; userId: string }
  | { kind: 'jobLogo'; userId: string }
  | { kind: 'adBanner'; userId: string }
  | { kind: 'platformLogo' }
  /** Access to the ticket itself must already have been checked. `userId` is null for guest tickets. */
  | { kind: 'supportTicket'; userId: string | null };

/** Folders whose contents are served publicly. Files here never need a signed link. */
export const PUBLIC_FOLDERS: ReadonlySet<string> = new Set(['profiles', 'logos', 'company_logos', 'static']);

const hasUrlScheme = (value: string): boolean => /^[a-z][a-z0-9+.-]*:/i.test(value);

const isOwnBucketHost = (hostname: string): boolean => {
  const host = hostname.toLowerCase();
  const bucket = (env.AWS_S3_BUCKET_NAME || '').toLowerCase();
  if (bucket && host.startsWith(`${bucket}.s3`) && /^\.s3([.-][a-z0-9-]+)?\.amazonaws\.com$/.test(host.slice(bucket.length))) {
    return true;
  }
  const cdnBase = (env.MEDIA_CDN_URL || '').trim();
  if (!cdnBase) return false;
  try {
    return host === new URL(cdnBase).hostname.toLowerCase();
  } catch {
    return false;
  }
};

/** True when the reference points at our own storage, whether as a full URL or as a bare object key. */
export const isStoredFile = (reference: unknown): reference is string => {
  if (typeof reference !== 'string' || !reference.trim()) return false;
  const value = reference.trim();
  if (!hasUrlScheme(value)) return true;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && isOwnBucketHost(url.hostname);
  } catch {
    return false;
  }
};

/** The object key for a reference to our own storage, or null if it is not ours or is malformed. */
export const getStoredFileKey = (reference: unknown): string | null => {
  if (!isStoredFile(reference)) return null;
  const value = reference.trim();
  let key: string;
  try {
    key = hasUrlScheme(value) ? decodeURIComponent(new URL(value).pathname) : value;
  } catch {
    return null;
  }
  key = key.replace(/^\//, '');
  const isMalformed = !key
    || /[\\\u0000-\u001f]/.test(key)
    || key.split('/').some((part) => part === '' || part === '.' || part === '..');
  return isMalformed ? null : key;
};

export const isPublicFileKey = (key: string): boolean => PUBLIC_FOLDERS.has(key.split('/')[0]);

export const supportFolderFor = (ticketUserId: string | null): string => `support/${ticketUserId || 'guest'}`;

export const ownsFileKey = (owner: FileOwner, key: string): boolean => {
  if (owner.kind === 'platformLogo') return /^static\/platform_logo_[^/]+$/.test(key);

  if (owner.kind === 'supportTicket') {
    // Uploads made before per-user folders existed carry no owner in their name.
    return key.startsWith(`${supportFolderFor(owner.userId)}/`) || /^support\/(ticket|reply)_[^/]+$/.test(key);
  }

  const { userId } = owner;
  if (!userId || !/^[A-Za-z0-9-]+$/.test(userId)) return false;
  const isFileNamed = (prefix: string) => key.startsWith(prefix) && !key.slice(prefix.length).includes('/');

  switch (owner.kind) {
    case 'resume':
      return key.startsWith(`resumes/${userId}/`) || isFileNamed(`resumes/resume_${userId}_`);
    case 'profileImage':
      return isFileNamed(`profiles/avatar_${userId}_`)
        || isFileNamed(`profiles/avatar_google_${userId}.`)
        || isFileNamed(`logos/company_logo_${userId}_`);
    case 'jobLogo':
      return isFileNamed(`company_logos/logo_${userId}_`);
    case 'adBanner':
      return isFileNamed(`static/banner_${userId}_`);
    default:
      return false;
  }
};

export const ownsFile = (owner: FileOwner, reference: unknown): boolean => {
  const key = getStoredFileKey(reference);
  return key !== null && ownsFileKey(owner, key);
};

/** Removes an expiring signature from a link to our own storage before it is saved. */
export const withoutSignature = (reference: string): string => {
  const value = reference.trim();
  if (!isStoredFile(value) || !hasUrlScheme(value)) return value;
  const url = new URL(value);
  return `${url.origin}${url.pathname}`;
};

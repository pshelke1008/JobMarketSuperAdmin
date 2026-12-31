import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env';
import { logger } from './logger';
import crypto from 'crypto';
import { BadRequestError } from '../errors/AppError';
import { downloadGooglePicture, isGooglePictureUrl } from './googlePicture';
import { UploadKind, readUpload } from './uploadTypes';
import { FileOwner, PUBLIC_FOLDERS, getStoredFileKey, isPublicFileKey, isStoredFile, ownsFileKey } from './fileOwnership';

export class S3Util {
  private static readonly clients = new Map<string, S3Client>();

  private static getCdnBaseUrl(): string {
    return (env.MEDIA_CDN_URL || '').trim().replace(/\/$/, '');
  }

  private static buildObjectUrl(bucket: string, region: string, key: string): string {
    const cleanKey = key.replace(/^\//, '');
    const topFolder = cleanKey.split('/')[0];
    const cdnBase = this.getCdnBaseUrl();
    if (cdnBase && PUBLIC_FOLDERS.has(topFolder)) {
      return `${cdnBase}/${cleanKey}`;
    }
    return `https://${bucket}.s3.${region}.amazonaws.com/${cleanKey}`;
  }

  /**
   * Rewrite direct S3 URLs for our own bucket's public folders to the CloudFront CDN URL
   * when MEDIA_CDN_URL is configured (keeps S3 private while allowing browser/mobile reads).
   */
  static toPublicUrl(urlOrKey?: string | null): string | null | undefined {
    if (!urlOrKey || typeof urlOrKey !== 'string') return urlOrKey;
    if (urlOrKey.startsWith('data:')) return urlOrKey;
    const cdnBase = this.getCdnBaseUrl();
    if (!cdnBase) return urlOrKey;
    const bucket = env.AWS_S3_BUCKET_NAME;
    if (!bucket) return urlOrKey;
    if (urlOrKey.startsWith(cdnBase)) return urlOrKey;
    if (urlOrKey.includes(`${bucket}.s3.`) && urlOrKey.includes('.amazonaws.com/')) {
      const key = this.extractKey(urlOrKey);
      const topFolder = key.split('/')[0];
      if (PUBLIC_FOLDERS.has(topFolder)) {
        return `${cdnBase}/${key}`;
      }
    }
    return urlOrKey;
  }

  private static getClient(regionOverride?: string): S3Client {
    const region = regionOverride || env.AWS_REGION || 'ap-south-1';
    const existingClient = this.clients.get(region);
    if (existingClient) return existingClient;

    const accessKeyId = env.AWS_ACCESS_KEY_ID?.trim();
    const secretAccessKey = env.AWS_SECRET_ACCESS_KEY?.trim();
    const client = accessKeyId && secretAccessKey
      ? new S3Client({
        region,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      })
      : new S3Client({ region });

    if (!accessKeyId || !secretAccessKey) {
      logger.info('AWS static credentials not set; using default credential provider chain (e.g. IAM Task Role).');
    }

    this.clients.set(region, client);
    return client;
  }

  private static getRegionFromUrl(urlOrKey: string): string | undefined {
    try {
      const hostname = new URL(urlOrKey).hostname;
      return hostname.match(/(?:^|\.)s3[.-]([a-z0-9-]+)\.amazonaws\.com$/i)?.[1];
    } catch {
      return undefined;
    }
  }

  private static getBucket(): string {
    const bucket = env.AWS_S3_BUCKET_NAME;
    if (!bucket) {
      throw new Error('AWS_S3_BUCKET_NAME is not configured in environment variables');
    }
    return bucket;
  }

  /**
   * Upload a base64 encoded image/file to S3.
   * @param base64Data Base64 string or Data URI or direct URL
   * @param folder Folder prefix in bucket (e.g. 'profiles', 'resumes', 'company_logos', 'support')
   * @param customKey Optional custom file key or identifier
   */
  static async uploadBase64(
    base64Data: string,
    folder: string,
    customKey?: string,
    kind: UploadKind = 'document'
  ): Promise<string> {
    try {
      if (!base64Data) return '';
      
      // If already a remote HTTP URL, return as is
      if (typeof base64Data === 'string' && (base64Data.startsWith('http://') || base64Data.startsWith('https://'))) {
        return base64Data;
      }

      const { buffer, contentType, extension } = readUpload(base64Data, kind);
      const client = this.getClient();
      const bucket = this.getBucket();

      // The extension always comes from the file's real type, never from the name the sender gave it.
      const filename = `${customKey ? customKey.replace(/\.[^.]*$/, '') : crypto.randomUUID()}.${extension}`;
      const key = `${folder.replace(/\/$/, '')}/${filename}`;

      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        ...(PUBLIC_FOLDERS.has(folder.replace(/\/$/, '').split('/')[0])
          ? { CacheControl: 'public, max-age=31536000, immutable' }
          : {}),
      });

      await client.send(command);

      const region = env.AWS_REGION || 'ap-south-1';
      const fileUrl = this.buildObjectUrl(bucket, region, key);
      logger.info(`Successfully uploaded file to S3: ${fileUrl}`);
      return fileUrl;
    } catch (error: any) {
      if (error instanceof BadRequestError) throw error;
      logger.error('S3 uploadBase64 error:', error);
      throw new Error(`Failed to upload to S3: ${error.message}`);
    }
  }

  /**
   * Copies a Google profile picture into our storage. Returns the Google link itself when the copy fails,
   * and null when the link is not a Google picture at all.
   */
  static async uploadGooglePicture(pictureUrl: string, userId: string): Promise<string | null> {
    if (!isGooglePictureUrl(pictureUrl)) return null;
    const picture = await downloadGooglePicture(pictureUrl);
    if (!picture) return pictureUrl;
    try {
      const bucket = this.getBucket();
      const key = `profiles/avatar_google_${userId}.${picture.extension}`;
      await this.getClient().send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: picture.buffer,
        ContentType: picture.contentType,
      }));
      return this.buildObjectUrl(bucket, env.AWS_REGION || 'ap-south-1', key);
    } catch (error: any) {
      logger.error('Failed to store Google profile picture:', error);
      return pictureUrl;
    }
  }

  /**
   * Upload an image through the shared S3 upload implementation.
   */
  static async uploadImage(base64Image: string, folder: string, customKey?: string): Promise<string> {
    return this.uploadBase64(base64Image, folder, customKey, 'image');
  }

  /**
   * Upload a generic file through the shared S3 upload implementation.
   */
  static async uploadFile(base64File: string, folder: string, customKey?: string): Promise<string> {
    return this.uploadBase64(base64File, folder, customKey);
  }

  /**
   * Delete a stored file, but only if it belongs to the given owner. Anything else is left alone.
   */
  static async deleteOwnedFile(keyOrUrl: string | null | undefined, owner: FileOwner): Promise<void> {
    const key = getStoredFileKey(keyOrUrl);
    if (!key) return;
    if (!ownsFileKey(owner, key)) {
      logger.warn(`Refused to delete a stored file that does not belong to its ${owner.kind} owner.`);
      return;
    }
    try {
      await this.getClient().send(new DeleteObjectCommand({ Bucket: this.getBucket(), Key: key }));
      logger.info(`Successfully deleted file from S3: ${key}`);
    } catch (error: any) {
      logger.error(`S3 delete failure for ${key}:`, error);
      // Non-blocking error for delete
    }
  }

  /**
   * Create a temporary download link for a private file (resume, support attachment), but only if it
   * belongs to the given owner. Returns null when it does not.
   * Inline data and links to other sites are returned unchanged, because they are not in our storage.
   */
  static async getOwnedDownloadUrl(
    keyOrUrl: string | null | undefined,
    owner: FileOwner,
    expiresInSeconds: number = 900
  ): Promise<string | null> {
    if (!keyOrUrl) return null;
    if (!isStoredFile(keyOrUrl)) return keyOrUrl;

    const key = getStoredFileKey(keyOrUrl);
    if (!key || !ownsFileKey(owner, key)) {
      logger.warn(`Refused to sign a stored file that does not belong to its ${owner.kind} owner.`);
      return null;
    }
    try {
      return await getSignedUrl(
        this.getClient(this.getRegionFromUrl(keyOrUrl)),
        new GetObjectCommand({ Bucket: this.getBucket(), Key: key }),
        { expiresIn: expiresInSeconds }
      );
    } catch (error: any) {
      logger.error('Failed to generate presigned download URL:', error);
      throw new Error(`Failed to generate download URL: ${error.message}`);
    }
  }

  /**
   * The link to show for a logo or picture. Private files are never exposed: returns '' for them.
   */
  static getPublicImageUrl(keyOrUrl: string | null | undefined): string {
    if (!keyOrUrl) return '';
    if (!isStoredFile(keyOrUrl)) return keyOrUrl;
    const key = getStoredFileKey(keyOrUrl);
    return key && isPublicFileKey(key) ? keyOrUrl : '';
  }

  /**
   * Generate a Presigned Upload URL for direct frontend client uploads.
   * The exact size is part of the signature, so S3 refuses an upload of any other size.
   */
  static async getPresignedUploadUrl(
    folder: string,
    filename: string,
    contentType: string,
    contentLength: number,
    expiresInSeconds: number = 300
  ) {
    try {
      const client = this.getClient();
      const bucket = this.getBucket();
      const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^[._-]+/, '') || 'document';
      const key = `${folder.replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/*|\/*$/g, '')}/${crypto.randomUUID()}_${safeFilename}`;

      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: contentLength,
      });

      const uploadUrl = await getSignedUrl(client, command, {
        expiresIn: expiresInSeconds,
        signableHeaders: new Set(['host', 'content-length', 'content-type']),
      });
      const region = env.AWS_REGION || 'ap-south-1';
      const fileUrl = `https://${bucket}.s3.${region}.amazonaws.com/${key}`;

      return {
        uploadUrl,
        key,
        fileUrl,
      };
    } catch (error: any) {
      logger.error('Failed to generate presigned upload URL:', error);
      throw new Error(`Failed to generate upload URL: ${error.message}`);
    }
  }

  static async objectExists(keyOrUrl: string): Promise<boolean> {
    try {
      if (!keyOrUrl || !isStoredFile(keyOrUrl)) return false;
      const client = this.getClient();
      const bucket = this.getBucket();
      const key = this.extractKey(keyOrUrl);
      if (!key) return false;
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch (error: any) {
      if (error?.name !== 'NotFound' && error?.$metadata?.httpStatusCode !== 404) {
        logger.error('Failed to verify S3 resume object:', error);
      }
      return false;
    }
  }

  static async getObjectMetadata(keyOrUrl: string): Promise<{ size: number; contentType: string } | null> {
    try {
      if (!keyOrUrl || !isStoredFile(keyOrUrl)) return null;
      const client = this.getClient();
      const result = await client.send(new HeadObjectCommand({
        Bucket: this.getBucket(),
        Key: this.extractKey(keyOrUrl),
      }));
      return {
        size: result.ContentLength || 0,
        contentType: result.ContentType || '',
      };
    } catch (error: any) {
      if (error?.name === 'NotFound' || error?.$metadata?.httpStatusCode === 404) {
        return null;
      }
      logger.error('Failed to inspect S3 object metadata:', error);
      throw error;
    }
  }

  /**
   * Extract the S3 Object Key from a full URL or relative path
   * e.g. https://bucket.s3.region.amazonaws.com/profiles/avatar.png -> profiles/avatar.png
   */
  static extractKey(urlOrKey: string): string {
    if (!urlOrKey) return '';
    try {
      if (urlOrKey.startsWith('http://') || urlOrKey.startsWith('https://')) {
        const url = new URL(urlOrKey);
        // pathname starts with '/' so remove leading slash
        return decodeURIComponent(url.pathname.replace(/^\//, ''));
      }
      return urlOrKey.replace(/^\//, '');
    } catch (e) {
      return urlOrKey;
    }
  }

  /**
   * Backward compatibility helper for extracting identifier
   */
  static extractPublicId(url: string): string | null {
    return this.extractKey(url) || null;
  }
}

import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../lib/firebase';

const mediaCache = new Map<string, string>();
const inflightFetches = new Map<string, Promise<string>>();

export function setCachedMediaDataUrl(mediaId: string, dataUrl: string): void {
  mediaCache.set(mediaId, dataUrl);
}

export function getCachedMediaSrc(src: string): string {
  if (!src.startsWith('media:')) return src;
  const mediaId = src.slice('media:'.length);
  return mediaCache.get(mediaId) || '';
}

export async function fetchResolvedMediaSrc(src: string): Promise<string> {
  if (!src.startsWith('media:')) return src;
  const mediaId = src.slice('media:'.length);
  const cached = mediaCache.get(mediaId);
  if (cached) return cached;

  const existing = inflightFetches.get(mediaId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const snap = await getDoc(doc(db, 'uploaded_media', mediaId));
      if (snap.exists()) {
        const data = snap.data() as { dataUrl?: string };
        if (typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
          mediaCache.set(mediaId, data.dataUrl);
          return data.dataUrl;
        }
      }
      return '';
    } catch {
      return '';
    } finally {
      inflightFetches.delete(mediaId);
    }
  })();

  inflightFetches.set(mediaId, task);
  return task;
}

export interface CompressedUploadResult {
  fileName: string;
  mimeType: string;
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  byteSize: number;
  orientation: 'landscape' | 'portrait' | 'square';
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export function validateMediaFile(file: File): { kind: 'image' | 'video' } {
  const mime = (file.type || '').toLowerCase();
  const isVideo = mime.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
  if (isVideo) {
    if (!ALLOWED_VIDEO_TYPES.has(mime) && !/\.(mp4|webm|mov)$/i.test(file.name)) {
      throw new Error(`Unsupported video format "${file.name}". Use MP4, WebM, or MOV.`);
    }
    if (file.size > 40 * 1024 * 1024) {
      throw new Error(`Video "${file.name}" exceeds the 40 MB limit.`);
    }
    return { kind: 'video' };
  }

  if (!ALLOWED_IMAGE_TYPES.has(mime) && !mime.startsWith('image/')) {
    throw new Error(`Unsupported file "${file.name}". Only JPEG, PNG, WebP, AVIF, MP4, WebM, or MOV files are allowed.`);
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error(`Image "${file.name}" exceeds the 20 MB limit.`);
  }
  return { kind: 'image' };
}

export async function compressLocalImageFile(
  file: File,
  maxDimension = 1600
): Promise<CompressedUploadResult> {
  validateMediaFile(file);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image file.'));
      el.src = objectUrl;
    });

    const ratio = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * ratio));
    const height = Math.max(1, Math.round(img.naturalHeight * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas unavailable for image optimization.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.86;
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    while (dataUrl.length > 520000 && quality > 0.48) {
      quality -= 0.08;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    const mimeMatch = /^data:(image\/[a-z]+);base64,/.exec(dataUrl);
    const mimeType = mimeMatch?.[1] || 'image/jpeg';
    const byteSize = Math.round((dataUrl.length * 3) / 4);
    const aspect = width / height;
    const orientation: 'landscape' | 'portrait' | 'square' =
      aspect > 1.12 ? 'landscape' : aspect < 0.9 ? 'portrait' : 'square';

    const blob = await (await fetch(dataUrl)).blob();

    return {
      fileName: file.name.slice(0, 140),
      mimeType,
      dataUrl,
      blob,
      width,
      height,
      byteSize,
      orientation,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function inspectVideoFileMetadata(file: File): Promise<{
  width: number;
  height: number;
  durationSec: number;
  orientation: 'landscape' | 'portrait' | 'square';
}> {
  if (!ALLOWED_VIDEO_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Only MP4, WebM, or MOV video files are supported.');
  }
  if (file.size > 40 * 1024 * 1024) {
    throw new Error('Video upload must be 40 MB or smaller.');
  }

  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        const w = video.videoWidth || 1280;
        const h = video.videoHeight || 720;
        const aspect = w / h;
        const orientation: 'landscape' | 'portrait' | 'square' =
          aspect > 1.12 ? 'landscape' : aspect < 0.9 ? 'portrait' : 'square';
        resolve({
          width: w,
          height: h,
          durationSec: Math.round(video.duration || 0),
          orientation,
        });
      };
      video.onerror = () => reject(new Error('Could not read selected video metadata.'));
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface MediaUploadResult {
  src: string;
  mediaType: 'image' | 'video';
  mediaId?: string;
  storagePath?: string;
  width: number;
  height: number;
  durationSec?: number;
  orientation: 'landscape' | 'portrait' | 'square';
  byteSize: number;
  previewUrl: string;
  storageTier: 'firebase_storage' | 'firestore_fallback' | 'server_upload' | 'session_cache';
}

async function uploadBlobToFirebaseStorage(
  blob: Blob,
  path: string,
  contentType: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const fileRef = storageRef(storage, path);
  const task = uploadBytesResumable(fileRef, blob, { contentType });

  return await new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      task.cancel();
      reject(new Error('Storage upload timed out.'));
    }, 35000);

    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      },
      async () => {
        window.clearTimeout(timer);
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function uploadMediaAsset(options: {
  file: File;
  adminBearerToken?: string | null;
  onProgress?: (pct: number) => void;
}): Promise<MediaUploadResult> {
  const { file, adminBearerToken, onProgress } = options;
  const isVideo = file.type.startsWith('video/');
  const safeBase = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'hotel-media';

  if (isVideo) {
    const meta = await inspectVideoFileMetadata(file);
    if (!auth.currentUser) {
      throw new Error(
        'Google / Firebase Cloud sign-in is required to upload videos to persistent Firebase Storage.'
      );
    }
    const ext = file.type === 'video/webm' ? 'webm' : 'mp4';
    const path = `hotel-media/videos/${Date.now()}-${safeBase}.${ext}`;
    const downloadUrl = await uploadBlobToFirebaseStorage(
      file,
      path,
      file.type,
      onProgress
    );
    return {
      src: downloadUrl,
      mediaType: 'video',
      storagePath: path,
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      orientation: meta.orientation,
      byteSize: file.size,
      previewUrl: downloadUrl,
      storageTier: 'firebase_storage',
    };
  }

  // Image flow: compress/optimize to WebP/JPEG first
  const compressed = await compressLocalImageFile(file);
  const mediaId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  // 1. Primary durable path: Firebase Storage if authenticated with Firebase
  if (auth.currentUser) {
    const ext = compressed.mimeType === 'image/webp' ? 'webp' : 'jpg';
    const path = `hotel-media/images/${Date.now()}-${safeBase}.${ext}`;
    try {
      const downloadUrl = await uploadBlobToFirebaseStorage(
        compressed.blob,
        path,
        compressed.mimeType,
        onProgress
      );
      return {
        src: downloadUrl,
        mediaType: 'image',
        storagePath: path,
        width: compressed.width,
        height: compressed.height,
        orientation: compressed.orientation,
        byteSize: compressed.byteSize,
        previewUrl: downloadUrl,
        storageTier: 'firebase_storage',
      };
    } catch {
      // Fall back to bounded Firestore uploaded_media document (<650KB) if Storage bucket rules/CORS deny upload
      try {
        await setDoc(doc(db, 'uploaded_media', mediaId), {
          fileName: compressed.fileName,
          mimeType: compressed.mimeType,
          dataUrl: compressed.dataUrl,
          byteSize: compressed.byteSize,
          width: compressed.width,
          height: compressed.height,
          uploadedBy: auth.currentUser.uid,
          createdAt: serverTimestamp(),
        });
        setCachedMediaDataUrl(mediaId, compressed.dataUrl);
        onProgress?.(100);
        return {
          src: `media:${mediaId}`,
          mediaType: 'image',
          mediaId,
          width: compressed.width,
          height: compressed.height,
          orientation: compressed.orientation,
          byteSize: compressed.byteSize,
          previewUrl: compressed.dataUrl,
          storageTier: 'firestore_fallback',
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `uploaded_media/${mediaId}`);
      }
    }
  }

  // 2. Server upload fallback (works via HttpOnly session cookie or Bearer token; reports ephemeral on Vercel)
  const effectiveBearer = adminBearerToken || '';

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (effectiveBearer) {
      headers.Authorization = `Bearer ${effectiveBearer}`;
    }

    const resp = await fetch('/api/admin/upload', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({
        fileName: compressed.fileName,
        dataUrl: compressed.dataUrl,
      }),
    });
    const json = (await resp.json().catch(() => null)) as
      | { ok?: boolean; url?: string; ephemeralFilesystem?: boolean; error?: string }
      | null;
    if (resp.status === 403) {
      throw new Error(json?.error || 'Your staff role is not permitted to upload media.');
    }
    if (resp.ok && json?.ok && json.url) {
      onProgress?.(100);
      return {
        src: json.url,
        mediaType: 'image',
        width: compressed.width,
        height: compressed.height,
        orientation: compressed.orientation,
        byteSize: compressed.byteSize,
        previewUrl: json.url,
        storageTier: 'server_upload',
      };
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('not permitted')) {
      throw err;
    }
    // Fall through cleanly on network/transient server errors
  }

  // 3. Session preview fallback (warn caller honestly that Cloud Sign-In is needed for durable cross-device persistence)
  setCachedMediaDataUrl(mediaId, compressed.dataUrl);
  onProgress?.(100);
  return {
    src: `media:${mediaId}`,
    mediaType: 'image',
    mediaId,
    width: compressed.width,
    height: compressed.height,
    orientation: compressed.orientation,
    byteSize: compressed.byteSize,
    previewUrl: compressed.dataUrl,
    storageTier: 'session_cache',
  };
}

export async function deleteManagedStorageAsset(storagePath?: string): Promise<void> {
  if (!storagePath || !auth.currentUser) return;
  try {
    await deleteObject(storageRef(storage, storagePath));
  } catch {
    // Ignore missing object or rule errors cleanly
  }
}

export async function uploadLocalImageAsset(options: {
  file: File;
  adminBearerToken?: string | null;
}) {
  return uploadMediaAsset(options);
}

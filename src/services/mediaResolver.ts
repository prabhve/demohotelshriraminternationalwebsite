import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';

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
  width: number;
  height: number;
  byteSize: number;
  orientation: 'landscape' | 'portrait' | 'square';
}

export async function compressLocalImageFile(
  file: File,
  maxDimension = 1440
): Promise<CompressedUploadResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid JPEG, PNG, or WebP image file.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image file must be under 15 MB before optimization.');
  }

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
      throw new Error('Browser canvas unavailable for image compression.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    // Compress gently under 480 KB so Firestore document storage stays fast and well within 1 MB bounds
    let quality = 0.84;
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    while (dataUrl.length > 520000 && quality > 0.45) {
      quality -= 0.08;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    const mimeMatch = /^data:(image\/[a-z]+);base64,/.exec(dataUrl);
    const mimeType = mimeMatch?.[1] || 'image/jpeg';
    const byteSize = Math.round((dataUrl.length * 3) / 4);
    const aspect = width / height;
    const orientation: 'landscape' | 'portrait' | 'square' =
      aspect > 1.12 ? 'landscape' : aspect < 0.9 ? 'portrait' : 'square';

    return {
      fileName: file.name.slice(0, 140),
      mimeType,
      dataUrl,
      width,
      height,
      byteSize,
      orientation,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadLocalImageAsset(options: {
  file: File;
  adminBearerToken?: string | null;
}): Promise<{
  src: string;
  mediaId?: string;
  width: number;
  height: number;
  orientation: 'landscape' | 'portrait' | 'square';
  byteSize: number;
  previewUrl: string;
}> {
  const compressed = await compressLocalImageFile(options.file);
  const mediaId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  // 1. If authenticated with Firebase Admin, store safely in Firestore uploaded_media collection
  if (auth.currentUser) {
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
      return {
        src: `media:${mediaId}`,
        mediaId,
        width: compressed.width,
        height: compressed.height,
        orientation: compressed.orientation,
        byteSize: compressed.byteSize,
        previewUrl: compressed.dataUrl,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `uploaded_media/${mediaId}`);
    }
  }

  // 2. If authenticated via server Bearer token on Express/Node, persist to /public/assets/uploads/
  if (options.adminBearerToken) {
    try {
      const resp = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${options.adminBearerToken}`,
        },
        body: JSON.stringify({
          fileName: compressed.fileName,
          dataUrl: compressed.dataUrl,
        }),
      });
      const json = (await resp.json().catch(() => null)) as
        | { ok?: boolean; url?: string; error?: string }
        | null;
      if (resp.ok && json?.ok && json.url) {
        return {
          src: json.url,
          width: compressed.width,
          height: compressed.height,
          orientation: compressed.orientation,
          byteSize: compressed.byteSize,
          previewUrl: json.url,
        };
      }
    } catch {
      // Fall through cleanly to local session preview
    }
  }

  // 3. Fallback local preview cache (works immediately in browser session)
  setCachedMediaDataUrl(mediaId, compressed.dataUrl);
  return {
    src: `media:${mediaId}`,
    mediaId,
    width: compressed.width,
    height: compressed.height,
    orientation: compressed.orientation,
    byteSize: compressed.byteSize,
    previewUrl: compressed.dataUrl,
  };
}

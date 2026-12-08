import { supabase, isSupabaseConfigured, isUuid, convertFileToWebImage } from './supabase';
import { LISTING_RULES } from '../config/listingRules';

// Supabase Storage bucket created by supabase/migrations/005_listing_media_storage.sql
export const MEDIA_BUCKET = 'listing-media';

const PHOTO_MAX_DIM = 1920; // longest side after resizing
const PHOTO_QUALITY = 0.82;
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];

const mb = (bytes) => Math.round((bytes / (1024 * 1024)) * 10) / 10;

/** Checks picked videos before upload. Returns an error message or ''. */
export function validateVideos(videoItems) {
  const maxBytes = LISTING_RULES.videoMaxMB * 1024 * 1024;
  for (const item of videoItems) {
    const file = item.file || item;
    if (file.type && !VIDEO_TYPES.includes(file.type)) {
      return `"${file.name}" isn't a supported video. Please use MP4, MOV or WebM.`;
    }
    if (file.size > maxBytes) {
      return `"${file.name}" is ${mb(file.size)} MB. Videos can be up to ${LISTING_RULES.videoMaxMB} MB each. Try a shorter clip or export at 1080p.`;
    }
  }
  return '';
}

/** Resize + compress a photo to a JPEG Blob in the browser. */
function compressPhoto(file, maxDim = PHOTO_MAX_DIM) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      const scale = Math.min(1, maxDim / Math.max(width, height));
      width = Math.round(width * scale);
      height = Math.round(height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error(`Couldn't process "${file.name}".`))),
        'image/jpeg',
        PHOTO_QUALITY
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`"${file.name}" couldn't be read as an image. Please use JPG, PNG or WebP.`));
    };
    img.src = url;
  });
}

function newBatchId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function videoExtension(file) {
  const fromName = (file.name || '').split('.').pop().toLowerCase();
  if (['mp4', 'mov', 'webm'].includes(fromName)) return fromName;
  return file.type === 'video/quicktime' ? 'mov' : file.type === 'video/webm' ? 'webm' : 'mp4';
}

/** Storage path of a file in our bucket, from its public URL (or null). */
export function storagePathFromUrl(url) {
  if (typeof url !== 'string') return null;
  const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}

/** Best-effort delete of uploaded files (e.g. when saving the listing failed). */
export async function removeListingMedia(urls = []) {
  if (!isSupabaseConfigured) return;
  const paths = urls.map(storagePathFromUrl).filter(Boolean);
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove(paths);
  if (error) console.warn('Could not remove listing media:', error.message);
}

/**
 * Uploads a new listing's photos and videos.
 * Live database: to Supabase Storage, returning public URLs.
 * Offline demo mode: photos become in-browser data URLs; videos are skipped.
 *
 * @param {{photos: Array, videos: Array, userId: string, category?: string,
 *          onProgress?: (done: number, total: number) => void}} options
 * @returns {Promise<{success: boolean, images?: string[], videos?: string[], error?: string}>}
 */
export async function uploadListingMedia({ photos, videos, userId, category = 'Residential', onProgress }) {
  const total = photos.length + videos.length;
  let done = 0;
  const tick = () => onProgress && onProgress(++done, total);

  if (!isSupabaseConfigured) {
    const images = [];
    for (const p of photos) {
      images.push(await convertFileToWebImage(p, category));
      tick();
    }
    videos.forEach(tick);
    return { success: true, images, videos: [] };
  }

  if (!isUuid(userId)) return { success: false, error: 'Please sign in to upload photos and videos.' };

  const videoError = validateVideos(videos);
  if (videoError) return { success: false, error: videoError };

  const folder = `${userId}/${newBatchId()}`;
  const bucket = supabase.storage.from(MEDIA_BUCKET);
  const uploaded = [];

  const upload = async (path, body, contentType) => {
    const { error } = await bucket.upload(path, body, { contentType, cacheControl: '31536000', upsert: false });
    if (error) throw error;
    const url = bucket.getPublicUrl(path).data.publicUrl;
    uploaded.push(url);
    tick();
    return url;
  };

  try {
    const images = [];
    // One at a time keeps memory low on phones and keeps photo order
    for (let i = 0; i < photos.length; i++) {
      const file = photos[i].file || photos[i];
      const blob = await compressPhoto(file);
      images.push(await upload(`${folder}/photo-${String(i + 1).padStart(3, '0')}.jpg`, blob, 'image/jpeg'));
    }

    const videoUrls = [];
    for (let i = 0; i < videos.length; i++) {
      const file = videos[i].file || videos[i];
      videoUrls.push(await upload(`${folder}/video-${i + 1}.${videoExtension(file)}`, file, file.type || 'video/mp4'));
    }

    return { success: true, images, videos: videoUrls };
  } catch (err) {
    await removeListingMedia(uploaded);
    const msg = String(err?.message || err);
    return {
      success: false,
      error: /exceeded the maximum allowed size|payload too large|413/i.test(msg)
        ? `A file is too large to upload (max ${LISTING_RULES.videoMaxMB} MB).`
        : /mime type|not supported/i.test(msg)
        ? 'One of the files is a type we can\'t accept. Use JPG/PNG/WebP photos and MP4/MOV/WebM videos.'
        : /row-level security|unauthorized|403/i.test(msg)
        ? 'Upload not allowed. Please sign in again and retry.'
        : `Upload failed: ${msg}`,
    };
  }
}

/**
 * Uploads one site image (agent photo, testimonial photo) for an admin.
 * Stored under <user id>/site/<folder>/ in the listing-media bucket.
 * Offline demo mode returns an in-browser data URL.
 */
export async function uploadSiteImage(file, { userId, folder = 'misc', maxDim = 800 } = {}) {
  if (!file) return { success: false, error: 'No file selected.' };
  if (!isSupabaseConfigured) {
    return { success: true, url: await convertFileToWebImage(file) };
  }
  if (!isUuid(userId)) return { success: false, error: 'Please sign in again to upload.' };
  try {
    const blob = await compressPhoto(file, maxDim);
    const path = `${userId}/site/${folder}/${newBatchId()}.jpg`;
    const bucket = supabase.storage.from(MEDIA_BUCKET);
    const { error } = await bucket.upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
    if (error) throw error;
    return { success: true, url: bucket.getPublicUrl(path).data.publicUrl };
  } catch (err) {
    return { success: false, error: `Upload failed: ${err?.message || err}` };
  }
}

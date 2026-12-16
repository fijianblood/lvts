// A photo of a house or shop for the Build Zone (and the plots out in Suva): made
// small enough to send before it leaves the phone or computer, as a JPEG data URL
// no wider or taller than 1024 px. iPhone HEIC photos are turned into JPEG first.
// The server checks it again (workers/neighbourhood/src/builds.ts cleanPhoto).
import { MAX_PHOTO_BYTES } from '../../../workers/neighbourhood/src/builds.ts';

export const PHOTO_SIDE = 1024;

export async function photoForBuild(file: File): Promise<string> {
  const { resolveImageSource } = await import('../../lib/imageSource.ts');
  const src = await resolveImageSource(file);
  try {
    const img = new Image();
    img.src = src.url;
    await img.decode();
    const w0 = img.naturalWidth || src.w, h0 = img.naturalHeight || src.h;
    const k = Math.min(1, PHOTO_SIDE / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * k));
    c.height = Math.max(1, Math.round(h0 * k));
    const g = c.getContext('2d');
    if (!g) throw new Error('no canvas');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    // lower the quality until it fits what the server takes
    const limit = Math.floor(MAX_PHOTO_BYTES / 3) * 4;
    for (const q of [0.82, 0.7, 0.58, 0.46]) {
      const url = c.toDataURL('image/jpeg', q);
      if (url.length - url.indexOf(',') - 1 <= limit) return url;
    }
    throw new Error('too big');
  } finally {
    if (src.url.startsWith('blob:')) URL.revokeObjectURL(src.url);
  }
}

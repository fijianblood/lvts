import { DESK } from '../../workers/loma/src/desk.ts';

/** A photo made small enough to send to a person at the desk, as a data address. */
export async function photoForDesk(url: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new window.Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('This image could not be opened.'));
    el.src = url;
  });
  for (const [side, quality] of [[1400, 0.8], [1100, 0.7], [800, 0.6]] as const) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= DESK.photoChars) return data;
  }
  throw new Error('This photo is too large.');
}

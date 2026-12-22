/**
 * Pictures a player sends (the Ideas board): made smaller and saved as a new JPEG in the browser, so an upload stays
 * small on a school network and nothing hidden in the original goes with it (phones write the place into photos).
 */
export interface Picture { b64: string; url: string; w: number; h: number }

const SIDE = 1280;
const BYTES = 210_000;

const toJpeg = (c: HTMLCanvasElement, q: number) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('That picture could not be made smaller.'))), 'image/jpeg', q));

export async function shrinkPicture(file: Blob): Promise<Picture> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') throw new Error('That is not a picture. Use a PNG or JPG file.');
  if (file.size > 30_000_000) throw new Error('That file is too big. Use a picture under 30 MB.');
  let im: ImageBitmap;
  try {
    im = await createImageBitmap(file);
  } catch {
    throw new Error('This browser cannot open that picture. Use a PNG or JPG file.');
  }
  try {
    if (im.width < 8 || im.height < 8) throw new Error('That picture is too small to see.');
    // Smaller steps until it fits: first a little less quality, then fewer pixels.
    for (let k = Math.min(1, SIDE / Math.max(im.width, im.height)); ; k *= 0.8) {
      const c = document.createElement('canvas');
      c.width = Math.max(8, Math.round(im.width * k));
      c.height = Math.max(8, Math.round(im.height * k));
      const g = c.getContext('2d')!;
      g.fillStyle = '#14161f'; // behind see-through pictures
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, 0, 0, c.width, c.height);
      for (const q of [0.88, 0.78, 0.66]) {
        const b = await toJpeg(c, q);
        if (b.size > BYTES) continue;
        const url = await new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.onerror = () => rej(new Error('That picture could not be read.'));
          r.readAsDataURL(b);
        });
        return { b64: url.slice(url.indexOf(',') + 1), url, w: c.width, h: c.height };
      }
    }
  } finally {
    im.close();
  }
}

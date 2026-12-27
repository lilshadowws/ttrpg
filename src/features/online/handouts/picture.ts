/** Makes pictures small enough to reach everyone quickly, also over a slow connection. */

export const PICTURE_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/avif';

/** Sharp on a full screen, and no more. */
const LONGEST_SIDE = 2_400;
/** Below this, a picture that isn't too wide or high goes out as it is. */
const SMALL = 700_000;
const LARGEST_FILE = 40 * 1024 * 1024;

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Throws with a sentence for the person when the file can't be used. */
export async function preparePicture(file: Blob): Promise<Blob> {
  if (!PICTURE_TYPES.split(',').includes(file.type))
    throw new Error('Choose a picture: PNG, JPEG, WebP, GIF or AVIF.');
  if (file.size > LARGEST_FILE) throw new Error('This picture is larger than 40 MB.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This picture can’t be opened.');
  }
  try {
    const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
    // A GIF would lose its movement.
    if ((scale === 1 && file.size <= SMALL) || (file.type === 'image/gif' && file.size <= SMALL * 8))
      return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // Browsers that can't write WebP answer with a PNG, which is far too large for a photo.
    const webp = await encode(canvas, 'image/webp', 0.86);
    const smaller = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg', 0.88);
    return smaller && (scale < 1 || smaller.size < file.size) ? smaller : file;
  } finally {
    bitmap.close();
  }
}

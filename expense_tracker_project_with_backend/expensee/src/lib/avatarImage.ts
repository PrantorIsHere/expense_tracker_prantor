/**
 * Turns a photo the user picked into a small square image for a person's avatar.
 * The center of the photo is cropped to a square and scaled down to 128 px, which
 * stays sharp up to 64 px on high-density screens and keeps the upload near 10 KB.
 */
const AVATAR_SIZE = 128;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

export const AVATAR_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image. Choose a JPG, PNG or WebP file.'));
    img.src = url;
  });
}

function canvasOf(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot resize images.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

export async function toAvatarDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file: JPG, PNG or WebP.');
  if (file.size > MAX_FILE_BYTES) throw new Error('That image is larger than 15 MB. Choose a smaller one.');

  const url = URL.createObjectURL(file);
  try {
    // Browsers apply the photo's EXIF rotation to <img>, so phone photos come out upright.
    const img = await loadImage(url);
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (!width || !height) throw new Error('Could not read that image. Choose a JPG, PNG or WebP file.');

    // Crop the center square, then halve the size step by step so the result stays sharp.
    const side = Math.min(width, height);
    let size = Math.min(side, AVATAR_SIZE * 8);
    const first = canvasOf(size);
    first.ctx.drawImage(img, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
    let current = first.canvas;
    while (size / 2 >= AVATAR_SIZE) {
      size = Math.round(size / 2);
      const next = canvasOf(size);
      next.ctx.drawImage(current, 0, 0, size, size);
      current = next.canvas;
    }

    // Final square on white, so transparent images do not turn black as JPEG.
    const final = canvasOf(AVATAR_SIZE);
    final.ctx.fillStyle = '#ffffff';
    final.ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    final.ctx.drawImage(current, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

    const webp = final.canvas.toDataURL('image/webp', 0.85);
    // Browsers that cannot encode WebP return PNG instead; JPEG is smaller for photos.
    return webp.startsWith('data:image/webp') ? webp : final.canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

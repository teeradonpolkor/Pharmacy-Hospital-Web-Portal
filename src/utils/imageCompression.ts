export const MAX_ANNOUNCEMENT_IMAGES = 4;
export const MAX_IMAGE_DATA_LENGTH = 220000; // Ensures up to 4 images stay comfortably under Firestore's 1 MiB limit

/**
 * Validates that an image URL or data URI uses a safe scheme and bounded length.
 */
export function isSafeImageUrl(rawUrl: string): boolean {
  const url = rawUrl.trim();
  if (!url || url.length > 300000) return false;

  if (url.startsWith('/assets/')) return true;

  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url)) {
    return true;
  }

  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    };
    img.src = objectUrl;
  });
}

function renderScaledDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): string {
  const ratio = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
  const height = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถประมวลผลรูปภาพบนเบราว์เซอร์ได้');
  }

  // Paint a white canvas backdrop so transparent PNGs stay clean
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL(mimeType, quality);
}

/**
 * Compresses an uploaded image file cleanly while keeping posters and QR codes crisp.
 */
export async function compressImageFile(
  file: File,
  maxLength: number = MAX_IMAGE_DATA_LENGTH
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP หรือ GIF)');
  }

  // Reject huge raw blobs > 25 MB immediately
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('ไฟล์รูปภาพมีขนาดใหญ่เกิน 25 MB');
  }

  const img = await loadImageElement(file);
  const dimensionSteps = [1400, 1150, 920, 740, 560];
  const qualitySteps = [0.88, 0.80, 0.72, 0.62, 0.50];

  // Probe whether this browser supports WebP encoding
  const testCanvas = document.createElement('canvas');
  testCanvas.width = 2;
  testCanvas.height = 2;
  const supportsWebp = testCanvas.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
  const preferredMime: 'image/webp' | 'image/jpeg' = supportsWebp ? 'image/webp' : 'image/jpeg';

  let lastDataUrl = '';
  for (const maxDim of dimensionSteps) {
    for (const quality of qualitySteps) {
      const candidate = renderScaledDataUrl(img, maxDim, preferredMime, quality);
      lastDataUrl = candidate;
      if (candidate.length <= maxLength) {
        return candidate;
      }
    }
  }

  if (lastDataUrl && lastDataUrl.length <= 295000) {
    return lastDataUrl;
  }

  throw new Error('ไม่สามารถย่อขนาดรูปภาพให้อยู่ในขีดจำกัดได้ กรุณาลองใช้รูปภาพขนาดเล็กลง');
}

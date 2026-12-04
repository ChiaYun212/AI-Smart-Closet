import { VerticalCropRange } from '../types/wardrobe';
import { normalizeCropRange } from './wardrobeLogic';

export async function readOriginalImageFileToDataUrl(
  file: File
): Promise<{ dataUrl: string; mimeType: string; width: number; height: number }> {
  if (
    file.type &&
    !file.type.startsWith('image/') &&
    !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)
  ) {
    throw new Error('不支援的檔案格式，請選擇 JPG、PNG 或 WebP 圖片檔案');
  }

  // Keep within server JSON body limit while preserving unmodified original photo bytes
  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('原始圖片檔案過大（超過 15MB），請選擇 15MB 以下的圖片檔案');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片檔案失敗'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl.startsWith('data:image/')) {
        reject(new Error('不支援的圖片格式，請選擇 JPG、PNG 或 WebP 檔案'));
        return;
      }
      const img = new Image();
      img.onerror = () =>
        reject(new Error('不支援的圖片格式，請選擇 JPG、PNG 或 WebP 檔案'));
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) {
          reject(new Error('無法讀取圖片尺寸，請選擇其他圖片檔案'));
          return;
        }
        const mimeMatch = /^data:(image\/[a-zA-Z0-9+.-]+);base64,/i.exec(dataUrl);
        resolve({
          dataUrl,
          mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

// Keep alias so existing imports stay compatible while always preserving original image bytes
export const compressImageFileToDataUrl = readOriginalImageFileToDataUrl;

export async function getImageDimensionsFromSrc(
  src: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    if (!src) {
      reject(new Error('缺少圖片來源'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => reject(new Error('無法讀取圖片尺寸'));
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error('圖片尺寸無效'));
        return;
      }
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = src;
  });
}

/**
 * Performs a pure rectangular vertical-band crop of the original image (keeping 100% original width)
 * without AI redrawing, background removal, upscaling, or appearance changes.
 * If range spans 0..1000, returns the original image source directly.
 */
export async function cropImageByVerticalRange(
  originalSrc: string,
  rawRange: VerticalCropRange
): Promise<string> {
  const range = normalizeCropRange(rawRange);
  const left = range.left ?? 0;
  const right = range.right ?? 1000;
  if (range.top <= 0 && range.bottom >= 1000 && left <= 0 && right >= 1000) {
    return originalSrc;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(originalSrc);
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) {
        resolve(originalSrc);
        return;
      }

      const sx = Math.max(0, Math.floor((left / 1000) * w));
      const ex = Math.min(w, Math.ceil((right / 1000) * w));
      const sw = Math.max(1, ex - sx);

      const sy = Math.max(0, Math.floor((range.top / 1000) * h));
      const ey = Math.min(h, Math.ceil((range.bottom / 1000) * h));
      const sh = Math.max(1, ey - sy);

      if (sx === 0 && sy === 0 && sw >= w && sh >= h) {
        resolve(originalSrc);
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(originalSrc);
        return;
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      const isPng =
        /^data:image\/png/i.test(originalSrc) || /\.png(\?|$)/i.test(originalSrc);
      const isWebp =
        /^data:image\/webp/i.test(originalSrc) || /\.webp(\?|$)/i.test(originalSrc);
      const outMime = isPng
        ? 'image/png'
        : isWebp
          ? 'image/webp'
          : 'image/jpeg';

      try {
        resolve(
          outMime === 'image/png'
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL(outMime, 0.95)
        );
      } catch {
        resolve(originalSrc);
      }
    };
    img.src = originalSrc;
  });
}

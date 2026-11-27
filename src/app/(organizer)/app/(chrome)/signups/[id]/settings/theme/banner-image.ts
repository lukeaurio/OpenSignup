import { MAX_THEME_BANNER_BYTES, stripThemeBannerMetadata } from '@/lib/theme-banner';

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type BannerImageError = 'invalidImage' | 'imageTooLarge' | 'imageProcessingFailed';

export async function bannerImage(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) throw new Error('invalidImage' satisfies BannerImageError);
  if (file.size > MAX_SOURCE_BYTES) throw new Error('imageTooLarge' satisfies BannerImageError);

  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, 1024 / bitmap.width, 512 / bitmap.height);
    let width = Math.max(1, Math.round(bitmap.width * ratio));
    let height = Math.max(1, Math.round(bitmap.height * ratio));

    for (let attempt = 0; attempt < 10; attempt++) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('imageProcessingFailed' satisfies BannerImageError);
      context.fillStyle = 'white';
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);

      for (const quality of [0.82, 0.7, 0.58, 0.46, 0.34]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', quality),
        );
        if (blob && blob.size <= MAX_THEME_BANNER_BYTES) {
          const url = stripThemeBannerMetadata(await readDataUrl(blob));
          if (url === null) throw new Error('imageProcessingFailed' satisfies BannerImageError);
          return url;
        }
      }
      width = Math.max(1, Math.round(width * 0.8));
      height = Math.max(1, Math.round(height * 0.8));
    }
    throw new Error('imageTooLarge' satisfies BannerImageError);
  } catch (error) {
    if (error instanceof Error && error.message === 'imageTooLarge') throw error;
    throw new Error('imageProcessingFailed' satisfies BannerImageError);
  } finally {
    bitmap?.close();
  }
}

function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

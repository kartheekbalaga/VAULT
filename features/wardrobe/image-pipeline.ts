export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_RAW_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB raw input guard
export const MAX_COMPRESSED_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB bucket limit
export const MAX_PHOTOS_PER_ITEM = 6;
export const FULL_IMAGE_MAX_EDGE = 1400;
export const THUMB_IMAGE_MAX_EDGE = 480;

export interface ImageValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImageFile(
  file: Pick<File, 'type' | 'size' | 'name'>,
): ImageValidationResult {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as AllowedImageMimeType)) {
    return {
      valid: false,
      error: `"${file.name}" is not a supported format. Please upload JPG, PNG, or WebP images.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: `"${file.name}" appears to be empty.`,
    };
  }

  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `"${file.name}" (${mb} MB) exceeds the 10 MB upload limit. Choose a smaller photo.`,
    };
  }

  return { valid: true };
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: maxEdge, height: maxEdge };
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width, height };
  }
  const ratio = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export interface PreparedWardrobePhoto {
  fullBlob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  mimeType: AllowedImageMimeType;
  previewUrl: string;
  fileName: string;
}

async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: AllowedImageMimeType,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        // Fallback to JPEG if browser lacks WebP encoder
        canvas.toBlob(
          (fallbackBlob) => {
            if (fallbackBlob) resolve(fallbackBlob);
            else reject(new Error('Failed to encode compressed photo.'));
          },
          'image/jpeg',
          quality,
        );
      },
      mimeType,
      quality,
    );
  });
}

export async function prepareWardrobePhoto(file: File): Promise<PreparedWardrobePhoto> {
  const check = validateImageFile(file);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not read "${file.name}".`));
      el.src = objectUrl;
    });

    const fullSize = computeScaledDimensions(
      img.naturalWidth,
      img.naturalHeight,
      FULL_IMAGE_MAX_EDGE,
    );
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = fullSize.width;
    fullCanvas.height = fullSize.height;
    const fullCtx = fullCanvas.getContext('2d');
    if (!fullCtx) throw new Error('Canvas 2D context is unavailable.');
    fullCtx.drawImage(img, 0, 0, fullSize.width, fullSize.height);

    const thumbSize = computeScaledDimensions(
      img.naturalWidth,
      img.naturalHeight,
      THUMB_IMAGE_MAX_EDGE,
    );
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbSize.width;
    thumbCanvas.height = thumbSize.height;
    const thumbCtx = thumbCanvas.getContext('2d');
    if (!thumbCtx) throw new Error('Canvas 2D context is unavailable.');
    thumbCtx.drawImage(img, 0, 0, thumbSize.width, thumbSize.height);

    const fullBlob = await canvasToBlob(fullCanvas, 'image/webp', 0.84);
    const thumbBlob = await canvasToBlob(thumbCanvas, 'image/webp', 0.78);

    if (fullBlob.size > MAX_COMPRESSED_UPLOAD_BYTES) {
      throw new Error(`Compressed image still exceeds 5 MB limit for "${file.name}".`);
    }

    const encodedType =
      fullBlob.type === 'image/png' || fullBlob.type === 'image/jpeg'
        ? fullBlob.type
        : 'image/webp';

    const previewUrl = URL.createObjectURL(thumbBlob);

    return {
      fullBlob,
      thumbBlob,
      width: fullSize.width,
      height: fullSize.height,
      mimeType: encodedType,
      previewUrl,
      fileName: file.name,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

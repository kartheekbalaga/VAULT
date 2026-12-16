import { FASHION_COLORS } from './constants';

export interface DominantColorExtraction {
  primaryColor: string;
  secondaryColor: string | null;
}

export function matchNearestFashionColor(r: number, g: number, b: number): string {
  let bestName = FASHION_COLORS[0].name;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const option of FASHION_COLORS) {
    const [cr, cg, cb] = option.rgb;
    const dr = r - cr;
    const dg = g - cg;
    const db = b - cb;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDistance) {
      bestDistance = dist;
      bestName = option.name;
    }
  }

  return bestName;
}

export function extractTopColorsFromPixels(
  rgba: Uint8ClampedArray | number[],
): DominantColorExtraction | null {
  const counts = new Map<string, number>();

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];

    // Skip transparent pixels
    if (a < 128) continue;

    const matched = matchNearestFashionColor(r, g, b);
    counts.set(matched, (counts.get(matched) ?? 0) + 1);
  }

  if (counts.size === 0) return null;

  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const primaryColor = ranked[0][0];

  const totalPixels = ranked.reduce((acc, [, n]) => acc + n, 0);
  const secondaryEntry = ranked[1];
  const secondaryColor =
    secondaryEntry && secondaryEntry[1] / totalPixels >= 0.14 ? secondaryEntry[0] : null;

  return { primaryColor, secondaryColor };
}

export async function extractDominantColorsFromFile(
  file: Blob,
): Promise<DominantColorExtraction | null> {
  if (typeof document === 'undefined') return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image for color extraction.'));
      el.src = objectUrl;
    });

    const sampleSize = 24;
    const canvas = document.createElement('canvas');
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);
    return extractTopColorsFromPixels(data);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

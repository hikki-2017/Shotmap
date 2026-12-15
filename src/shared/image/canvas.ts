/** 画像まわりの小さな道具（ブラウザのcanvasを使う） */

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

export function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new Error('この端末では画像を処理できません');
  return g;
}

/** ファイルを画像として読み込む。写真の回転情報（EXIFのOrientation）は反映する */
export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('画像を読み込めませんでした。JPGかPNGの画像を選んでください');
  }
}

export function canvasToBlob(c: HTMLCanvasElement, type = 'image/jpeg', quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) => {
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('画像を保存できませんでした'))), type, quality);
  });
}

type Drawable = ImageBitmap | HTMLCanvasElement | HTMLImageElement;

function sizeOf(src: Drawable): { w: number; h: number } {
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight };
  return { w: src.width, h: src.height };
}

/** 長辺を maxLong px 以下に縮めてJPEGにする（白背景） */
export async function resizeToJpeg(
  src: Drawable,
  maxLong: number,
  quality = 0.85,
): Promise<{ blob: Blob; width: number; height: number }> {
  const { w, h } = sizeOf(src);
  const s = Math.min(1, maxLong / Math.max(w, h));
  const c = createCanvas(w * s, h * s);
  const g = context2d(c);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return { blob: await canvasToBlob(c, 'image/jpeg', quality), width: c.width, height: c.height };
}

/** URLから画像を読み込む（報告書の描画用） */
export function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('画像を読み込めませんでした'));
    img.src = url;
  });
}

/** ファイルの種類から拡張子を決める */
export function extensionOf(blob: Blob): string {
  switch (blob.type) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/heic':
      return 'heic';
    default:
      return 'jpg';
  }
}

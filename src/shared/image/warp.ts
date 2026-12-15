import { correctionMatrix, invertMatrix3, type Point } from '../geometry';
import { context2d, createCanvas } from './canvas';

/** 処理する元の写真の長辺の上限（大きすぎる写真はここまで縮めてから補正する） */
const MAX_SOURCE = 3600;

/**
 * 紙の図面の写真を、四隅をもとに真上から見た形に補正する（射影変換）。
 * corners は元の写真（回転を反映した後）のpxで、左上、右上、右下、左下の順。
 */
export function warpToRectangle(
  source: ImageBitmap | HTMLCanvasElement,
  corners: readonly Point[],
  width: number,
  height: number,
): HTMLCanvasElement {
  const s = Math.min(1, MAX_SOURCE / Math.max(source.width, source.height));
  const sw = Math.max(1, Math.round(source.width * s));
  const sh = Math.max(1, Math.round(source.height * s));
  const srcCanvas = createCanvas(sw, sh);
  const sg = context2d(srcCanvas);
  sg.drawImage(source, 0, 0, sw, sh);
  const src = sg.getImageData(0, 0, sw, sh).data;

  const scaled = corners.map((p) => ({ x: p.x * s, y: p.y * s }));
  // 補正後の点 → 元の写真の点
  const inv = invertMatrix3(correctionMatrix(scaled, width, height));
  const [a, b, c, d, e, f, g, h, i] = inv;

  const out = createCanvas(width, height);
  const og = context2d(out);
  const img = og.createImageData(width, height);
  const dst = img.data;

  for (let y = 0; y < height; y++) {
    const yy = y + 0.5;
    for (let x = 0; x < width; x++) {
      const xx = x + 0.5;
      const w = g * xx + h * yy + i;
      const sx = (a * xx + b * yy + c) / w - 0.5;
      const sy = (d * xx + e * yy + f) / w - 0.5;
      const o = (y * width + x) * 4;
      if (sx < 0 || sy < 0 || sx > sw - 1 || sy > sh - 1) {
        dst[o] = 255;
        dst[o + 1] = 255;
        dst[o + 2] = 255;
        dst[o + 3] = 255;
        continue;
      }
      // 双線形補間
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(x0 + 1, sw - 1);
      const y1 = Math.min(y0 + 1, sh - 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const p00 = (y0 * sw + x0) * 4;
      const p10 = (y0 * sw + x1) * 4;
      const p01 = (y1 * sw + x0) * 4;
      const p11 = (y1 * sw + x1) * 4;
      for (let k = 0; k < 3; k++) {
        const top = src[p00 + k] * (1 - fx) + src[p10 + k] * fx;
        const bottom = src[p01 + k] * (1 - fx) + src[p11 + k] * fx;
        dst[o + k] = top * (1 - fy) + bottom * fy;
      }
      dst[o + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

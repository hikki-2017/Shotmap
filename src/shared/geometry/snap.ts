import type { Point } from './types';

/**
 * タップした点の近くに撮影予定地点があれば、その地点に吸着させる。
 * radius は画像のpxで渡す（画面上の指の太さを、表示の倍率で画像のpxに直してから渡す）。
 */
export function snapToNearest<T extends Point>(tap: Point, candidates: readonly T[], radius: number): T | null {
  let best: T | null = null;
  let bestD = radius;
  for (const c of candidates) {
    const d = Math.hypot(c.x - tap.x, c.y - tap.y);
    if (d <= bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/** 点が画像の範囲内か（spec.md 8章：撮影地点が図面の画像の範囲内にあること） */
export function isInsideImage(p: Point, width: number, height: number): boolean {
  return p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height;
}

import { GeometryError, isFinitePoint, type Point } from './types';

/** 3x3の射影変換行列（行優先、最後の要素は1） */
export type Matrix3 = readonly [number, number, number, number, number, number, number, number, number];

/** 四隅。左上、右上、右下、左下の順（spec.md の plans.corners と同じ） */
export type Quad = readonly [Point, Point, Point, Point];

const EPS = 1e-10;

/** 連立一次方程式 A x = b をガウスの消去法（部分ピボット）で解く */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    }
    if (Math.abs(m[pivot][col]) < EPS) {
      throw new GeometryError('四隅の形から補正を計算できません。四隅を置き直してください');
    }
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** 4点の対応（src[i] → dst[i]）から射影変換行列を求める */
export function computeHomography(src: Quad, dst: Quad): Matrix3 {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solveLinear(a, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

/** 行列で点を移す */
export function applyHomography(m: Matrix3, p: Point): Point {
  const w = m[6] * p.x + m[7] * p.y + m[8];
  if (Math.abs(w) < EPS) throw new GeometryError('この点は変換できません');
  return {
    x: (m[0] * p.x + m[1] * p.y + m[2]) / w,
    y: (m[3] * p.x + m[4] * p.y + m[5]) / w,
  };
}

/** 逆行列 */
export function invertMatrix3(m: Matrix3): Matrix3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < EPS) throw new GeometryError('逆変換を計算できません');
  const inv = [
    A, -(b * i - c * h), b * f - c * e,
    B, a * i - c * g, -(a * f - c * d),
    C, -(a * h - b * g), a * e - b * d,
  ].map((v) => v / det);
  const k = inv[8];
  return [inv[0] / k, inv[1] / k, inv[2] / k, inv[3] / k, inv[4] / k, inv[5] / k, inv[6] / k, inv[7] / k, 1];
}

/** 四角形の面積（符号つき。左上→右上→右下→左下の順なら正） */
function signedArea(q: Quad): number {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i];
    const n = q[(i + 1) % 4];
    s += p.x * n.y - n.x * p.y;
  }
  return s / 2;
}

/**
 * 四隅が補正に使える形か確かめる。
 * - 4点とも数値である
 * - 左上、右上、右下、左下の順に並んでいる（ねじれていない、凸の四角形）
 * - つぶれていない（面積が minArea より大きい）
 */
export function validateQuad(q: readonly Point[], minArea = 400): Quad {
  if (q.length !== 4) throw new GeometryError('四隅は4点が必要です');
  if (!q.every(isFinitePoint)) throw new GeometryError('四隅の位置が正しくありません');
  const quad: Quad = [q[0], q[1], q[2], q[3]];
  for (let i = 0; i < 4; i++) {
    const p0 = quad[i];
    const p1 = quad[(i + 1) % 4];
    const p2 = quad[(i + 2) % 4];
    const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
    if (cross <= 0) {
      throw new GeometryError('四隅の形がつぶれているか、順番が違います。左上、右上、右下、左下の順に置いてください');
    }
  }
  if (signedArea(quad) <= minArea) {
    throw new GeometryError('四隅が小さすぎます。図面の紙の角に置いてください');
  }
  return quad;
}

/** 用紙の比率の選び方 */
export type PaperRatio =
  | { kind: 'a_portrait' } // A判 縦（短辺:長辺 = 1:√2）
  | { kind: 'a_landscape' } // A判 横
  | { kind: 'from_corners' } // 四隅の形から推定（A判以外）
  | { kind: 'custom'; width: number; height: number };

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 補正後の画像の大きさを決める。長辺を longSide px にそろえる */
export function correctedSize(q: Quad, ratio: PaperRatio, longSide = 2000): { width: number; height: number } {
  let wOverH: number;
  switch (ratio.kind) {
    case 'a_portrait':
      wOverH = 1 / Math.SQRT2;
      break;
    case 'a_landscape':
      wOverH = Math.SQRT2;
      break;
    case 'custom':
      if (!(ratio.width > 0 && ratio.height > 0)) throw new GeometryError('用紙の縦横を正しく入れてください');
      wOverH = ratio.width / ratio.height;
      break;
    case 'from_corners': {
      const w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
      const h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
      if (w <= 0 || h <= 0) throw new GeometryError('四隅の形から用紙の比率を出せません');
      wOverH = w / h;
      break;
    }
  }
  if (wOverH >= 1) return { width: longSide, height: Math.round(longSide / wOverH) };
  return { width: Math.round(longSide * wOverH), height: longSide };
}

/** 補正後の画像の四隅（左上、右上、右下、左下） */
export function rectQuad(width: number, height: number): Quad {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
}

/** 元の写真の四隅 → 補正後の長方形 への変換行列 */
export function correctionMatrix(corners: readonly Point[], width: number, height: number): Matrix3 {
  const q = validateQuad(corners);
  return computeHomography(q, rectQuad(width, height));
}

/** 画像上の点（px）。左上が原点、右が+x、下が+y */
export type Point = { x: number; y: number };

/** 実寸の点（mm） */
export type MmPoint = { xMm: number; yMm: number };

/** 図形の計算でできない入力が来たときのエラー。画面にそのまま出せる日本語のメッセージを持つ */
export class GeometryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeometryError';
  }
}

export function isFinitePoint(p: Point): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}

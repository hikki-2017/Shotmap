import { GeometryError, isFinitePoint, type MmPoint, type Point } from './types';

/**
 * 基準点2つから作る、画像（px）⇔ 実寸（mm）の変換。
 *
 * 実寸の座標は「右が+X、上が+Y」として扱う（図面の通り芯の一般的な向き）。
 * 画像は下が+yなので、計算の中でyの向きを反転する。
 * 回転と拡大縮小と平行移動だけを扱い、ゆがみは扱わない（ゆがみは四隅の補正で取る）。
 */
export type Calibration = {
  toMm(p: Point): MmPoint;
  toPx(mm: MmPoint): Point;
  /** 1pxあたりのmm */
  mmPerPx: number;
};

export type CalibrationPoint = { px: Point; mm: MmPoint };

type Complex = { re: number; im: number };
const mul = (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
function div(a: Complex, b: Complex): Complex {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}

// 画像の点を、上が+の向きの複素数にする
const fromPx = (p: Point): Complex => ({ re: p.x, im: -p.y });
const toPxPoint = (c: Complex): Point => ({ x: c.re, y: -c.im });
const fromMm = (m: MmPoint): Complex => ({ re: m.xMm, im: m.yMm });
const toMmPoint = (c: Complex): MmPoint => ({ xMm: c.re, yMm: c.im });

export function makeCalibration(a: CalibrationPoint, b: CalibrationPoint): Calibration {
  const nums = [a.px.x, a.px.y, b.px.x, b.px.y, a.mm.xMm, a.mm.yMm, b.mm.xMm, b.mm.yMm];
  if (!nums.every(Number.isFinite) || !isFinitePoint(a.px) || !isFinitePoint(b.px)) {
    throw new GeometryError('基準点の値が正しくありません');
  }
  const dp = sub(fromPx(b.px), fromPx(a.px));
  if (Math.hypot(dp.re, dp.im) < 1) throw new GeometryError('基準点1と基準点2が同じ位置です。離れた場所に置いてください');
  const dm = sub(fromMm(b.mm), fromMm(a.mm));
  if (Math.hypot(dm.re, dm.im) < 1e-6) throw new GeometryError('基準点1と基準点2の実寸が同じです');

  const scale = div(dm, dp); // 回転と拡大縮小
  const offset = sub(fromMm(a.mm), mul(scale, fromPx(a.px)));

  return {
    toMm: (p) => toMmPoint(add(mul(scale, fromPx(p)), offset)),
    toPx: (m) => toPxPoint(div(sub(fromMm(m), offset), scale)),
    mmPerPx: Math.hypot(scale.re, scale.im),
  };
}

/** plans の cal_* 列の形（DBの行をそのまま渡せるようにする） */
export type PlanCalibrationColumns = {
  cal_a_x: number | null;
  cal_a_y: number | null;
  cal_a_x_mm: number | null;
  cal_a_y_mm: number | null;
  cal_b_x: number | null;
  cal_b_y: number | null;
  cal_b_x_mm: number | null;
  cal_b_y_mm: number | null;
};

/** 図面の基準点の列から変換を作る。未設定なら null */
export function calibrationFromColumns(c: PlanCalibrationColumns): Calibration | null {
  if (
    c.cal_a_x === null || c.cal_a_y === null || c.cal_a_x_mm === null || c.cal_a_y_mm === null ||
    c.cal_b_x === null || c.cal_b_y === null || c.cal_b_x_mm === null || c.cal_b_y_mm === null
  ) {
    return null;
  }
  return makeCalibration(
    { px: { x: c.cal_a_x, y: c.cal_a_y }, mm: { xMm: c.cal_a_x_mm, yMm: c.cal_a_y_mm } },
    { px: { x: c.cal_b_x, y: c.cal_b_y }, mm: { xMm: c.cal_b_x_mm, yMm: c.cal_b_y_mm } },
  );
}

/** mm を m の表示にする（例：5480 → "5.48"） */
export function mmToMeterText(mm: number): string {
  return (mm / 1000).toFixed(2);
}

/** 実寸の目安の表示（例：「X 5.48 m・Y 3.20 m（目安）」） */
export function formatMmPoint(m: MmPoint): string {
  return `X ${mmToMeterText(m.xMm)} m・Y ${mmToMeterText(m.yMm)} m（目安）`;
}

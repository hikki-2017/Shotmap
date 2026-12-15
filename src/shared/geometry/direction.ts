import { GeometryError, type Point } from './types';

/**
 * 向きの決まり（AGENTS.md 7章）
 * - 北=0、東=90の時計回り。0以上360未満
 * - 未設定は null（0は北なので「未設定」の意味に使わない）
 */

/** 角度を0以上360未満にそろえる */
export function normalizeDeg(deg: number): number {
  if (!Number.isFinite(deg)) throw new GeometryError('向きが数値ではありません');
  const r = deg % 360;
  const n = r < 0 ? r + 360 : r;
  // 浮動小数の誤差で360ちょうどになった場合と、-0 を0にする
  return n >= 360 || Object.is(n, -0) ? 0 : n;
}

/** 図面上の矢印の角度（図面の上=0、右=90）。direction_deg - north_deg */
export function arrowAngleOnPlan(directionDeg: number, northDeg: number): number {
  return normalizeDeg(normalizeDeg(directionDeg) - normalizeDeg(northDeg));
}

/** 図面上の矢印の向きの単位ベクトル（画像の座標：右が+x、下が+y） */
export function arrowVector(directionDeg: number, northDeg: number): Point {
  const rad = (arrowAngleOnPlan(directionDeg, northDeg) * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

const NAMES_8 = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'] as const;

/** 8方位の名前（例：90 → 「東」） */
export function directionName(deg: number): string {
  const n = normalizeDeg(deg);
  return NAMES_8[Math.round(n / 45) % 8];
}

/** 表示用（例：「東（90°）」）。未設定なら「向き未設定」 */
export function formatDirection(deg: number | null): string {
  if (deg === null) return '向き未設定';
  const n = normalizeDeg(deg);
  return `${directionName(n)}（${Math.round(n)}°）`;
}

/** 手で選べる8方位 */
export const DIRECTION_CHOICES: ReadonlyArray<{ name: string; deg: number }> = NAMES_8.map((name, i) => ({
  name,
  deg: i * 45,
}));

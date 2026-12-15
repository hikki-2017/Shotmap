import { arrowVector, calibrationFromColumns, formatMmPoint, type Point } from '../geometry';
import type { Photo, Plan, ShotPoint } from '../types';
import type { PlanArrow } from './PlanView';

/** 地点の実寸の目安（基準点が未設定なら null） */
export function approxPosition(plan: Plan, p: Point): string | null {
  try {
    const cal = calibrationFromColumns(plan);
    return cal ? formatMmPoint(cal.toMm(p)) : null;
  } catch {
    return null;
  }
}

/** 写真の向きの矢印（向きが未設定なら null） */
export function photoArrow(plan: Plan, point: ShotPoint, photo: Pick<Photo, 'direction_deg'>): PlanArrow | null {
  if (photo.direction_deg === null) return null;
  return { x: point.x, y: point.y, vector: arrowVector(photo.direction_deg, plan.north_deg) };
}

/** 地点ごとの写真の枚数 */
export function countByPoint(photos: Photo[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of photos) if (p.shot_point_id) m.set(p.shot_point_id, (m.get(p.shot_point_id) ?? 0) + 1);
  return m;
}

/** 予定地点の番号（1から）。予定地点でなければ「・」 */
export function pointLabel(points: ShotPoint[], point: ShotPoint): string {
  if (!point.planned) return '・';
  return String(points.filter((p) => p.planned && p.plan_id === point.plan_id).findIndex((p) => p.id === point.id) + 1);
}

/** 新しい地点の名前の候補 */
export function suggestPointName(plan: Plan, points: ShotPoint[], p: Point): string {
  const pos = approxPosition(plan, p);
  if (pos) return pos.replace('（目安）', '').replace(/ m/g, 'm') + ' 付近';
  return `地点${points.filter((q) => q.plan_id === plan.id).length + 1}`;
}

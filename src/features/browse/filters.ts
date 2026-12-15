import type { Label, Photo, Plan, ShotPoint } from '../../shared/types';
import { localDateKey } from '../../shared/ui/format';

export type Filters = {
  keyword: string;
  floor: string; // '' なら すべて
  label: Label | ''; // '' なら すべて
  date: string; // 'YYYY-MM-DD'、'' なら すべて
  pointId: string | null;
};

export const emptyFilters: Filters = { keyword: '', floor: '', label: '', date: '', pointId: null };

/** 検索：キーワード（メモ・地点名・図面名・ラベル）、階、ラベル、撮影日、地点 */
export function filterPhotos(photos: Photo[], points: ShotPoint[], plans: Plan[], f: Filters): Photo[] {
  const pointById = new Map(points.map((p) => [p.id, p]));
  const planById = new Map(plans.map((p) => [p.id, p]));
  const kw = f.keyword.trim().toLowerCase();
  return photos.filter((ph) => {
    const point = ph.shot_point_id ? pointById.get(ph.shot_point_id) : undefined;
    const plan = point ? planById.get(point.plan_id) : undefined;
    if (f.pointId && ph.shot_point_id !== f.pointId) return false;
    if (f.floor && plan?.floor !== f.floor) return false;
    if (f.label && ph.label !== f.label) return false;
    if (f.date && localDateKey(ph.taken_at) !== f.date) return false;
    if (kw) {
      const text = [ph.memo, point?.name ?? '未分類', plan?.name ?? '', ph.label ?? ''].join(' ').toLowerCase();
      if (!text.includes(kw)) return false;
    }
    return true;
  });
}

export function hasFilter(f: Filters): boolean {
  return f.keyword !== '' || f.floor !== '' || f.label !== '' || f.date !== '' || f.pointId !== null;
}

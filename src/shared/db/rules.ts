import { isInsideImage, normalizeDeg, validateQuad, type Point } from '../geometry';
import { cornersSchema, firstIssueMessage, type Photo, type Plan, type Report } from '../types';
import { RepoError, type PhotoPatch, type PlanPatch } from './repo';

/**
 * どちらの保存先でも同じに守る決まり（spec.md 2章・5章・8章）。
 * DBでは防げないものを、ここで確かめる。
 */

export const paths = {
  planOriginal: (siteId: string, planId: string, ext: string) =>
    `${siteId}/${planId}/original-${crypto.randomUUID()}.${ext}`,
  planCorrected: (siteId: string, planId: string) => `${siteId}/${planId}/corrected-${crypto.randomUUID()}.jpg`,
  photoImage: (siteId: string, photoId: string) => `${siteId}/${photoId}/image.jpg`,
  photoThumb: (siteId: string, photoId: string) => `${siteId}/${photoId}/thumb.jpg`,
};

/** 四隅が4つの {x, y} で、四角形としてつぶれていないこと */
export function checkCorners(corners: Point[]): Point[] {
  const parsed = cornersSchema.safeParse(corners);
  if (!parsed.success) throw new RepoError(firstIssueMessage(parsed.error));
  try {
    validateQuad(parsed.data);
  } catch (e) {
    throw new RepoError(e instanceof Error ? e.message : '四隅の形が正しくありません', { cause: e });
  }
  return parsed.data;
}

/** 撮影地点が図面の画像の範囲内にあること */
export function checkInside(plan: Plan, p: Point): void {
  if (!isInsideImage(p, plan.width, plan.height)) throw new RepoError('地点が図面の外にあります');
}

/** 基準点の8列は、すべて入っているか、すべて空か */
export function checkCalibration(merged: Plan): void {
  const vals = [
    merged.cal_a_x, merged.cal_a_y, merged.cal_a_x_mm, merged.cal_a_y_mm,
    merged.cal_b_x, merged.cal_b_y, merged.cal_b_x_mm, merged.cal_b_y_mm,
  ];
  const filled = vals.filter((v) => v !== null).length;
  if (filled !== 0 && filled !== 8) throw new RepoError('基準点は2つとも、位置と実寸をすべて入れてください');
  if (filled === 8) {
    const samePos = merged.cal_a_x === merged.cal_b_x && merged.cal_a_y === merged.cal_b_y;
    const sameMm = merged.cal_a_x_mm === merged.cal_b_x_mm && merged.cal_a_y_mm === merged.cal_b_y_mm;
    if (samePos) throw new RepoError('基準点1と基準点2が同じ位置です');
    if (sameMm) throw new RepoError('基準点1と基準点2の実寸が同じです');
  }
}

export function applyPlanPatch(plan: Plan, patch: PlanPatch): Plan {
  const merged: Plan = { ...plan, ...patch };
  if (patch.north_deg !== undefined) merged.north_deg = normalizeDeg(patch.north_deg);
  if (!merged.name.trim()) throw new RepoError('図面の名前を入れてください');
  if (!merged.floor.trim()) throw new RepoError('階を入れてください');
  checkCalibration(merged);
  return merged;
}

/** 向きと、向きの出どころは、両方入っているか両方空か */
export function checkDirectionPair(deg: number | null, source: string | null): void {
  if ((deg === null) !== (source === null)) throw new RepoError('向きと、向きの出どころがそろっていません');
  if (deg !== null && !(deg >= 0 && deg < 360)) throw new RepoError('向きは0以上360未満にしてください');
}

export function applyPhotoPatch(photo: Photo, patch: PhotoPatch): Photo {
  const merged: Photo = { ...photo, ...patch };
  checkDirectionPair(merged.direction_deg, merged.direction_source);
  return merged;
}

/** 報告書に入れる写真に撮影地点があり、報告書と同じ現場であること。同じ写真は1回だけ */
export function checkReportPhotos(report: Report, photos: Photo[]): void {
  const seen = new Set<string>();
  for (const p of photos) {
    if (p.shot_point_id === null) throw new RepoError('未分類の写真は報告書に入れられません。先に場所を決めてください');
    if (p.site_id !== report.site_id) throw new RepoError('別の現場の写真は入れられません');
    if (seen.has(p.id)) throw new RepoError('同じ写真は1回だけ入れられます');
    seen.add(p.id);
  }
}

let lastNow = 0;

/**
 * いまの時刻。続けて作った行の並び順がくずれないよう、同じミリ秒にならないようにする
 * （お試しモードでは created_at の順に並べるため）
 */
export function nowIso(): string {
  const t = Math.max(Date.now(), lastNow + 1);
  lastNow = t;
  return new Date(t).toISOString();
}

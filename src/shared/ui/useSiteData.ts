import { repo } from '../db';
import type { Photo, Plan, ShotPoint } from '../types';
import { useAsync } from './useAsync';

export type SiteData = { plans: Plan[]; points: ShotPoint[]; photos: Photo[] };

/** 現場の図面・地点・写真をまとめて読む */
export function useSiteData(siteId: string, key = '') {
  return useAsync<SiteData>(async () => {
    const [plans, points, photos] = await Promise.all([repo.listPlans(siteId), repo.listShotPoints(siteId), repo.listPhotos(siteId)]);
    return { plans, points, photos };
  }, `${siteId}:${key}`);
}

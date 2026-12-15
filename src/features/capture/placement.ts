import { repo } from '../../shared/db';
import { shotPointNameSchema, firstIssueMessage, type Plan } from '../../shared/types';
import type { Placement } from './PointPicker';

/** 場所の選び方から、撮影地点のidを決める。新しい地点なら作る（予定外の地点として） */
export async function resolvePlacement(plan: Plan, placement: Placement): Promise<string> {
  if (placement.kind === 'existing') return placement.pointId;
  const name = shotPointNameSchema.safeParse(placement.name);
  if (!name.success) throw new Error(firstIssueMessage(name.error));
  const sp = await repo.createShotPoint(plan, { name: name.data, x: placement.x, y: placement.y, planned: false });
  return sp.id;
}

const LAST_PLAN_KEY = 'shotmap.capturePlanId';

export function readLastPlanId(): string | null {
  try {
    return localStorage.getItem(LAST_PLAN_KEY);
  } catch {
    return null;
  }
}

export function writeLastPlanId(id: string): void {
  try {
    localStorage.setItem(LAST_PLAN_KEY, id);
  } catch {
    // 覚えておけなくても、撮影はできる
  }
}

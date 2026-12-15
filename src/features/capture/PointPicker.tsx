import { snapToNearest, arrowVector, type Point } from '../../shared/geometry';
import type { Plan, ShotPoint } from '../../shared/types';
import { Field, inputClass } from '../../shared/ui/Field';
import { approxPosition, pointLabel, suggestPointName } from '../../shared/ui/planHelpers';
import { PlanView, type PlanArrow, type PlanPin } from '../../shared/ui/PlanView';

/** 写真の場所：既存の地点を選ぶか、新しい地点を置く */
export type Placement = { kind: 'existing'; pointId: string } | { kind: 'new'; x: number; y: number; name: string };

type Props = {
  plan: Plan;
  points: ShotPoint[];
  imageUrl: string;
  value: Placement | null;
  onChange: (v: Placement | null) => void;
  directionDeg: number | null;
  counts?: Map<string, number>;
};

/** 指の太さ（画面のpx）。この範囲に撮影予定地点があれば吸着する */
const SNAP_SCREEN_PX = 28;

/** 図面をタップして、写真の場所を決める。近くに地点があれば吸着する */
export function PointPicker({ plan, points, imageUrl, value, onChange, directionDeg, counts }: Props) {
  const planPoints = points.filter((p) => p.plan_id === plan.id);

  const onTap = (p: Point, k: number) => {
    // 予定地点を優先して吸着し、なければ予定外の地点にも吸着する
    const near =
      snapToNearest(p, planPoints.filter((q) => q.planned), SNAP_SCREEN_PX * k) ??
      snapToNearest(p, planPoints.filter((q) => !q.planned), SNAP_SCREEN_PX * k);
    if (near) onChange({ kind: 'existing', pointId: near.id });
    else onChange({ kind: 'new', x: Math.round(p.x), y: Math.round(p.y), name: suggestPointName(plan, planPoints, p) });
  };

  const chosen: Point | null =
    value?.kind === 'existing' ? (planPoints.find((p) => p.id === value.pointId) ?? null) : value?.kind === 'new' ? value : null;

  const pins: PlanPin[] = planPoints.map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    label: pointLabel(planPoints, p),
    variant: value?.kind === 'existing' && value.pointId === p.id ? 'selected' : (counts?.get(p.id) ?? 0) > 0 ? 'done' : p.planned ? 'planned' : 'free',
    count: counts?.get(p.id),
    title: `${p.name}に置く`,
    onSelect: () => onChange({ kind: 'existing', pointId: p.id }),
  }));
  if (value?.kind === 'new') pins.push({ id: 'new', x: value.x, y: value.y, label: '＋', variant: 'pending', title: '新しい地点' });

  const arrow: PlanArrow | null = chosen && directionDeg !== null ? { x: chosen.x, y: chosen.y, vector: arrowVector(directionDeg, plan.north_deg) } : null;
  const existing = value?.kind === 'existing' ? planPoints.find((p) => p.id === value.pointId) : undefined;

  return (
    <div className="flex flex-col gap-2">
      <PlanView imageUrl={imageUrl} width={plan.width} height={plan.height} pins={pins} arrow={arrow} onTap={onTap} ariaLabel={`${plan.name}の図面。写真の場所をタップ`} />
      {!value && <p className="text-sm text-muted">撮った場所をタップしてください。番号の地点の近くなら、その地点に吸着します。</p>}
      {existing && (
        <p className="text-sm">
          場所：<strong>{existing.name}</strong>
          {approxPosition(plan, existing) && <span className="ml-2 text-xs text-muted">{approxPosition(plan, existing)}</span>}
        </p>
      )}
      {value?.kind === 'new' && (
        <Field label="新しい地点の名前" help="近くに地点がなかったので、新しい地点（予定外）を作ります">
          <input className={inputClass} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
        </Field>
      )}
    </div>
  );
}

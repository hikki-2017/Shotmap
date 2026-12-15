import { useState } from 'react';
import { repo } from '../../shared/db';
import { snapToNearest, type Point } from '../../shared/geometry';
import { firstIssueMessage, shotPointNameSchema, type Photo, type Plan, type ShotPoint } from '../../shared/types';
import { Button } from '../../shared/ui/Button';
import { Field, inputClass } from '../../shared/ui/Field';
import { approxPosition, countByPoint, pointLabel, suggestPointName } from '../../shared/ui/planHelpers';
import { PlanView, type PlanPin } from '../../shared/ui/PlanView';
import { ErrorBox, Notice } from '../../shared/ui/states';
import { showToast } from '../../shared/ui/toast';

type Props = { plan: Plan; points: ShotPoint[]; photos: Photo[]; imageUrl: string; onChanged: () => void };

/** 撮影予定地点：図面をタップして置く。近くの地点をタップすると、その地点を選ぶ */
export function PlanPointsTab({ plan, points, photos, imageUrl, onChanged }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const counts = countByPoint(photos);
  const selected = points.find((p) => p.id === selectedId) ?? null;

  const pins: PlanPin[] = points.map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    label: pointLabel(points, p),
    variant: p.id === selectedId ? 'selected' : p.planned ? 'planned' : 'free',
    count: counts.get(p.id),
    title: `${p.name}（写真 ${counts.get(p.id) ?? 0}枚）`,
    onSelect: () => setSelectedId(p.id),
  }));

  const onTap = async (pt: Point, k: number) => {
    const near = snapToNearest(pt, points, 24 * k);
    if (near) {
      setSelectedId(near.id);
      return;
    }
    setError(null);
    try {
      const created = await repo.createShotPoint(plan, {
        name: suggestPointName(plan, points, pt),
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        planned: true,
      });
      setSelectedId(created.id);
      onChanged();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div>
        <p className="mb-2 text-sm text-muted">図面をタップすると、撮影予定地点を置けます。置いた地点をタップすると、名前を直せます。</p>
        <PlanView imageUrl={imageUrl} width={plan.width} height={plan.height} pins={pins} onTap={(p, k) => void onTap(p, k)} ariaLabel={`${plan.name}の図面`} />
      </div>
      <div className="flex flex-col gap-3">
        {error !== null && <ErrorBox error={error} />}
        {selected ? (
          <PointEditor key={selected.id} plan={plan} point={selected} photoCount={counts.get(selected.id) ?? 0} onChanged={onChanged} onDeleted={() => setSelectedId(null)} />
        ) : (
          <Notice>地点を選ぶと、ここで名前を直したり消したりできます。名前は、現場の人が分かる部屋名などにすると、報告書にもそのまま載ります。</Notice>
        )}
        <div>
          <h3 className="mb-2 text-sm font-bold">地点の一覧（{points.length}）</h3>
          {points.length === 0 ? (
            <p className="text-sm text-muted">まだ地点がありません。</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {points.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg border px-3 text-left text-sm ${p.id === selectedId ? 'border-accent bg-orange-50' : 'border-line bg-white'}`}
                  >
                    <span className="w-6 shrink-0 text-center font-bold">{pointLabel(points, p)}</span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="shrink-0 text-xs text-muted">{p.planned ? '予定' : '予定外'}・{counts.get(p.id) ?? 0}枚</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function PointEditor({
  plan,
  point,
  photoCount,
  onChanged,
  onDeleted,
}: {
  plan: Plan;
  point: ShotPoint;
  photoCount: number;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [name, setName] = useState(point.name);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const pos = approxPosition(plan, point);

  const saveName = async () => {
    const parsed = shotPointNameSchema.safeParse(name);
    if (!parsed.success) {
      setMessage(firstIssueMessage(parsed.error));
      return;
    }
    setMessage(null);
    if (parsed.data === point.name) return;
    try {
      await repo.updateShotPoint(plan, point.id, { name: parsed.data });
      showToast('名前を保存しました');
      onChanged();
    } catch (e) {
      setError(e);
    }
  };

  const togglePlanned = async () => {
    try {
      await repo.updateShotPoint(plan, point.id, { planned: !point.planned });
      onChanged();
    } catch (e) {
      setError(e);
    }
  };

  const remove = async () => {
    try {
      await repo.deleteShotPoint(point.id);
      showToast('地点を消しました');
      onDeleted();
      onChanged();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-accent bg-orange-50 p-3">
      <Field label="地点の名前" error={message}>
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => void saveName()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void saveName();
          }}
        />
      </Field>
      {pos && <p className="text-xs text-muted">{pos}</p>}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" className="size-5 accent-accent" checked={point.planned} onChange={() => void togglePlanned()} />
        撮影予定地点にする
      </label>
      {error !== null && <ErrorBox error={error} />}
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" onClick={() => void remove()} disabled={photoCount > 0}>
          この地点を消す
        </Button>
      </div>
      {photoCount > 0 && <p className="text-xs text-muted">写真が {photoCount}枚ある地点は消せません。予定地点をやめるだけなら、上のチェックを外してください。</p>}
    </div>
  );
}

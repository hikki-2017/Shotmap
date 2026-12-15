import { useState } from 'react';
import { repo } from '../../shared/db';
import { makeCalibration, mmToMeterText, type Point } from '../../shared/geometry';
import type { Plan, ShotPoint } from '../../shared/types';
import { Button } from '../../shared/ui/Button';
import { Field, inputClass } from '../../shared/ui/Field';
import { errorMessage } from '../../shared/ui/format';
import { PlanView, type PlanPin } from '../../shared/ui/PlanView';
import { ErrorBox, Notice } from '../../shared/ui/states';
import { showToast } from '../../shared/ui/toast';

type Props = { plan: Plan; points: ShotPoint[]; imageUrl: string; onChanged: () => void };
type Slot = 'a' | 'b';

const meters = (mm: number | null) => (mm === null ? '' : mmToMeterText(mm));

/** 基準点：実寸の分かる2か所を図面上に置き、実寸（m）を入れる。未設定でも記録は使える */
export function PlanCalibrationTab({ plan, points, imageUrl, onChanged }: Props) {
  const [active, setActive] = useState<Slot>('a');
  const [pos, setPos] = useState<Record<Slot, Point | null>>({
    a: plan.cal_a_x !== null && plan.cal_a_y !== null ? { x: plan.cal_a_x, y: plan.cal_a_y } : null,
    b: plan.cal_b_x !== null && plan.cal_b_y !== null ? { x: plan.cal_b_x, y: plan.cal_b_y } : null,
  });
  const [vals, setVals] = useState({
    ax: meters(plan.cal_a_x_mm),
    ay: meters(plan.cal_a_y_mm),
    bx: meters(plan.cal_b_x_mm),
    by: meters(plan.cal_b_y_mm),
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const isSet = plan.cal_a_x !== null;

  const pins: PlanPin[] = [
    ...points.map((p): PlanPin => ({ id: p.id, x: p.x, y: p.y, label: '・', variant: 'free', title: p.name })),
    ...(['a', 'b'] as const).flatMap((s): PlanPin[] => {
      const p = pos[s];
      return p ? [{ id: `ref-${s}`, x: p.x, y: p.y, label: s === 'a' ? '1' : '2', variant: 'ref', title: `基準点${s === 'a' ? 1 : 2}` }] : [];
    }),
  ];

  const toMm = (v: string): number | null => {
    if (v.trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 1000) : null;
  };

  const save = async () => {
    setMessage(null);
    setError(null);
    const a = pos.a;
    const b = pos.b;
    const ax = toMm(vals.ax);
    const ay = toMm(vals.ay);
    const bx = toMm(vals.bx);
    const by = toMm(vals.by);
    if (!a || !b) {
      setMessage('基準点を2つとも図面に置いてください');
      return;
    }
    if (ax === null || ay === null || bx === null || by === null) {
      setMessage('実寸を数字（m）で4つとも入れてください');
      return;
    }
    try {
      makeCalibration({ px: a, mm: { xMm: ax, yMm: ay } }, { px: b, mm: { xMm: bx, yMm: by } });
    } catch (e) {
      setMessage(errorMessage(e));
      return;
    }
    setBusy(true);
    try {
      await repo.updatePlan(plan.id, {
        cal_a_x: a.x, cal_a_y: a.y, cal_a_x_mm: ax, cal_a_y_mm: ay,
        cal_b_x: b.x, cal_b_y: b.y, cal_b_x_mm: bx, cal_b_y_mm: by,
      });
      showToast('基準点を保存しました');
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      await repo.updatePlan(plan.id, {
        cal_a_x: null, cal_a_y: null, cal_a_x_mm: null, cal_a_y_mm: null,
        cal_b_x: null, cal_b_y: null, cal_b_x_mm: null, cal_b_y_mm: null,
      });
      setPos({ a: null, b: null });
      setVals({ ax: '', ay: '', bx: '', by: '' });
      showToast('基準点を消しました');
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const slot = (s: Slot) => (
    <div className={`rounded-xl border p-3 ${active === s ? 'border-blue-700 bg-blue-50' : 'border-line bg-white'}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">基準点{s === 'a' ? 1 : 2}</p>
        <Button onClick={() => setActive(s)} aria-pressed={active === s}>
          {pos[s] ? '図面で置き直す' : '図面で場所を置く'}
        </Button>
      </div>
      <p className="mb-2 text-xs text-muted">{pos[s] ? '図面に置きました' : 'まだ置いていません'}</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="X（m）">
          <input inputMode="decimal" className={inputClass} value={s === 'a' ? vals.ax : vals.bx} onChange={(e) => setVals({ ...vals, [s === 'a' ? 'ax' : 'bx']: e.target.value })} />
        </Field>
        <Field label="Y（m）">
          <input inputMode="decimal" className={inputClass} value={s === 'a' ? vals.ay : vals.by} onChange={(e) => setVals({ ...vals, [s === 'a' ? 'ay' : 'by']: e.target.value })} />
        </Field>
      </div>
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div>
        <p className="mb-2 text-sm font-bold" aria-live="polite">
          いま置くのは「基準点{active === 'a' ? 1 : 2}」です。図面をタップしてください
        </p>
        <PlanView
          imageUrl={imageUrl}
          width={plan.width}
          height={plan.height}
          pins={pins}
          ariaLabel={`${plan.name}の図面。基準点を置く`}
          onTap={(p) => {
            setPos({ ...pos, [active]: { x: Math.round(p.x), y: Math.round(p.y) } });
            if (active === 'a' && !pos.b) setActive('b');
          }}
        />
      </div>
      <div className="flex flex-col gap-3">
        <Notice>通り芯の交点など、実寸が分かる離れた2か所を置き、その実寸をmで入れます（右が+X、上が+Y）。基準点がなくても、ピンと写真の記録は使えます。</Notice>
        {slot('a')}
        {slot('b')}
        {message && <Notice tone="warn">{message}</Notice>}
        {error !== null && <ErrorBox error={error} />}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => void save()} disabled={busy}>
            基準点を保存
          </Button>
          {isSet && (
            <Button variant="danger" onClick={() => void clear()} disabled={busy}>
              基準点を消す
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

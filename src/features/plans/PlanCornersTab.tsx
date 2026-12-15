import { useEffect, useState } from 'react';
import { repo } from '../../shared/db';
import { validateQuad, type Point } from '../../shared/geometry';
import { decodeImage } from '../../shared/image/canvas';
import type { Plan } from '../../shared/types';
import { Button } from '../../shared/ui/Button';
import { Field, inputClass } from '../../shared/ui/Field';
import { errorMessage } from '../../shared/ui/format';
import { ErrorBox, Loading, Notice } from '../../shared/ui/states';
import { showToast } from '../../shared/ui/toast';
import { CornerEditor } from './CornerEditor';
import { correctPlan, PAPER_OPTIONS, toPaperKind, type PaperKind } from './correction';

type Props = { plan: Plan; pointCount: number; onChanged: () => void };
type Source = { bitmap: ImageBitmap; url: string };

/** 四隅をやり直す。地点がある図面では必ず警告を出す（AGENTS.md 7章） */
export function PlanCornersTab({ plan, pointCount, onChanged }: Props) {
  const [source, setSource] = useState<Source | null>(null);
  const [loading, setLoading] = useState(false);
  const [corners, setCorners] = useState<Point[]>(plan.corners);
  const [paper, setPaper] = useState<PaperKind>(plan.width >= plan.height ? 'a_landscape' : 'a_portrait');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => () => source?.bitmap.close(), [source]);
  useEffect(() => () => (source ? URL.revokeObjectURL(source.url) : undefined), [source]);

  const start = async () => {
    setLoading(true);
    setError(null);
    try {
      const url = await repo.fileUrl('plans', plan.original_image_path);
      const res = await fetch(url);
      if (!res.ok) throw new Error('元の写真を読み込めませんでした');
      const blob = await res.blob();
      const bitmap = await decodeImage(blob);
      setSource({ bitmap, url: URL.createObjectURL(blob) });
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  let quadError: string | null = null;
  if (corners.length === 4) {
    try {
      validateQuad(corners);
    } catch (e) {
      quadError = errorMessage(e);
    }
  }

  const run = async () => {
    if (!source) return;
    setBusy(true);
    setError(null);
    try {
      const r = await correctPlan(source.bitmap, corners, paper);
      await repo.recorrectPlan(plan, { corrected: r.blob, width: r.width, height: r.height, corners });
      showToast('図面を補正し直しました');
      setSource(null);
      setAgreed(false);
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {pointCount > 0 && (
        <Notice tone="warn">
          この図面には地点が {pointCount}か所あります。四隅を変えると図面の見え方が変わり、置いてある地点の位置がずれます。地点は動かないので、補正し直した後に位置を確かめてください。
        </Notice>
      )}
      {error !== null && <ErrorBox error={error} />}
      {!source &&
        (loading ? (
          <Loading label="元の写真を読み込んでいます…" />
        ) : (
          <div>
            <Button onClick={() => void start()}>元の写真で四隅を置き直す</Button>
          </div>
        ))}
      {source && (
        <>
          <CornerEditor imageUrl={source.url} width={source.bitmap.width} height={source.bitmap.height} corners={corners} onChange={setCorners} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="用紙の比率">
              <select className={inputClass} value={paper} onChange={(e) => setPaper(toPaperKind(e.target.value))}>
                {PAPER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {quadError && <Notice tone="warn">{quadError}</Notice>}
          {pointCount > 0 && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="size-5 accent-accent" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              地点の位置がずれることがあると分かったうえで、補正し直す
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy || corners.length !== 4 || quadError !== null || (pointCount > 0 && !agreed)} onClick={() => void run()}>
              {busy ? '補正しています…' : '補正し直す'}
            </Button>
            <Button onClick={() => setCorners([])}>四隅を置き直す</Button>
            <Button variant="ghost" onClick={() => setSource(null)}>
              やめる
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

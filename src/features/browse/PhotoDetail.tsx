import { useState } from 'react';
import { repo } from '../../shared/db';
import { LABELS, labelSchema, type Label, type Photo, type Plan, type ShotPoint } from '../../shared/types';
import { Button } from '../../shared/ui/Button';
import { DirectionInput, type DirectionValue } from '../../shared/ui/DirectionInput';
import { Field, inputClass } from '../../shared/ui/Field';
import { formatDateTime } from '../../shared/ui/format';
import { approxPosition, photoArrow, pointLabel } from '../../shared/ui/planHelpers';
import { PlanView } from '../../shared/ui/PlanView';
import { Sheet } from '../../shared/ui/Sheet';
import { ErrorBox, Notice } from '../../shared/ui/states';
import { StoredImage } from '../../shared/ui/StoredImage';
import { showToast } from '../../shared/ui/toast';
import { useStoredUrl } from '../../shared/ui/useStoredUrl';

type Props = {
  photo: Photo;
  point: ShotPoint | null;
  plan: Plan | null;
  planPoints: ShotPoint[];
  onClose: () => void;
  onChanged: () => void;
};

/** 写真1枚の詳細：向き・ラベル・メモを直す、未分類に戻す、消す */
export function PhotoDetail({ photo, point, plan, planPoints, onClose, onChanged }: Props) {
  const [direction, setDirection] = useState<DirectionValue>({ deg: photo.direction_deg, source: photo.direction_source });
  const [label, setLabel] = useState<Label | null>(photo.label);
  const [memo, setMemo] = useState(photo.memo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const planImage = useStoredUrl('plans', plan?.image_path ?? null);

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      showToast(done);
      onChanged();
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(() => repo.updatePhoto(photo, { direction_deg: direction.deg, direction_source: direction.source, label, memo: memo.trim() }), '保存しました');

  const arrow = plan && point ? photoArrow(plan, point, { direction_deg: direction.deg }) : null;

  return (
    <Sheet title={point ? point.name : '未分類の写真'} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <StoredImage bucket="photos" path={photo.image_path} alt={point ? `${point.name}の写真` : '未分類の写真'} className="max-h-[60vh] w-full rounded-lg bg-black object-contain" />
        <div className="text-sm text-muted">
          <p>撮影：{formatDateTime(photo.taken_at)}</p>
          {plan && point && (
            <p>
              {plan.floor}・{plan.name}
              {approxPosition(plan, point) && ` ／ ${approxPosition(plan, point)}`}
            </p>
          )}
        </div>

        {plan && point && planImage.url && (
          <div className="max-w-md">
            <PlanView
              imageUrl={planImage.url}
              width={plan.width}
              height={plan.height}
              ariaLabel={`${point.name}の位置`}
              pins={planPoints.map((p) => ({ id: p.id, x: p.x, y: p.y, label: pointLabel(planPoints, p), variant: p.id === point.id ? 'selected' : 'free', title: p.name }))}
              arrow={arrow}
            />
          </div>
        )}

        <div>
          <h3 className="mb-2 text-sm font-bold">向き</h3>
          <DirectionInput value={direction} onChange={setDirection} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="ラベル">
            <select
              className={inputClass}
              value={label ?? ''}
              onChange={(e) => {
                const v = labelSchema.safeParse(e.target.value);
                setLabel(v.success ? v.data : null);
              }}
            >
              <option value="">なし</option>
              {LABELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="メモ" help="報告書の説明にそのまま使われます">
            <textarea className={`${inputClass} min-h-24`} value={memo} onChange={(e) => setMemo(e.target.value)} />
          </Field>
        </div>

        {error !== null && <ErrorBox error={error} />}

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => void save()} disabled={busy}>
            保存
          </Button>
          {point && (
            <Button onClick={() => void run(() => repo.updatePhoto(photo, { shot_point_id: null }), '未分類に戻しました')} disabled={busy}>
              未分類に戻す
            </Button>
          )}
          {!confirmDelete ? (
            <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
              写真を消す
            </Button>
          ) : (
            <Button variant="danger" onClick={() => void run(() => repo.deletePhoto(photo), '写真を消しました')} disabled={busy}>
              本当に消す（元に戻せません）
            </Button>
          )}
        </div>
        {point && <Notice>未分類に戻すと、報告書からも外れます。</Notice>}
      </div>
    </Sheet>
  );
}

import { useState } from 'react';
import { repo } from '../../shared/db';
import type { Photo, Plan } from '../../shared/types';
import { Button } from '../../shared/ui/Button';
import { DirectionInput, type DirectionValue } from '../../shared/ui/DirectionInput';
import { Card, Field, inputClass, PageTitle } from '../../shared/ui/Field';
import { formatDateTime } from '../../shared/ui/format';
import { countByPoint } from '../../shared/ui/planHelpers';
import { Empty, ErrorBox, Loading, Notice } from '../../shared/ui/states';
import { StoredImage } from '../../shared/ui/StoredImage';
import { showToast } from '../../shared/ui/toast';
import { useSiteData, type SiteData } from '../../shared/ui/useSiteData';
import { useStoredUrl } from '../../shared/ui/useStoredUrl';
import { readLastPlanId, resolvePlacement } from './placement';
import { PointPicker, type Placement } from './PointPicker';

/** 「場所はあとで」で撮った写真を、図面上の地点に振り分ける */
export function UnsortedPage({ siteId }: { siteId: string }) {
  const data = useSiteData(siteId);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} onRetry={data.reload} />;

  const unsorted = data.data.photos.filter((p) => p.shot_point_id === null);
  const selected = unsorted.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="写真を選んで、図面で場所をタップしてください。">未分類の写真（{unsorted.length}枚）</PageTitle>
      {unsorted.length === 0 ? (
        <Empty title="未分類の写真はありません">「場所はあとで」で撮った写真が、ここに並びます。</Empty>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {unsorted.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSelectedId(p.id)}
                aria-pressed={p.id === selectedId}
                className={`block w-full overflow-hidden rounded-lg border-2 bg-white text-left ${p.id === selectedId ? 'border-accent' : 'border-transparent'}`}
              >
                <StoredImage bucket="photos" path={p.thumb_path} alt={`${formatDateTime(p.taken_at)}の写真`} className="aspect-[4/3] w-full object-cover" />
                <span className="block px-1 py-1 text-xs text-muted">{formatDateTime(p.taken_at)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <SortPanel
          key={selected.id}
          photo={selected}
          data={data.data}
          onDone={() => {
            setSelectedId(null);
            data.reload();
          }}
        />
      )}
    </div>
  );
}

function SortPanel({ photo, data, onDone }: { photo: Photo; data: SiteData; onDone: () => void }) {
  const [planId, setPlanId] = useState<string | null>(readLastPlanId);
  const plan: Plan | null = data.plans.find((p) => p.id === planId) ?? data.plans[0] ?? null;
  const image = useStoredUrl('plans', plan?.image_path ?? null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [direction, setDirection] = useState<DirectionValue>({ deg: photo.direction_deg, source: photo.direction_source });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    if (!plan || !placement) return;
    setBusy(true);
    setError(null);
    try {
      const shot_point_id = await resolvePlacement(plan, placement);
      await repo.updatePhoto(photo, { shot_point_id, direction_deg: direction.deg, direction_source: direction.source });
      showToast('振り分けました');
      onDone();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (data.plans.length === 0) {
    return <Notice>図面がまだありません。先に図面を登録してください。</Notice>;
  }

  return (
    <Card title="場所を決める">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="flex flex-col gap-3">
          <StoredImage bucket="photos" path={photo.image_path} alt="振り分ける写真" className="w-full rounded-lg object-contain" />
          <p className="text-sm text-muted">撮影：{formatDateTime(photo.taken_at)}</p>
          <DirectionInput value={direction} onChange={setDirection} />
        </div>
        <div className="flex flex-col gap-3">
          {data.plans.length > 1 && (
            <Field label="図面">
              <select
                className={inputClass}
                value={plan?.id ?? ''}
                onChange={(e) => {
                  setPlanId(e.target.value);
                  setPlacement(null);
                }}
              >
                {data.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.floor}・{p.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {plan && image.url ? (
            <PointPicker plan={plan} points={data.points} imageUrl={image.url} value={placement} onChange={setPlacement} directionDeg={direction.deg} counts={countByPoint(data.photos)} />
          ) : image.error ? (
            <ErrorBox error={new Error(image.error)} />
          ) : (
            <Loading label="図面を読み込んでいます…" />
          )}
          {error !== null && <ErrorBox error={error} />}
          <Button variant="accent" disabled={!placement || busy} onClick={() => void save()}>
            {busy ? '保存しています…' : 'この場所に振り分ける'}
          </Button>
        </div>
      </div>
    </Card>
  );
}

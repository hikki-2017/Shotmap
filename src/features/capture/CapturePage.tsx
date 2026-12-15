import { useEffect, useState } from 'react';
import { repo } from '../../shared/db';
import { preparePhoto, type PreparedPhoto } from '../../shared/image/photoFile';
import { LABELS, labelSchema, type Label, type Plan } from '../../shared/types';
import { Button, LinkButton } from '../../shared/ui/Button';
import { canReadCompassWithoutPrompt, readCompassHeading } from '../../shared/ui/compass';
import { DirectionInput, type DirectionValue } from '../../shared/ui/DirectionInput';
import { Card, Field, inputClass, PageTitle } from '../../shared/ui/Field';
import { formatDateTime } from '../../shared/ui/format';
import { countByPoint } from '../../shared/ui/planHelpers';
import { Empty, ErrorBox, Loading, Notice } from '../../shared/ui/states';
import { showToast } from '../../shared/ui/toast';
import { useSiteData } from '../../shared/ui/useSiteData';
import { useStoredUrl } from '../../shared/ui/useStoredUrl';
import { readLastPlanId, resolvePlacement, writeLastPlanId } from './placement';
import { PointPicker, type Placement } from './PointPicker';

type Shot = { prepared: PreparedPhoto; previewUrl: string; fromCamera: boolean };

/** 写真の追加：撮る（または選ぶ）→ 場所 → 向き → ラベル・メモ → 保存 */
export function CapturePage({ siteId }: { siteId: string }) {
  const data = useSiteData(siteId);
  const [planId, setPlanId] = useState<string | null>(readLastPlanId);
  const [shot, setShot] = useState<Shot | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [later, setLater] = useState(false);
  const [direction, setDirection] = useState<DirectionValue>({ deg: null, source: null });
  const [label, setLabel] = useState<Label | null>(null);
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);

  const plans = data.status === 'ready' ? data.data.plans : [];
  const plan: Plan | null = plans.find((p) => p.id === planId) ?? plans[0] ?? null;
  const image = useStoredUrl('plans', plan?.image_path ?? null);

  useEffect(() => () => (shot ? URL.revokeObjectURL(shot.previewUrl) : undefined), [shot]);

  const reset = () => {
    setShot(null);
    setPlacement(null);
    setLater(false);
    setDirection({ deg: null, source: null });
    setMemo('');
    setMessage(null);
  };

  const onFiles = async (files: FileList | null, fromCamera: boolean) => {
    if (!files || files.length === 0) return;
    setError(null);
    setMessage(null);
    if (files.length > 1) {
      await addManyToUnsorted([...files]);
      return;
    }
    setPreparing(true);
    try {
      const prepared = await preparePhoto(files[0]);
      setShot({ prepared, previewUrl: URL.createObjectURL(prepared.thumb), fromCamera });
      setPlacement(null);
      setLater(false);
      if (prepared.exif.directionDeg !== null) {
        setDirection({ deg: prepared.exif.directionDeg, source: 'exif' });
      } else {
        setDirection({ deg: null, source: null });
        // 写真に方位情報がなければ、撮影直後のコンパスを試す（許可の確認がいらない端末だけ）
        if (fromCamera && canReadCompassWithoutPrompt()) {
          readCompassHeading(2500).then(
            (deg) => setDirection((cur) => (cur.deg === null ? { deg, source: 'compass' } : cur)),
            () => undefined, // 読めなければ、ボタンか手入力で入れてもらう
          );
        }
      }
    } catch (e) {
      setError(e);
    } finally {
      setPreparing(false);
    }
  };

  const addManyToUnsorted = async (files: File[]) => {
    setBusy(true);
    let done = 0;
    try {
      for (const f of files) {
        const p = await preparePhoto(f);
        await repo.createPhoto({
          site_id: siteId,
          shot_point_id: null,
          image: p.image,
          thumb: p.thumb,
          direction_deg: p.exif.directionDeg,
          direction_source: p.exif.directionDeg === null ? null : 'exif',
          taken_at: p.exif.takenAt ?? new Date().toISOString(),
          label: null,
          memo: '',
        });
        done++;
      }
      showToast(`${done}枚を「未分類」に入れました`);
      data.reload();
    } catch (e) {
      setError(e);
      if (done > 0) showToast(`${done}枚は「未分類」に入れました`);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!shot) return;
    if (!later && !placement) {
      setMessage('図面で場所をタップするか、「場所はあとで」を選んでください');
      return;
    }
    setMessage(null);
    setError(null);
    setBusy(true);
    try {
      let shotPointId: string | null = null;
      if (!later && placement && plan) shotPointId = await resolvePlacement(plan, placement);
      await repo.createPhoto({
        site_id: siteId,
        shot_point_id: shotPointId,
        image: shot.prepared.image,
        thumb: shot.prepared.thumb,
        direction_deg: direction.deg,
        direction_source: direction.source,
        taken_at: shot.prepared.exif.takenAt ?? new Date().toISOString(),
        label,
        memo: memo.trim(),
      });
      showToast(shotPointId ? '保存しました' : '「未分類」に保存しました');
      reset();
      data.reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} onRetry={data.reload} />;

  const unsortedCount = data.data.photos.filter((p) => p.shot_point_id === null).length;
  const counts = countByPoint(data.data.photos);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="撮った写真に、図面上の場所と向きをひもづけます。急いでいるときは「場所はあとで」。">写真を追加</PageTitle>
      {error !== null && <ErrorBox error={error} />}
      {unsortedCount > 0 && (
        <Notice>
          未分類の写真が {unsortedCount}枚あります。{' '}
          <a className="font-bold underline" href="#/unsorted">
            振り分ける
          </a>
        </Notice>
      )}

      {plans.length === 0 ? (
        <Empty title="図面がまだありません">
          先に図面を登録すると、写真の場所を図面で選べます。{' '}
          <a className="underline" href="#/plans/new">
            図面を登録する
          </a>
        </Empty>
      ) : (
        plans.length > 1 && (
          <Field label="図面">
            <select
              className={inputClass}
              value={plan?.id ?? ''}
              onChange={(e) => {
                setPlanId(e.target.value);
                writeLastPlanId(e.target.value);
                setPlacement(null);
              }}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.floor}・{p.name}
                </option>
              ))}
            </select>
          </Field>
        )
      )}

      {!shot && (
        <Card title="1. 写真">
          {preparing || busy ? (
            <Loading label="写真を読み込んでいます…" />
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="inline-flex min-h-14 cursor-pointer items-center justify-center rounded-xl bg-ink px-6 text-base font-bold text-white">
                カメラで撮る
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void onFiles(e.target.files, true)} />
              </label>
              <label className="inline-flex min-h-14 cursor-pointer items-center justify-center rounded-xl border border-line-strong bg-white px-6 text-base font-medium">
                撮影済みの写真を選ぶ
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => void onFiles(e.target.files, false)} />
              </label>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">何枚かまとめて選ぶと、すべて「未分類」に入ります。あとで図面上で振り分けられます。</p>
        </Card>
      )}

      {shot && (
        <>
          <Card title="1. 写真">
            <div className="flex items-center gap-3">
              <img src={shot.previewUrl} alt="撮った写真" className="h-24 w-32 rounded-lg object-cover" />
              <div className="text-sm">
                <p>{shot.prepared.exif.takenAt ? `撮影：${formatDateTime(shot.prepared.exif.takenAt)}` : '撮影日時：いま（写真に日時がありません）'}</p>
                <Button variant="ghost" className="mt-1" onClick={reset}>
                  撮り直す
                </Button>
              </div>
            </div>
          </Card>

          <Card
            title="2. 場所"
            actions={
              <Button aria-pressed={later} variant={later ? 'primary' : 'secondary'} onClick={() => setLater(!later)}>
                場所はあとで
              </Button>
            }
          >
            {later ? (
              <Notice>この写真は「未分類」に入ります。あとで図面上で振り分けられます。</Notice>
            ) : plan && image.url ? (
              <PointPicker plan={plan} points={data.data.points} imageUrl={image.url} value={placement} onChange={setPlacement} directionDeg={direction.deg} counts={counts} />
            ) : plan && image.error ? (
              <ErrorBox error={new Error(image.error)} />
            ) : plan ? (
              <Loading label="図面を読み込んでいます…" />
            ) : (
              <Notice>図面がないので、「場所はあとで」を選んでください。</Notice>
            )}
          </Card>

          <Card title="3. 向き">
            <DirectionInput value={direction} onChange={setDirection} />
          </Card>

          <Card title="4. ラベルとメモ">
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
              <Field label="メモ" help="報告書の説明にも使えます">
                <textarea className={`${inputClass} min-h-24`} value={memo} onChange={(e) => setMemo(e.target.value)} />
              </Field>
            </div>
          </Card>

          {message && <Notice tone="warn">{message}</Notice>}
          <div className="sticky bottom-20 z-10 flex gap-2 rounded-xl bg-paper/90 py-2 backdrop-blur">
            <Button variant="accent" className="flex-1" onClick={() => void save()} disabled={busy}>
              {busy ? '保存しています…' : '保存する'}
            </Button>
            <LinkButton href="#/browse" variant="secondary">
              写真を見る
            </LinkButton>
          </div>
        </>
      )}
    </div>
  );
}

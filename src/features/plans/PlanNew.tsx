import { useEffect, useState } from 'react';
import { repo } from '../../shared/db';
import { validateQuad, type Point } from '../../shared/geometry';
import { decodeImage } from '../../shared/image/canvas';
import { firstIssueMessage, planFormSchema } from '../../shared/types';
import { Button, LinkButton } from '../../shared/ui/Button';
import { Card, Field, inputClass, PageTitle } from '../../shared/ui/Field';
import { errorMessage } from '../../shared/ui/format';
import { navigate } from '../../shared/ui/router';
import { ErrorBox, Loading, Notice } from '../../shared/ui/states';
import { showToast } from '../../shared/ui/toast';
import { CornerEditor } from './CornerEditor';
import { correctPlan, PAPER_OPTIONS, toPaperKind, type PaperKind } from './correction';

type Source = { file: File; bitmap: ImageBitmap; url: string };
type Corrected = { blob: Blob; width: number; height: number; url: string };

/** 図面の登録：写真を選ぶ → 四隅を置く → 補正を確かめて名前を付ける */
export function PlanNew({ siteId }: { siteId: string }) {
  const [source, setSource] = useState<Source | null>(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [corners, setCorners] = useState<Point[]>([]);
  const [paper, setPaper] = useState<PaperKind>('a_landscape');
  const [corrected, setCorrected] = useState<Corrected | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [floor, setFloor] = useState('');

  useEffect(() => () => source?.bitmap.close(), [source]);
  useEffect(() => () => (source ? URL.revokeObjectURL(source.url) : undefined), [source]);
  useEffect(() => () => (corrected ? URL.revokeObjectURL(corrected.url) : undefined), [corrected]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setLoadingImage(true);
    try {
      const bitmap = await decodeImage(file);
      setSource({ file, bitmap, url: URL.createObjectURL(file) });
      setCorners([]);
      setCorrected(null);
      setPaper(bitmap.width >= bitmap.height ? 'a_landscape' : 'a_portrait');
    } catch (e) {
      setError(e);
    } finally {
      setLoadingImage(false);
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

  const runCorrection = async () => {
    if (!source) return;
    setBusy(true);
    setError(null);
    try {
      const r = await correctPlan(source.bitmap, corners, paper);
      setCorrected({ ...r, url: URL.createObjectURL(r.blob) });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const [formError, setFormError] = useState<string | null>(null);
  const save = async () => {
    if (!source || !corrected) return;
    const parsed = planFormSchema.safeParse({ name, floor });
    if (!parsed.success) {
      setFormError(firstIssueMessage(parsed.error));
      return;
    }
    setFormError(null);
    setBusy(true);
    setError(null);
    try {
      const plan = await repo.createPlan({
        site_id: siteId,
        name: parsed.data.name,
        floor: parsed.data.floor,
        original: source.file,
        corrected: corrected.blob,
        width: corrected.width,
        height: corrected.height,
        corners,
      });
      showToast('図面を登録しました。続けて基準点と撮影予定地点を置けます');
      navigate(`/plans/${plan.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="紙の図面をスマホで撮り、四隅をタップして真上から見た形に補正します。">図面を登録</PageTitle>
      {error !== null && <ErrorBox error={error} />}

      {!source && (
        <Card title="1. 図面の写真">
          <p className="mb-3 text-sm text-muted">紙の四隅がすべて写るように、なるべく真上から撮ってください。</p>
          {loadingImage ? (
            <Loading label="写真を読み込んでいます…" />
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-ink px-4 text-sm font-bold text-white">
                カメラで図面を撮る
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
              </label>
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-line-strong bg-white px-4 text-sm font-medium">
                保存済みの写真から選ぶ
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
              </label>
            </div>
          )}
          <div className="mt-4">
            <LinkButton href="#/plans" variant="ghost">
              戻る
            </LinkButton>
          </div>
        </Card>
      )}

      {source && !corrected && (
        <Card title="2. 紙の四隅を置く">
          <CornerEditor imageUrl={source.url} width={source.bitmap.width} height={source.bitmap.height} corners={corners} onChange={setCorners} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="用紙の比率" help="A判は 長辺:短辺 = √2:1 です">
              <select className={inputClass} value={paper} onChange={(e) => setPaper(toPaperKind(e.target.value))}>
                {PAPER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {quadError && (
            <div className="mt-3">
              <Notice tone="warn">{quadError}</Notice>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" disabled={corners.length !== 4 || quadError !== null || busy} onClick={() => void runCorrection()}>
              {busy ? '補正しています…' : '補正する'}
            </Button>
            <Button onClick={() => setCorners([])} disabled={corners.length === 0}>
              四隅を置き直す
            </Button>
            <Button variant="ghost" onClick={() => setSource(null)}>
              写真を選び直す
            </Button>
          </div>
        </Card>
      )}

      {source && corrected && (
        <Card title="3. 補正を確かめて、名前を付ける">
          <img src={corrected.url} alt="補正後の図面" className="mb-3 w-full rounded-lg border border-line" />
          <Notice>拡大して、図面の文字がつぶれずに読めるか確かめてください。紙の折れやレンズのゆがみは残るので、座標は目安になります。</Notice>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="図面の名前" error={formError}>
              <input className={inputClass} value={name} placeholder="例：配筋図" onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="階">
              <input className={inputClass} value={floor} placeholder="例：1F" onChange={(e) => setFloor(e.target.value)} />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => void save()} disabled={busy}>
              {busy ? '登録しています…' : '登録する'}
            </Button>
            <Button onClick={() => setCorrected(null)} disabled={busy}>
              四隅に戻る
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

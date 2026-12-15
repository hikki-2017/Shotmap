import { useEffect, useMemo, useRef, useState } from 'react';
import { repo } from '../../shared/db';
import { formatDirection } from '../../shared/geometry';
import { firstIssueMessage, LABELS, labelSchema, reportFormSchema, type Label, type Photo, type Report } from '../../shared/types';
import { Button } from '../../shared/ui/Button';
import { Card, Field, inputClass } from '../../shared/ui/Field';
import { errorMessage, formatDateTime } from '../../shared/ui/format';
import { navigate } from '../../shared/ui/router';
import { Sheet } from '../../shared/ui/Sheet';
import { Empty, ErrorBox, Loading, Notice } from '../../shared/ui/states';
import { StoredImage } from '../../shared/ui/StoredImage';
import { showToast } from '../../shared/ui/toast';
import { useAsync } from '../../shared/ui/useAsync';
import { useSiteData, type SiteData } from '../../shared/ui/useSiteData';
import { savePdf } from './pdf';
import { pdfFileName, renderReportPages, type ReportRow } from './renderReport';

export function ReportEditor({ siteId, reportId }: { siteId: string; reportId: string }) {
  const loaded = useAsync(async () => {
    const [reports, rps, sites] = await Promise.all([repo.listReports(siteId), repo.listReportPhotos(reportId), repo.listSites()]);
    return { report: reports.find((r) => r.id === reportId) ?? null, rps, siteName: sites.find((s) => s.id === siteId)?.name ?? '' };
  }, `${siteId}:${reportId}`);
  const site = useSiteData(siteId);

  if (loaded.status === 'loading' || site.status === 'loading') return <Loading />;
  if (loaded.status === 'error') return <ErrorBox error={loaded.error} onRetry={loaded.reload} />;
  if (site.status === 'error') return <ErrorBox error={site.error} onRetry={site.reload} />;
  if (!loaded.data.report) {
    return (
      <Empty title="報告書が見つかりません">
        <a className="underline" href="#/reports">
          報告書の一覧に戻る
        </a>
      </Empty>
    );
  }
  return (
    <Editor
      key={loaded.data.report.id}
      report={loaded.data.report}
      initialOrder={loaded.data.rps.map((r) => r.photo_id)}
      siteName={loaded.data.siteName}
      data={site.data}
      reloadData={site.reload}
    />
  );
}

type EditorProps = { report: Report; initialOrder: string[]; siteName: string; data: SiteData; reloadData: () => void };

function Editor({ report: initialReport, initialOrder, siteName, data, reloadData }: EditorProps) {
  const [report, setReport] = useState(initialReport);
  const [order, setOrder] = useState<string[]>(initialOrder);
  const [meta, setMeta] = useState({ title: initialReport.title, author: initialReport.author, report_date: initialReport.report_date });
  const [memos, setMemos] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [metaMessage, setMetaMessage] = useState<string | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canvases = useRef<HTMLCanvasElement[]>([]);

  const photoById = useMemo(() => new Map(data.photos.map((p) => [p.id, p])), [data.photos]);
  const pointById = useMemo(() => new Map(data.points.map((p) => [p.id, p])), [data.points]);
  const planById = useMemo(() => new Map(data.plans.map((p) => [p.id, p])), [data.plans]);

  const items = order
    .map((id) => {
      const photo = photoById.get(id);
      const point = photo?.shot_point_id ? pointById.get(photo.shot_point_id) : undefined;
      const plan = point ? planById.get(point.plan_id) : undefined;
      return photo && point && plan ? { photo, point, plan } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const memoOf = (p: Photo) => memos[p.id] ?? p.memo;

  // 並び順・メモ・見出しが変わったら、少し待ってからプレビューを描き直す
  const previewKey = JSON.stringify({ order, memos, meta, items: items.map((i) => [i.photo.id, i.photo.updated_at, i.plan.updated_at]) });
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(async () => {
      setRendering(true);
      setRenderError(null);
      try {
        const rows: ReportRow[] = await Promise.all(
          items.map(async (i) => ({
            ...i,
            memo: memoOf(i.photo),
            photoUrl: await repo.fileUrl('photos', i.photo.image_path),
            planUrl: await repo.fileUrl('plans', i.plan.image_path),
          })),
        );
        const pages = await renderReportPages({ title: meta.title, author: meta.author, reportDate: meta.report_date, siteName, rows });
        if (!alive) return;
        canvases.current = pages;
        setPreviews(pages.map((c) => c.toDataURL('image/jpeg', 0.75)));
      } catch (e) {
        if (alive) setRenderError(errorMessage(e));
      } finally {
        if (alive) setRendering(false);
      }
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // previewKey に、描き直しに必要な値をすべてまとめている
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);

  const persist = async (next: string[]) => {
    const prev = order;
    setOrder(next);
    setError(null);
    try {
      const photos = next.map((id) => photoById.get(id)).filter((p): p is Photo => p !== undefined);
      await repo.saveReportPhotos(report, photos);
    } catch (e) {
      setOrder(prev);
      setError(e);
    }
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    void persist(next);
  };

  const sortByPlan = () => {
    const planIndex = new Map(data.plans.map((p, i) => [p.id, i]));
    const pointIndex = new Map(data.points.map((p, i) => [p.id, i]));
    const next = [...items]
      .sort(
        (a, b) =>
          (planIndex.get(a.plan.id) ?? 0) - (planIndex.get(b.plan.id) ?? 0) ||
          (pointIndex.get(a.point.id) ?? 0) - (pointIndex.get(b.point.id) ?? 0) ||
          a.photo.taken_at.localeCompare(b.photo.taken_at),
      )
      .map((i) => i.photo.id);
    void persist(next);
  };

  const saveMemo = async (photo: Photo) => {
    const v = memos[photo.id];
    if (v === undefined || v === photo.memo) return;
    try {
      // メモは写真のメモそのもの。報告書で直すと、元の写真のメモも変わる（spec.md report_photos）
      await repo.updatePhoto(photo, { memo: v.trim() });
      reloadData();
    } catch (e) {
      setError(e);
    }
  };

  const saveMeta = async () => {
    const parsed = reportFormSchema.safeParse(meta);
    if (!parsed.success) {
      setMetaMessage(firstIssueMessage(parsed.error));
      return;
    }
    setMetaMessage(null);
    if (parsed.data.title === report.title && parsed.data.author === report.author && parsed.data.report_date === report.report_date) return;
    try {
      setReport(await repo.updateReport(report.id, parsed.data));
    } catch (e) {
      setError(e);
    }
  };

  const downloadPdf = async () => {
    setSaving(true);
    try {
      await savePdf(canvases.current, pdfFileName(meta.title, meta.report_date));
      showToast('PDFを保存しました');
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  const removeReport = async () => {
    try {
      await repo.deleteReport(report.id);
      showToast('報告書を消しました（写真は残っています）');
      navigate('/reports');
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        <a className="underline" href="#/reports">
          報告書
        </a>{' '}
        ／ {report.title}
      </p>

      <Card title="見出し">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="報告書の名前" error={metaMessage}>
            <input className={inputClass} value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} onBlur={() => void saveMeta()} />
          </Field>
          <Field label="作成者">
            <input className={inputClass} value={meta.author} onChange={(e) => setMeta({ ...meta, author: e.target.value })} onBlur={() => void saveMeta()} />
          </Field>
          <Field label="作成日">
            <input type="date" className={inputClass} value={meta.report_date} onChange={(e) => setMeta({ ...meta, report_date: e.target.value })} onBlur={() => void saveMeta()} />
          </Field>
        </div>
      </Card>

      {error !== null && <ErrorBox error={error} />}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card
          title={`載せる写真（${items.length}枚）`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setAdding(true)}>＋ 写真を追加</Button>
              {items.length > 1 && <Button onClick={sortByPlan}>図面の地点順に並べる</Button>}
            </div>
          }
        >
          {items.length === 0 ? (
            <Empty title="まだ写真がありません">「写真を追加」から、場所の決まった写真を選んでください。</Empty>
          ) : (
            <ol className="flex flex-col gap-3">
              {items.map((it, i) => (
                <li key={it.photo.id} className="rounded-xl border border-line p-3">
                  <div className="grid grid-cols-[auto_72px_minmax(0,1fr)] items-start gap-3">
                    <span className="pt-1 text-sm font-bold">No.{i + 1}</span>
                    <StoredImage bucket="photos" path={it.photo.thumb_path} alt="" className="h-14 w-18 rounded-md object-cover" />
                    <div className="min-w-0 text-sm">
                      <p className="font-bold">{it.point.name}</p>
                      <p className="text-xs text-muted">
                        {it.plan.floor} {it.plan.name} ・ {formatDateTime(it.photo.taken_at)} ・ {formatDirection(it.photo.direction_deg)}
                      </p>
                    </div>
                  </div>
                  <Field label="状況説明（写真のメモ）">
                    <textarea
                      className={`${inputClass} mt-1 min-h-20`}
                      value={memoOf(it.photo)}
                      onChange={(e) => setMemos({ ...memos, [it.photo.id]: e.target.value })}
                      onBlur={() => void saveMemo(it.photo)}
                    />
                  </Field>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button aria-label={`No.${i + 1}を上へ`} onClick={() => move(i, -1)} disabled={i === 0}>
                      ↑ 上へ
                    </Button>
                    <Button aria-label={`No.${i + 1}を下へ`} onClick={() => move(i, 1)} disabled={i === items.length - 1}>
                      ↓ 下へ
                    </Button>
                    <Button variant="ghost" onClick={() => void persist(order.filter((id) => id !== it.photo.id))}>
                      外す
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card
          title="プレビュー（A4）"
          actions={
            <Button variant="accent" onClick={() => void downloadPdf()} disabled={items.length === 0 || rendering || saving || renderError !== null}>
              {saving ? 'PDFを作っています…' : 'PDFで保存'}
            </Button>
          }
        >
          {renderError && <ErrorBox error={new Error(renderError)} />}
          {rendering && previews.length === 0 && <Loading label="報告書を描いています…" />}
          <div className="flex flex-col gap-3">
            {previews.map((src, i) => (
              <img key={src.length + i} src={src} alt={`報告書 ${i + 1}ページ目`} className="w-full rounded border border-line bg-white shadow-sm" />
            ))}
          </div>
          {rendering && previews.length > 0 && <p className="mt-2 text-xs text-muted">描き直しています…</p>}
        </Card>
      </div>

      <div>
        {!confirmDelete ? (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            この報告書を消す
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-red-700">報告書を消します（写真は残ります）。</span>
            <Button variant="danger" onClick={() => void removeReport()}>
              消す
            </Button>
            <Button onClick={() => setConfirmDelete(false)}>やめる</Button>
          </div>
        )}
      </div>

      {adding && (
        <AddPhotos
          data={data}
          exclude={new Set(order)}
          onClose={() => setAdding(false)}
          onAdd={(ids) => {
            setAdding(false);
            void persist([...order, ...ids]);
          }}
        />
      )}
    </div>
  );
}

function AddPhotos({ data, exclude, onClose, onAdd }: { data: SiteData; exclude: Set<string>; onClose: () => void; onAdd: (ids: string[]) => void }) {
  const [planId, setPlanId] = useState('');
  const [label, setLabel] = useState<Label | ''>('');
  const [picked, setPicked] = useState<string[]>([]);
  const pointById = new Map(data.points.map((p) => [p.id, p]));

  const candidates = data.photos.filter((ph) => {
    if (exclude.has(ph.id) || ph.shot_point_id === null) return false;
    const pt = pointById.get(ph.shot_point_id);
    if (!pt) return false;
    if (planId && pt.plan_id !== planId) return false;
    if (label && ph.label !== label) return false;
    return true;
  });
  const unsorted = data.photos.filter((p) => p.shot_point_id === null).length;

  return (
    <Sheet title="報告書に写真を追加" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="図面">
            <select className={inputClass} value={planId} onChange={(e) => setPlanId(e.target.value)}>
              <option value="">すべて</option>
              {data.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.floor}・{p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ラベル">
            <select
              className={inputClass}
              value={label}
              onChange={(e) => {
                const v = labelSchema.safeParse(e.target.value);
                setLabel(v.success ? v.data : '');
              }}
            >
              <option value="">すべて</option>
              {LABELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {unsorted > 0 && <Notice>未分類の写真（{unsorted}枚）は入れられません。先に場所を決めてください。</Notice>}
        {candidates.length === 0 ? (
          <Empty title="追加できる写真がありません" />
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {candidates.map((ph) => {
              const on = picked.includes(ph.id);
              const pt = ph.shot_point_id ? pointById.get(ph.shot_point_id) : undefined;
              return (
                <li key={ph.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPicked(on ? picked.filter((id) => id !== ph.id) : [...picked, ph.id])}
                    className={`block w-full overflow-hidden rounded-lg border-2 bg-white text-left ${on ? 'border-accent' : 'border-line'}`}
                  >
                    <StoredImage bucket="photos" path={ph.thumb_path} alt="" className="aspect-[4/3] w-full object-cover" />
                    <span className="block truncate px-2 pt-1 text-xs font-bold">{pt?.name}</span>
                    <span className="block px-2 pb-1 text-xs text-muted">{formatDateTime(ph.taken_at)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <Button variant="primary" disabled={picked.length === 0} onClick={() => onAdd(picked)}>
          {picked.length}枚を追加する
        </Button>
      </div>
    </Sheet>
  );
}

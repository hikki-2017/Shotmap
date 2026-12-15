import { useState } from 'react';
import { formatDirection } from '../../shared/geometry';
import { LABELS, labelSchema, type Plan } from '../../shared/types';
import { Button } from '../../shared/ui/Button';
import { Card, Field, inputClass, PageTitle } from '../../shared/ui/Field';
import { formatDateTime } from '../../shared/ui/format';
import { countByPoint, pointLabel } from '../../shared/ui/planHelpers';
import { PlanView, type PlanPin } from '../../shared/ui/PlanView';
import { Empty, ErrorBox, Loading, Notice } from '../../shared/ui/states';
import { StoredImage } from '../../shared/ui/StoredImage';
import { useSiteData } from '../../shared/ui/useSiteData';
import { useStoredUrl } from '../../shared/ui/useStoredUrl';
import { emptyFilters, filterPhotos, hasFilter, type Filters } from './filters';
import { PhotoDetail } from './PhotoDetail';

/** 探す：図面のピンから、または検索（キーワード・階・ラベル・撮影日）で写真を探す */
export function BrowsePage({ siteId }: { siteId: string }) {
  const data = useSiteData(siteId);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [planId, setPlanId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const plans = data.status === 'ready' ? data.data.plans : [];
  const plan: Plan | null = plans.find((p) => p.id === planId) ?? plans[0] ?? null;
  const planImage = useStoredUrl('plans', plan?.image_path ?? null);

  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} onRetry={data.reload} />;

  const { points, photos } = data.data;
  const floors = [...new Set(plans.map((p) => p.floor))];
  const withoutPoint = { ...filters, pointId: null };
  const matched = filterPhotos(photos, points, plans, filters);
  const countsForPins = countByPoint(filterPhotos(photos, points, plans, withoutPoint));
  const planPoints = plan ? points.filter((p) => p.plan_id === plan.id) : [];
  const unsortedCount = photos.filter((p) => p.shot_point_id === null).length;
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch });

  const pins: PlanPin[] = planPoints.map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    label: pointLabel(planPoints, p),
    variant: filters.pointId === p.id ? 'selected' : (countsForPins.get(p.id) ?? 0) > 0 ? 'done' : p.planned ? 'planned' : 'free',
    count: countsForPins.get(p.id),
    title: `${p.name}（写真 ${countsForPins.get(p.id) ?? 0}枚）`,
    onSelect: () => set({ pointId: filters.pointId === p.id ? null : p.id }),
  }));

  const open = matched.find((p) => p.id === openId) ?? photos.find((p) => p.id === openId) ?? null;
  const openPoint = open?.shot_point_id ? (points.find((p) => p.id === open.shot_point_id) ?? null) : null;
  const openPlan = openPoint ? (plans.find((p) => p.id === openPoint.plan_id) ?? null) : null;
  const selectedPoint = filters.pointId ? points.find((p) => p.id === filters.pointId) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="図面のピンをタップすると、その地点の写真にしぼれます。">写真を探す</PageTitle>
      {unsortedCount > 0 && (
        <Notice>
          未分類の写真が {unsortedCount}枚あります。{' '}
          <a className="font-bold underline" href="#/unsorted">
            振り分ける
          </a>
        </Notice>
      )}

      <Card title="しぼりこみ">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="キーワード" help="メモ・地点名・図面名・ラベル">
            <input type="search" className={inputClass} value={filters.keyword} onChange={(e) => set({ keyword: e.target.value })} placeholder="例：配筋、LDK" />
          </Field>
          <Field label="階">
            <select className={inputClass} value={filters.floor} onChange={(e) => set({ floor: e.target.value })}>
              <option value="">すべて</option>
              {floors.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ラベル">
            <select
              className={inputClass}
              value={filters.label}
              onChange={(e) => {
                const v = labelSchema.safeParse(e.target.value);
                set({ label: v.success ? v.data : '' });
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
          <Field label="撮影日">
            <input type="date" className={inputClass} value={filters.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
        </div>
        {hasFilter(filters) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {selectedPoint && <span className="rounded-full bg-orange-100 px-3 py-1">地点：{selectedPoint.name}</span>}
            <Button variant="ghost" onClick={() => setFilters(emptyFilters)}>
              しぼりこみを外す
            </Button>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card
          title="図面"
          actions={
            plans.length > 1 ? (
              <select
                aria-label="図面を選ぶ"
                className={`${inputClass} w-auto`}
                value={plan?.id ?? ''}
                onChange={(e) => {
                  setPlanId(e.target.value);
                  set({ pointId: null });
                }}
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.floor}・{p.name}
                  </option>
                ))}
              </select>
            ) : undefined
          }
        >
          {!plan ? (
            <Empty title="図面がまだありません">
              <a className="underline" href="#/plans/new">
                図面を登録する
              </a>
            </Empty>
          ) : planImage.url ? (
            <PlanView imageUrl={planImage.url} width={plan.width} height={plan.height} pins={pins} ariaLabel={`${plan.name}の図面と地点`} />
          ) : planImage.error ? (
            <ErrorBox error={new Error(planImage.error)} />
          ) : (
            <Loading label="図面を読み込んでいます…" />
          )}
          <p className="mt-2 text-xs text-muted">数字は予定地点の番号、右上は写真の枚数です。地点ごとの枚数で数えています。</p>
        </Card>

        <Card title={`写真（${matched.length}枚）`}>
          {matched.length === 0 ? (
            <Empty title={photos.length === 0 ? '写真がまだありません' : '条件に合う写真がありません'}>
              {photos.length === 0 ? (
                <a className="underline" href="#/capture">
                  写真を追加する
                </a>
              ) : (
                'しぼりこみを変えてみてください'
              )}
            </Empty>
          ) : (
            <ul className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto">
              {matched.map((ph) => {
                const pt = ph.shot_point_id ? points.find((p) => p.id === ph.shot_point_id) : undefined;
                return (
                  <li key={ph.id}>
                    <button type="button" onClick={() => setOpenId(ph.id)} className="grid w-full grid-cols-[88px_minmax(0,1fr)] items-center gap-3 rounded-xl border border-line bg-white p-2 text-left hover:border-ink">
                      <StoredImage bucket="photos" path={ph.thumb_path} alt="" className="h-16 w-22 rounded-md object-cover" />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-bold">{pt ? pt.name : '未分類'}</span>
                          {ph.label && <span className="rounded-full bg-paper px-2 py-0.5 text-xs">{ph.label}</span>}
                        </span>
                        <span className="block text-xs text-muted">
                          {formatDateTime(ph.taken_at)} ・ {formatDirection(ph.direction_deg)}
                        </span>
                        {ph.memo && <span className="block truncate text-xs text-muted">{ph.memo}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {open && (
        <PhotoDetail
          key={open.id}
          photo={open}
          point={openPoint}
          plan={openPlan}
          planPoints={openPlan ? points.filter((p) => p.plan_id === openPlan.id) : []}
          onClose={() => setOpenId(null)}
          onChanged={data.reload}
        />
      )}
    </div>
  );
}

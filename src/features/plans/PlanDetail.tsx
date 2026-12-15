import { useState } from 'react';
import { repo } from '../../shared/db';
import { DIRECTION_CHOICES, formatDirection, normalizeDeg } from '../../shared/geometry';
import { firstIssueMessage, planFormSchema, type Plan } from '../../shared/types';
import { Button, LinkButton } from '../../shared/ui/Button';
import { Card, Field, inputClass } from '../../shared/ui/Field';
import { navigate } from '../../shared/ui/router';
import { Empty, ErrorBox, Loading, Notice } from '../../shared/ui/states';
import { showToast } from '../../shared/ui/toast';
import { useSiteData } from '../../shared/ui/useSiteData';
import { useStoredUrl } from '../../shared/ui/useStoredUrl';
import { PlanCalibrationTab } from './PlanCalibrationTab';
import { PlanCornersTab } from './PlanCornersTab';
import { PlanPointsTab } from './PlanPointsTab';

type Tab = 'points' | 'calibration' | 'north' | 'corners' | 'info';
const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'points', label: '撮影予定地点' },
  { id: 'calibration', label: '基準点' },
  { id: 'north', label: '方位' },
  { id: 'corners', label: '四隅' },
  { id: 'info', label: '名前・削除' },
];

export function PlanDetail({ siteId, planId }: { siteId: string; planId: string }) {
  const data = useSiteData(siteId);
  const [tab, setTab] = useState<Tab>('points');
  const plan = data.status === 'ready' ? (data.data.plans.find((p) => p.id === planId) ?? null) : null;
  const image = useStoredUrl('plans', plan?.image_path ?? null);

  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} onRetry={data.reload} />;
  if (!plan) {
    return (
      <Empty title="図面が見つかりません">
        <a className="underline" href="#/plans">
          図面の一覧に戻る
        </a>
      </Empty>
    );
  }

  const points = data.data.points.filter((p) => p.plan_id === plan.id);
  const ids = new Set(points.map((p) => p.id));
  const photos = data.data.photos.filter((ph) => ph.shot_point_id !== null && ids.has(ph.shot_point_id));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-muted">
            <a className="underline" href="#/plans">
              図面
            </a>{' '}
            ／ {plan.floor}
          </p>
          <h1 className="text-xl font-bold">{plan.name}</h1>
        </div>
        <LinkButton href="#/capture" variant="primary">
          この現場で写真を撮る
        </LinkButton>
      </div>

      <div role="tablist" aria-label="図面の設定" className="flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-11 shrink-0 rounded-lg px-4 text-sm font-medium ${tab === t.id ? 'bg-ink text-white' : 'bg-white text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card>
        {image.error && <ErrorBox error={new Error(image.error)} />}
        {!image.url && !image.error && (tab === 'points' || tab === 'calibration') && <Loading label="図面を読み込んでいます…" />}
        {image.url && tab === 'points' && <PlanPointsTab plan={plan} points={points} photos={photos} imageUrl={image.url} onChanged={data.reload} />}
        {image.url && tab === 'calibration' && <PlanCalibrationTab key={plan.updated_at} plan={plan} points={points} imageUrl={image.url} onChanged={data.reload} />}
        {tab === 'north' && <NorthEditor key={plan.updated_at} plan={plan} onChanged={data.reload} />}
        {tab === 'corners' && <PlanCornersTab plan={plan} pointCount={points.length} onChanged={data.reload} />}
        {tab === 'info' && <InfoEditor key={plan.updated_at} plan={plan} photoCount={photos.length} onChanged={data.reload} />}
      </Card>
    </div>
  );
}

/** 図面の上方向の方位（north_deg）。写真の向きの矢印を図面に正しく描くために使う */
function NorthEditor({ plan, onChanged }: { plan: Plan; onChanged: () => void }) {
  const [value, setValue] = useState(String(plan.north_deg));
  const [error, setError] = useState<unknown>(null);

  const save = async (deg: number) => {
    setError(null);
    try {
      await repo.updatePlan(plan.id, { north_deg: normalizeDeg(deg) });
      showToast('方位を保存しました');
      onChanged();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="flex max-w-xl flex-col gap-3">
      <p className="text-sm">
        図面の上は、どの方位を向いていますか？ いま：<strong>{formatDirection(plan.north_deg)}</strong>
      </p>
      <div className="grid grid-cols-4 gap-2">
        {DIRECTION_CHOICES.filter((c) => c.deg % 90 === 0).map((c) => (
          <Button key={c.deg} aria-pressed={Math.round(plan.north_deg) === c.deg} variant={Math.round(plan.north_deg) === c.deg ? 'primary' : 'secondary'} onClick={() => void save(c.deg)}>
            {c.name}
          </Button>
        ))}
      </div>
      <div className="flex items-end gap-2">
        <Field label="角度で入れる（北=0、東=90）">
          <input inputMode="numeric" className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Button
          onClick={() => {
            const n = Number(value);
            if (Number.isFinite(n)) void save(n);
            else setError(new Error('角度は数字で入れてください'));
          }}
        >
          保存
        </Button>
      </div>
      <Notice>図面の方位記号を見て選んでください。写真の向きの矢印は「写真の向き − 図面の上の方位」で描きます。</Notice>
      {error !== null && <ErrorBox error={error} />}
    </div>
  );
}

function InfoEditor({ plan, photoCount, onChanged }: { plan: Plan; photoCount: number; onChanged: () => void }) {
  const [name, setName] = useState(plan.name);
  const [floor, setFloor] = useState(plan.floor);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [confirming, setConfirming] = useState(false);

  const save = async () => {
    const parsed = planFormSchema.safeParse({ name, floor });
    if (!parsed.success) {
      setMessage(firstIssueMessage(parsed.error));
      return;
    }
    setMessage(null);
    try {
      await repo.updatePlan(plan.id, parsed.data);
      showToast('保存しました');
      onChanged();
    } catch (e) {
      setError(e);
    }
  };

  const remove = async () => {
    try {
      await repo.deletePlan(plan);
      showToast('図面を消しました');
      navigate('/plans');
    } catch (e) {
      setError(e);
      setConfirming(false);
    }
  };

  return (
    <div className="flex max-w-xl flex-col gap-3">
      <Field label="図面の名前" error={message}>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="階" help="階での検索に使います">
        <input className={inputClass} value={floor} onChange={(e) => setFloor(e.target.value)} />
      </Field>
      <div>
        <Button variant="primary" onClick={() => void save()}>
          保存
        </Button>
      </div>
      {error !== null && <ErrorBox error={error} />}
      <hr className="border-line" />
      {photoCount > 0 ? (
        <p className="text-sm text-muted">写真が {photoCount}枚ある図面は消せません。</p>
      ) : confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-red-700">図面と地点が消えます。元に戻せません。</span>
          <Button variant="danger" onClick={() => void remove()}>
            消す
          </Button>
          <Button onClick={() => setConfirming(false)}>やめる</Button>
        </div>
      ) : (
        <div>
          <Button variant="danger" onClick={() => setConfirming(true)}>
            この図面を消す
          </Button>
        </div>
      )}
    </div>
  );
}

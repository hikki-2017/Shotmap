import { useState } from 'react';
import { clearLocalData, repo } from '../shared/db';
import { firstIssueMessage, siteFormSchema } from '../shared/types';
import { Button } from '../shared/ui/Button';
import { Card, Field, inputClass, PageTitle } from '../shared/ui/Field';
import { navigate } from '../shared/ui/router';
import { useSite } from '../shared/ui/site';
import { Empty, ErrorBox, Loading, Notice } from '../shared/ui/states';
import { showToast } from '../shared/ui/toast';
import { useAsync } from '../shared/ui/useAsync';
import { createSampleSite } from './sample';

/** 現場を選ぶ・作る */
export function SitesPage() {
  const { siteId, setSiteId } = useSite();
  const [tick, setTick] = useState(0);
  const sites = useAsync(() => repo.listSites(), String(tick));
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const choose = (id: string) => {
    setSiteId(id);
    navigate('/');
  };

  const create = async () => {
    const parsed = siteFormSchema.safeParse({ name });
    if (!parsed.success) {
      setMessage(firstIssueMessage(parsed.error));
      return;
    }
    setMessage(null);
    setBusy('create');
    try {
      const s = await repo.createSite(parsed.data.name);
      choose(s.id);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  const sample = async () => {
    setBusy('sample');
    setError(null);
    try {
      const id = await createSampleSite(repo);
      showToast('サンプルの現場を作りました');
      choose(id);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  const clearAll = async () => {
    setBusy('clear');
    try {
      await clearLocalData();
      setSiteId(null);
      setConfirmClear(false);
      setTick((t) => t + 1);
      showToast('このブラウザのデータをすべて消しました');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="現場ごとに、図面・写真・報告書をまとめます。">現場</PageTitle>
      {error !== null && <ErrorBox error={error} />}

      {repo.mode === 'local' && (
        <Card title="まずは試してみる">
          <p className="mb-3 text-sm text-muted">作り物の図面と写真で、登録から報告書のPDFまでの流れをすぐに試せます。</p>
          <Button variant="primary" onClick={() => void sample()} disabled={busy !== null}>
            {busy === 'sample' ? 'サンプルを作っています…' : 'サンプルの現場で試す'}
          </Button>
        </Card>
      )}

      {sites.status === 'loading' && <Loading />}
      {sites.status === 'error' && <ErrorBox error={sites.error} onRetry={sites.reload} />}
      {sites.status === 'ready' &&
        (sites.data.length === 0 ? (
          <Empty title="現場がまだありません">下から現場を作ってください。</Empty>
        ) : (
          <ul className="flex flex-col gap-2">
            {sites.data.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => choose(s.id)}
                  className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-left ${s.id === siteId ? 'border-accent bg-orange-50' : 'border-line bg-white hover:border-ink'}`}
                >
                  <span className="font-bold">{s.name}</span>
                  {s.id === siteId && <span className="text-xs text-accent">選んでいる現場</span>}
                </button>
              </li>
            ))}
          </ul>
        ))}

      <Card title="現場を作る">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label="現場名" error={message}>
              <input className={inputClass} value={name} placeholder="例：○○邸 新築工事" onChange={(e) => setName(e.target.value)} />
            </Field>
          </div>
          <Button variant="primary" onClick={() => void create()} disabled={busy !== null}>
            作る
          </Button>
        </div>
      </Card>

      {repo.mode === 'local' && (
        <Card title="お試しモードのデータ">
          <Notice>データはこのブラウザの中だけにあり、ほかの端末やチームの人には見えません。</Notice>
          <div className="mt-3">
            {!confirmClear ? (
              <Button variant="danger" onClick={() => setConfirmClear(true)}>
                このブラウザのデータをすべて消す
              </Button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-red-700">現場・図面・写真・報告書がすべて消えます。元に戻せません。</span>
                <Button variant="danger" onClick={() => void clearAll()} disabled={busy !== null}>
                  消す
                </Button>
                <Button onClick={() => setConfirmClear(false)}>やめる</Button>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

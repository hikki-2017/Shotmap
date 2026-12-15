import { useState } from 'react';
import { repo } from '../../shared/db';
import { firstIssueMessage, reportFormSchema } from '../../shared/types';
import { Button } from '../../shared/ui/Button';
import { Card, Field, inputClass, PageTitle } from '../../shared/ui/Field';
import { formatDateKey, todayKey } from '../../shared/ui/format';
import { navigate } from '../../shared/ui/router';
import { Empty, ErrorBox, Loading } from '../../shared/ui/states';
import { useAsync } from '../../shared/ui/useAsync';

export function ReportsPage({ siteId }: { siteId: string }) {
  const reports = useAsync(() => repo.listReports(siteId), siteId);
  const [title, setTitle] = useState('配筋検査 写真報告書');
  const [author, setAuthor] = useState('');
  const [date, setDate] = useState(todayKey);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    const parsed = reportFormSchema.safeParse({ title, author, report_date: date });
    if (!parsed.success) {
      setMessage(firstIssueMessage(parsed.error));
      return;
    }
    setMessage(null);
    setBusy(true);
    try {
      const r = await repo.createReport({ site_id: siteId, ...parsed.data });
      navigate(`/reports/${r.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="場所の決まった写真を並べて、PDFの報告書にします。">報告書</PageTitle>
      <Card title="新しい報告書">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="報告書の名前" error={message}>
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="作成者">
            <input className={inputClass} value={author} onChange={(e) => setAuthor(e.target.value)} />
          </Field>
          <Field label="作成日">
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {error !== null && (
          <div className="mt-3">
            <ErrorBox error={error} />
          </div>
        )}
        <Button variant="primary" className="mt-3" onClick={() => void create()} disabled={busy}>
          作る
        </Button>
      </Card>

      {reports.status === 'loading' && <Loading />}
      {reports.status === 'error' && <ErrorBox error={reports.error} onRetry={reports.reload} />}
      {reports.status === 'ready' &&
        (reports.data.length === 0 ? (
          <Empty title="報告書はまだありません" />
        ) : (
          <ul className="flex flex-col gap-2">
            {reports.data.map((r) => (
              <li key={r.id}>
                <a href={`#/reports/${r.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3 hover:border-ink">
                  <span className="font-bold">{r.title}</span>
                  <span className="text-sm text-muted">
                    {formatDateKey(r.report_date)}
                    {r.author && `・${r.author}`}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}

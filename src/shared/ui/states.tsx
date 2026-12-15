import type { ReactNode } from 'react';
import { Button } from './Button';
import { errorMessage } from './format';

/** 読み込み中 */
export function Loading({ label = '読み込み中…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-8 text-sm text-muted">
      <span aria-hidden="true" className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-ink" />
      {label}
    </div>
  );
}

/** 空のとき */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line-strong bg-white px-4 py-8 text-center">
      <p className="font-bold">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

/** エラー（握りつぶさずに見せる） */
export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
      <p className="font-bold">エラーが起きました</p>
      <p className="mt-1">{errorMessage(error)}</p>
      {onRetry && (
        <Button className="mt-3" onClick={onRetry}>
          もう一度読み込む
        </Button>
      )}
    </div>
  );
}

/** 小さな注意書き（警告） */
export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'ok'; children: ReactNode }) {
  const cls =
    tone === 'warn'
      ? 'border-orange-300 bg-orange-50 text-orange-950'
      : tone === 'ok'
        ? 'border-green-300 bg-green-50 text-green-950'
        : 'border-line bg-paper text-ink';
  return <div className={`rounded-lg border px-3 py-2 text-sm ${cls}`}>{children}</div>;
}

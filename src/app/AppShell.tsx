import type { ReactNode } from 'react';
import { repo } from '../shared/db';

const NAV: ReadonlyArray<{ href: string; label: string; match: (p: string) => boolean }> = [
  { href: '#/', label: 'ホーム', match: (p) => p === '/' },
  { href: '#/plans', label: '図面', match: (p) => p.startsWith('/plans') },
  { href: '#/capture', label: '撮る', match: (p) => p.startsWith('/capture') || p.startsWith('/unsorted') },
  { href: '#/browse', label: '探す', match: (p) => p.startsWith('/browse') },
  { href: '#/reports', label: '報告書', match: (p) => p.startsWith('/reports') },
];

export function AppShell({ path, siteName, userEmail, onSignOut, children }: { path: string; siteName: string | null; userEmail: string | null; onSignOut: () => void; children: ReactNode }) {
  return (
    <div className="min-h-dvh pb-24 md:pb-8">
      <header className="sticky top-0 z-30 bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <a href="#/" className="py-2 text-lg font-bold">
            撮影地点マップ
          </a>
          {repo.mode === 'local' && <span className="rounded bg-orange-200 px-2 py-0.5 text-xs font-bold text-orange-950">お試しモード</span>}
          <nav aria-label="メニュー" className="ml-auto hidden gap-1 md:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} aria-current={n.match(path) ? 'page' : undefined} className={`flex min-h-11 items-center rounded-lg px-3 text-sm ${n.match(path) ? 'bg-white font-bold text-ink' : 'text-gray-200 hover:bg-white/10'}`}>
                {n.label}
              </a>
            ))}
          </nav>
          <div className="flex w-full items-center gap-3 text-xs text-gray-300 md:w-auto">
            {siteName && (
              <a href="#/sites" className="min-h-11 truncate py-3 underline">
                現場：{siteName}
              </a>
            )}
            {userEmail && (
              <button type="button" onClick={onSignOut} className="ml-auto min-h-11 underline md:ml-0">
                ログアウト
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-4">{children}</main>
      <nav aria-label="メニュー" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white md:hidden">
        {NAV.map((n) => (
          <a key={n.href} href={n.href} aria-current={n.match(path) ? 'page' : undefined} className={`flex min-h-16 items-center justify-center text-sm ${n.match(path) ? 'font-bold text-accent' : 'text-ink'}`}>
            {n.label}
          </a>
        ))}
      </nav>
    </div>
  );
}

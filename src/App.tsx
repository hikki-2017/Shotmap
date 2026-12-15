import { useEffect, useState } from 'react';
import { AppShell } from './app/AppShell';
import { HomePage } from './app/HomePage';
import { LoginPage } from './app/LoginPage';
import { SitesPage } from './app/SitesPage';
import { BrowsePage } from './features/browse/BrowsePage';
import { CapturePage } from './features/capture/CapturePage';
import { UnsortedPage } from './features/capture/UnsortedPage';
import { PlanDetail } from './features/plans/PlanDetail';
import { PlanNew } from './features/plans/PlanNew';
import { PlansPage } from './features/plans/PlansPage';
import { ReportEditor } from './features/report/ReportEditor';
import { ReportsPage } from './features/report/ReportsPage';
import { repo } from './shared/db';
import { matchPath, useHashPath } from './shared/ui/router';
import { useSite } from './shared/ui/site';
import { ErrorBox, Loading } from './shared/ui/states';
import { ToastHost } from './shared/ui/ToastHost';
import { useAsync } from './shared/ui/useAsync';

export function App() {
  const [authTick, setAuthTick] = useState(0);
  const auth = useAsync(() => repo.getUserEmail(), String(authTick));

  useEffect(() => repo.onAuthChange(() => setAuthTick((t) => t + 1)), []);

  if (auth.status === 'loading') return <Loading />;
  if (auth.status === 'error') return <ErrorBox error={auth.error} onRetry={auth.reload} />;
  if (repo.mode === 'supabase' && auth.data === null) return <LoginPage onLoggedIn={() => setAuthTick((t) => t + 1)} />;

  return (
    <>
      <SignedIn userEmail={auth.data} onSignOut={() => void repo.signOut().then(() => setAuthTick((t) => t + 1))} />
      <ToastHost />
    </>
  );
}

function SignedIn({ userEmail, onSignOut }: { userEmail: string | null; onSignOut: () => void }) {
  const path = useHashPath();
  const { siteId } = useSite();
  const sites = useAsync(() => repo.listSites(), `${siteId ?? ''}:${path === '/sites' ? 'sites' : ''}`);
  const site = sites.status === 'ready' ? (sites.data.find((s) => s.id === siteId) ?? null) : null;

  let content;
  if (sites.status === 'loading') content = <Loading />;
  else if (sites.status === 'error') content = <ErrorBox error={sites.error} onRetry={sites.reload} />;
  // 現場を選んでいない（または選んでいた現場がない）ときは、現場を選んでもらう
  else if (!site || path === '/sites') content = <SitesPage />;
  else content = <Routes path={path} siteId={site.id} siteName={site.name} />;

  return (
    <AppShell path={path} siteName={site?.name ?? null} userEmail={userEmail} onSignOut={onSignOut}>
      {content}
    </AppShell>
  );
}

function Routes({ path, siteId, siteName }: { path: string; siteId: string; siteName: string }) {
  let m: Record<string, string> | null;
  if (matchPath('/plans', path)) return <PlansPage siteId={siteId} />;
  if (matchPath('/plans/new', path)) return <PlanNew siteId={siteId} />;
  if ((m = matchPath('/plans/:id', path))) return <PlanDetail key={m.id} siteId={siteId} planId={m.id} />;
  if (matchPath('/capture', path)) return <CapturePage siteId={siteId} />;
  if (matchPath('/unsorted', path)) return <UnsortedPage siteId={siteId} />;
  if (matchPath('/browse', path)) return <BrowsePage siteId={siteId} />;
  if (matchPath('/reports', path)) return <ReportsPage siteId={siteId} />;
  if ((m = matchPath('/reports/:id', path))) return <ReportEditor key={m.id} siteId={siteId} reportId={m.id} />;
  return <HomePage siteId={siteId} siteName={siteName} />;
}

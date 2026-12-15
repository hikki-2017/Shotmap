import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ToastHost } from './shared/ui/ToastHost';

// 土台のPR。画面（features）は次のPRで入る
const el = document.getElementById('root');
if (!el) throw new Error('#root が見つかりません');
createRoot(el).render(
  <StrictMode>
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-xl font-bold">撮影地点マップ</h1>
      <p className="mt-2 text-sm text-muted">土台（shared・supabase）だけが入っています。画面は次のPRで入ります。</p>
    </main>
    <ToastHost />
  </StrictMode>,
);

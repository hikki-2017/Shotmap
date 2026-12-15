import { useEffect, useState } from 'react';

export function ToastHost() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    const onToast = (e: Event) => {
      if (!(e instanceof CustomEvent) || typeof e.detail !== 'string') return;
      setMessage(e.detail);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMessage(null), 3000);
    };
    window.addEventListener('shotmap:toast', onToast);
    return () => {
      window.removeEventListener('shotmap:toast', onToast);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 transition-opacity ${message ? 'opacity-100' : 'opacity-0'}`}
    >
      {message && <div className="rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-lg">{message}</div>}
    </div>
  );
}

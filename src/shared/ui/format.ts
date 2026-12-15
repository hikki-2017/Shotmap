const pad = (n: number) => String(n).padStart(2, '0');

/** "2026/12/04 09:12"（端末の時刻で表示） */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '日時不明';
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "2026-12-04"（端末の日付。撮影日の検索に使う） */
export function localDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayKey(): string {
  return localDateKey(new Date().toISOString());
}

/** "2026-12-04" → "2026年12月4日" */
export function formatDateKey(key: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return key;
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
}

/** エラーを画面に出す一文にする（握りつぶさずに見せる） */
export function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  return '思わぬエラーが起きました。もう一度試してください';
}

import { useState } from 'react';
import { repo } from '../shared/db';
import { Button } from '../shared/ui/Button';
import { Card, Field, inputClass } from '../shared/ui/Field';
import { ErrorBox } from '../shared/ui/states';

/** ログイン（チームに招待された人だけが使える。自由な新規登録はSupabaseの設定でオフにする） */
export function LoginPage({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await repo.signIn(email.trim(), password);
      onLoggedIn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-4">
      <h1 className="text-2xl font-bold">撮影地点マップ</h1>
      <Card title="ログイン">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field label="メールアドレス">
            <input type="email" autoComplete="email" required className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="パスワード">
            <input type="password" autoComplete="current-password" required className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error !== null && <ErrorBox error={error} />}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'ログインしています…' : 'ログイン'}
          </Button>
        </form>
      </Card>
      <p className="text-xs text-muted">アカウントはチームの管理者から招待されます。</p>
    </main>
  );
}

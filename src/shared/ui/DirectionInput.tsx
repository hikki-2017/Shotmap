import { useState } from 'react';
import { DIRECTION_CHOICES, formatDirection, normalizeDeg } from '../geometry';
import type { DirectionSource } from '../types';
import { Button } from './Button';
import { readCompassHeading } from './compass';
import { inputClass } from './Field';
import { errorMessage } from './format';

export type DirectionValue = { deg: number | null; source: DirectionSource | null };

const SOURCE_TEXT: Record<DirectionSource, string> = {
  exif: '写真の方位情報から',
  compass: 'コンパスから',
  manual: '手入力',
};

/**
 * 向きの入力。写真の方位情報 → コンパス → 手動 の順で使う（AGENTS.md 2章）。
 * 自動で入った向きも、必ず手で直せる。
 */
export function DirectionInput({ value, onChange }: { value: DirectionValue; onChange: (v: DirectionValue) => void }) {
  const [busy, setBusy] = useState(false);
  const [compassError, setCompassError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const useCompass = async () => {
    setBusy(true);
    setCompassError(null);
    try {
      const deg = await readCompassHeading();
      onChange({ deg, source: 'compass' });
    } catch (e) {
      setCompassError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const applyDraft = () => {
    if (draft.trim() === '') return;
    const n = Number(draft);
    if (!Number.isFinite(n)) {
      setCompassError('向きは数字（0〜359）で入れてください');
      return;
    }
    onChange({ deg: normalizeDeg(n), source: 'manual' });
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-bold">{formatDirection(value.deg)}</p>
        {value.source && <p className="text-xs text-muted">{SOURCE_TEXT[value.source]}</p>}
      </div>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="向きを選ぶ">
        {DIRECTION_CHOICES.map((c) => {
          const on = value.deg !== null && Math.round(value.deg) === c.deg;
          return (
            <button
              key={c.deg}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ deg: c.deg, source: 'manual' })}
              className={`min-h-11 rounded-lg border text-sm font-bold ${on ? 'border-ink bg-ink text-white' : 'border-line-strong bg-white text-ink'}`}
            >
              {c.name}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={useCompass} disabled={busy}>
          {busy ? 'コンパスを読んでいます…' : 'コンパスで向きを取る'}
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <span className="sr-only">向き（度）</span>
          <input
            inputMode="numeric"
            placeholder="度で入力"
            className={`${inputClass} w-28`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={applyDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyDraft();
            }}
          />
        </label>
        {value.deg !== null && (
          <Button variant="ghost" onClick={() => onChange({ deg: null, source: null })}>
            向きなしにする
          </Button>
        )}
      </div>
      {compassError && (
        <p role="alert" className="text-sm text-orange-900">
          {compassError}
        </p>
      )}
      <p className="text-xs text-muted">鉄筋や鉄骨の近くでは、コンパスがずれます。違っていたら手で直してください。</p>
    </div>
  );
}

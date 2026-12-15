import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: T };

/**
 * 読み込み中・エラー・読み込み済みの3つの状態を持つ非同期の読み込み。
 * key が変わると「読み込み中」に戻して読み込み直す。
 * reload() のときは、画面がちらつかないよう、今のデータを見せたまま裏で読み込み直す。
 */
export function useAsync<T>(load: () => Promise<T>, key: string): AsyncState<T> & { reload: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (lastKey.current !== key) {
      lastKey.current = key;
      setState({ status: 'loading' });
    }
    load().then(
      (data) => alive && setState({ status: 'ready', data }),
      (error: unknown) => {
        console.error(error);
        if (alive) setState({ status: 'error', error });
      },
    );
    return () => {
      alive = false;
    };
    // load は毎回作り直される関数なので、読み込み直す合図は key と tick だけにする
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

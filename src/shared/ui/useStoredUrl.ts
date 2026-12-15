import { useEffect, useState } from 'react';
import { repo } from '../db';
import type { Bucket } from '../types';
import { errorMessage } from './format';

/** 保存した画像の表示用URL（Supabaseでは署名付きURL）を取ってくる */
export function useStoredUrl(bucket: Bucket, path: string | null): { url: string | null; error: string | null } {
  const [state, setState] = useState<{ key: string; url: string | null; error: string | null }>({ key: '', url: null, error: null });
  const key = `${bucket}/${path ?? ''}`;

  useEffect(() => {
    if (!path) return;
    let alive = true;
    repo.fileUrl(bucket, path).then(
      (url) => alive && setState({ key, url, error: null }),
      (e: unknown) => alive && setState({ key, url: null, error: errorMessage(e) }),
    );
    return () => {
      alive = false;
    };
  }, [bucket, path, key]);

  if (state.key !== key) return { url: null, error: null };
  return { url: state.url, error: state.error };
}

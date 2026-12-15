import type { Bucket } from '../types';
import { useStoredUrl } from './useStoredUrl';

/** 保存した画像を表示する（読み込み中・エラーの表示つき） */
export function StoredImage({ bucket, path, alt, className = '' }: { bucket: Bucket; path: string; alt: string; className?: string }) {
  const { url, error } = useStoredUrl(bucket, path);
  if (error) {
    return (
      <div role="img" aria-label={alt} className={`flex items-center justify-center bg-paper text-xs text-muted ${className}`}>
        画像を読み込めません
      </div>
    );
  }
  if (!url) return <div aria-hidden="true" className={`animate-pulse bg-paper ${className}`} />;
  return <img src={url} alt={alt} className={className} />;
}

import { createContext, useContext } from 'react';

export type SiteContextValue = { siteId: string | null; setSiteId: (id: string | null) => void };

export const SiteContext = createContext<SiteContextValue | null>(null);

/** いま選んでいる現場 */
export function useSite(): SiteContextValue {
  const v = useContext(SiteContext);
  if (!v) throw new Error('SiteProvider の外で useSite が使われました');
  return v;
}

export const SITE_STORAGE_KEY = 'shotmap.siteId';

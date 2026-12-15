import { useCallback, useState, type ReactNode } from 'react';
import { SITE_STORAGE_KEY, SiteContext } from './site';

function readStored(): string | null {
  try {
    return localStorage.getItem(SITE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function SiteProvider({ children }: { children: ReactNode }) {
  const [siteId, setState] = useState<string | null>(readStored);
  const setSiteId = useCallback((id: string | null) => {
    setState(id);
    try {
      if (id) localStorage.setItem(SITE_STORAGE_KEY, id);
      else localStorage.removeItem(SITE_STORAGE_KEY);
    } catch {
      // 保存できなくても、今の画面では使える
    }
  }, []);
  return <SiteContext.Provider value={{ siteId, setSiteId }}>{children}</SiteContext.Provider>;
}

import { createLocalRepo } from './local';
import type { Repo } from './repo';
import { createSupabaseRepo } from './supabase';

export * from './repo';
export { clearLocalData } from './local';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * データの保存先。
 * .env に VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY があればSupabase、なければお試しモード。
 * （anonキーは公開してよいキー。service_role キーは絶対にここに入れない）
 */
export const repo: Repo = url && anonKey ? createSupabaseRepo(url, anonKey) : createLocalRepo();

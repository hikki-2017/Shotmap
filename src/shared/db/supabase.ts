import { createClient, type PostgrestError } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  photoRowSchema,
  planRowSchema,
  reportPhotoRowSchema,
  reportRowSchema,
  shotPointRowSchema,
  siteRowSchema,
  type Bucket,
  type Database,
  type Photo,
} from '../types';
import { extensionOf } from '../image/canvas';
import { RepoError, type Repo } from './repo';
import {
  applyPhotoPatch,
  applyPlanPatch,
  checkCorners,
  checkDirectionPair,
  checkInside,
  checkReportPhotos,
  paths,
} from './rules';

/** Postgresのエラーを、画面に出せる日本語にする */
function toRepoError(error: PostgrestError, fallback: string): RepoError {
  switch (error.code) {
    case '23503':
      return new RepoError('ほかのデータから使われているため、この操作はできません（写真がある地点や図面は消せません）', { cause: error });
    case '23505':
      return new RepoError('同じものがすでにあります', { cause: error });
    case '23514':
      return new RepoError('入力が決まりに合っていません', { cause: error });
    case '42501':
      return new RepoError('権限がありません。ログインし直してください', { cause: error });
    default:
      return new RepoError(`${fallback}（${error.message}）`, { cause: error });
  }
}

function parseRows<T>(schema: z.ZodType<T>, data: unknown, what: string): T[] {
  const parsed = z.array(schema).safeParse(data);
  if (!parsed.success) throw new RepoError(`${what}のデータの形が正しくありません`, { cause: parsed.error });
  return parsed.data;
}

function parseRow<T>(schema: z.ZodType<T>, data: unknown, what: string): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new RepoError(`${what}のデータの形が正しくありません`, { cause: parsed.error });
  return parsed.data;
}

const SIGNED_URL_SECONDS = 60 * 60;

export function createSupabaseRepo(url: string, anonKey: string): Repo {
  const sb = createClient<Database>(url, anonKey);
  const signed = new Map<string, { url: string; expiresAt: number }>();

  async function upload(bucket: Bucket, path: string, blob: Blob): Promise<void> {
    const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
    if (error) throw new RepoError(`画像を保存できませんでした（${error.message}）`, { cause: error });
  }

  async function removeFiles(bucket: Bucket, list: string[]): Promise<void> {
    if (list.length === 0) return;
    const { error } = await sb.storage.from(bucket).remove(list);
    // 行は消えているので、画像が残っても画面の動きには影響しない。気づけるようにコンソールには出す
    if (error) console.error('画像ファイルを消せませんでした', bucket, list, error);
  }

  const repo: Repo = {
    mode: 'supabase',

    async getUserEmail() {
      const { data, error } = await sb.auth.getSession();
      if (error) throw new RepoError('ログインの状態を確かめられませんでした', { cause: error });
      return data.session?.user.email ?? null;
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new RepoError('メールアドレスかパスワードが違います', { cause: error });
    },
    async signOut() {
      const { error } = await sb.auth.signOut();
      if (error) throw new RepoError('ログアウトできませんでした', { cause: error });
    },
    onAuthChange(callback) {
      const { data } = sb.auth.onAuthStateChange(() => callback());
      return () => data.subscription.unsubscribe();
    },

    async listSites() {
      const { data, error } = await sb.from('sites').select('*').order('created_at');
      if (error) throw toRepoError(error, '現場を読み込めませんでした');
      return parseRows(siteRowSchema, data, '現場');
    },
    async createSite(name) {
      const { data, error } = await sb.from('sites').insert({ name: name.trim() }).select('*').single();
      if (error) throw toRepoError(error, '現場を登録できませんでした');
      return parseRow(siteRowSchema, data, '現場');
    },

    async listPlans(siteId) {
      const { data, error } = await sb.from('plans').select('*').eq('site_id', siteId).order('created_at');
      if (error) throw toRepoError(error, '図面を読み込めませんでした');
      return parseRows(planRowSchema, data, '図面');
    },
    async getPlan(id) {
      const { data, error } = await sb.from('plans').select('*').eq('id', id).maybeSingle();
      if (error) throw toRepoError(error, '図面を読み込めませんでした');
      return data ? parseRow(planRowSchema, data, '図面') : null;
    },
    async createPlan(input) {
      // 登録の順番：idを作る → 画像を保存 → DBに追加。DBに失敗したら画像を消す（spec.md 5章）
      const corners = checkCorners(input.corners);
      const id = crypto.randomUUID();
      const original_image_path = paths.planOriginal(input.site_id, id, extensionOf(input.original));
      const image_path = paths.planCorrected(input.site_id, id);
      await upload('plans', original_image_path, input.original);
      try {
        await upload('plans', image_path, input.corrected);
      } catch (e) {
        await removeFiles('plans', [original_image_path]);
        throw e;
      }
      const { data, error } = await sb
        .from('plans')
        .insert({
          id,
          site_id: input.site_id,
          name: input.name.trim(),
          floor: input.floor.trim(),
          original_image_path,
          image_path,
          width: input.width,
          height: input.height,
          corners,
        })
        .select('*')
        .single();
      if (error) {
        await removeFiles('plans', [original_image_path, image_path]);
        throw toRepoError(error, '図面を登録できませんでした');
      }
      return parseRow(planRowSchema, data, '図面');
    },
    async updatePlan(id, patch) {
      const current = await repo.getPlan(id);
      if (!current) throw new RepoError('図面が見つかりません');
      const merged = applyPlanPatch(current, patch);
      const { data, error } = await sb
        .from('plans')
        .update({
          name: merged.name,
          floor: merged.floor,
          north_deg: merged.north_deg,
          cal_a_x: merged.cal_a_x,
          cal_a_y: merged.cal_a_y,
          cal_a_x_mm: merged.cal_a_x_mm,
          cal_a_y_mm: merged.cal_a_y_mm,
          cal_b_x: merged.cal_b_x,
          cal_b_y: merged.cal_b_y,
          cal_b_x_mm: merged.cal_b_x_mm,
          cal_b_y_mm: merged.cal_b_y_mm,
        })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw toRepoError(error, '図面を保存できませんでした');
      return parseRow(planRowSchema, data, '図面');
    },
    async recorrectPlan(plan, input) {
      // 新しいファイル名で保存し、DBの更新が成功してから古いファイルを消す（spec.md 5章）
      const corners = checkCorners(input.corners);
      const image_path = paths.planCorrected(plan.site_id, plan.id);
      await upload('plans', image_path, input.corrected);
      const { data, error } = await sb
        .from('plans')
        .update({ image_path, width: input.width, height: input.height, corners })
        .eq('id', plan.id)
        .select('*')
        .single();
      if (error) {
        await removeFiles('plans', [image_path]);
        throw toRepoError(error, '図面を補正し直せませんでした');
      }
      await removeFiles('plans', [plan.image_path]);
      return parseRow(planRowSchema, data, '図面');
    },
    async deletePlan(plan) {
      const { error } = await sb.from('plans').delete().eq('id', plan.id);
      if (error) {
        if (error.code === '23503') throw new RepoError('この図面には写真があるため消せません', { cause: error });
        throw toRepoError(error, '図面を消せませんでした');
      }
      await removeFiles('plans', [plan.original_image_path, plan.image_path]);
    },

    async listShotPoints(siteId) {
      const { data, error } = await sb.from('shot_points').select('*').eq('site_id', siteId).order('created_at');
      if (error) throw toRepoError(error, '地点を読み込めませんでした');
      return parseRows(shotPointRowSchema, data, '地点');
    },
    async createShotPoint(plan, input) {
      checkInside(plan, input);
      const { data, error } = await sb
        .from('shot_points')
        .insert({ site_id: plan.site_id, plan_id: plan.id, name: input.name.trim(), x: input.x, y: input.y, planned: input.planned })
        .select('*')
        .single();
      if (error) throw toRepoError(error, '地点を登録できませんでした');
      return parseRow(shotPointRowSchema, data, '地点');
    },
    async updateShotPoint(plan, id, patch) {
      if (patch.x !== undefined || patch.y !== undefined) {
        if (patch.x === undefined || patch.y === undefined) throw new RepoError('地点を動かすときは、xとyを両方送ってください');
        checkInside(plan, { x: patch.x, y: patch.y });
      }
      const { data, error } = await sb.from('shot_points').update(patch).eq('id', id).select('*').single();
      if (error) throw toRepoError(error, '地点を保存できませんでした');
      return parseRow(shotPointRowSchema, data, '地点');
    },
    async deleteShotPoint(id) {
      const { error } = await sb.from('shot_points').delete().eq('id', id);
      if (error) {
        if (error.code === '23503') {
          throw new RepoError('この地点には写真があるため消せません。予定地点をやめるだけなら「予定地点」を外してください', { cause: error });
        }
        throw toRepoError(error, '地点を消せませんでした');
      }
    },

    async listPhotos(siteId) {
      const { data, error } = await sb.from('photos').select('*').eq('site_id', siteId).order('taken_at', { ascending: false });
      if (error) throw toRepoError(error, '写真を読み込めませんでした');
      return parseRows(photoRowSchema, data, '写真');
    },
    async createPhoto(input) {
      checkDirectionPair(input.direction_deg, input.direction_source);
      const id = crypto.randomUUID();
      const image_path = paths.photoImage(input.site_id, id);
      const thumb_path = paths.photoThumb(input.site_id, id);
      await upload('photos', image_path, input.image);
      try {
        await upload('photos', thumb_path, input.thumb);
      } catch (e) {
        await removeFiles('photos', [image_path]);
        throw e;
      }
      const { data, error } = await sb
        .from('photos')
        .insert({
          id,
          site_id: input.site_id,
          shot_point_id: input.shot_point_id,
          image_path,
          thumb_path,
          direction_deg: input.direction_deg,
          direction_source: input.direction_source,
          taken_at: input.taken_at,
          label: input.label,
          memo: input.memo,
        })
        .select('*')
        .single();
      if (error) {
        await removeFiles('photos', [image_path, thumb_path]);
        throw toRepoError(error, '写真を登録できませんでした');
      }
      return parseRow(photoRowSchema, data, '写真');
    },
    async updatePhoto(photo, patch) {
      applyPhotoPatch(photo, patch);
      if (patch.shot_point_id === null) {
        // 未分類に戻すときは、報告書からも外す（spec.md 8章）
        const { error } = await sb.from('report_photos').delete().eq('photo_id', photo.id);
        if (error) throw toRepoError(error, '報告書から外せませんでした');
      }
      const { data, error } = await sb.from('photos').update(patch).eq('id', photo.id).select('*').single();
      if (error) throw toRepoError(error, '写真を保存できませんでした');
      return parseRow(photoRowSchema, data, '写真');
    },
    async deletePhoto(photo) {
      const { error } = await sb.from('photos').delete().eq('id', photo.id);
      if (error) throw toRepoError(error, '写真を消せませんでした');
      await removeFiles('photos', [photo.image_path, photo.thumb_path]);
    },

    async listReports(siteId) {
      const { data, error } = await sb.from('reports').select('*').eq('site_id', siteId).order('created_at', { ascending: false });
      if (error) throw toRepoError(error, '報告書を読み込めませんでした');
      return parseRows(reportRowSchema, data, '報告書');
    },
    async createReport(input) {
      const { data, error } = await sb.from('reports').insert({ ...input, title: input.title.trim() }).select('*').single();
      if (error) throw toRepoError(error, '報告書を作れませんでした');
      return parseRow(reportRowSchema, data, '報告書');
    },
    async updateReport(id, patch) {
      const { data, error } = await sb.from('reports').update(patch).eq('id', id).select('*').single();
      if (error) throw toRepoError(error, '報告書を保存できませんでした');
      return parseRow(reportRowSchema, data, '報告書');
    },
    async deleteReport(id) {
      const { error } = await sb.from('reports').delete().eq('id', id);
      if (error) throw toRepoError(error, '報告書を消せませんでした');
    },
    async listReportPhotos(reportId) {
      const { data, error } = await sb.from('report_photos').select('*').eq('report_id', reportId).order('position');
      if (error) throw toRepoError(error, '報告書の写真を読み込めませんでした');
      return parseRows(reportPhotoRowSchema, data, '報告書の写真');
    },
    async saveReportPhotos(report, photos: Photo[]) {
      checkReportPhotos(report, photos);
      const ids = photos.map((p) => p.id);
      // 外した写真の行を消す
      let del = sb.from('report_photos').delete().eq('report_id', report.id);
      if (ids.length > 0) del = del.not('photo_id', 'in', `(${ids.join(',')})`);
      const { error: delError } = await del;
      if (delError) throw toRepoError(delError, '報告書の写真を保存できませんでした');
      if (ids.length === 0) return;
      // 並び順は1回の upsert でまとめて送る（1行ずつ送ると番号が重なって失敗する。spec.md 8章）
      const rows = photos.map((p, position) => ({ report_id: report.id, photo_id: p.id, site_id: report.site_id, position }));
      const { error } = await sb.from('report_photos').upsert(rows, { onConflict: 'report_id,photo_id' });
      if (error) throw toRepoError(error, '報告書の写真を保存できませんでした');
    },

    async fileUrl(bucket, path) {
      const key = `${bucket}/${path}`;
      const hit = signed.get(key);
      if (hit && hit.expiresAt > Date.now() + 60_000) return hit.url;
      const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, SIGNED_URL_SECONDS);
      if (error) throw new RepoError('画像を読み込めませんでした', { cause: error });
      signed.set(key, { url: data.signedUrl, expiresAt: Date.now() + SIGNED_URL_SECONDS * 1000 });
      return data.signedUrl;
    },
  };
  return repo;
}


import { z } from 'zod';
import {
  photoRowSchema,
  planRowSchema,
  reportPhotoRowSchema,
  reportRowSchema,
  shotPointRowSchema,
  siteRowSchema,
  type Bucket,
  type Photo,
  type Plan,
  type Report,
  type ReportPhoto,
  type ShotPoint,
  type Site,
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
  nowIso,
  paths,
} from './rules';

/**
 * お試しモード：データをこのブラウザ（IndexedDB）の中だけに保存する。
 * Supabaseのプロジェクトがなくても、画面と流れを試せるようにするためのもの。
 * 表と列は spec.md と同じ形にし、削除の動きも spec.md 4章に合わせる。
 */

const DB_NAME = 'shotmap-local';
const STORES = ['sites', 'plans', 'shot_points', 'photos', 'reports', 'report_photos', 'files'] as const;
type StoreName = (typeof STORES)[number];

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('保存に失敗しました'));
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) {
          if (db.objectStoreNames.contains(s)) continue;
          if (s === 'report_photos') db.createObjectStore(s, { keyPath: ['report_id', 'photo_id'] });
          else if (s === 'files') db.createObjectStore(s);
          else db.createObjectStore(s, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new RepoError('このブラウザではデータを保存できません（プライベートブラウズでは使えないことがあります）'));
    });
  }
  return dbPromise;
}

async function store(name: StoreName, mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const db = await openDb();
  return db.transaction(name, mode).objectStore(name);
}

async function getAll<T>(name: StoreName, schema: z.ZodType<T>): Promise<T[]> {
  const rows = await promisify((await store(name, 'readonly')).getAll());
  const parsed = z.array(schema).safeParse(rows);
  if (!parsed.success) throw new RepoError(`保存されているデータ（${name}）の形が正しくありません`, { cause: parsed.error });
  return parsed.data;
}

async function getOne<T>(name: StoreName, key: IDBValidKey, schema: z.ZodType<T>): Promise<T | null> {
  const row: unknown = await promisify((await store(name, 'readonly')).get(key));
  if (row === undefined) return null;
  const parsed = schema.safeParse(row);
  if (!parsed.success) throw new RepoError(`保存されているデータ（${name}）の形が正しくありません`, { cause: parsed.error });
  return parsed.data;
}

async function put(name: StoreName, value: unknown, key?: IDBValidKey): Promise<void> {
  await promisify((await store(name, 'readwrite')).put(value, key));
}

async function remove(name: StoreName, key: IDBValidKey): Promise<void> {
  await promisify((await store(name, 'readwrite')).delete(key));
}

const fileKey = (bucket: Bucket, path: string) => `${bucket}/${path}`;

async function putFile(bucket: Bucket, path: string, blob: Blob): Promise<void> {
  await put('files', blob, fileKey(bucket, path));
}

async function removeFiles(bucket: Bucket, list: string[]): Promise<void> {
  for (const p of list) {
    await remove('files', fileKey(bucket, p));
    const url = urlCache.get(fileKey(bucket, p));
    if (url) {
      URL.revokeObjectURL(url);
      urlCache.delete(fileKey(bucket, p));
    }
  }
}

const urlCache = new Map<string, string>();

export function createLocalRepo(): Repo {
  const repo: Repo = {
    mode: 'local',

    async getUserEmail() {
      return null;
    },
    async signIn() {
      throw new RepoError('お試しモードではログインしません');
    },
    async signOut() {
      // お試しモードではログインしないので、何もしない
    },
    onAuthChange() {
      return () => undefined;
    },

    async listSites() {
      const rows = await getAll('sites', siteRowSchema);
      return rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async createSite(name) {
      const t = nowIso();
      const row: Site = { id: crypto.randomUUID(), name: name.trim(), created_at: t, updated_at: t };
      if (!row.name) throw new RepoError('現場名を入れてください');
      await put('sites', row);
      return row;
    },

    async listPlans(siteId) {
      const rows = await getAll('plans', planRowSchema);
      return rows.filter((r) => r.site_id === siteId).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async getPlan(id) {
      return getOne('plans', id, planRowSchema);
    },
    async createPlan(input) {
      const corners = checkCorners(input.corners);
      const id = crypto.randomUUID();
      const original_image_path = paths.planOriginal(input.site_id, id, extensionOf(input.original));
      const image_path = paths.planCorrected(input.site_id, id);
      await putFile('plans', original_image_path, input.original);
      await putFile('plans', image_path, input.corrected);
      const t = nowIso();
      const row: Plan = {
        id,
        site_id: input.site_id,
        name: input.name.trim(),
        floor: input.floor.trim(),
        original_image_path,
        image_path,
        width: input.width,
        height: input.height,
        corners,
        cal_a_x: null, cal_a_y: null, cal_a_x_mm: null, cal_a_y_mm: null,
        cal_b_x: null, cal_b_y: null, cal_b_x_mm: null, cal_b_y_mm: null,
        north_deg: 0,
        created_at: t,
        updated_at: t,
      };
      try {
        await put('plans', row);
      } catch (e) {
        await removeFiles('plans', [original_image_path, image_path]);
        throw e;
      }
      return row;
    },
    async updatePlan(id, patch) {
      const plan = await getOne('plans', id, planRowSchema);
      if (!plan) throw new RepoError('図面が見つかりません');
      const merged = { ...applyPlanPatch(plan, patch), updated_at: nowIso() };
      await put('plans', merged);
      return merged;
    },
    async recorrectPlan(plan, input) {
      const corners = checkCorners(input.corners);
      const image_path = paths.planCorrected(plan.site_id, plan.id);
      await putFile('plans', image_path, input.corrected);
      const merged: Plan = { ...plan, image_path, width: input.width, height: input.height, corners, updated_at: nowIso() };
      try {
        await put('plans', merged);
      } catch (e) {
        await removeFiles('plans', [image_path]);
        throw e;
      }
      await removeFiles('plans', [plan.image_path]);
      return merged;
    },
    async deletePlan(plan) {
      const points = (await getAll('shot_points', shotPointRowSchema)).filter((p) => p.plan_id === plan.id);
      const pointIds = new Set(points.map((p) => p.id));
      const photos = await getAll('photos', photoRowSchema);
      if (photos.some((ph) => ph.shot_point_id !== null && pointIds.has(ph.shot_point_id))) {
        throw new RepoError('この図面には写真があるため消せません');
      }
      for (const p of points) await remove('shot_points', p.id);
      await remove('plans', plan.id);
      await removeFiles('plans', [plan.original_image_path, plan.image_path]);
    },

    async listShotPoints(siteId) {
      const rows = await getAll('shot_points', shotPointRowSchema);
      return rows.filter((r) => r.site_id === siteId).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async createShotPoint(plan, input) {
      checkInside(plan, input);
      const name = input.name.trim();
      if (!name) throw new RepoError('地点の名前を入れてください');
      const t = nowIso();
      const row: ShotPoint = {
        id: crypto.randomUUID(),
        site_id: plan.site_id,
        plan_id: plan.id,
        name,
        x: input.x,
        y: input.y,
        planned: input.planned,
        created_at: t,
        updated_at: t,
      };
      await put('shot_points', row);
      return row;
    },
    async updateShotPoint(plan, id, patch) {
      const sp = await getOne('shot_points', id, shotPointRowSchema);
      if (!sp) throw new RepoError('地点が見つかりません');
      const merged: ShotPoint = { ...sp, ...patch, updated_at: nowIso() };
      if (!merged.name.trim()) throw new RepoError('地点の名前を入れてください');
      checkInside(plan, merged);
      await put('shot_points', merged);
      return merged;
    },
    async deleteShotPoint(id) {
      const photos = await getAll('photos', photoRowSchema);
      if (photos.some((p) => p.shot_point_id === id)) {
        throw new RepoError('この地点には写真があるため消せません。予定地点をやめるだけなら「予定地点」を外してください');
      }
      await remove('shot_points', id);
    },

    async listPhotos(siteId) {
      const rows = await getAll('photos', photoRowSchema);
      return rows.filter((r) => r.site_id === siteId).sort((a, b) => b.taken_at.localeCompare(a.taken_at));
    },
    async createPhoto(input) {
      checkDirectionPair(input.direction_deg, input.direction_source);
      if (input.shot_point_id !== null) {
        const sp = await getOne('shot_points', input.shot_point_id, shotPointRowSchema);
        if (!sp || sp.site_id !== input.site_id) throw new RepoError('撮影地点が見つかりません');
      }
      const id = crypto.randomUUID();
      const image_path = paths.photoImage(input.site_id, id);
      const thumb_path = paths.photoThumb(input.site_id, id);
      await putFile('photos', image_path, input.image);
      await putFile('photos', thumb_path, input.thumb);
      const t = nowIso();
      const row: Photo = {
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
        created_at: t,
        updated_at: t,
      };
      try {
        await put('photos', row);
      } catch (e) {
        await removeFiles('photos', [image_path, thumb_path]);
        throw e;
      }
      return row;
    },
    async updatePhoto(photo, patch) {
      const merged = { ...applyPhotoPatch(photo, patch), updated_at: nowIso() };
      if (patch.shot_point_id === null) {
        // 未分類に戻すときは、報告書からも外す（spec.md 8章）
        const rps = await getAll('report_photos', reportPhotoRowSchema);
        for (const rp of rps.filter((r) => r.photo_id === photo.id)) await remove('report_photos', [rp.report_id, rp.photo_id]);
      }
      await put('photos', merged);
      return merged;
    },
    async deletePhoto(photo) {
      const rps = await getAll('report_photos', reportPhotoRowSchema);
      for (const rp of rps.filter((r) => r.photo_id === photo.id)) await remove('report_photos', [rp.report_id, rp.photo_id]);
      await remove('photos', photo.id);
      await removeFiles('photos', [photo.image_path, photo.thumb_path]);
    },

    async listReports(siteId) {
      const rows = await getAll('reports', reportRowSchema);
      return rows.filter((r) => r.site_id === siteId).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async createReport(input) {
      const t = nowIso();
      const row: Report = { id: crypto.randomUUID(), ...input, title: input.title.trim(), created_at: t, updated_at: t };
      if (!row.title) throw new RepoError('報告書の名前を入れてください');
      await put('reports', row);
      return row;
    },
    async updateReport(id, patch) {
      const r = await getOne('reports', id, reportRowSchema);
      if (!r) throw new RepoError('報告書が見つかりません');
      const merged: Report = { ...r, ...patch, updated_at: nowIso() };
      if (!merged.title.trim()) throw new RepoError('報告書の名前を入れてください');
      await put('reports', merged);
      return merged;
    },
    async deleteReport(id) {
      const rps = await getAll('report_photos', reportPhotoRowSchema);
      for (const rp of rps.filter((r) => r.report_id === id)) await remove('report_photos', [rp.report_id, rp.photo_id]);
      await remove('reports', id);
    },
    async listReportPhotos(reportId) {
      const rows = await getAll('report_photos', reportPhotoRowSchema);
      return rows.filter((r) => r.report_id === reportId).sort((a, b) => a.position - b.position);
    },
    async saveReportPhotos(report, photos) {
      checkReportPhotos(report, photos);
      const current = await repo.listReportPhotos(report.id);
      const keep = new Set(photos.map((p) => p.id));
      for (const rp of current) if (!keep.has(rp.photo_id)) await remove('report_photos', [rp.report_id, rp.photo_id]);
      const t = nowIso();
      for (const [position, p] of photos.entries()) {
        const old = current.find((rp) => rp.photo_id === p.id);
        const row: ReportPhoto = { report_id: report.id, photo_id: p.id, site_id: report.site_id, position, created_at: old?.created_at ?? t };
        await put('report_photos', row);
      }
    },

    async fileUrl(bucket, path) {
      const key = fileKey(bucket, path);
      const cached = urlCache.get(key);
      if (cached) return cached;
      const blob: unknown = await promisify((await store('files', 'readonly')).get(key));
      if (!(blob instanceof Blob)) throw new RepoError('画像が見つかりません');
      const url = URL.createObjectURL(blob);
      urlCache.set(key, url);
      return url;
    },
  };
  return repo;
}

/** お試しモードのデータをすべて消す（データの削除なので、画面で必ず確認してから呼ぶ） */
export async function clearLocalData(): Promise<void> {
  const db = await openDb();
  db.close();
  dbPromise = null;
  for (const url of urlCache.values()) URL.revokeObjectURL(url);
  urlCache.clear();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(new RepoError('データを消せませんでした'));
    req.onblocked = () => resolve();
  });
}

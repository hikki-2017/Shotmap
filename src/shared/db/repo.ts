import type { Point } from '../geometry';
import type {
  Bucket,
  DirectionSource,
  Label,
  Photo,
  Plan,
  Report,
  ReportPhoto,
  ShotPoint,
  Site,
} from '../types';

/** 保存先の種類。supabase = 本番の形、local = お試しモード（このブラウザの中だけに保存） */
export type DataMode = 'supabase' | 'local';

/** 保存や読み込みで起きたエラー。画面にそのまま出せる日本語のメッセージを持つ */
export class RepoError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'RepoError';
  }
}

export type NewPlan = {
  site_id: string;
  name: string;
  floor: string;
  /** 元の写真（補正前） */
  original: Blob;
  /** 補正後の画像（JPEG） */
  corrected: Blob;
  width: number;
  height: number;
  /** 元の写真での四隅（左上、右上、右下、左下） */
  corners: Point[];
};

export type PlanPatch = Partial<
  Pick<
    Plan,
    | 'name'
    | 'floor'
    | 'north_deg'
    | 'cal_a_x'
    | 'cal_a_y'
    | 'cal_a_x_mm'
    | 'cal_a_y_mm'
    | 'cal_b_x'
    | 'cal_b_y'
    | 'cal_b_x_mm'
    | 'cal_b_y_mm'
  >
>;

export type Recorrection = { corrected: Blob; width: number; height: number; corners: Point[] };

export type NewShotPoint = { name: string; x: number; y: number; planned: boolean };
export type ShotPointPatch = Partial<Pick<ShotPoint, 'name' | 'x' | 'y' | 'planned'>>;

export type NewPhoto = {
  site_id: string;
  shot_point_id: string | null;
  image: Blob;
  thumb: Blob;
  direction_deg: number | null;
  direction_source: DirectionSource | null;
  taken_at: string;
  label: Label | null;
  memo: string;
};

export type PhotoPatch = Partial<
  Pick<Photo, 'shot_point_id' | 'direction_deg' | 'direction_source' | 'label' | 'memo' | 'taken_at'>
>;

export type NewReport = Pick<Report, 'site_id' | 'title' | 'author' | 'report_date'>;
export type ReportPatch = Partial<Pick<Report, 'title' | 'author' | 'report_date'>>;

/**
 * データの保存先。画面はこの形だけを使い、Supabaseかお試しモードかを気にしない。
 * spec.md の決まり（削除の動き、画像の保存の順番、アプリ側で確認すること）は、ここの実装で守る。
 */
export interface Repo {
  readonly mode: DataMode;

  // ログイン（お試しモードではログインしない）
  getUserEmail(): Promise<string | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  onAuthChange(callback: () => void): () => void;

  listSites(): Promise<Site[]>;
  createSite(name: string): Promise<Site>;

  listPlans(siteId: string): Promise<Plan[]>;
  getPlan(id: string): Promise<Plan | null>;
  createPlan(input: NewPlan): Promise<Plan>;
  updatePlan(id: string, patch: PlanPatch): Promise<Plan>;
  /** 四隅を置き直して補正し直す。新しいファイルを保存してから、古いファイルを消す */
  recorrectPlan(plan: Plan, input: Recorrection): Promise<Plan>;
  /** 写真がある図面は消せない */
  deletePlan(plan: Plan): Promise<void>;

  listShotPoints(siteId: string): Promise<ShotPoint[]>;
  createShotPoint(plan: Plan, input: NewShotPoint): Promise<ShotPoint>;
  updateShotPoint(plan: Plan, id: string, patch: ShotPointPatch): Promise<ShotPoint>;
  /** 写真がある地点は消せない */
  deleteShotPoint(id: string): Promise<void>;

  listPhotos(siteId: string): Promise<Photo[]>;
  createPhoto(input: NewPhoto): Promise<Photo>;
  /** shot_point_id を null（未分類）にすると、報告書からも外れる */
  updatePhoto(photo: Photo, patch: PhotoPatch): Promise<Photo>;
  deletePhoto(photo: Photo): Promise<void>;

  listReports(siteId: string): Promise<Report[]>;
  createReport(input: NewReport): Promise<Report>;
  updateReport(id: string, patch: ReportPatch): Promise<Report>;
  deleteReport(id: string): Promise<void>;
  listReportPhotos(reportId: string): Promise<ReportPhoto[]>;
  /** 報告書に載せる写真を、この順番で保存する（変わる行を1回でまとめて送る） */
  saveReportPhotos(report: Report, photos: Photo[]): Promise<void>;

  /** 画像を表示するためのURL（Supabaseでは期限付きの署名付きURL） */
  fileUrl(bucket: Bucket, path: string): Promise<string>;
}

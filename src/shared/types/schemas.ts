import { z } from 'zod';

/**
 * 外から来るデータ（DBの行、フォーム、EXIF）を確かめるZodスキーマ（AGENTS.md 8章）。
 * DBの行の形は database.ts（＝spec.md）と同じにする。
 */

const isoDateTime = z.string().min(1);

export const LABELS = ['配筋検査', '型枠検査', '設備', '仕上げ', '是正', 'その他'] as const;
export const labelSchema = z.enum(LABELS);
export type Label = z.infer<typeof labelSchema>;

export const DIRECTION_SOURCES = ['exif', 'compass', 'manual'] as const;
export const directionSourceSchema = z.enum(DIRECTION_SOURCES);
export type DirectionSource = z.infer<typeof directionSourceSchema>;

export const pointSchema = z.object({ x: z.number().finite(), y: z.number().finite() });

/** plans.corners：左上、右上、右下、左下の順に4つ */
export const cornersSchema = z.array(pointSchema).length(4, '四隅は4点が必要です');

export const directionDegSchema = z.number().finite().min(0).lt(360);

export const siteRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  created_at: isoDateTime,
  updated_at: isoDateTime,
});

export const planRowSchema = z.object({
  id: z.string(),
  site_id: z.string(),
  name: z.string(),
  floor: z.string(),
  original_image_path: z.string(),
  image_path: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  corners: cornersSchema,
  cal_a_x: z.number().nullable(),
  cal_a_y: z.number().nullable(),
  cal_a_x_mm: z.number().nullable(),
  cal_a_y_mm: z.number().nullable(),
  cal_b_x: z.number().nullable(),
  cal_b_y: z.number().nullable(),
  cal_b_x_mm: z.number().nullable(),
  cal_b_y_mm: z.number().nullable(),
  north_deg: directionDegSchema,
  created_at: isoDateTime,
  updated_at: isoDateTime,
});

export const shotPointRowSchema = z.object({
  id: z.string(),
  site_id: z.string(),
  plan_id: z.string(),
  name: z.string(),
  x: z.number().min(0),
  y: z.number().min(0),
  planned: z.boolean(),
  created_at: isoDateTime,
  updated_at: isoDateTime,
});

export const photoRowSchema = z.object({
  id: z.string(),
  site_id: z.string(),
  shot_point_id: z.string().nullable(),
  image_path: z.string(),
  thumb_path: z.string(),
  direction_deg: directionDegSchema.nullable(),
  direction_source: directionSourceSchema.nullable(),
  taken_at: isoDateTime,
  label: labelSchema.nullable(),
  memo: z.string(),
  created_at: isoDateTime,
  updated_at: isoDateTime,
});

export const reportRowSchema = z.object({
  id: z.string(),
  site_id: z.string(),
  title: z.string(),
  author: z.string(),
  report_date: z.string(),
  created_at: isoDateTime,
  updated_at: isoDateTime,
});

export const reportPhotoRowSchema = z.object({
  report_id: z.string(),
  photo_id: z.string(),
  site_id: z.string(),
  position: z.number().int().min(0),
  created_at: isoDateTime,
});

// ---- フォーム ----

const requiredText = (label: string) =>
  z.string().trim().min(1, `${label}を入れてください`).max(200, `${label}が長すぎます`);

export const siteFormSchema = z.object({ name: requiredText('現場名') });
export const planFormSchema = z.object({ name: requiredText('図面の名前'), floor: requiredText('階') });
export const shotPointNameSchema = requiredText('地点の名前');
export const reportFormSchema = z.object({
  title: requiredText('報告書の名前'),
  author: z.string().trim().max(100, '作成者が長すぎます'),
  report_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '作成日を入れてください'),
});
export const mmInputSchema = z.number({ error: '数字を入れてください' }).finite('数字を入れてください');

/** Zodのエラーを、画面に出す一文にする */
export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? '入力を確かめてください';
}

import type { z } from 'zod';
import type {
  photoRowSchema,
  planRowSchema,
  reportPhotoRowSchema,
  reportRowSchema,
  shotPointRowSchema,
  siteRowSchema,
} from './schemas';

export type { Database, Json, Tables, TablesInsert, TablesUpdate } from './database';
export * from './schemas';

/**
 * 画面で使う行の型。DBの行（database.ts）をZodで確かめた後の形。
 * corners・label・direction_source が、DBの Json / string より細かい型になっている。
 */
export type Site = z.infer<typeof siteRowSchema>;
export type Plan = z.infer<typeof planRowSchema>;
export type ShotPoint = z.infer<typeof shotPointRowSchema>;
export type Photo = z.infer<typeof photoRowSchema>;
export type Report = z.infer<typeof reportRowSchema>;
export type ReportPhoto = z.infer<typeof reportPhotoRowSchema>;

export type Bucket = 'plans' | 'photos';

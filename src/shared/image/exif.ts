import { z } from 'zod';

/**
 * JPEGのEXIFから、撮影日時と撮影の向き（GPSImgDirection）を読む。
 * - 撮影日時にタイムゾーンがなければ日本時間（+09:00）として扱う（spec.md photos）
 * - 向きは真北・磁北の区別をせず、そのまま使う（あとで手で直せる）
 * - EXIFがない写真はよくあるので、読めなければ null を返す（エラーにはしない）
 */
export type ExifInfo = { takenAt: string | null; directionDeg: number | null };

const exifInfoSchema = z.object({
  takenAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/)
    .nullable(),
  directionDeg: z.number().finite().min(0).lt(360).nullable(),
});

const TAG_EXIF_IFD = 0x8769;
const TAG_GPS_IFD = 0x8825;
const TAG_DATETIME = 0x0132;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_OFFSET_TIME_ORIGINAL = 0x9011;
const TAG_GPS_IMG_DIRECTION = 0x0011;

type Entry = { type: number; count: number; valuePos: number };

class TiffReader {
  private readonly view: DataView;
  private readonly start: number;
  private readonly little: boolean;

  constructor(view: DataView, start: number) {
    this.view = view;
    this.start = start;
    const order = view.getUint16(start);
    if (order === 0x4949) this.little = true;
    else if (order === 0x4d4d) this.little = false;
    else throw new Error('TIFFの形が正しくありません');
    if (this.u16(2) !== 42) throw new Error('TIFFの形が正しくありません');
  }

  u16(off: number): number {
    return this.view.getUint16(this.start + off, this.little);
  }

  u32(off: number): number {
    return this.view.getUint32(this.start + off, this.little);
  }

  firstIfd(): number {
    return this.u32(4);
  }

  readIfd(off: number): Map<number, Entry> {
    const map = new Map<number, Entry>();
    const n = this.u16(off);
    for (let k = 0; k < n; k++) {
      const e = off + 2 + k * 12;
      const tag = this.u16(e);
      const type = this.u16(e + 2);
      const count = this.u32(e + 4);
      const size = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 } as Record<number, number>)[type] ?? 1;
      const valuePos = size * count <= 4 ? e + 8 : this.u32(e + 8);
      map.set(tag, { type, count, valuePos });
    }
    return map;
  }

  ascii(entry: Entry | undefined): string | null {
    if (!entry || entry.type !== 2) return null;
    let s = '';
    for (let k = 0; k < entry.count; k++) {
      const ch = this.view.getUint8(this.start + entry.valuePos + k);
      if (ch === 0) break;
      s += String.fromCharCode(ch);
    }
    return s;
  }

  rational(entry: Entry | undefined): number | null {
    if (!entry || entry.type !== 5) return null;
    const num = this.u32(entry.valuePos);
    const den = this.u32(entry.valuePos + 4);
    if (den === 0) return null;
    return num / den;
  }

  pointer(entry: Entry | undefined): number | null {
    if (!entry || (entry.type !== 4 && entry.type !== 13)) return null;
    return this.u32(entry.valuePos);
  }
}

/** "2026:12:04 09:12:00" と "+09:00" → "2026-12-04T09:12:00+09:00" */
function toIso(dateTime: string | null, offset: string | null): string | null {
  if (!dateTime) return null;
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(dateTime);
  if (!m) return null;
  const tz = offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : '+09:00';
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${tz}`;
}

function findTiffStart(view: DataView): number | null {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null; // JPEGではない
  let off = 2;
  while (off + 4 <= view.byteLength) {
    const marker = view.getUint16(off);
    if ((marker & 0xff00) !== 0xff00) return null;
    if (marker === 0xffda) return null; // 画像の本体に入った
    const size = view.getUint16(off + 2);
    if (marker === 0xffe1 && off + 10 <= view.byteLength) {
      const isExif =
        view.getUint32(off + 4) === 0x45786966 && // "Exif"
        view.getUint16(off + 8) === 0x0000;
      if (isExif) return off + 10;
    }
    off += 2 + size;
  }
  return null;
}

export function parseExif(buffer: ArrayBuffer): ExifInfo {
  const empty: ExifInfo = { takenAt: null, directionDeg: null };
  try {
    const view = new DataView(buffer);
    const tiffStart = findTiffStart(view);
    if (tiffStart === null) return empty;
    const r = new TiffReader(view, tiffStart);
    const ifd0 = r.readIfd(r.firstIfd());

    let dateTime = r.ascii(ifd0.get(TAG_DATETIME));
    let offset: string | null = null;
    const exifPtr = r.pointer(ifd0.get(TAG_EXIF_IFD));
    if (exifPtr !== null) {
      const exif = r.readIfd(exifPtr);
      dateTime = r.ascii(exif.get(TAG_DATETIME_ORIGINAL)) ?? dateTime;
      offset = r.ascii(exif.get(TAG_OFFSET_TIME_ORIGINAL));
    }

    let direction: number | null = null;
    const gpsPtr = r.pointer(ifd0.get(TAG_GPS_IFD));
    if (gpsPtr !== null) {
      const gps = r.readIfd(gpsPtr);
      const d = r.rational(gps.get(TAG_GPS_IMG_DIRECTION));
      if (d !== null && Number.isFinite(d) && d >= 0 && d <= 360) direction = d === 360 ? 0 : d;
    }

    const parsed = exifInfoSchema.safeParse({ takenAt: toIso(dateTime, offset), directionDeg: direction });
    return parsed.success ? parsed.data : empty;
  } catch {
    // 壊れたEXIFは「EXIFなし」として扱う。撮影日時は撮った時刻、向きは手で入れてもらう
    return empty;
  }
}

export async function readExif(file: Blob): Promise<ExifInfo> {
  // EXIFは先頭にあるので、先頭だけ読めば足りる
  const head = await file.slice(0, 256 * 1024).arrayBuffer();
  return parseExif(head);
}

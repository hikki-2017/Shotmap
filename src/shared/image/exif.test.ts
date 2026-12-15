import { describe, expect, it } from 'vitest';
import { parseExif } from './exif';

/** テスト用に、EXIF（撮影日時と向き）だけを持つ小さなJPEGの先頭部分を作る（リトルエンディアン） */
function buildJpeg(opts: { dateTime?: string; offset?: string; direction?: [number, number] }): ArrayBuffer {
  const bytes: number[] = [];
  const u16 = (v: number) => bytes.push(v & 0xff, (v >> 8) & 0xff);
  const u32 = (v: number) => bytes.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff);
  const ascii = (s: string) => {
    for (const ch of s) bytes.push(ch.charCodeAt(0));
    bytes.push(0);
  };

  // TIFF header
  bytes.push(0x49, 0x49);
  u16(42);
  u32(8);
  // IFD0：ExifIFDとGPSIFDへのポインタ（2件）
  const ifd0 = 8;
  const ifd0Size = 2 + 2 * 12 + 4;
  const exifIfd = ifd0 + ifd0Size;
  const exifCount = (opts.dateTime ? 1 : 0) + (opts.offset ? 1 : 0);
  const exifIfdSize = 2 + exifCount * 12 + 4;
  const gpsIfd = exifIfd + exifIfdSize;
  const gpsIfdSize = 2 + 1 * 12 + 4;
  let dataPos = gpsIfd + gpsIfdSize;

  u16(2);
  u16(0x8769); u16(4); u32(1); u32(exifIfd);
  u16(0x8825); u16(4); u32(1); u32(gpsIfd);
  u32(0);

  const tail: Array<() => void> = [];
  u16(exifCount);
  if (opts.dateTime) {
    u16(0x9003); u16(2); u32(opts.dateTime.length + 1); u32(dataPos);
    const s = opts.dateTime;
    tail.push(() => ascii(s));
    dataPos += s.length + 1;
  }
  if (opts.offset) {
    u16(0x9011); u16(2); u32(opts.offset.length + 1); u32(dataPos);
    const s = opts.offset;
    tail.push(() => ascii(s));
    dataPos += s.length + 1;
  }
  u32(0);

  u16(1);
  const dir = opts.direction ?? [0, 0];
  u16(0x0011); u16(5); u32(1); u32(dataPos);
  tail.push(() => {
    u32(dir[0]);
    u32(dir[1]);
  });
  u32(0);
  tail.forEach((f) => f());

  const tiff = bytes;
  const app1Len = 2 + 6 + tiff.length;
  const jpeg = [0xff, 0xd8, 0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xda, 0, 2];
  return new Uint8Array(jpeg).buffer;
}

describe('EXIF', () => {
  it('撮影日時と向きを読む', () => {
    const info = parseExif(buildJpeg({ dateTime: '2026:12:04 09:12:30', offset: '+09:00', direction: [2475, 10] }));
    expect(info.takenAt).toBe('2026-12-04T09:12:30+09:00');
    expect(info.directionDeg).toBeCloseTo(247.5, 6);
  });

  it('タイムゾーンがなければ日本時間（+09:00）として扱う', () => {
    const info = parseExif(buildJpeg({ dateTime: '2026:01:02 03:04:05', direction: [90, 1] }));
    expect(info.takenAt).toBe('2026-01-02T03:04:05+09:00');
    expect(info.directionDeg).toBe(90);
  });

  it('向きの分母が0なら向きなし', () => {
    const info = parseExif(buildJpeg({ dateTime: '2026:01:02 03:04:05', direction: [90, 0] }));
    expect(info.directionDeg).toBeNull();
  });

  it('JPEGでなければ何も読まない', () => {
    expect(parseExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toEqual({ takenAt: null, directionDeg: null });
  });

  it('壊れたデータでも落ちない', () => {
    const broken = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49, 0x2a]);
    expect(parseExif(broken.buffer)).toEqual({ takenAt: null, directionDeg: null });
  });
});

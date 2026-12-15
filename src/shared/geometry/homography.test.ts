import { describe, expect, it } from 'vitest';
import {
  applyHomography,
  computeHomography,
  correctedSize,
  correctionMatrix,
  invertMatrix3,
  rectQuad,
  validateQuad,
  type Quad,
} from './homography';
import { GeometryError } from './types';

// 斜めから撮った紙の四隅（左上、右上、右下、左下）
const skewed: Quad = [
  { x: 120, y: 80 },
  { x: 930, y: 140 },
  { x: 1010, y: 1260 },
  { x: 60, y: 1180 },
];

describe('射影変換', () => {
  it('四隅が補正後の四隅に一致する', () => {
    const out = rectQuad(1414, 2000);
    const m = computeHomography(skewed, out);
    skewed.forEach((p, i) => {
      const q = applyHomography(m, p);
      expect(q.x).toBeCloseTo(out[i].x, 6);
      expect(q.y).toBeCloseTo(out[i].y, 6);
    });
  });

  it('correctionMatrix でも四隅が一致する', () => {
    const m = correctionMatrix(skewed, 800, 600);
    const q = applyHomography(m, skewed[2]);
    expect(q.x).toBeCloseTo(800, 6);
    expect(q.y).toBeCloseTo(600, 6);
  });

  it('逆行列で元の点に戻る', () => {
    const m = computeHomography(skewed, rectQuad(1000, 1000));
    const inv = invertMatrix3(m);
    const p = { x: 500, y: 700 };
    const back = applyHomography(m, applyHomography(inv, p));
    expect(back.x).toBeCloseTo(p.x, 6);
    expect(back.y).toBeCloseTo(p.y, 6);
  });

  it('四隅が一直線に並んだ（つぶれた）形はエラーになる', () => {
    const flat = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 200, y: 0 },
      { x: 300, y: 0 },
    ];
    expect(() => validateQuad(flat)).toThrow(GeometryError);
  });

  it('同じ位置の点がある形はエラーになる', () => {
    const dup = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(() => validateQuad(dup)).toThrow(GeometryError);
  });

  it('ねじれた（順番が違う）形はエラーになる', () => {
    const twisted = [skewed[0], skewed[2], skewed[1], skewed[3]];
    expect(() => validateQuad(twisted)).toThrow(GeometryError);
  });

  it('逆回り（左右が反対）の順番はエラーになる', () => {
    const reversed = [skewed[0], skewed[3], skewed[2], skewed[1]];
    expect(() => validateQuad(reversed)).toThrow(GeometryError);
  });

  it('4点でなければエラーになる', () => {
    expect(() => validateQuad(skewed.slice(0, 3))).toThrow(GeometryError);
  });

  it('数値でない点はエラーになる', () => {
    expect(() => validateQuad([{ x: Number.NaN, y: 0 }, skewed[1], skewed[2], skewed[3]])).toThrow(GeometryError);
  });
});

describe('補正後の大きさ', () => {
  it('A判縦は 短辺:長辺 = 1:√2', () => {
    const s = correctedSize(skewed, { kind: 'a_portrait' }, 2000);
    expect(s.height).toBe(2000);
    expect(s.width).toBe(Math.round(2000 / Math.SQRT2));
  });

  it('A判横は 長辺:短辺 = √2:1', () => {
    const s = correctedSize(skewed, { kind: 'a_landscape' }, 2000);
    expect(s.width).toBe(2000);
    expect(s.height).toBe(Math.round(2000 / Math.SQRT2));
  });

  it('自分で決めた比率も選べる', () => {
    const s = correctedSize(skewed, { kind: 'custom', width: 4, height: 3 }, 1200);
    expect(s).toEqual({ width: 1200, height: 900 });
  });

  it('0以下の比率はエラーになる', () => {
    expect(() => correctedSize(skewed, { kind: 'custom', width: 0, height: 3 })).toThrow(GeometryError);
  });
});

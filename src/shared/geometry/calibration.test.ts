import { describe, expect, it } from 'vitest';
import { calibrationFromColumns, makeCalibration } from './calibration';
import { GeometryError } from './types';

const a = { px: { x: 100, y: 900 }, mm: { xMm: 0, yMm: 0 } };
const b = { px: { x: 1100, y: 100 }, mm: { xMm: 7280, yMm: 5824 } };

describe('基準点', () => {
  it('2点が指定した実寸に一致する', () => {
    const cal = makeCalibration(a, b);
    const ma = cal.toMm(a.px);
    const mb = cal.toMm(b.px);
    expect(ma.xMm).toBeCloseTo(0, 6);
    expect(ma.yMm).toBeCloseTo(0, 6);
    expect(mb.xMm).toBeCloseTo(7280, 6);
    expect(mb.yMm).toBeCloseTo(5824, 6);
  });

  it('実寸からpxに戻せる', () => {
    const cal = makeCalibration(a, b);
    const p = cal.toPx({ xMm: 3640, yMm: 2912 });
    expect(p.x).toBeCloseTo(600, 6);
    expect(p.y).toBeCloseTo(500, 6);
  });

  it('画像の上方向が実寸の+Yになる', () => {
    const cal = makeCalibration(a, b);
    const up = cal.toMm({ x: 100, y: 500 });
    expect(up.yMm).toBeGreaterThan(0);
    expect(up.xMm).toBeCloseTo(0, 6);
  });

  it('同じ位置の2点はエラーになる', () => {
    expect(() => makeCalibration(a, { px: { ...a.px }, mm: { xMm: 1000, yMm: 0 } })).toThrow(GeometryError);
  });

  it('同じ実寸の2点はエラーになる', () => {
    expect(() => makeCalibration(a, { px: { x: 500, y: 500 }, mm: { ...a.mm } })).toThrow(GeometryError);
  });

  it('列が1つでも空なら未設定（null）になる', () => {
    expect(
      calibrationFromColumns({
        cal_a_x: 100, cal_a_y: 900, cal_a_x_mm: 0, cal_a_y_mm: 0,
        cal_b_x: 1100, cal_b_y: 100, cal_b_x_mm: 7280, cal_b_y_mm: null,
      }),
    ).toBeNull();
  });

  it('列がすべて入っていれば変換を作れる', () => {
    const cal = calibrationFromColumns({
      cal_a_x: 100, cal_a_y: 900, cal_a_x_mm: 0, cal_a_y_mm: 0,
      cal_b_x: 1100, cal_b_y: 100, cal_b_x_mm: 7280, cal_b_y_mm: 5824,
    });
    expect(cal).not.toBeNull();
    expect(cal?.toMm({ x: 1100, y: 100 }).xMm).toBeCloseTo(7280, 6);
  });
});

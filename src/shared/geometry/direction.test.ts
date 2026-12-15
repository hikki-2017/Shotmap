import { describe, expect, it } from 'vitest';
import { arrowAngleOnPlan, arrowVector, directionName, formatDirection, normalizeDeg } from './direction';
import { GeometryError } from './types';

describe('向き', () => {
  it('0 はそのまま 0（北）', () => {
    expect(normalizeDeg(0)).toBe(0);
  });

  it('359 はそのまま 359', () => {
    expect(normalizeDeg(359)).toBe(359);
  });

  it('360 は 0 になる', () => {
    expect(normalizeDeg(360)).toBe(0);
    expect(normalizeDeg(720)).toBe(0);
  });

  it('負の値は 0〜360 に直る', () => {
    expect(normalizeDeg(-90)).toBe(270);
    expect(normalizeDeg(-360)).toBe(0);
    expect(normalizeDeg(-1)).toBe(359);
  });

  it('数値でない値はエラーになる', () => {
    expect(() => normalizeDeg(Number.NaN)).toThrow(GeometryError);
    expect(() => normalizeDeg(Number.POSITIVE_INFINITY)).toThrow(GeometryError);
  });

  it('north_deg が0なら、矢印の角度は向きと同じ', () => {
    expect(arrowAngleOnPlan(90, 0)).toBe(90);
  });

  it('north_deg が0以外なら direction_deg - north_deg', () => {
    // 図面の上が東（north_deg=90）のとき、東を向いた写真の矢印は図面の真上
    expect(arrowAngleOnPlan(90, 90)).toBe(0);
    // 北を向いた写真は、図面の上から反時計回りに90°（=270）
    expect(arrowAngleOnPlan(0, 90)).toBe(270);
    expect(arrowAngleOnPlan(10, 350)).toBe(20);
  });

  it('矢印のベクトル：上=0 は画像の上向き（-y）', () => {
    const v = arrowVector(0, 0);
    expect(v.x).toBeCloseTo(0, 9);
    expect(v.y).toBeCloseTo(-1, 9);
    const e = arrowVector(90, 0);
    expect(e.x).toBeCloseTo(1, 9);
    expect(e.y).toBeCloseTo(0, 9);
  });

  it('8方位の名前と表示', () => {
    expect(directionName(0)).toBe('北');
    expect(directionName(359)).toBe('北');
    expect(directionName(135)).toBe('南東');
    expect(formatDirection(270)).toBe('西（270°）');
    expect(formatDirection(null)).toBe('向き未設定');
  });
});

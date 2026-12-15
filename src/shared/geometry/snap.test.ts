import { describe, expect, it } from 'vitest';
import { isInsideImage, snapToNearest } from './snap';

const points = [
  { id: 'a', x: 100, y: 100 },
  { id: 'b', x: 140, y: 100 },
  { id: 'c', x: 500, y: 500 },
];

describe('吸着', () => {
  it('半径の中で一番近い地点に吸着する', () => {
    expect(snapToNearest({ x: 130, y: 102 }, points, 40)?.id).toBe('b');
  });

  it('半径の外なら吸着しない', () => {
    expect(snapToNearest({ x: 300, y: 300 }, points, 40)).toBeNull();
  });

  it('画像の範囲内かどうか', () => {
    expect(isInsideImage({ x: 0, y: 0 }, 100, 100)).toBe(true);
    expect(isInsideImage({ x: 101, y: 0 }, 100, 100)).toBe(false);
    expect(isInsideImage({ x: 50, y: -1 }, 100, 100)).toBe(false);
  });
});

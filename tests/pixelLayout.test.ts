import { expect, it } from 'vitest';
import { pixelLayout } from '../src/scenes/pixelLayout';

it.each([[640,264], [667,275], [960,396], [1280,528], [2532,1044]])(
  '%i×%i 전장 양쪽 도트의 픽셀 경계가 정수다', (width, height) => {
    for (const own of [true, false]) {
      const { x, y, scale } = pixelLayout(width, height, own);
      expect(Number.isInteger(scale)).toBe(true);
      expect(scale).toBeGreaterThanOrEqual(1);
      expect(Number.isInteger(x - 36 * scale)).toBe(true);
      expect(Number.isInteger(y - 67 * scale)).toBe(true);
    }
  },
);

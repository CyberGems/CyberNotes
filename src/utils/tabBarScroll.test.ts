import { describe, expect, it } from 'vitest';
import { computeClippedTabScrollDelta, computeTabMarqueeDuration } from './tabBarScroll';

describe('computeClippedTabScrollDelta', () => {
  it('returns 0 when the tab fits inside the strip within tolerance', () => {
    const strip = { left: 100, right: 600 };
    expect(computeClippedTabScrollDelta({ left: 120, right: 280 }, strip)).toBe(0);
    expect(computeClippedTabScrollDelta({ left: 99.5, right: 600.8 }, strip)).toBe(0);
  });

  it('reveals a right-clipped tab with padding', () => {
    const strip = { left: 100, right: 600 };
    expect(computeClippedTabScrollDelta({ left: 480, right: 635 }, strip)).toBe(39);
  });

  it('reveals a left-clipped tab with padding', () => {
    const strip = { left: 100, right: 600 };
    expect(computeClippedTabScrollDelta({ left: 62, right: 220 }, strip)).toBe(-42);
  });

  it('clamps padding in tight strips so the opposite edge stays visible', () => {
    const strip = { left: 100, right: 262 };
    expect(computeClippedTabScrollDelta({ left: 130, right: 290 }, strip)).toBe(29);
  });

  it('returns 0 for invalid dimensions or tabs overflowing both sides', () => {
    const strip = { left: 100, right: 250 };
    expect(computeClippedTabScrollDelta({ left: 90, right: 260 }, strip)).toBe(0);
    expect(computeClippedTabScrollDelta({ left: 100, right: 100 }, strip)).toBe(0);
    expect(computeClippedTabScrollDelta({ left: 100, right: 200 }, { left: 10, right: 10 })).toBe(0);
  });
});

describe('computeTabMarqueeDuration', () => {
  it('keeps short titles at the minimum duration', () => {
    expect(computeTabMarqueeDuration(0)).toBe(2.25);
    expect(computeTabMarqueeDuration(10)).toBe(2.25);
  });

  it('scales with the travel distance while preserving the previous scroll speed', () => {
    expect(computeTabMarqueeDuration(60)).toBeCloseTo(2.85, 5);
    expect(computeTabMarqueeDuration(100)).toBeCloseTo(3.85, 5);
    expect(computeTabMarqueeDuration(200)).toBeCloseTo(6.35, 5);
  });

  it('clamps negative and non-finite travel to the minimum duration', () => {
    expect(computeTabMarqueeDuration(-20)).toBe(2.25);
    expect(computeTabMarqueeDuration(Number.NaN)).toBe(2.25);
  });
});

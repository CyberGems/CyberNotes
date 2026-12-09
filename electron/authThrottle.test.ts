import { describe, expect, it } from 'vitest';
import { createAttemptThrottle, PASSWORD_THROTTLE, type ThrottleConfig } from './authThrottle';

const config: ThrottleConfig = { maxAttempts: 3, windowMs: 1000, lockMs: 100, maxLockMs: 400 };

describe('auth attempt throttle', () => {
  it('allows attempts while the budget is not exhausted', () => {
    const throttle = createAttemptThrottle(config);
    expect(throttle.remaining(0)).toBe(0);
    expect(throttle.registerFailure(0)).toBe(0);
    expect(throttle.registerFailure(10)).toBe(0);
    expect(throttle.registerFailure(20)).toBe(0);
    expect(throttle.remaining(20)).toBe(0);
  });

  it('locks after the budget and ignores attempts until the pause ends', () => {
    const throttle = createAttemptThrottle(config);
    for (const at of [0, 10, 20]) throttle.registerFailure(at);
    const pause = throttle.registerFailure(30);
    expect(pause).toBe(config.lockMs);
    expect(throttle.remaining(30)).toBe(config.lockMs);
    expect(throttle.remaining(30 + config.lockMs - 1)).toBe(1);
    expect(throttle.remaining(30 + config.lockMs)).toBe(0);
  });

  it('grows the pause on repeated lockouts and caps it', () => {
    const throttle = createAttemptThrottle(config);
    const pauseAfter = (start: number) => {
      let pause = 0;
      for (let index = 0; index <= config.maxAttempts; index++) pause = throttle.registerFailure(start + index);
      return pause;
    };
    expect(pauseAfter(0)).toBe(config.lockMs);
    expect(pauseAfter(1000)).toBe(config.lockMs * 2);
    expect(pauseAfter(2000)).toBe(config.lockMs * 3);
    expect(pauseAfter(3000)).toBe(config.maxLockMs);
  });

  it('forgets old failures outside the window so a slow typer is not punished', () => {
    const throttle = createAttemptThrottle(config);
    throttle.registerFailure(0);
    throttle.registerFailure(10);
    throttle.registerFailure(20);
    // All three are stale by now: the next failure starts a fresh budget.
    expect(throttle.registerFailure(10_000)).toBe(0);
    expect(throttle.remaining(10_000)).toBe(0);
  });

  it('clears the history after a success', () => {
    const throttle = createAttemptThrottle(config);
    for (const at of [0, 10, 20]) throttle.registerFailure(at);
    throttle.reset();
    expect(throttle.remaining(30)).toBe(0);
    expect(throttle.registerFailure(40)).toBe(0);
  });

  it('ships a password policy with a bounded lock', () => {
    expect(PASSWORD_THROTTLE.maxAttempts).toBeGreaterThanOrEqual(3);
    expect(PASSWORD_THROTTLE.maxLockMs).toBeGreaterThan(PASSWORD_THROTTLE.lockMs);
  });
});

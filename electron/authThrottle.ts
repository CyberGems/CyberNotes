/**
 * Attempt throttle for local secrets (app password/PIN and recovery code).
 *
 * A wrong guess costs a growing pause, so typing a 4-digit PIN by hand is not
 * free. The state lives in memory: a local attacker who can restart the process
 * already owns the machine and the bcrypt hash, so persisting the counter would
 * not add protection. What it does protect is the normal case, a person (or a
 * script driving the UI) guessing against a running app.
 *
 * `registerFailure` returns the pause in milliseconds the caller must wait,
 * which is 0 while the attempt budget is not exhausted. Once the window has
 * more than `maxAttempts` failures, every further failure locks for `lockMs`
 * and grows linearly with the number of the lockouts, capped at `maxLockMs`.
 */
export interface ThrottleConfig {
  maxAttempts: number;
  windowMs: number;
  lockMs: number;
  maxLockMs: number;
}

export interface AttemptThrottle {
  /** Milliseconds to wait before the next attempt is accepted (0 = allowed). */
  remaining(now?: number): number;
  /** Record a failed attempt and return the pause the caller must wait. */
  registerFailure(now?: number): number;
  /** Clear the history after a success. */
  reset(): void;
}

export const PASSWORD_THROTTLE: ThrottleConfig = {
  maxAttempts: 5,
  windowMs: 10 * 60 * 1000,
  lockMs: 30 * 1000,
  maxLockMs: 30 * 60 * 1000,
};

export const RECOVERY_THROTTLE: ThrottleConfig = {
  maxAttempts: 5,
  windowMs: 10 * 60 * 1000,
  lockMs: 30 * 1000,
  maxLockMs: 30 * 60 * 1000,
};

export function createAttemptThrottle(config: ThrottleConfig): AttemptThrottle {
  let failures: number[] = [];
  let lockedUntil = 0;
  let lockouts = 0;

  return {
    remaining(now = Date.now()) {
      if (now >= lockedUntil) return 0;
      return lockedUntil - now;
    },

    registerFailure(now = Date.now()) {
      if (now < lockedUntil) return lockedUntil - now;
      failures = failures.filter(at => now - at < config.windowMs);
      failures.push(now);
      if (failures.length <= config.maxAttempts) return 0;
      lockouts += 1;
      const pause = Math.min(config.lockMs * lockouts, config.maxLockMs);
      lockedUntil = now + pause;
      failures = [];
      return pause;
    },

    reset() {
      failures = [];
      lockedUntil = 0;
      lockouts = 0;
    },
  };
}

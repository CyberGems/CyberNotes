import { describe, expect, it, vi } from 'vitest';
import { LockKeyWatcher, buildLockKeyWatchScript } from './lockKeyWatcher';
import type { LockKeyChange } from '../shared/toast';

type Listener = (...args: any[]) => void;

function createFakeChild() {
  const listeners: Record<string, Listener[]> = {};
  const emit = (event: string, ...args: any[]) => {
    for (const listener of listeners[event] ?? []) listener(...args);
  };
  const child: any = {
    stdout: {
      setEncoding() {},
      on(event: string, listener: Listener) { (listeners[`stdout:${event}`] ||= []).push(listener); },
    },
    stderr: { on() {} },
    stdin: { on() {}, write() { return true; } },
    killed: false,
    kill() {
      child.killed = true;
      emit('exit', 0, null);
    },
    on(event: string, listener: Listener) { (listeners[event] ||= []).push(listener); },
    emit(event: string, ...args: any[]) { emit(event, ...args); },
    emitStdout(text: string) { emit('stdout:data', text); },
  };
  return child;
}

describe('lock key watcher', () => {
  it('builds a PowerShell loop that reads Caps, Num, Scroll and Insert', () => {
    const script = buildLockKeyWatchScript(250);
    expect(script).toContain("IsKeyLocked('CapsLock')");
    expect(script).toContain("IsKeyLocked('NumLock')");
    expect(script).toContain("IsKeyLocked('Scroll')");
    // Insert has no IsKeyLocked entry (it throws); the toggle bit of
    // GetKeyState(VK_INSERT) reports it like ModernFlyouts does.
    expect(script).not.toContain("IsKeyLocked('Insert')");
    expect(script).toContain('GetKeyState(0x2D)');
    expect(script).toContain('AttachThreadInput(currentThread, foregroundThread, true)');
    expect(script).toContain('IsInsertToggled');
    expect(script).toContain('LOCK $caps $num $scroll $insert');
    expect(script).toContain('GetForegroundWindow');
    expect(script).toContain('FULLSCREEN 1');
    expect(script).toContain('Start-Sleep -Milliseconds 250');
    expect(buildLockKeyWatchScript(1)).toContain('Start-Sleep -Milliseconds 100');
  });

  it('reports foreground fullscreen changes independently from lock keys', () => {
    const fake = createFakeChild();
    const fullscreen: boolean[] = [];
    const changes: LockKeyChange[][] = [];
    const watcher = new LockKeyWatcher({
      spawnFn: vi.fn(() => fake as any),
      platform: 'win32',
      onChange: (list) => changes.push(list),
      onFullscreenChange: (value) => fullscreen.push(value),
    });

    watcher.start();
    fake.emitStdout('FULLSCREEN 0\nLOCK 0 0 0 0\n');
    expect(fullscreen).toEqual([false]);
    expect(changes).toEqual([]);

    // Repeated state lines are ignored; only transitions are reported.
    fake.emitStdout('FULLSCREEN 0\nFULLSCREEN 1\n');
    expect(fullscreen).toEqual([false, true]);
    fake.emitStdout('FULLSCREEN 1\nLOCK 1 0 0 0\n');
    expect(fullscreen).toEqual([false, true]);
    expect(changes).toEqual([[{ key: 'caps', active: true }]]);
    watcher.stop();
  });

  it('emits only real transitions and treats the first reading as baseline', () => {
    const fake = createFakeChild();
    const changes: LockKeyChange[][] = [];
    const watcher = new LockKeyWatcher({
      spawnFn: vi.fn(() => fake as any),
      platform: 'win32',
      onChange: (list) => changes.push(list),
    });

    watcher.start();
    fake.emitStdout('noise\nLOCK 0 1 0 0\n');
    expect(changes).toEqual([]);

    fake.emitStdout('LOCK 0 1 0 0\n');
    expect(changes).toEqual([]);

    fake.emitStdout('LOCK 1 1 0 0\nLOCK 1 0 1 0\n');
    expect(changes).toEqual([
      [{ key: 'caps', active: true }],
      [{ key: 'num', active: false }, { key: 'scroll', active: true }],
    ]);

    // Insert is reported from the GetKeyState toggle bit like the other keys.
    fake.emitStdout('LOCK 1 0 1 1\n');
    expect(changes[changes.length - 1]).toEqual([
      { key: 'insert', active: true },
    ]);

    // A line split across two chunks still parses once complete.
    fake.emitStdout('LOCK 0 ');
    fake.emitStdout('0 1 0\n');
    expect(changes[changes.length - 1]).toEqual([
      { key: 'caps', active: false },
      { key: 'insert', active: false },
    ]);
  });

  it('starts once, stops the child, and can restart after an exit', () => {
    const first = createFakeChild();
    const second = createFakeChild();
    const spawnFn = vi.fn()
      .mockReturnValueOnce(first as any)
      .mockReturnValueOnce(second as any);
    const onChange = vi.fn();
    const watcher = new LockKeyWatcher({ spawnFn, platform: 'win32', onChange });

    watcher.start();
    watcher.start();
    expect(spawnFn).toHaveBeenCalledTimes(1);
    expect(spawnFn.mock.calls[0][0]).toBe('powershell');

    watcher.stop();
    expect(first.killed).toBe(true);
    expect(watcher.isRunning()).toBe(false);
    expect(onChange).not.toHaveBeenCalled();

    watcher.start();
    expect(spawnFn).toHaveBeenCalledTimes(2);
    expect(watcher.isRunning()).toBe(true);

    // An unexpected exit resets the watcher and a new start respawns it.
    second.emit('exit', 1, null);
    expect(watcher.isRunning()).toBe(false);
    spawnFn.mockReturnValueOnce(createFakeChild() as any);
    watcher.start();
    expect(spawnFn).toHaveBeenCalledTimes(3);
    watcher.stop();
  });

  it('restarts itself after an unexpected exit while still wanted', () => {
    vi.useFakeTimers();
    try {
      const first = createFakeChild();
      const second = createFakeChild();
      const spawnFn = vi.fn()
        .mockReturnValueOnce(first as any)
        .mockReturnValueOnce(second as any);
      const watcher = new LockKeyWatcher({ spawnFn, platform: 'win32' });

      watcher.start();
      expect(spawnFn).toHaveBeenCalledTimes(1);
      first.emit('exit', 1, null);
      expect(watcher.isRunning()).toBe(false);

      vi.advanceTimersByTime(1499);
      expect(spawnFn).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1);
      expect(spawnFn).toHaveBeenCalledTimes(2);
      expect(watcher.isRunning()).toBe(true);

      // stop() cancels a pending restart: a stopped watcher stays stopped.
      second.emit('exit', 1, null);
      watcher.stop();
      vi.advanceTimersByTime(5000);
      expect(spawnFn).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('is a no-op outside Windows', () => {
    const spawnFn = vi.fn();
    const watcher = new LockKeyWatcher({ spawnFn: spawnFn as any, platform: 'linux' });
    watcher.start();
    expect(spawnFn).not.toHaveBeenCalled();
    expect(watcher.isRunning()).toBe(false);
  });
});

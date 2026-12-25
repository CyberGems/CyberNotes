import { describe, expect, it, vi } from 'vitest';
import { LockKeysWorker, parseLockStateLine } from './lockKeys';

type Listener = (...args: any[]) => void;

function createFakeChild(responder?: (command: string, emitStdout: (text: string) => void) => void) {
  const listeners: Record<string, Listener[]> = {};
  const commands: string[] = [];
  const emit = (event: string, ...args: any[]) => {
    for (const listener of listeners[event] ?? []) listener(...args);
  };
  const emitStdout = (text: string) => emit('stdout:data', text);
  const child: any = {
    stdout: {
      setEncoding() {},
      on(event: string, listener: Listener) { (listeners[`stdout:${event}`] ||= []).push(listener); },
    },
    stderr: { on() {} },
    stdin: {
      on() {},
      write(data: string) {
        for (const line of data.split('\n').filter(Boolean)) {
          commands.push(line);
          responder?.(line, emitStdout);
        }
        return true;
      },
    },
    killed: false,
    kill() {
      child.killed = true;
      emit('exit', 0, null);
    },
    on(event: string, listener: Listener) { (listeners[event] ||= []).push(listener); },
    emit,
  };
  return { child, commands };
}

describe('lock keys worker', () => {
  it('parses STATE lines and ignores other output', () => {
    expect(parseLockStateLine('STATE 1 0 0')).toEqual({ caps: true, num: false, scroll: false, insert: false });
    expect(parseLockStateLine('STATE 0 1 1\n')).toEqual({ caps: false, num: true, scroll: true, insert: false });
    expect(parseLockStateLine('STATE 0 1 1 1')).toEqual({ caps: false, num: true, scroll: true, insert: true });
    // Two-field lines from an older helper still parse (scroll and insert default to off).
    expect(parseLockStateLine('STATE 1 0')).toEqual({ caps: true, num: false, scroll: false, insert: false });
    expect(parseLockStateLine('STATE 1')).toBeNull();
    expect(parseLockStateLine('hello')).toBeNull();
  });

  it('reports all four keys from the worker, including Insert via GetKeyState', async () => {
    const responses: Record<string, string> = {
      STATE: 'STATE 0 1 0 1',
      TOGGLE_CAPS: 'STATE 1 1 0 1',
      TOGGLE_NUM: 'STATE 0 0 1 0',
      TOGGLE_INSERT: 'STATE 0 1 0 0',
    };
    const fake = createFakeChild((command, emitStdout) => {
      emitStdout(responses[command] + '\n');
    });
    const spawnFn = vi.fn((_command: string, _args: string[], _options: { windowsHide: boolean }) => fake.child as any);
    const worker = new LockKeysWorker({ spawnFn, platform: 'win32' });

    worker.warmUp();
    expect(spawnFn).toHaveBeenCalledTimes(1);
    expect(spawnFn.mock.calls[0][1]).toEqual(['-NoProfile', '-Command', expect.stringContaining('GetKeyState(0x2D)')]);
    expect(spawnFn.mock.calls[0][1]).toEqual(['-NoProfile', '-Command', expect.stringContaining('STATE $caps $num $scroll $insert')]);
    expect(spawnFn.mock.calls[0][1]).toEqual(['-NoProfile', '-Command', expect.stringContaining('TOGGLE_INSERT')]);
    expect(spawnFn.mock.calls[0][1]).toEqual(['-NoProfile', '-Command', expect.stringContaining('AttachThreadInput(currentThread, foregroundThread, true)')]);
    expect(spawnFn.mock.calls[0][1]).toEqual(['-NoProfile', '-Command', expect.stringContaining('keybd_event(0x2D, 0x52, 1, UIntPtr.Zero)')]);
    expect(spawnFn.mock.calls[0][1]).toEqual(['-NoProfile', '-Command', expect.stringContaining('keybd_event(0x2D, 0x52, 3, UIntPtr.Zero)')]);

    await expect(worker.run('STATE')).resolves.toEqual({ caps: false, num: true, scroll: false, insert: true });
    await expect(worker.run('TOGGLE_CAPS')).resolves.toEqual({ caps: true, num: true, scroll: false, insert: true });
    await expect(worker.run('TOGGLE_NUM')).resolves.toEqual({ caps: false, num: false, scroll: true, insert: false });
    await expect(worker.run('TOGGLE_INSERT')).resolves.toEqual({ caps: false, num: true, scroll: false, insert: false });
    expect(fake.commands).toEqual(['STATE', 'TOGGLE_CAPS', 'TOGGLE_NUM', 'TOGGLE_INSERT']);
    expect(spawnFn).toHaveBeenCalledTimes(1);
    worker.dispose();
  });

  it('falls back with null on timeout, worker exit or non-Windows platforms', async () => {
    const silent = createFakeChild();
    const silentWorker = new LockKeysWorker({ spawnFn: () => silent.child as any, platform: 'win32', timeoutMs: 20 });
    await expect(silentWorker.run('STATE')).resolves.toBeNull();
    silentWorker.dispose();

    const dying = createFakeChild();
    const dyingWorker = new LockKeysWorker({ spawnFn: () => dying.child as any, platform: 'win32', timeoutMs: 500 });
    const pending = dyingWorker.run('STATE');
    dying.child.emit('exit', 1, null);
    await expect(pending).resolves.toBeNull();
    dyingWorker.dispose();

    const spawnFn = vi.fn();
    const foreign = new LockKeysWorker({ spawnFn: spawnFn as any, platform: 'linux' });
    foreign.warmUp();
    await expect(foreign.run('STATE')).resolves.toBeNull();
    expect(spawnFn).not.toHaveBeenCalled();
  });
});

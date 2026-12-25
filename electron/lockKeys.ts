import type { ChildProcessWithoutNullStreams } from 'child_process';

export type LockKeyState = { caps: boolean; num: boolean; scroll: boolean; insert: boolean };
export type LockKeyCommand = 'STATE' | 'TOGGLE_CAPS' | 'TOGGLE_NUM' | 'TOGGLE_INSERT' | 'UNLOCK_CAPS';

/**
 * Persistent PowerShell helper. Spawning powershell.exe for every check or
 * SendKeys call took hundreds of milliseconds per click; one warm worker reads
 * commands from stdin and answers state lines in a few milliseconds.
 */
const PS_SCRIPT = `
Add-Type -AssemblyName System.Windows.Forms;
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class CnLockState {
  [DllImport("user32.dll")] static extern short GetKeyState(int nVirtKey);
  [DllImport("user32.dll")] static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  // GetKeyState reads the calling thread's keyboard state. A freshly started
  // PowerShell thread has not attached to the desktop input queue yet, so its
  // Insert toggle starts at false even when Insert is already on. Attaching to
  // the foreground thread briefly syncs the toggle bit before reading it.
  static void SyncInsertState() {
    uint processId;
    uint foregroundThread = GetWindowThreadProcessId(GetForegroundWindow(), out processId);
    uint currentThread = GetCurrentThreadId();
    if (foregroundThread != 0 && foregroundThread != currentThread) {
      AttachThreadInput(currentThread, foregroundThread, true);
      AttachThreadInput(currentThread, foregroundThread, false);
    }
  }
  public static int IsInsertToggled() {
    SyncInsertState();
    return (GetKeyState(0x2D) & 1) != 0 ? 1 : 0;
  }
  // Insert has no system lock state, but the OS keeps its toggle bit in
  // GetKeyState(0x2D) and flips it on a real key press, so injecting Insert
  // (the extended scan code 0x52) lets the global watcher see the transition
  // just like the physical key. The editor also receives the key and updates
  // its overtype.
  public static void PressInsert() {
    keybd_event(0x2D, 0x52, 1, UIntPtr.Zero);
    keybd_event(0x2D, 0x52, 3, UIntPtr.Zero);
  }
}
'@
$ws = New-Object -ComObject WScript.Shell;
function Emit-State {
  $caps = 0; $num = 0; $scroll = 0;
  if ([System.Windows.Forms.Control]::IsKeyLocked('CapsLock')) { $caps = 1 }
  if ([System.Windows.Forms.Control]::IsKeyLocked('NumLock')) { $num = 1 }
  if ([System.Windows.Forms.Control]::IsKeyLocked('Scroll')) { $scroll = 1 }
  $insert = [CnLockState]::IsInsertToggled()
  [Console]::Out.WriteLine("STATE $caps $num $scroll $insert");
  [Console]::Out.Flush();
}
while ($true) {
  $line = [Console]::In.ReadLine();
  if ($null -eq $line) { break }
  switch ($line.Trim().ToUpperInvariant()) {
    'STATE' { Emit-State }
    'TOGGLE_CAPS' { $ws.SendKeys('{CAPSLOCK}'); Start-Sleep -Milliseconds 25; Emit-State }
    'TOGGLE_NUM' { $ws.SendKeys('{NUMLOCK}'); Start-Sleep -Milliseconds 25; Emit-State }
    'TOGGLE_INSERT' { [CnLockState]::PressInsert(); Start-Sleep -Milliseconds 25; Emit-State }
    'UNLOCK_CAPS' { if ([System.Windows.Forms.Control]::IsKeyLocked('CapsLock')) { $ws.SendKeys('{CAPSLOCK}') }; Start-Sleep -Milliseconds 25; Emit-State }
  }
}
`;

export function parseLockStateLine(line: string): LockKeyState | null {
  const match = /^STATE\s+([01])\s+([01])(?:\s+([01]))?(?:\s+([01]))?\s*$/.exec(line.trim());
  if (!match) return null;
  return {
    caps: match[1] === '1',
    num: match[2] === '1',
    scroll: match[3] === '1',
    insert: match[4] === '1',
  };
}

export type SpawnLike = (
  command: string,
  args: string[],
  options: { windowsHide: boolean },
) => ChildProcessWithoutNullStreams;

type PendingRequest = {
  resolve: (state: LockKeyState | null) => void;
  timer: ReturnType<typeof setTimeout>;
};

export class LockKeysWorker {
  private child: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private pending: PendingRequest[] = [];
  private readonly spawnFn: SpawnLike | null;
  private readonly timeoutMs: number;
  private readonly platform: NodeJS.Platform;

  constructor(options: { spawnFn?: SpawnLike; timeoutMs?: number; platform?: NodeJS.Platform } = {}) {
    this.spawnFn = options.spawnFn ?? null;
    this.timeoutMs = options.timeoutMs ?? 1500;
    this.platform = options.platform ?? process.platform;
  }

  /** Start the PowerShell process early so the first click does not pay its startup cost. */
  warmUp(): void {
    if (this.platform !== 'win32') return;
    this.ensureWorker();
  }

  run(command: LockKeyCommand): Promise<LockKeyState | null> {
    if (this.platform !== 'win32') return Promise.resolve(null);
    const child = this.ensureWorker();
    if (!child) return Promise.resolve(null);
    return new Promise<LockKeyState | null>((resolve) => {
      const entry: PendingRequest = {
        resolve,
        timer: setTimeout(() => {
          this.pending = this.pending.filter(item => item !== entry);
          resolve(null);
        }, this.timeoutMs),
      };
      this.pending.push(entry);
      try {
        child.stdin.write(command + '\n');
      } catch {
        clearTimeout(entry.timer);
        this.pending = this.pending.filter(item => item !== entry);
        resolve(null);
      }
    });
  }

  dispose(): void {
    const child = this.child;
    this.child = null;
    if (child) {
      try { child.kill(); } catch { /* already gone */ }
    }
    this.flushPending();
  }

  private ensureWorker(): ChildProcessWithoutNullStreams | null {
    if (this.child && !this.child.killed) return this.child;
    if (!this.spawnFn) return null;
    try {
      const child = this.spawnFn('powershell', ['-NoProfile', '-Command', PS_SCRIPT], { windowsHide: true });
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => this.onData(chunk));
      child.stdin.on('error', () => { /* the exit handler resets the worker */ });
      child.on('exit', () => this.handleWorkerGone(child));
      child.on('error', () => this.handleWorkerGone(child));
      this.child = child;
      return child;
    } catch {
      return null;
    }
  }

  private handleWorkerGone(child: ChildProcessWithoutNullStreams): void {
    if (this.child === child) this.child = null;
    this.buffer = '';
    this.flushPending();
  }

  private flushPending(): void {
    const pending = this.pending;
    this.pending = [];
    for (const entry of pending) {
      clearTimeout(entry.timer);
      entry.resolve(null);
    }
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    let newline = this.buffer.indexOf('\n');
    while (newline !== -1) {
      const line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + 1);
      const state = parseLockStateLine(line);
      if (state) {
        const entry = this.pending.shift();
        if (entry) {
          clearTimeout(entry.timer);
          entry.resolve(state);
        }
      }
      newline = this.buffer.indexOf('\n');
    }
  }
}

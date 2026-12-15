import type { ChildProcessWithoutNullStreams } from 'child_process';
import { diffLockKeyStates, parseLockKeyStateLine, type LockKeyChange, type LockKeyState } from '../shared/toast';

export type SpawnLike = (
  command: string,
  args: string[],
  options: { windowsHide: boolean },
) => ChildProcessWithoutNullStreams;

/**
 * Persistent PowerShell watcher: polls the three lock keys and prints a LOCK
 * line only when the combined state changes. One warm process replaces the
 * old Caps-only loop and feeds both the global Caps Lock sound and the lock
 * keys toast.
 */
export function buildLockKeyWatchScript(pollMs: number): string {
  const interval = Math.max(100, Math.round(Number.isFinite(pollMs) ? pollMs : 250));
  return `
Add-Type -AssemblyName System.Windows.Forms;
function Read-LockState {
  $caps = 0; $num = 0; $scroll = 0;
  if ([System.Windows.Forms.Control]::IsKeyLocked('CapsLock')) { $caps = 1 }
  if ([System.Windows.Forms.Control]::IsKeyLocked('NumLock')) { $num = 1 }
  if ([System.Windows.Forms.Control]::IsKeyLocked('Scroll')) { $scroll = 1 }
  return "LOCK $caps $num $scroll"
}
$last = ''
while ($true) {
  $line = Read-LockState
  if ($line -ne $last) {
    [Console]::Out.WriteLine($line)
    [Console]::Out.Flush()
    $last = $line
  }
  Start-Sleep -Milliseconds ${interval}
}
`;
}

export class LockKeyWatcher {
  private child: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private lastState: LockKeyState | null = null;
  private readonly spawnFn: SpawnLike | null;
  private readonly pollMs: number;
  private readonly platform: NodeJS.Platform;
  private readonly onChange: (changes: LockKeyChange[], state: LockKeyState) => void;

  constructor(options: {
    spawnFn?: SpawnLike;
    pollMs?: number;
    platform?: NodeJS.Platform;
    onChange?: (changes: LockKeyChange[], state: LockKeyState) => void;
  } = {}) {
    this.spawnFn = options.spawnFn ?? null;
    this.pollMs = options.pollMs ?? 250;
    this.platform = options.platform ?? process.platform;
    this.onChange = options.onChange ?? (() => {});
  }

  isRunning(): boolean {
    return !!this.child && !this.child.killed;
  }

  /** Idempotent; no-op outside Windows or without a spawn function. */
  start(): void {
    if (this.platform !== 'win32' || this.isRunning() || !this.spawnFn) return;
    try {
      const child = this.spawnFn(
        'powershell',
        ['-NoProfile', '-Command', buildLockKeyWatchScript(this.pollMs)],
        { windowsHide: true },
      );
      this.child = child;
      this.buffer = '';
      this.lastState = null;
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => this.onData(chunk));
      child.stdin.on('error', () => { /* the exit handler resets the watcher */ });
      child.on('exit', () => this.handleGone(child));
      child.on('error', () => this.handleGone(child));
    } catch {
      this.child = null;
    }
  }

  stop(): void {
    const child = this.child;
    this.child = null;
    this.lastState = null;
    this.buffer = '';
    if (child) {
      try { child.kill(); } catch { /* already gone */ }
    }
  }

  private handleGone(child: ChildProcessWithoutNullStreams): void {
    if (this.child !== child) return;
    this.child = null;
    this.lastState = null;
    this.buffer = '';
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    let newline = this.buffer.indexOf('\n');
    while (newline !== -1) {
      const line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + 1);
      const state = parseLockKeyStateLine(line);
      if (state) {
        const changes = diffLockKeyStates(this.lastState, state);
        this.lastState = state;
        if (changes.length > 0) this.onChange(changes, state);
      }
      newline = this.buffer.indexOf('\n');
    }
  }
}

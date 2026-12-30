import type { ChildProcessWithoutNullStreams } from 'child_process';
import { diffLockKeyStates, parseFullscreenStateLine, parseLockKeyStateLine, type LockKeyChange, type LockKeyState } from '../shared/toast';

export type SpawnLike = (
  command: string,
  args: string[],
  options: { windowsHide: boolean },
) => ChildProcessWithoutNullStreams;

/**
 * Persistent PowerShell watcher: polls the lock keys (Caps, Num, Scroll and
 * Insert) and prints a LOCK line only when the combined state changes. Caps,
 * Num and Scroll come from IsKeyLocked; Insert has no IsKeyLocked entry, so it
 * reads the toggle bit of GetKeyState(VK_INSERT) the same way ModernFlyouts
 * does with Keyboard.IsKeyToggled(Key.Insert). It also polls whether a
 * foreground window covers its monitor (fullscreen) and prints FULLSCREEN
 * lines on change, so the toast can stay out of fullscreen apps. One warm
 * process replaces the old Caps-only loop and feeds both the global Caps Lock
 * sound and the lock keys toast.
 */
export function buildLockKeyWatchScript(pollMs: number): string {
  const interval = Math.max(100, Math.round(Number.isFinite(pollMs) ? pollMs : 250));
  return `
Add-Type -AssemblyName System.Windows.Forms;
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class CnForeground {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hWnd, StringBuilder name, int maxCount);
  [DllImport("user32.dll")] static extern short GetKeyState(int nVirtKey);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  // GetKeyState reads the calling thread's keyboard state. A freshly started
  // PowerShell thread has not attached to the desktop input queue yet, so its
  // Insert toggle reads false even when Insert is already on, and turning it
  // off would be missed. Attach to the foreground thread briefly before each
  // poll so the toggle bit matches the live desktop state.
  static void SyncInsertState() {
    uint processId;
    uint foregroundThread = GetWindowThreadProcessId(GetForegroundWindow(), out processId);
    uint currentThread = GetCurrentThreadId();
    if (foregroundThread != 0 && foregroundThread != currentThread) {
      AttachThreadInput(currentThread, foregroundThread, true);
      AttachThreadInput(currentThread, foregroundThread, false);
    }
  }
  public static IntPtr ForegroundWindow() { return GetForegroundWindow(); }
  public static int IsInsertToggled() {
    SyncInsertState();
    return (GetKeyState(0x2D) & 1) != 0 ? 1 : 0;
  }
  public static bool IsForegroundFullscreen(int left, int top, int right, int bottom) {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero || !IsWindowVisible(h)) return false;
    StringBuilder name = new StringBuilder(64);
    GetClassName(h, name, name.Capacity);
    string cls = name.ToString();
    if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd") return false;
    RECT r;
    if (!GetWindowRect(h, out r)) return false;
    return r.Left <= left && r.Top <= top && r.Right >= right && r.Bottom >= bottom;
  }
}
'@
function Read-LockState {
  $caps = 0; $num = 0; $scroll = 0;
  if ([System.Windows.Forms.Control]::IsKeyLocked('CapsLock')) { $caps = 1 }
  if ([System.Windows.Forms.Control]::IsKeyLocked('NumLock')) { $num = 1 }
  if ([System.Windows.Forms.Control]::IsKeyLocked('Scroll')) { $scroll = 1 }
  $insert = [CnForeground]::IsInsertToggled()
  return "LOCK $caps $num $scroll $insert"
}
function Read-Fullscreen {
  $h = [CnForeground]::ForegroundWindow()
  if ($h -eq [IntPtr]::Zero) { return 'FULLSCREEN 0' }
  $b = [System.Windows.Forms.Screen]::FromHandle($h).Bounds
  if ([CnForeground]::IsForegroundFullscreen($b.Left, $b.Top, $b.Right, $b.Bottom)) { return 'FULLSCREEN 1' }
  return 'FULLSCREEN 0'
}
$last = ''
$lastFs = ''
while ($true) {
  $line = Read-LockState
  if ($line -ne $last) {
    [Console]::Out.WriteLine($line)
    [Console]::Out.Flush()
    $last = $line
  }
  $fs = Read-Fullscreen
  if ($fs -ne $lastFs) {
    [Console]::Out.WriteLine($fs)
    [Console]::Out.Flush()
    $lastFs = $fs
  }
  Start-Sleep -Milliseconds ${interval}
}
`;
}

export class LockKeyWatcher {
  private child: ChildProcessWithoutNullStreams | null = null;
  private buffer = '';
  private lastState: LockKeyState | null = null;
  private lastFullscreen: boolean | null = null;
  private readonly spawnFn: SpawnLike | null;
  private readonly pollMs: number;
  private readonly platform: NodeJS.Platform;
  private readonly onChange: (changes: LockKeyChange[], state: LockKeyState) => void;
  private readonly onFullscreenChange: (fullscreen: boolean) => void;
  private wanted = false;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: {
    spawnFn?: SpawnLike;
    pollMs?: number;
    platform?: NodeJS.Platform;
    onChange?: (changes: LockKeyChange[], state: LockKeyState) => void;
    onFullscreenChange?: (fullscreen: boolean) => void;
  } = {}) {
    this.spawnFn = options.spawnFn ?? null;
    this.pollMs = options.pollMs ?? 250;
    this.platform = options.platform ?? process.platform;
    this.onChange = options.onChange ?? (() => {});
    this.onFullscreenChange = options.onFullscreenChange ?? (() => {});
  }

  isRunning(): boolean {
    return !!this.child && !this.child.killed;
  }

  /** Idempotent; no-op outside Windows or without a spawn function. */
  start(): void {
    this.wanted = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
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
      this.lastFullscreen = null;
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => this.onData(chunk));
      child.stdin.on('error', () => { /* the exit handler resets the watcher */ });
      child.on('exit', () => this.handleGone(child));
      child.on('error', () => this.handleGone(child));
    } catch {
      this.child = null;
      this.scheduleRestart();
    }
  }

  stop(): void {
    this.wanted = false;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    const child = this.child;
    this.child = null;
    this.lastState = null;
    this.lastFullscreen = null;
    this.buffer = '';
    if (child) {
      try { child.kill(); } catch { /* already gone */ }
    }
  }

  private handleGone(child: ChildProcessWithoutNullStreams): void {
    if (this.child !== child) return;
    this.child = null;
    this.lastState = null;
    this.lastFullscreen = null;
    this.buffer = '';
    this.scheduleRestart();
  }

  private scheduleRestart(): void {
    if (!this.wanted || this.restartTimer || this.platform !== 'win32' || !this.spawnFn) return;
    // PowerShell can die (crashed, killed by policy, session change). Without
    // a respawn the lock-key sounds and toast stay silent until a setting is
    // changed; retry shortly while the watcher is still wanted.
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (this.wanted && !this.isRunning()) this.start();
    }, 1500);
    this.restartTimer.unref?.();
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
      } else {
        const fullscreen = parseFullscreenStateLine(line);
        if (fullscreen !== null && fullscreen !== this.lastFullscreen) {
          this.lastFullscreen = fullscreen;
          this.onFullscreenChange(fullscreen);
        }
      }
      newline = this.buffer.indexOf('\n');
    }
  }
}

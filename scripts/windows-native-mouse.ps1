param(
    [Parameter(Mandatory = $true)][ValidateSet('snapshot', 'move', 'click', 'sentinel')][string]$Action,
    [long]$TargetWindow = 0,
    [int]$TargetProcess = 0,
    [long]$ForegroundWindow = 0,
    [int]$X = 0,
    [int]$Y = 0
)
$ErrorActionPreference = 'Stop'

# Never activate the toast first. Only the separate test-owned sentinel is
# focused, to exercise Windows' cross-process activation path.
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Threading;
public static class NativeToastMouse {
    [StructLayout(LayoutKind.Sequential)] public struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] public struct MouseInput {
        public int X, Y;
        public uint Data, Flags, Time;
        public UIntPtr ExtraInfo;
    }
    [StructLayout(LayoutKind.Explicit)] public struct InputUnion {
        [FieldOffset(0)] public MouseInput Mouse;
    }
    [StructLayout(LayoutKind.Sequential)] public struct Input {
        public uint Type;
        public InputUnion Data;
    }
    [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr window, uint flags);
    [DllImport("user32.dll", SetLastError=true)] public static extern bool GetCursorPos(out Point point);
    [DllImport("user32.dll", SetLastError=true)] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint count, Input[] inputs, int size);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] public static extern int GetSystemMetrics(int index);
    [StructLayout(LayoutKind.Sequential)] public struct Message {
        public IntPtr Window;
        public uint Id;
        public UIntPtr WParam;
        public IntPtr LParam;
        public uint Time;
        public Point Point;
        public uint Private;
    }
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern IntPtr CreateWindowEx(uint extendedStyle, string windowClass, string title, uint style,
        int x, int y, int width, int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr parameter);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int command);
    private delegate IntPtr WindowProcedure(IntPtr window, uint message, UIntPtr wParam, IntPtr lParam);
    private static readonly WindowProcedure sentinelProcedure = SentinelWindowProcedure;
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] private struct WindowClass {
        public uint Size, Style;
        public IntPtr Procedure;
        public int ClassExtra, WindowExtra;
        public IntPtr Instance, Icon, Cursor, Background;
        public string MenuName, ClassName;
        public IntPtr SmallIcon;
    }
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)] private static extern ushort RegisterClassEx(ref WindowClass windowClass);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern IntPtr DefWindowProc(IntPtr window, uint message, UIntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern void PostQuitMessage(int code);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] private static extern IntPtr GetModuleHandle(string module);
    [DllImport("user32.dll")] public static extern int GetMessage(out Message message, IntPtr window, uint min, uint max);
    [DllImport("user32.dll")] public static extern bool TranslateMessage(ref Message message);
    [DllImport("user32.dll")] public static extern IntPtr DispatchMessage(ref Message message);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, UIntPtr wParam, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);
    private static IntPtr sentinel;
    private static Exception sentinelError;
    private static IntPtr SentinelWindowProcedure(IntPtr window, uint message, UIntPtr wParam, IntPtr lParam) {
        if (message == 0x0002) PostQuitMessage(0); // WM_DESTROY
        return DefWindowProc(window, message, wParam, lParam);
    }
    public static long StartSentinel() {
        var ready = new ManualResetEvent(false);
        var thread = new Thread(() => {
            try {
                SetThreadDpiAwarenessContext(new IntPtr(-4));
                var windowClass = new WindowClass {
                    Size = (uint)Marshal.SizeOf(typeof(WindowClass)),
                    Procedure = Marshal.GetFunctionPointerForDelegate(sentinelProcedure),
                    Instance = GetModuleHandle(null),
                    Background = new IntPtr(6),
                    ClassName = "CyberNotesNativeInputSentinel"
                };
                if (RegisterClassEx(ref windowClass) == 0) throw new Win32Exception(Marshal.GetLastWin32Error());
                sentinel = CreateWindowEx(0, windowClass.ClassName, "CyberNotes native input test: foreground sentinel",
                    0x00CF0000, 0, 0, 360, 120, IntPtr.Zero, IntPtr.Zero, windowClass.Instance, IntPtr.Zero);
                if (sentinel == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
                ShowWindow(sentinel, 4); // SW_SHOWNOACTIVATE
                ready.Set();
                Message message;
                while (GetMessage(out message, IntPtr.Zero, 0, 0) > 0) {
                    TranslateMessage(ref message);
                    DispatchMessage(ref message);
                }
            } catch (Exception error) { sentinelError = error; ready.Set(); }
        });
        thread.IsBackground = true;
        thread.Start();
        if (!ready.WaitOne(5000)) throw new TimeoutException("Foreground sentinel did not start");
        if (sentinelError != null) throw sentinelError;
        return sentinel.ToInt64();
    }
    public static void FocusSentinel() {
        ShowWindow(sentinel, 9); // SW_RESTORE
        if (GetForegroundWindow() == sentinel) return;
        Point original = Cursor();
        // Windows can refuse SetForegroundWindow after another process gets
        // input. Use a real click on our own empty fixture instead of changing
        // foreground-lock settings or sending input to an unrelated app.
        const uint flags = 0x0001 | 0x0002 | 0x0010; // NOSIZE | NOMOVE | NOACTIVATE
        SetWindowPos(sentinel, new IntPtr(-1), 0, 0, 0, 0, flags); // HWND_TOPMOST
        try {
            Rect rect;
            if (!GetWindowRect(sentinel, out rect)) throw new Win32Exception(Marshal.GetLastWin32Error());
            int x = (rect.Left + rect.Right) / 2, y = (rect.Top + rect.Bottom) / 2;
            Click(sentinel.ToInt64(), System.Diagnostics.Process.GetCurrentProcess().Id, GetForegroundWindow().ToInt64(), x, y);
            for (int attempt = 0; attempt < 200 && GetForegroundWindow() != sentinel; attempt++) Thread.Sleep(10);
            if (GetForegroundWindow() != sentinel)
                throw new InvalidOperationException("Native click did not focus the test-owned foreground sentinel");
        } finally {
            SetWindowPos(sentinel, new IntPtr(-2), 0, 0, 0, 0, flags); // HWND_NOTOPMOST
            Move(original.X, original.Y);
        }
    }
    public static void StopSentinel() { PostMessage(sentinel, 0x0010, UIntPtr.Zero, IntPtr.Zero); }
    public static void CheckTarget(long handle, int expectedProcess) {
        uint process;
        if (!IsWindow(new IntPtr(handle)) || expectedProcess <= 0 ||
            GetWindowThreadProcessId(new IntPtr(handle), out process) == 0 || process != expectedProcess)
            throw new InvalidOperationException("Native input target is not the expected Electron test window");
    }
    public static Point Cursor() {
        Point point;
        if (!GetCursorPos(out point)) throw new Win32Exception(Marshal.GetLastWin32Error());
        return point;
    }
    public static void Move(int x, int y) {
        if (!SetCursorPos(x,y)) throw new Win32Exception(Marshal.GetLastWin32Error());
    }
    public static uint Click(long target, int expectedProcess, long foreground, int x, int y) {
        CheckTarget(target, expectedProcess);
        if ((GetAsyncKeyState(1) & 0x8000) != 0)
            throw new InvalidOperationException("Mouse button is already held; refusing to interrupt an existing gesture");
        long actualForeground = GetForegroundWindow().ToInt64();
        if (foreground == target || actualForeground != foreground)
            throw new InvalidOperationException(String.Format(
                "Foreground changed before native click, or toast was activated first (expected={0}, actual={1}, toast={2})",
                foreground, actualForeground, target));
        // Validate hit-testing at the intended point rather than at wherever the
        // shared desktop cursor drifted after the earlier Move(). The button
        // event itself moves to the point atomically in one SendInput batch, so
        // another pointer nudge cannot turn the click into a click elsewhere.
        Point expectedPoint = new Point { X = x, Y = y };
        Point point = Cursor();
        IntPtr hit = WindowFromPoint(expectedPoint);
        IntPtr root = hit == IntPtr.Zero ? IntPtr.Zero : GetAncestor(hit, 2);
        if (root.ToInt64() != target)
            throw new InvalidOperationException(String.Format(
                "Expected click point is not over the expected test window; refusing to click another window (cursor={0},{1} expected={2},{3} hit={4} root={5} target={6})",
                point.X, point.Y, x, y, hit.ToInt64(), root.ToInt64(), target));
        if (!SetCursorPos(x, y))
            throw new Win32Exception(Marshal.GetLastWin32Error(), "SetCursorPos failed before native click");
        int virtualLeft = GetSystemMetrics(76); // SM_XVIRTUALSCREEN
        int virtualTop = GetSystemMetrics(77); // SM_YVIRTUALSCREEN
        int virtualWidth = GetSystemMetrics(78); // SM_CXVIRTUALSCREEN
        int virtualHeight = GetSystemMetrics(79); // SM_CYVIRTUALSCREEN
        if (virtualWidth <= 1 || virtualHeight <= 1)
            throw new InvalidOperationException("Virtual screen metrics are unavailable; refusing to click");
        const uint moveAbsolute = 0x0001 | 0x4000 | 0x8000; // MOVE | VIRTUALDESK | ABSOLUTE
        Input[] inputs = new Input[3];
        inputs[0].Data.Mouse.X = (int)Math.Round((x - virtualLeft) * 65535.0 / (virtualWidth - 1));
        inputs[0].Data.Mouse.Y = (int)Math.Round((y - virtualTop) * 65535.0 / (virtualHeight - 1));
        inputs[0].Data.Mouse.Flags = moveAbsolute;
        inputs[1].Data.Mouse.Flags = 0x0002; // MOUSEEVENTF_LEFTDOWN
        inputs[2].Data.Mouse.Flags = 0x0004; // MOUSEEVENTF_LEFTUP
        uint sent = SendInput(3, inputs, Marshal.SizeOf(typeof(Input)));
        if (sent != 3) {
            int error = Marshal.GetLastWin32Error();
            if (sent == 2) {
                // Release a partially injected press before reporting failure.
                SendInput(1, new Input[] { inputs[2] }, Marshal.SizeOf(typeof(Input)));
            }
            throw new Win32Exception(error, "SendInput did not insert the mouse move and both button events");
        }
        return sent;
    }
}
'@

# Electron supplies physical coordinates. Avoid DPI virtualization on mixed-DPI
# monitors, including displays with a negative virtual-desktop origin.
$previousDpi = [NativeToastMouse]::SetThreadDpiAwarenessContext([IntPtr](-4))
try {
    if ($Action -eq 'sentinel') {
        $handle = [NativeToastMouse]::StartSentinel()
        try {
            @{ handle = $handle; process = $PID } | ConvertTo-Json -Compress
            while ($null -ne ($command = [Console]::ReadLine())) {
                if ($command -eq 'close') { break }
                try {
                    $request = $command | ConvertFrom-Json
                    $sent = 0
                    switch ($request.action) {
                        'focus' { [NativeToastMouse]::FocusSentinel() }
                        'move' {
                            [NativeToastMouse]::CheckTarget([long]$request.TargetWindow, [int]$request.TargetProcess)
                            [NativeToastMouse]::Move([int]$request.X, [int]$request.Y)
                        }
                        'click' {
                            $sent = [NativeToastMouse]::Click([long]$request.TargetWindow, [int]$request.TargetProcess,
                                [long]$request.ForegroundWindow, [int]$request.X, [int]$request.Y)
                        }
                        default { throw "Unknown sentinel action: $($request.action)" }
                    }
                    @{ foreground = [NativeToastMouse]::GetForegroundWindow().ToInt64(); sent = $sent } | ConvertTo-Json -Compress
                } catch {
                    # Send the failure to the test and stay alive for teardown.
                    @{ error = $_.Exception.Message } | ConvertTo-Json -Compress
                }
            }
        } finally { [NativeToastMouse]::StopSentinel() }
        exit 0
    }
    $sent = 0
    if ($Action -eq 'move') {
        [NativeToastMouse]::CheckTarget($TargetWindow, $TargetProcess)
        [NativeToastMouse]::Move($X, $Y)
    } elseif ($Action -eq 'click') {
        $sent = [NativeToastMouse]::Click($TargetWindow, $TargetProcess, $ForegroundWindow, $X, $Y)
    }
    $cursor = [NativeToastMouse]::Cursor()
    @{ x = $cursor.X; y = $cursor.Y; foreground = [NativeToastMouse]::GetForegroundWindow().ToInt64(); sent = $sent } | ConvertTo-Json -Compress
} finally {
    [void][NativeToastMouse]::SetThreadDpiAwarenessContext($previousDpi)
}

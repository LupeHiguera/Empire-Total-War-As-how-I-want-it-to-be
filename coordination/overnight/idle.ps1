# A process-local measurement. No hooks, window titles, keyboard data or stored input history.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class EmpireIdle {
    [StructLayout(LayoutKind.Sequential)]
    struct LastInput { public uint size, tick; }

    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput value);
    [DllImport("kernel32.dll")] static extern uint GetTickCount();
    [DllImport("kernel32.dll")] static extern uint WTSGetActiveConsoleSessionId();
    [DllImport("user32.dll")] static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr desktop);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    static extern bool GetUserObjectInformation(IntPtr desktop, int index, StringBuilder name, uint size, out uint needed);

    public static bool LocalDesktop() {
        if (!Environment.UserInteractive || Process.GetCurrentProcess().SessionId != WTSGetActiveConsoleSessionId())
            return false;
        IntPtr desktop = OpenInputDesktop(0, false, 1); // DESKTOP_READOBJECTS
        if (desktop == IntPtr.Zero) return false;
        try {
            var name = new StringBuilder(256);
            uint needed;
            return GetUserObjectInformation(desktop, 2, name, 512, out needed) &&
                   String.Equals(name.ToString(), "Default", StringComparison.OrdinalIgnoreCase);
        } finally { CloseDesktop(desktop); }
    }

    public static uint IdleMillis() {
        LastInput value = new LastInput();
        value.size = (uint)Marshal.SizeOf(value);
        if (!GetLastInputInfo(ref value)) throw new InvalidOperationException("No Windows idle sample");
        // Both timestamps use the same 32-bit tick counter, including at wrap.
        return unchecked(GetTickCount() - value.tick);
    }
}
'@

$desktop = [EmpireIdle]::LocalDesktop()
$sampledAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$idleMs = [EmpireIdle]::IdleMillis()
[pscustomobject]@{ desktop = $desktop; idleMs = $idleMs; sampledAt = $sampledAt } | ConvertTo-Json -Compress

// Build with the Windows .NET Framework compiler. No code runs in Empire.
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

static class EmpireBorderless
{
    const int Style = -16, ExStyle = -20;
    const int Frame = 0x00C00000 | 0x00040000; // WS_CAPTION (includes border) and WS_THICKFRAME
    const int Edges = 0x0001 | 0x0100 | 0x0200 | 0x20000;
    const int Popup = unchecked((int)0x80000000), Topmost = 8;
    const uint FrameChanged = 0x20, NoActivate = 0x10, NoZOrder = 4, NoOwnerZOrder = 0x200;
    static readonly string Log = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "borderless.log");
    static readonly string Prefs = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        "The Creative Assembly", "Empire", "scripts", "preferences.empire_script.txt");

    [StructLayout(LayoutKind.Sequential)]
    struct Rect
    {
        public int Left, Top, Right, Bottom;
        public override string ToString()
        {
            return String.Format("{0},{1} {2}x{3}", Left, Top, Right - Left, Bottom - Top);
        }
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Point { public int X, Y; }

    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr window);
    [DllImport("user32.dll")] static extern int GetAwarenessFromDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
    [DllImport("user32.dll")] static extern uint GetDpiForSystem();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr window);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Point point);
    [DllImport("user32.dll")] static extern bool GetClipCursor(out Rect rect);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr w, uint command);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr w);
    [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr w, IntPtr dc);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("gdi32.dll")] static extern uint GetPixel(IntPtr dc, int x, int y);
    [DllImport("user32.dll", EntryPoint="GetWindowLongW")] static extern int GetLong(IntPtr window, int index);
    [DllImport("user32.dll", EntryPoint="SetWindowLongW", SetLastError=true)]
    static extern int SetLong(IntPtr window, int index, int value);
    [DllImport("user32.dll", SetLastError=true)]
    static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);

    static string Setting(string text, string key)
    {
        var lines = Regex.Matches(text, @"(?im)^[ \t]*" + key + @"[ \t]+([^;\r\n]+);");
        return lines.Count == 1 ? lines[0].Groups[1].Value.Trim() : "";
    }

    static int logicalWidth, logicalHeight;

    // The game can switch DPI temporarily during battle transitions. A mismatch is
    // not a failed resize. Never stretch a newly discovered, smaller render surface.
    internal sealed class ResizePolicy
    {
        int lastWidth, lastHeight, attempts;
        long changedAt, firstTry;
        bool wasFitted;

        public bool ShouldFit(long now, int width, int height, bool fitted, bool normal, bool doubled)
        {
            if (fitted)
            {
                wasFitted = true;
                lastWidth = lastHeight = 0;
                return false;
            }
            if (width != lastWidth || height != lastHeight)
            {
                lastWidth = width; lastHeight = height; changedAt = now;
                return false;
            }
            if (!normal && !(wasFitted && doubled)) return false;
            if (now - changedAt < (normal ? 500 : 4000)) return false;
            if (attempts > 0 && now - firstTry >= 30000) attempts = 0;
            if (attempts >= 3) return false;
            if (attempts++ == 0) firstTry = now;
            changedAt = now;
            return true;
        }
    }

    // The 1920 x 1200 menu is centred in a larger render surface. Match both
    // pairs of gold rules and the dark blue bands INSIDE the menu. The movie,
    // terrain, cursor and text change independently. No images are stored.
    internal static Rectangle MenuRect(int width, int height, int renderWidth, int renderHeight)
    {
        if (renderWidth < 1920 || renderHeight < 1200) return Rectangle.Empty;
        int dx = (int)Math.Floor((renderWidth - 1920) * 0.5 * width / renderWidth);
        int dy = (int)Math.Floor((renderHeight - 1200) * 0.5 * height / renderHeight);
        return Rectangle.FromLTRB(dx, dy, width - dx, height - dy);
    }

    static bool Gold(Color c)
    {
        return c.R > 105 && c.G > 85 && c.R >= c.G && c.G > c.B + 14 && c.R > c.B + 30;
    }

    internal static bool MenuVisible(Rectangle menu, Func<int,int,Color> sample)
    {
        if (menu.IsEmpty) return false;
        int outer = (int)Math.Round(menu.Height * 16.0 / 1200);
        int middle = menu.Height / 20;
        int inner = (int)Math.Round(menu.Height * 110.0 / 1200);
        for (int edge = 0; edge < 2; edge++)
        {
            int y = edge == 0 ? menu.Top : menu.Bottom - 1, sign = edge == 0 ? 1 : -1;
            int x = menu.Left + menu.Width * (edge == 0 ? 3 : 7) / 10;
            // Reject an ordinary scene with one sample. On a rule, allow
            // a little variation in the pattern and DPI rounding.
            Color blue = sample(x,y+sign*middle);
            if (blue.B >= 95 || blue.B <= blue.R + 4 || blue.G >= 85) return false;
            if (!Gold(sample(x,y+sign*outer)) && !Gold(sample(x+5,y+sign*(outer+1)))) return false;
            if (!Gold(sample(x,y+sign*inner)) && !Gold(sample(x-5,y+sign*(inner-1)))) return false;
        }
        return true;
    }

    internal static bool MatchBands(IntPtr dc, Rectangle menu, IntPtr visibleGame)
    {
        return MenuVisible(menu, delegate(int x, int y) {
            if (visibleGame != IntPtr.Zero && WindowFromPoint(new Point { X = x, Y = y }) != visibleGame)
                return Color.Empty;
            uint rgb = GetPixel(dc,x,y);
            return Color.FromArgb((int)(rgb & 255), (int)((rgb >> 8) & 255), (int)((rgb >> 16) & 255));
        });
    }

    static bool HasMenu(IntPtr w, Rectangle menu)
    {
        Rect clip;
        if (GetClipCursor(out clip) && clip.Left == 0 && clip.Top == 0 &&
            clip.Right == GetSystemMetrics(0) && clip.Bottom == GetSystemMetrics(1) &&
            GetSystemMetrics(80) > 1) return false; // battle camera is capturing the mouse
        // Direct3D may leave the window DC blank. Only probe visible Empire
        // pixels at the predicted trim coordinates, never another app's window.
        IntPtr dc = GetDC(IntPtr.Zero);
        if (dc == IntPtr.Zero) return false;
        try { return MatchBands(dc,menu,w); }
        finally { ReleaseDC(IntPtr.Zero,dc); }
    }

    // An independent black frame with a real hole in the centre. Never topmost,
    // never activated. Only covers the unused gutters while the menu is present.
    internal sealed class MenuFrame : Form
    {
        const int Layered = 0x80000, Transparent = 0x20, ToolWindow = 0x80, NoFocus = 0x08000000;
        const uint Previous = 3, NoMove = 2, NoSize = 1, ShowWindow = 0x40;
        [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr w, uint key, byte alpha, uint flags);
        protected override bool ShowWithoutActivation { get { return true; } }
        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ExStyle |= Layered | Transparent | ToolWindow | NoFocus;
                return cp;
            }
        }
        public MenuFrame(Size screen, Rectangle menu)
        {
            AutoScaleMode = AutoScaleMode.None;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.Black;
            Bounds = new Rectangle(System.Drawing.Point.Empty, screen);
            Region region = new Region(ClientRectangle);
            region.Exclude(menu);
            Region = region;
            if (!SetLayeredWindowAttributes(Handle, 0, 255, 2))
                throw new Exception("Cannot configure a click-through menu frame.");
        }
        public void Place(IntPtr game)
        {
            IntPtr above = GetWindow(game, Previous);
            if (above == Handle && Visible && IsWindowVisible(Handle)) return;
            // Never raise a background game over other applications.
            if (!Visible && GetForegroundWindow() != game) return;
            if (!Visible) Show();
            above = GetWindow(game, Previous);
            if (above == Handle && IsWindowVisible(Handle)) return;
            if (above == Handle) above = GetWindow(Handle,Previous);
            if (above != IntPtr.Zero && (GetLong(above, ExStyle) & Topmost) != 0) above = IntPtr.Zero;
            if (!SetWindowPos(Handle, above, 0, 0, 0, 0, NoActivate | NoOwnerZOrder | NoMove | NoSize | ShowWindow))
                throw new Win32Exception(Marshal.GetLastWin32Error());
        }
    }

    sealed class MenuBorder : IDisposable
    {
        MenuFrame frame;
        int hits;
        bool disabled;
        public bool Visible { get { return frame != null && frame.Visible; } }
        public void Clear()
        {
            hits = 0;
            if (Visible) { frame.Hide(); Report("Menu margins released."); }
        }
        public void Update(IntPtr w)
        {
            if (disabled) return;
            Size size = new Size(GetSystemMetrics(0), GetSystemMetrics(1));
            Rectangle menu = MenuRect(size.Width,size.Height,logicalWidth,logicalHeight);
            if (menu.IsEmpty || menu.Size == size || !HasMenu(w,menu)) { Clear(); return; }
            if (hits < 2) hits++;
            if (hits < 2) return;
            try
            {
                bool prior = Visible;
                if (frame == null) frame = new MenuFrame(size,menu);
                frame.Place(w);
                if (Visible && !prior) Report("Menu margins covered around " + menu);
            }
            catch (Exception e)
            {
                Clear();
                disabled = true;
                Report("Menu margins unavailable: " + e.Message);
            }
        }
        public void Dispose() { if (frame != null) frame.Dispose(); }
    }

    static bool Ready()
    {
        string text = File.ReadAllText(Prefs);
        return Setting(text, "gfx_fullscreen") == "false" &&
            Setting(text, "x_res") == logicalWidth.ToString() &&
            Setting(text, "y_res") == logicalHeight.ToString();
    }

    static bool MatchesClient(IntPtr w, Rect client)
    {
        bool virtualized = GetAwarenessFromDpiAwarenessContext(GetWindowDpiAwarenessContext(w)) == 0;
        int width = GetSystemMetrics(0), height = GetSystemMetrics(1);
        if (!virtualized && (width != logicalWidth || height != logicalHeight)) return false;
        return (Math.Abs(client.Right - width) <= 1 && Math.Abs(client.Bottom - height) <= 1) ||
            (virtualized && client.Right == logicalWidth && client.Bottom == logicalHeight);
    }

    static Process FindGame(string exe)
    {
        foreach (Process p in Process.GetProcessesByName("Empire"))
        {
            try
            {
                if (String.Equals(p.MainModule.FileName, exe, StringComparison.OrdinalIgnoreCase)) return p;
            }
            catch (InvalidOperationException) { } // exited during lookup
            p.Dispose();
        }
        return null;
    }

    static IntPtr GameWindow(Process p)
    {
        // Empire can close between WaitForExit and any of the property reads.
        try {
            p.Refresh();
            IntPtr w = p.MainWindowHandle;
            uint pid;
            if (w == IntPtr.Zero || !IsWindowVisible(w) || GetWindowThreadProcessId(w, out pid) == 0 ||
                pid != p.Id || !p.MainWindowTitle.Equals("Empire: Total War", StringComparison.OrdinalIgnoreCase))
                return IntPtr.Zero;
            return w;
        } catch (InvalidOperationException) {
            if (p.HasExited) return IntPtr.Zero;
            throw;
        } catch (Win32Exception) {
            if (p.HasExited) return IntPtr.Zero;
            throw;
        }
    }

    static bool Fitted(IntPtr w)
    {
        Rect bounds, client;
        Point origin = new Point();
        int width = GetSystemMetrics(0), height = GetSystemMetrics(1);
        return (GetLong(w, Style) & (Frame | Popup)) == Popup &&
            (GetLong(w, ExStyle) & (Edges | Topmost)) == 0 &&
            GetWindowRect(w, out bounds) && bounds.Left == 0 && bounds.Top == 0 &&
            Math.Abs(bounds.Right - width) <= 1 && Math.Abs(bounds.Bottom - height) <= 1 &&
            ClientToScreen(w, ref origin) && origin.X == 0 && origin.Y == 0 &&
            GetClientRect(w, out client) && MatchesClient(w, client);
    }

    static void Change(IntPtr w, int index, int value)
    {
        if (GetLong(w, index) == value) return;
        SetLong(w, index, value);
        if (GetLong(w, index) != value) throw new Win32Exception(Marshal.GetLastWin32Error());
    }

    static void Fit(IntPtr w)
    {
        int style = GetLong(w, Style), extended = GetLong(w, ExStyle);
        int width = GetSystemMetrics(0), height = GetSystemMetrics(1);
        if (width <= 0 || height <= 0) throw new Exception("Primary screen unavailable.");
        try
        {
            Change(w, Style, (style & ~Frame) | Popup);
            Change(w, ExStyle, extended & ~Edges);
            // Keep the current focus and stacking order. Drop topmost if the game set it.
            uint flags = FrameChanged | NoActivate | NoOwnerZOrder | ((extended & Topmost) == 0 ? NoZOrder : 0);
            if (!SetWindowPos(w, new IntPtr(-2), 0, 0, width, height, flags))
                throw new Win32Exception(Marshal.GetLastWin32Error());
        }
        catch
        {
            SetLong(w, Style, style);
            SetLong(w, ExStyle, extended);
            throw;
        }
    }

    static string Describe(IntPtr w)
    {
        Rect bounds, client, clip;
        Point origin = new Point();
        GetWindowRect(w, out bounds);
        GetClientRect(w, out client);
        ClientToScreen(w, ref origin);
        GetClipCursor(out clip);
        return String.Format("outer={0} client={1},{2} {3}x{4} dpi={5} awareness={6} style={7:X8} ex={8:X8} " +
            "fitted={9} foreground={10} minimized={11} cursorBounds={12}",
            bounds, origin.X, origin.Y, client.Right, client.Bottom, GetDpiForWindow(w),
            GetAwarenessFromDpiAwarenessContext(GetWindowDpiAwarenessContext(w)), GetLong(w, Style),
            GetLong(w, ExStyle), Fitted(w), GetForegroundWindow() == w, IsIconic(w), clip);
    }

    static void Report(string message)
    {
        Console.WriteLine(message);
        File.AppendAllText(Log, DateTime.Now.ToString("HH:mm:ss") + " " + message + Environment.NewLine);
    }

    // Only sample the game process. CPU is cumulative processor time in ms,
    // so elapsed seconds on one busy core count once, even on a many-core PC.
    static void Sample(Process game, long elapsed, bool menu)
    {
        try {
            string line = String.Format(System.Globalization.CultureInfo.InvariantCulture,
                "resources elapsedMs={0} cpuMs={1} privateMiB={2} workingMiB={3} handles={4} menuMask={5}",
                elapsed, (long)game.TotalProcessorTime.TotalMilliseconds, game.PrivateMemorySize64 / 1048576,
                game.WorkingSet64 / 1048576, game.HandleCount, menu);
            File.AppendAllText(Log, DateTime.Now.ToString("HH:mm:ss") + " " + line + Environment.NewLine);
        } catch (InvalidOperationException) { }
          catch (Win32Exception) { }
          catch (IOException) { }
          catch (UnauthorizedAccessException) { }
    }

    static void Watch(string exe)
    {
        if (!Ready()) throw new Exception("Set Empire to windowed mode at the primary display resolution first.");
        if (File.Exists(Log)) {
            string archive = Path.Combine(Path.GetDirectoryName(Log), "history");
            Directory.CreateDirectory(archive);
            File.Move(Log, Path.Combine(archive, "borderless-" +
                File.GetLastWriteTimeUtc(Log).ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N") + ".log"));
        }
        Report("Waiting up to 15 minutes for windowed Empire on the primary display.");
        var timer = Stopwatch.StartNew();
        Process game;
        while ((game = FindGame(exe)) == null)
        {
            if (timer.Elapsed.TotalMinutes >= 15) { Report("No game started."); return; }
            Thread.Sleep(750);
        }
        using (game)
        using (var border = new MenuBorder())
        {
            IntPtr last = IntPtr.Zero;
            var policy = new ResizePolicy();
            long nextCheck = 0, nextSample = 0;
            string previous = null;
            while (!game.WaitForExit(border.Visible ? 45 : 225))
            {
                Application.DoEvents();
                long now = timer.ElapsedMilliseconds;
                if (now < nextCheck) continue;
                nextCheck = now + (border.Visible ? 120 : 200);
                IntPtr w = GameWindow(game);
                if (now >= nextSample) {
                    nextSample = now + 5000;
                    Sample(game, now, border.Visible);
                }
                if (w == IntPtr.Zero || w != last)
                {
                    border.Clear();
                    last = w; previous = null; policy = new ResizePolicy(); continue;
                }
                Rect r;
                if (IsHungAppWindow(w) || IsIconic(w) || !GetClientRect(w, out r) || r.Right < 800 || r.Bottom < 500)
                {
                    border.Clear(); continue;
                }
                bool fitted = Fitted(w);
                if (fitted) border.Update(w); else border.Clear();
                string current = Describe(w);
                if (previous != current) { Report(current); previous = current; }
                bool doubled = GetAwarenessFromDpiAwarenessContext(GetWindowDpiAwarenessContext(w)) == 0 &&
                    r.Right == logicalWidth * 2 && r.Bottom == logicalHeight * 2 &&
                    r.Right > GetSystemMetrics(0) && r.Bottom > GetSystemMetrics(1);
                if (!policy.ShouldFit(now,r.Right,r.Bottom,fitted,MatchesClient(w,r),doubled)) continue;
                if (!Ready() || w != GameWindow(game) || IsIconic(w)) continue;
                try { Fit(w); }
                catch (Win32Exception e) { Report("Resize deferred: " + e.Message); }
            }
        }
        Report("Empire exited.");
    }

    [STAThread]
    static int Main(string[] args)
    {
        try
        {
            if (args.Length != 2 || (args[0] != "watch" && args[0] != "status" && args[0] != "geometry") ||
                !Path.GetFileName(args[1]).Equals("Empire.exe", StringComparison.OrdinalIgnoreCase) ||
                !File.Exists(args[1])) throw new Exception("Expected watch or status and the path to Empire.exe.");
            string exe = Path.GetFullPath(args[1]);
            if (SetThreadDpiAwarenessContext(new IntPtr(-1)) == IntPtr.Zero)
                throw new Exception("Cannot measure the desktop in scaled pixels.");
            logicalWidth = GetSystemMetrics(0);
            logicalHeight = GetSystemMetrics(1);
            if (SetThreadDpiAwarenessContext(new IntPtr(-4)) == IntPtr.Zero)
                throw new Exception("Cannot measure the desktop in physical pixels.");
            if (args[0] == "geometry")
            {
                Console.WriteLine("{0} {1} {2} {3} {4}", logicalWidth, logicalHeight,
                    GetSystemMetrics(0), GetSystemMetrics(1), GetDpiForSystem());
                return 0;
            }
            if (args[0] == "status")
            {
                bool ready = Ready();
                Console.WriteLine("primary={0}x{1} profileReady={2}", GetSystemMetrics(0), GetSystemMetrics(1), ready);
                using (Process p = FindGame(exe))
                {
                    IntPtr w = p == null ? IntPtr.Zero : GameWindow(p);
                    Console.WriteLine(w == IntPtr.Zero ? "No visible Empire game window." : Describe(w));
                    if (w != IntPtr.Zero && Fitted(w))
                        Console.WriteLine("menuFrameDetected={0}",HasMenu(w,MenuRect(GetSystemMetrics(0),GetSystemMetrics(1),logicalWidth,logicalHeight)));
                }
                return ready ? 0 : 2;
            }
            bool owner;
            using (var mutex = new Mutex(true, @"Local\SveaEmpireBorderless", out owner))
            {
                if (owner) Watch(exe);
            }
            return 0;
        }
        catch (Exception e)
        {
            Report(e.Message);
            return 1;
        }
    }
}

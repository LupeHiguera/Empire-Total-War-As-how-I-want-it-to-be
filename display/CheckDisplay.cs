using System;
using System.Drawing;
using System.Runtime.InteropServices;

static class CheckDisplay
{
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll", EntryPoint="GetWindowLongW")] static extern int GetLong(IntPtr w, int index);
    [DllImport("user32.dll")] static extern int GetWindowRgn(IntPtr w, IntPtr region);
    [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int left, int top, int right, int bottom);
    [DllImport("gdi32.dll")] static extern bool PtInRegion(IntPtr region, int x, int y);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr handle);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr obj);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);

    static bool Detect(Bitmap img, Rectangle menu)
    {
        IntPtr bitmap = img.GetHbitmap();
        IntPtr dc = CreateCompatibleDC(IntPtr.Zero);
        IntPtr prior = SelectObject(dc,bitmap);
        try { return EmpireBorderless.MatchBands(dc,menu,IntPtr.Zero); }
        finally { SelectObject(dc,prior); DeleteObject(bitmap); DeleteDC(dc); }
    }

    // Exercise real Win32 colour sampling and the black surround without
    // opening a visible window, capturing the desktop or starting Empire.
    static void TestFrame(Rectangle menu)
    {
        Check(SetThreadDpiAwarenessContext(new IntPtr(-4))!=IntPtr.Zero, "Per-monitor DPI");
        using (var target = new Bitmap(3840,2160))
        using (var g = Graphics.FromImage(target))
        using (var trim = new SolidBrush(Color.FromArgb(185,158,92)))
        using (var band = new SolidBrush(Color.FromArgb(21,26,37)))
        {
            g.Clear(Color.Olive);
            g.FillRectangle(band,240,30,3360,210);
            g.FillRectangle(band,240,1920,3360,210);
            foreach (int y in new [] {58,222,1937,2101}) g.FillRectangle(trim,240,y-4,3360,9);
            g.Flush();
            Check(Detect(target,menu),"GDI menu detection");
            g.Clear(Color.Olive);
            g.Flush();
            Check(!Detect(target,menu),"GDI battlefield detection");
        }
        using (var frame = new EmpireBorderless.MenuFrame(new Size(3840,2160),menu))
        {
            Check(!frame.Visible && frame.BackColor==Color.Black,"Hidden black frame");
            int styles = GetLong(frame.Handle,-20);
            const int expected = 0x80000 | 0x20 | 0x80 | 0x08000000;
            Check((styles & (expected | 8))==expected, "Click-through, inactive and never topmost");
            IntPtr region = CreateRectRgn(0,0,0,0);
            try
            {
                Check(GetWindowRgn(frame.Handle,region)==3, "Complex frame region");
                Check(!PtInRegion(region,1920,1080) && !PtInRegion(region,240,30) &&
                      !PtInRegion(region,3599,2129), "No menu coverage");
                Check(PtInRegion(region,50,1100) && PtInRegion(region,3800,1100) &&
                      PtInRegion(region,2000,5) && PtInRegion(region,2000,2159), "All four edges covered");
            }
            finally { DeleteObject(region); }
        }
    }
    static void Check(bool value, string description)
    {
        if (!value) throw new Exception(description);
    }

    [STAThread]
    static int Main()
    {
        try { Run(); return 0; }
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
    }

    static void Run()
    {
        var policy = new EmpireBorderless.ResizePolicy();
        Check(!policy.ShouldFit(0,3839,2159,false,true,false), "Wait for a stable initial window");
        Check(policy.ShouldFit(550,3839,2159,false,true,false), "Fit the scaled window");
        Check(!policy.ShouldFit(1000,3839,2159,true,true,false), "Never resize a fitted client");
        Check(!policy.ShouldFit(2000,4388,2468,false,false,true), "Wait during the battle transition");
        Check(!policy.ShouldFit(5000,4388,2468,false,false,true), "Do not force a transient size");
        Check(!policy.ShouldFit(5500,3839,2159,true,true,false), "Accept automatic recovery");
        Check(!policy.ShouldFit(6000,4388,2468,false,false,true), "Restart the transition timer");
        Check(policy.ShouldFit(10100,4388,2468,false,false,true), "Refit a persistent doubled client");
        Check(!policy.ShouldFit(10500,1920,1080,false,false,false), "Avoid stretching 1080p");
        Check(!policy.ShouldFit(25000,1920,1080,false,false,false), "Wait even if the mismatch persists");
        Check(!policy.ShouldFit(26000,3839,2159,false,true,false), "Wait for restored size");
        Check(policy.ShouldFit(27000,3839,2159,false,true,false), "Resume after a mismatch");
        Check(!policy.ShouldFit(28500,3839,2159,false,true,false), "Bound the resize rate");
        Check(policy.ShouldFit(32000,3839,2159,false,true,false), "Recover without process restart");
        var fresh = new EmpireBorderless.ResizePolicy();
        fresh.ShouldFit(0,4388,2468,false,false,true);
        Check(!fresh.ShouldFit(5000,4388,2468,false,false,true), "No forced fit on unknown initial size");

        Rectangle menu = EmpireBorderless.MenuRect(3840,2160,2194,1234);
        Check(menu == Rectangle.FromLTRB(239,29,3601,2131), "Preserve the entire centred menu");
        Check(EmpireBorderless.MenuRect(1920,1080,1920,1080).IsEmpty, "No margin on a smaller display");
        Func<int,int,Color> bands = delegate(int x, int y) {
            Check(menu.Contains(x,y), "Only inspect interior decoration");
            int d = Math.Min(y,2159-y);
            if (Math.Abs(d-58)<=4 || Math.Abs(d-222)<=4) return Color.FromArgb(185,158,92);
            return Color.FromArgb(21,26,37);
        };
        Check(EmpireBorderless.MenuVisible(menu,bands), "Recognize the measured menu layout");
        Check(!EmpireBorderless.MenuVisible(menu,(x,y)=>y<1080 ? bands(x,y) : Color.Olive), "Reject partial frame");
        Check(!EmpireBorderless.MenuVisible(menu,(x,y)=>Color.Goldenrod), "Reject single colour");
        Check(!EmpireBorderless.MenuVisible(menu,(x,y)=>Color.White), "Reject missing samples");
        TestFrame(menu);
        Console.WriteLine("Display transitions, resize limits, menu geometry and detection checks passed.");
    }
}

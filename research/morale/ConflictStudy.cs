// Optional in-memory synthetic comparison. Only numeric indices and
// durations leave the study. All labels are drawn here, never captured.
using System;
using System.Collections.Generic;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Windows.Globalization;
using Windows.Media.Ocr;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;
using PixelFormat=System.Drawing.Imaging.PixelFormat;

public static class ConflictStudy
{
    /* OBSERVER_METHODS */

    private static readonly string[] Fonts = { "Georgia", "Times New Roman", "Arial" };
    private static readonly string[] Context = { "Under fire", "Fresh", "Running", "Ready", "Firing", "Sweden",
        "Marching", "Artillery", "Walking", "Standing", "Reloading", "Left flank", "Holding", "Line infantry" };
    private static readonly string[] Other = { "Routing", "Shattered", "Surrendered", "Running amok" };
    private static int exact, near, single;

    private static int Compare(string text)
    {
        int raw = Detect(text);
        exact = LabelGuard.Filter(text, raw);
        near = ConflictGuard.Filter(text, raw, Labels);
        single = text.Split('\n').Count(x => x.Trim().Length > 0) == 1 ? exact : -1;
        if ((exact >= 0 && exact != raw) || (near >= 0 && near != exact))
            throw new Exception("A veto created a new state");
        return raw;
    }

    private static void CheckText()
    {
        for (int i = 0; i < Labels.Length; i++)
        {
            string word = Labels[i];
            foreach (string other in Context)
                if (Compare(word+"\n"+other) != i || exact != i || near != i || single >= 0)
                    throw new Exception("Unexpected veto on context");
            foreach (string other in new string[] { "Routlng", "Routng", "Routinng", "Shattercd", "Surrendcred", "Runnlng am0k" })
            {
                if (Compare(other) >= 0 || near >= 0) throw new Exception("Approximation supplied a state");
                if (Compare("Unit morale - "+other+"!\n"+word) != i || exact != i || near >= 0)
                    throw new Exception("Unsupported conflict");
            }
            for (int j = 0; j < Labels.Length; j++) if (i != j)
            {
                string miss = Labels[j].Substring(1);
                if (Compare(word+"\n"+miss) != i || exact != i || near >= 0)
                    throw new Exception("Regular conflict");
            }
            if (Compare(word+"\n"+word) != i || near != i) throw new Exception("Duplicate label");
            // This intentional false veto is why the candidate stays separate.
            if (Compare(word+"\nRousing") != i || exact != i || near >= 0)
                throw new Exception("Expected a near-word collision");
        }
    }

    private static Bitmap Triple(Bitmap src)
    {
        var bigger = new Bitmap(src.Width * 3, src.Height * 3, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bigger))
        {
            g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
            g.DrawImage(src, new Rectangle(0,0,bigger.Width,bigger.Height));
        }
        return bigger;
    }

    public static async Task<string> Run(int face)
    {
        CheckText();
        var engine = Reader();
        if (engine == null) throw new Exception("An installed English OCR reader is required");
        var rows = new List<string>();
        for (int i = 0; i < Labels.Length; i++)
        for (int light = 0; light < 2; light++)
        foreach (int size in new int[] { 10, 11, 12, 16 })
        foreach (int type in new int[] { 0, 1, 2 + (i + light + size + 2 * face) % 5 })
        {
            // 0 single, 1 ordinary context, 2–5 unsupported, 6 two ordinary states.
            int x = 4 + (7 * face + 5 * i + 3 * light + size) % 19;
            string main = ((face + i + light + size) % 2 == 0 ? "Morale: " : "") + Labels[i];
            string extra = type == 0 ? "" : type == 1 ? Context[2 * i + light] :
                type == 6 ? Labels[(i + 3) % Labels.Length] : Other[type - 2];
            string[] lines = type == 0 ? new string[] {main} : i % 2 == 0 ?
                new string[] {extra, main} : new string[] {main, extra};
            using (var image = new Bitmap(640, 368, PixelFormat.Format32bppRgb))
            using (var font = new Font(Fonts[face], size, FontStyle.Regular, GraphicsUnit.Pixel))
            {
                if (font.Name != Fonts[face]) throw new Exception("Required font unavailable");
                using (var g = Graphics.FromImage(image))
                {
                    g.Clear(light == 1 ? Color.Beige : Color.FromArgb(32, 36, 35));
                    g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
                    for (int j = 0; j < lines.Length; j++)
                        g.DrawString(lines[j], font, light == 1 ? Brushes.Black : Brushes.White, 140 + x, 118 + j * 52 + x % 5);
                }
                for (int pass = 0; pass < 2; pass++)
                {
                    int factor = 2 + (pass + light + i) % 2;
                    var clock = System.Diagnostics.Stopwatch.StartNew();
                    int raw;
                    using (var expanded = factor == 2 ? Expand(image) : Triple(image))
                        raw = await Read(engine, expanded);
                    clock.Stop();
                    rows.Add(String.Join(",", new object[] {face, i, light, size, type, factor, raw, exact, near, single, clock.Elapsed.Ticks}));
                }
            }
        }
        return String.Join("\n", rows);
    }
}

// This console-only test receives hash-checked pure methods at compile time.
// Its only images are temporary, synthetic labels drawn into memory.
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

public static class LabelStudy
{
    /* OBSERVER_METHODS */

    private static readonly string[] Other = { "Routing", "Shattered", "Surrendered", "Running amok" };
    private static readonly List<string> Summary = new List<string>();
    private static int guarded;

    private static int Compare(string text)
    {
        int detected = Detect(text);
        guarded = LabelGuard.Filter(text, detected);
        if (guarded != -1 && guarded != detected) throw new Exception("Veto produced a new label");
        return detected;
    }

    private static void Expect(string input, int before, int after)
    {
        if (Compare(input) != before || guarded != after) throw new Exception("Unexpected label decision");
    }

    private static async Task<int> Draw(OcrEngine engine, string text, int pixels, bool light, bool retry = false)
    {
        using (var bitmap = new Bitmap(640, 368, PixelFormat.Format32bppRgb))
        using (var font = new Font("Georgia", pixels, FontStyle.Regular, GraphicsUnit.Pixel))
        {
            using (var g = Graphics.FromImage(bitmap))
            {
                g.Clear(light ? Color.Beige : Color.FromArgb(32, 36, 35));
                g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
                var lines = text.Split('\n');
                for (int i = 0; i < lines.Length; i++)
                    g.DrawString(lines[i], font, light ? Brushes.Black : Brushes.White, 140, 118 + i * 52);
            }
            using (var expanded = Expand(bitmap))
            {
                int first = await Read(engine, expanded);
                if (!retry || first >= 0) return first;
                // A second enlargement tests sensitivity to very small labels.
                // Do not infer that a negative live read is safe to retry.
                using (var larger = Expand(expanded)) return await Read(engine, larger);
            }
        }
    }

    private static void Record(string group, int count, int before, int after)
    {
        Summary.Add(group + "," + count + "," + before + "," + after);
    }

    // Warm sequential reads of the same synthetic label. Include drawing,
    // expansion, recognition and filtering, but no real screen capture.
    private static async Task Measure(OcrEngine engine)
    {
        foreach (string scale in new string[] { "clear", "medium", "small", "retry" })
        foreach (bool mixed in new bool[] { false, true })
        for (int i = 0; i < Labels.Length; i++)
        for (int theme = 0; theme < 2; theme++)
        {
            string group = scale + (mixed ? "Mixed" : "");
            string text = (theme == 0 ? "Morale: " : "") + Labels[i] + (mixed ? "\nRouting" : "");
            int size = scale == "clear" ? 16 : scale == "medium" ? 12 : 10;
            var clock = System.Diagnostics.Stopwatch.StartNew();
            int a = await Draw(engine, text, size, theme == 1, scale == "retry");
            clock.Stop();
            long first = clock.Elapsed.Ticks;
            int va = guarded;
            clock.Restart();
            int b = await Draw(engine, text, size, theme == 1, scale == "retry");
            clock.Stop();
            Summary.Add("pair," + group + "," + i + "," + theme + "," + a + "," + b + "," +
                va + "," + guarded + "," + first + "," + clock.Elapsed.Ticks);
        }
    }

    public static async Task<string> Run()
    {
        var engine = Reader();
        if (engine == null) throw new Exception("An installed English OCR language is required");
        for (int i = 0; i < Labels.Length; i++)
        {
            string word = Labels[i];
            Expect(word, i, i);
            Expect("Unit morale: "+word+"!", i, i);
            Expect(word+"\n"+word, i, i);
            Expect("Our line is "+word, -1, -1);
            foreach (string candidate in Other)
            {
                Expect("Morale: "+word+"\n"+candidate, i, -1);
                Expect("Unit morale - "+candidate+"!\n"+word, i, -1);
            }
            for (int j = i + 1; j < Labels.Length; j++) Expect(word+"\n"+Labels[j], -1, -1);
        }
        foreach (string extra in Other) Expect(extra, -1, -1);
        var gate = new Gate();
        if (gate.Accept(3,0) || !gate.Accept(3,.52) || gate.Accept(-1,1) || gate.Accept(3,10)
            || gate.Accept(3,11) || gate.Accept(4,12) || !gate.Accept(4,13)
            || gate.Accept(5,14) || gate.Accept(5,18.999) || !gate.Accept(5,19))
            throw new Exception("Gate timing");
        gate.Reset();
        if (gate.Accept(5,0) || !gate.Accept(5,.52)) throw new Exception("Gate reset");
        gate.Reset();
        for (int j = 0; j < 42; j++)
        {
            int level = j / 6;
            bool played = gate.Accept(level, j * .52);
            if (played != (j == 1 || j == 13 || j == 25 || j == 37)) throw new Exception("Fast trace");
        }

        foreach (int px in new int[] {10, 12, 16, 22, -10})
        {
            int hits = 0, safeHits = 0;
            for (int i = 0; i < Labels.Length; i++) for (int theme = 0; theme < 2; theme++)
            {
                int res = await Draw(engine, (theme == 0 ? "Morale: " : "") + Labels[i], Math.Abs(px), theme == 1, px < 0);
                if (res == i) hits++;
                if (guarded == i) safeHits++;
            }
            Record(px < 0 ? "retry10" : "solo"+px, 14, hits, safeHits);
        }

        int mixed = 0, keptQuiet = 0;
        foreach (string word in Labels) foreach (string other in Other)
        {
            if (await Draw(engine, "Morale: " + word + "\n" + other, 16, false) < 0) mixed++;
            if (guarded < 0) keptQuiet++;
        }
        Record("mixed", 28, mixed, keptQuiet);
        int pairs = 0, guardedPairs = 0;
        for (int i = 0; i < Labels.Length; i++) for (int j = i + 1; j < Labels.Length; j++)
        {
            if (await Draw(engine, Labels[i]+"\n"+Labels[j], 16, true) < 0) pairs++;
            if (guarded < 0) guardedPairs++;
        }
        Record("pairs", 21, pairs, guardedPairs);
        await Measure(engine);
        return string.Join("\n", Summary);
    }
}

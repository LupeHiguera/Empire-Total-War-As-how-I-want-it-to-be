// Insert only the pinned, local English detector and timing gate into this
// in-memory test. The form, frame reader and player are never included.
using System;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

public static class CallStudy
{
    /* PURE METHODS */

    private static TimeSpan Clock(long ms)
    {
        return TimeSpan.FromTicks(ms * TimeSpan.TicksPerMillisecond);
    }

    private static string Boundary()
    {
        var result = new StringBuilder(10000);
        var baseline = new Gate();
        var candidate = new CallWindow();
        for (int start = 520; start < 10520; start++)
        {
            baseline.Reset();
            candidate.Reset();
            int old = 0, proposed = 0, i = 0;
            foreach (int offset in new int[] { -520, 0, 5479, 5999, 6000, 6001 })
            {
                var stamp = Clock(start + offset);
                int label = offset <= 0 ? 3 : 4;
                if (baseline.Accept(label, stamp.TotalSeconds)) old |= 1 << i;
                if (candidate.Accept(label, stamp)) proposed |= 1 << i;
                i++;
            }
            if (proposed != 18 || (old != 18 && old != 34))
                throw new Exception("Six-second check failed");
            result.Append(old == 18 ? '1' : '0');
        }
        return result.ToString();
    }

    private static void Ticks()
    {
        var gate = new CallWindow();
        long origin = TimeSpan.TicksPerHour;
        var first = TimeSpan.FromTicks(origin);
        var next = TimeSpan.FromTicks(origin + 1);
        if (gate.Accept(3, first) || gate.Accept(3, first) || !gate.Accept(3, next))
            throw new Exception("Duplicate read");
        long due = next.Ticks + 6 * TimeSpan.TicksPerSecond;
        if (gate.Accept(4, TimeSpan.FromTicks(due - 2)) ||
            gate.Accept(4, TimeSpan.FromTicks(due - 1)) ||
            !gate.Accept(4, TimeSpan.FromTicks(due))) throw new Exception("Early call");
        gate.Reset();
        long interval = CallWindow.PairMilliseconds * TimeSpan.TicksPerMillisecond;
        if (gate.Accept(4, first) || gate.Accept(4, TimeSpan.FromTicks(origin + interval + 1)) ||
            !gate.Accept(4, TimeSpan.FromTicks(origin + interval * 2 + 1)))
            throw new Exception("Pair age");
        gate.Reset();
        if (gate.Accept(0, next) || gate.Accept(0, first) || gate.Accept(7, first) ||
            gate.Accept(0, TimeSpan.FromTicks(origin + 2))) throw new Exception("Invalid label or clock");
    }

    public static string Run(string data)
    {
        if (data.Length > 1500000) throw new Exception("Too many fixture rows");
        Ticks();
        var result = new StringBuilder();
        result.Append(Boundary()).Append('\n');
        var baseline = new Gate();
        var filtered = new Gate();
        var timing = new CallWindow();
        var both = new CallWindow();
        foreach (string row in data.TrimEnd('\r','\n').Split('\n'))
        {
            string[] fields = row.TrimEnd('\r').Split('\t');
            if (fields.Length != 3) throw new Exception("Bad fixture row");
            int ms = int.Parse(fields[0], CultureInfo.InvariantCulture);
            if (ms < 0 || ms > 86400000) throw new Exception("Bad time");
            string code = fields[1], line = fields[2].Replace('|', '\n');
            var time = Clock(ms);
            int raw = -1, safe = -1, bits = 0;
            if (code == "reset")
            {
                baseline.Reset(); filtered.Reset(); timing.Reset(); both.Reset();
            }
            else if (code != "skip")
            {
                if (code == "read")
                {
                    raw = Detect(line);
                    safe = LabelGuard.Filter(line, raw);
                }
                else if (code == "outside") time = TimeSpan.Zero;
                else throw new Exception("Bad event");
                if (baseline.Accept(raw, time.TotalSeconds)) bits |= 1;
                if (filtered.Accept(safe, time.TotalSeconds)) bits |= 2;
                if (timing.Accept(raw, time)) bits |= 4;
                if (both.Accept(safe, time)) bits |= 8;
            }
            result.Append(raw).Append(',').Append(safe).Append(',').Append(bits).Append('\n');
        }
        return result.ToString();
    }
}

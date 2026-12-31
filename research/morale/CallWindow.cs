using System;

// Optional, silent timing policy for one fixed observer role. A missing
// timer tick makes no call here. Pass -1 for a rejected reading or lost
// focus. Only a new armed session should reset the last accepted label.
public sealed class CallWindow
{
    // Halfway between two and three nominal 520 ms intervals.
    public const int PairMilliseconds = 1300;
    private const long PairTicks = PairMilliseconds * TimeSpan.TicksPerMillisecond;
    private const long QuietTicks = 6 * TimeSpan.TicksPerSecond;
    private int pending = -1;
    private int last = -1;
    private long observed = -1;
    private long accepted = -1;

    public void Reset()
    {
        pending = last = -1;
        observed = accepted = -1;
    }

    public bool Accept(int label, TimeSpan elapsed)
    {
        if (label < 0 || label > 6)
        {
            pending = -1;
            return false;
        }
        long now = elapsed.Ticks;
        if (now < 0 || now <= observed) return false;
        bool paired = pending == label && now - observed <= PairTicks;
        pending = label;
        observed = now;
        if (!paired || last == label) return false;
        if (accepted >= 0 && now - accepted < QuietTicks) return false;
        last = label;
        accepted = now;
        return true;
    }
}

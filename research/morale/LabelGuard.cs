using System.Text.RegularExpressions;

// Optional veto for an English crop with a recognized regular label and a
// second, unsupported morale state. Never promote a rejected read to speech.
public static class LabelGuard
{
    private static readonly Regex Other = new Regex(
        @"^\s*(?:(?:unit\s+)?morale\s*[:\-–]?\s*)?(routing|shattered|surrendered|running\s+amok)\s*[.!]?\s*$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Multiline);

    public static int Filter(string text, int detected)
    {
        if (detected < 0 || detected > 6 || string.IsNullOrWhiteSpace(text)) return -1;
        return Other.IsMatch(text) ? -1 : detected;
    }
}

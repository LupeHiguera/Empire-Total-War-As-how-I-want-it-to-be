using System;
using System.Text.RegularExpressions;

// Silent proposal. Only veto an existing, exact result. A close spelling
// on its own cannot make a label qualify for a call.
public static class ConflictGuard
{
    private static readonly string[] Other = { "routing", "shattered", "surrendered", "runningamok" };
    private static readonly Regex Prefix = new Regex(@"^(?:unit\s+)?morale\s*[:\-–]?\s*");
    private static readonly Regex Spaces = new Regex(@"\s+");

    private static bool Close(string line, string word)
    {
        // Ordinary edit distance on short English tokens. Refuse to use it
        // for longer descriptions. A substitution and a missing letter
        // may both occur in the longer labels.
        int limit = word.Length < 8 ? 1 : 2;
        if (Math.Abs(line.Length - word.Length) > limit) return false;
        int[] column = new int[word.Length + 1];
        for (int j = 0; j < column.Length; j++) column[j] = j;
        for (int i = 1; i <= line.Length; i++)
        {
            int prev = column[0];
            column[0] = i;
            for (int j = 1; j < column.Length; j++)
            {
                int before = column[j];
                column[j] = Math.Min(Math.Min(before, column[j - 1]) + 1,
                    prev + (line[i - 1] == word[j - 1] ? 0 : 1));
                prev = before;
            }
        }
        return column[word.Length] <= limit;
    }

    public static int Filter(string text, int detected, string[] labels)
    {
        int exact = LabelGuard.Filter(text, detected);
        if (exact < 0 || labels == null || labels.Length != 7) return -1;
        foreach (string raw in text.Split('\n'))
        {
            string clean = Prefix.Replace(raw.Trim().ToLowerInvariant(), "");
            string token = Spaces.Replace(clean.TrimEnd(' ', '.', '!'), "");
            if (token.Length < 4 || token.Length > 13 || token == labels[exact].ToLowerInvariant()) continue;
            for (int i = 0; i < labels.Length; i++)
                if (i != exact && Close(token, labels[i].ToLowerInvariant())) return -1;
            foreach (string word in Other) if (Close(token, word)) return -1;
        }
        return exact;
    }
}

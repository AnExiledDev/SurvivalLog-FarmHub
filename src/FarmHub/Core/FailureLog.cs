using System;
using System.Collections.Generic;

namespace FarmHub.Core;

/// <summary>
/// Game reads that failed, each kind written to the log once. When the whole farm read fails, the mod has nothing to
/// show: the HUD button stays hidden and the window can't open on a farm. That one goes in as an error, so Mod Manager
/// shows the mod red. A failed part of a read only leaves that part out, so it stays a plain line.
/// </summary>
public sealed class FailureLog
{
    /// <summary>The name the whole farm read reports under.</summary>
    public const string WholeRead = "read";

    private readonly Action<string> _log;
    private readonly Action<string> _logError;
    private readonly HashSet<string> _reported = new();

    public FailureLog(Action<string> log, Action<string> logError)
    {
        _log = log;
        _logError = logError;
    }

    public void ReportOnce(string operation, Exception ex)
    {
        if (!_reported.Add(operation)) return;

        var line = $"{operation} failed (each kind reported once): {ex}";

        if (operation == WholeRead) _logError(line);
        else _log(line);
    }
}

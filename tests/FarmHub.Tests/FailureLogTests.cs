using FarmHub.Core;
using Xunit;

namespace FarmHub.Tests;

public class FailureLogTests
{
    private readonly List<string> _lines = new();
    private readonly List<string> _errors = new();

    private FailureLog NewLog() => new(_lines.Add, _errors.Add);

    // A game update that renames a field the read uses leaves the mod with nothing to show. Mod Manager shows the mod
    // red only for an error line, so without one the player sees no sign of why the mod does nothing.
    [Fact]
    public void A_failed_whole_read_is_an_error()
    {
        NewLog().ReportOnce(FailureLog.WholeRead, new MissingFieldException("ItemData._OwnerId_k__BackingField"));

        Assert.Contains("ItemData._OwnerId_k__BackingField", Assert.Single(_errors));
        Assert.Empty(_lines);
    }

    [Fact]
    public void A_failed_part_of_the_read_is_a_plain_line()
    {
        NewLog().ReportOnce("robot read", new InvalidOperationException("no robots"));

        Assert.Contains("robot read failed", Assert.Single(_lines));
        Assert.Empty(_errors);
    }

    // The read runs every few seconds, so a failure that stays would fill the log.
    [Fact]
    public void Each_kind_is_reported_once()
    {
        var log = NewLog();

        log.ReportOnce(FailureLog.WholeRead, new InvalidOperationException("first"));
        log.ReportOnce(FailureLog.WholeRead, new InvalidOperationException("second"));
        log.ReportOnce("pot read", new InvalidOperationException("first"));
        log.ReportOnce("pot read", new InvalidOperationException("second"));

        Assert.Contains("first", Assert.Single(_errors));
        Assert.Contains("first", Assert.Single(_lines));
    }
}

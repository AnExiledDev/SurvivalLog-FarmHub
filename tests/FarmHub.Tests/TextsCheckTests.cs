using System.Linq;
using ExiledToolkit.Kit;
using Xunit;

namespace FarmHub.Tests;

public class TextsCheckTests
{
    [Fact]
    public void Every_line_has_both_languages_and_matching_slots()
    {
        var texts = typeof(TextsCheckTests).Assembly.GetTypes()
            .Where(type => type.IsAbstract && type.IsSealed && !type.IsNested && type.Name.EndsWith("Texts") && type.Namespace == "FarmHub.Core")
            .ToArray();

        Assert.NotEmpty(texts);
        var problems = TextsCheck.Problems(texts);
        Assert.True(problems.Count == 0, string.Join("\n", problems));
    }
}

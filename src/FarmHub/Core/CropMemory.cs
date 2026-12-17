using System.Collections.Generic;

namespace FarmHub.Core;

/// <summary>
/// The pots that have had a crop in them since this save was loaded. Auto replant plants only these, so it replants a
/// pot after a harvest but leaves a new home full of empty pots, or a pot just built, for the player to plant first.
/// Pot ids from one save mean nothing in another, so a new save starts with none.
/// </summary>
public sealed class CropMemory
{
    private readonly HashSet<long> _pots = new();
    private string? _saveKey;
    private bool _hasSave;

    /// <summary>Remembers every pot in this read that has a crop. Call it on every read, so no harvest is missed.</summary>
    public void Note(FarmWorld world)
    {
        if (!_hasSave || world.SaveKey != _saveKey)
        {
            _pots.Clear();
            _saveKey = world.SaveKey;
            _hasSave = true;
        }

        foreach (var pot in world.Pots)
        {
            if (pot.State != PotState.Empty) _pots.Add(pot.Id);
        }
    }

    public bool HadCrop(long potId) => _pots.Contains(potId);
}

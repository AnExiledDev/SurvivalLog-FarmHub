using FarmHub.Core;
using Xunit;
using static FarmHub.Tests.FakeGame;

namespace FarmHub.Tests;

/// <summary>The window and the HUD button as the player uses them, driven through page.js in Jint.</summary>
public class PageScriptTests
{
    private static readonly ViewSettings Settings = new("G", 12, false);

    private static FakeGame Home() => new()
    {
        Stock = { [WheatSeed] = 5, [TomatoSeed] = 2, [Basic] = 3 },
        Pots = { P(1), P(2, state: PotState.Ripe, plant: Wheat), P(3, floor: 2), P(4, floor: -1, state: PotState.Growing, plant: Tomato) },
        Robots = { new Robot(7, "Robot 1", 1, new[] { new RobotTier(2, WheatSeed, 0), new RobotTier(4, 0, 0), new RobotTier(6, 0, 0) }, 50f, 100f, IsOn: true) },
    };

    private static PresetBook TwoPresets() =>
        Book(Preset("p1", new() { [2] = new[] { Step(WheatSeed) } }, ferts: new[] { Basic }), Preset("p2", new() { [2] = new[] { Step(TomatoSeed) } }));

    private static PageScript Opened(FakeGame? game = null, PresetBook? book = null, bool isChinese = false)
    {
        game ??= Home();

        var page = new PageScript();

        if (isChinese) page.Run(Texts.Words.Script(isChinese: true));

        page.Catalog(CatalogView.Write(game.World.Catalog));
        page.Open(FarmView.Ready(game.World, book ?? TwoPresets(), Settings));

        return page;
    }

    private static void ShowTab(PageScript page, string tab) => page.Click($"panelButton('tab','{tab}')");

    private static string PageWord(string key) => Texts.Page.Single(w => w.Key == key).Phrase.En;

    private static bool SameAssign(PageCommand command, string presetId, params long[] potIds) =>
        command is PageCommand.Assign assign && assign.PresetId == presetId && assign.PotIds.SequenceEqual(potIds);

    [Fact]
    public void The_pots_are_grouped_by_room_and_the_players_floor_is_marked()
    {
        var page = Opened();
        var marked = page.Text("groupHeaders().filter(function (t) { return t.indexOf('Your floor') >= 0; }).join('|')");

        Assert.Contains("Floor 1", marked);
        Assert.DoesNotContain("|", marked);
        Assert.Equal("4", page.Text("potIds().length"));
    }

    [Fact]
    public void A_group_counts_its_pots_with_one_pot_said_as_one()
    {
        var headers = Opened().Text("groupHeaders().join('|')");

        Assert.Contains("Floor 1 \u00b7 2 pots", headers);
        Assert.Contains("Floor 2 \u00b7 1 pot", headers);
        Assert.DoesNotContain("1 pots", headers);
    }

    [Fact]
    public void A_room_header_names_its_preset_and_opens_it_for_editing()
    {
        var page = Opened();

        page.Click("panelButtons('editpreset')[0]");

        Assert.True(page.Is("panelButton('tab','presets').classList.contains('on')"));
        Assert.Equal("p1", page.Text("panelButtons('preset').filter(function (n) { return n.classList.contains('on'); })[0].getAttribute('data-args')"));
    }

    [Fact]
    public void A_refresh_that_only_moves_the_clocks_updates_the_times_without_losing_the_picked_pot()
    {
        var game = Home();
        game.Pots[3] = P(4, floor: -1, state: PotState.Growing, plant: Tomato, ripeIn: 10f);

        var page = Opened(game);

        page.Click("panelButton('pick','4')");
        page.Run("var keptRow = panelButton('pick','4');");

        game.Pots[3] = P(4, floor: -1, state: PotState.Growing, plant: Tomato, ripeIn: 3f);
        page.SetData(FarmView.Ready(game.World, TwoPresets(), Settings));

        Assert.True(page.Is("keptRow === panelButton('pick','4') && keptRow.classList.contains('on') && keptRow.textContent.indexOf('3 h to ripe') >= 0"));
    }

    [Fact]
    public void The_show_buttons_list_only_the_pots_that_match()
    {
        var page = Opened();

        page.Click("panelButton('show','needs')");

        Assert.Equal("2", page.Text("potIds().join(',')"));

        page.Click("panelButton('show','empty')");

        Assert.Equal("1,3", page.Text("potIds().join(',')"));

        page.Click("panelButton('show','growing')");

        Assert.Equal("4", page.Text("potIds().join(',')"));
    }

    [Fact]
    public void Searching_narrows_the_pot_list_by_crop_name()
    {
        var page = Opened();

        page.Run("type(field('potsearch'), 'toma')");

        Assert.Equal("4", page.Text("potIds().join(',')"));
    }

    [Fact]
    public void A_job_on_the_left_lists_only_its_pots_and_pressed_again_lists_them_all()
    {
        var page = Opened();

        Assert.StartsWith("1Harvest", page.Text("panelButton('show','harvest').textContent"));

        page.Click("panelButton('show','harvest')");

        Assert.Equal("2", page.Text("potIds().join(',')"));

        page.Click("panelButton('show','harvest')");

        Assert.Equal("4", page.Text("potIds().length"));
    }

    [Fact]
    public void A_job_that_is_done_gives_its_filter_up()
    {
        var game = Home();
        var page = Opened(game);

        page.Click("panelButton('show','harvest')");

        game.Pots[1] = P(2);
        page.SetData(FarmView.Ready(game.World, TwoPresets(), Settings));

        Assert.False(page.Is("panelButton('show','harvest')"));
        Assert.Equal("4", page.Text("potIds().length"));
    }

    [Fact]
    public void The_ripe_button_lists_the_crops_ready_to_harvest()
    {
        var page = Opened();

        page.Click("panelButton('show','ripe')");

        Assert.Equal("2", page.Text("potIds().join(',')"));
    }

    [Fact]
    public void Edit_preset_beside_a_picked_pot_opens_the_preset_it_uses()
    {
        var page = Opened();

        page.Click("panelButton('pick','1')");
        page.Click("panelButtons('editpreset').filter(function (n) { return n.textContent === 'Edit preset'; })[0]");

        Assert.Equal("Preset p1", page.Text("field('name').value"));
    }

    // 70 pots in one room: the first 60 are drawn, and the rest once the list is scrolled to its end.
    [Fact]
    public void A_big_farm_draws_its_first_pots_and_the_rest_when_scrolled()
    {
        var game = new FakeGame();

        for (var id = 1; id <= 70; id++) game.Pots.Add(P(id));

        var page = new PageScript();

        page.Run("var seen = []; window.IntersectionObserver = function (callback) { seen.push(callback); this.observe = function () {}; this.disconnect = function () {}; this.unobserve = function () {}; }; var IntersectionObserver = window.IntersectionObserver;");
        page.Catalog(CatalogView.Write(game.World.Catalog));
        page.Open(FarmView.Ready(game.World, TwoPresets(), Settings));

        Assert.Equal("60", page.Text("potIds().length"));

        page.Run("seen[0]([{ isIntersecting: true }])");

        Assert.Equal("70", page.Text("potIds().length"));
    }

    [Fact]
    public void A_crop_coming_up_in_the_next_two_days_opens_its_pot()
    {
        var game = new FakeGame { Pots = { P(1, state: PotState.Growing, plant: Melon, ripeIn: 11f), P(2) } };
        var page = Opened(game);

        Assert.Contains("in 11 h", page.Text("panelButton('pickat','1').textContent"));

        page.Click("panelButton('pickat','1')");

        Assert.True(page.Is("panelButton('pick','1').classList.contains('on')"));
    }

    [Fact]
    public void With_the_panel_key_on_G_the_window_warns_that_G_also_tends_the_garden()
    {
        var page = Opened();

        page.Live(true, "G");

        ShowTab(page, "settings");

        Assert.Contains(PageWord("gTwice"), page.Text("shownText(panel())"));
    }

    [Fact]
    public void With_the_panel_key_on_Shift_G_the_footer_names_both_keys_and_nothing_warns()
    {
        var page = Opened();

        page.Live(true, "Shift+G");
        ShowTab(page, "settings");

        Assert.DoesNotContain(PageWord("gTwice"), page.Text("shownText(panel())"));
        Assert.Contains("GTend Garden (game)", page.Text("shownText(panel().querySelector('.fh-foot'))"));
        Assert.Contains("Shift+Gthis window", page.Text("shownText(panel().querySelector('.fh-foot'))"));
    }

    [Fact]
    public void With_no_panel_key_the_footer_and_settings_name_no_window_key()
    {
        var page = Opened();

        page.Live(true, "");
        ShowTab(page, "settings");

        var footer = page.Text("shownText(panel().querySelector('.fh-foot'))");

        Assert.Contains("GTend Garden (game)", footer);
        Assert.DoesNotContain("this window", footer);
        Assert.DoesNotContain("None", footer);
        Assert.Contains("No key is set", page.Text("shownText(panel())"));
        Assert.DoesNotContain(PageWord("gTwice"), page.Text("shownText(panel())"));
    }

    [Fact]
    public void Plant_all_asks_once_and_the_buttons_wait_for_the_answer()
    {
        var page = Opened();

        page.Click("panelButton('plantall')");
        page.Click("panelButton('plantall')");
        page.Click("panelButton('tendall')");

        Assert.Equal(new PageCommand[] { new PageCommand.Plant(null) }, page.Sent);

        page.Status("Planting 1 pot.");
        page.Click("panelButton('tendall')");

        Assert.IsType<PageCommand.TendAll>(page.Sent.Last());
    }

    [Fact]
    public void A_ripe_pot_offers_its_harvest_from_its_detail()
    {
        var page = Opened();

        page.Click("panelButton('pick','2')");

        Assert.Equal("Harvest", page.Text("panelButton('tend','2').textContent"));

        page.Click("panelButton('tend','2')");

        Assert.Equal(new PageCommand[] { new PageCommand.Tend(2) }, page.Sent);
    }

    [Fact]
    public void A_poor_crop_offers_change_water_in_a_hydroponic_pot_and_uproot_in_soil()
    {
        var game = Home();

        game.Pots.Add(P(5, state: PotState.Poor, plant: Wheat, hydro: true));
        game.Pots.Add(P(6, state: PotState.Poor, plant: Wheat));

        var page = Opened(game);

        page.Click("panelButton('pick','5')");

        Assert.Equal("Change Water", page.Text("panelButton('tend','5').textContent"));

        page.Click("panelButton('pick','6')");

        Assert.Equal("Uproot poor crop", page.Text("panelButton('tend','6').textContent"));
    }

    [Fact]
    public void A_pot_takes_a_preset_of_its_own_from_its_detail()
    {
        var page = Opened();

        page.Click("panelButton('pick','1')");
        page.Click("panelButton('assign','p2|1')");

        Assert.True(SameAssign(page.Sent.Single(), "p2", 1));
    }

    [Fact]
    public void In_a_game_never_saved_presets_cannot_be_picked_per_pot()
    {
        var game = Home();
        game.SaveKey = null;

        var page = Opened(game);

        page.Click("panelButton('pick','1')");
        page.Click("panelButton('assign','p2|1')");

        Assert.True(page.Is("panelButton('assign','p2|1').disabled"));
        Assert.Empty(page.Sent);
    }

    [Fact]
    public void Delete_needs_a_second_press()
    {
        var page = Opened();

        ShowTab(page, "presets");
        page.Click("panelButton('preset','p2')");
        page.Click("panelButton('deletepreset','p2')");

        Assert.Empty(page.Sent);
        Assert.Equal("Sure?", page.Text("panelButton('deletepreset','p2').textContent"));

        page.Click("panelButton('deletepreset','p2')");

        Assert.Equal(new PageCommand[] { new PageCommand.DeletePreset("p2") }, page.Sent);
    }

    [Fact]
    public void An_edited_preset_is_saved_in_a_shape_the_plugin_reads_back()
    {
        var page = Opened();

        ShowTab(page, "presets");
        page.Click("panelButton('preset','p1')");
        page.Type("name", "Bread | more");
        page.Blur("name");
        page.Click("panelButton('keepmore','2|0')");
        page.Click("panelButton('autoreplant')");
        page.Click("panelButton('savepreset')");

        var save = Assert.IsType<PageCommand.SavePreset>(page.Sent.Last());
        var edit = PresetJson.ReadEdit(save.Json, "x");

        Assert.NotNull(edit);
        Assert.Equal(("p1", "Bread | more", true), (edit!.Preset.Id, edit.Preset.Name, edit.Preset.AutoReplant));
        Assert.Equal(new[] { new SeedStep(WheatSeed, 1) }, edit.Preset.SeedsFor(2));
        Assert.Equal(new[] { Basic }, edit.Preset.Fertilizers);
        Assert.Equal(new[] { PresetBook.AllUse }, edit.Uses);
    }

    [Fact]
    public void A_refresh_while_typing_leaves_what_was_typed()
    {
        var page = Opened();

        ShowTab(page, "presets");
        page.Type("name", "Half typed");
        page.SetData(FarmView.Ready(Home().World, TwoPresets(), Settings));

        Assert.Equal("Half typed", page.Text("field('name').value"));
        Assert.Contains(page.Sent, c => c is PageCommand.Focus { IsTyping: true });

        page.Blur("name");

        Assert.Equal(new PageCommand.Focus(false), page.Sent.Last());
    }

    [Fact]
    public void A_new_preset_is_selected_once_the_plugin_has_saved_it()
    {
        var game = Home();
        var book = TwoPresets();
        var page = Opened(game, book);

        ShowTab(page, "presets");
        page.Click("panelButton('newpreset')");
        page.Click("panelButton('savepreset')");

        var edit = PresetJson.ReadEdit(Assert.IsType<PageCommand.SavePreset>(page.Sent.Last()).Json, Texts.NewPresetName.En);

        Assert.NotNull(edit);

        page.Status("Saved.");
        page.SetData(FarmView.Ready(game.World, book.Save(edit!.Preset, edit.Uses), Settings));

        Assert.Equal("New preset", page.Text("field('name').value"));
        Assert.True(page.Is("panelButton('deletepreset','p3')"));
    }

    [Fact]
    public void A_robot_tier_is_changed_with_one_press_after_picking_seed_and_fertilizer()
    {
        var page = Opened();

        ShowTab(page, "robots");
        page.Click("panelButton('tieredit','7|0')");
        page.Click($"panelButton('tierseed','{TomatoSeed}')");
        page.Click($"panelButton('tierfert','{Basic}')");

        Assert.Empty(page.Sent);

        page.Click("panelButton('settier')");

        Assert.Equal(new PageCommand[] { new PageCommand.RobotTier(7, 0, TomatoSeed, Basic) }, page.Sent);
    }

    [Fact]
    public void A_robot_tier_only_offers_seeds_that_fit_its_pot_size()
    {
        var game = Home();
        game.Stock[MelonSeed] = 3;

        var page = Opened(game);

        ShowTab(page, "robots");
        page.Click("panelButton('tieredit','7|0')");

        Assert.False(page.Is($"panelButton('tierseed','{MelonSeed}')"));
        Assert.True(page.Is($"panelButton('tierseed','{WheatSeed}')"));
    }

    // Small pots have no seed set, so they name the preset for the robot's floor and its small-pot seeds in order.
    // Medium pots have none set either, and that preset lists nothing for them.
    [Fact]
    public void A_robot_tier_with_no_seed_set_says_which_pot_size_seeds_it_uses()
    {
        var game = Home();
        var book = Book(Preset("p1", new() { [2] = new[] { Step(TomatoSeed), Step(WheatSeed) } }));

        game.Robots[0] = game.Robots[0] with { Tiers = new[] { new RobotTier(2, 0, 0), new RobotTier(4, 0, 0), new RobotTier(6, 0, 0) } };

        var page = Opened(game, book);

        ShowTab(page, "robots");

        var notes = page.Text("tierNotes().join('|')");

        Assert.StartsWith("Uses the seeds for this pot size from preset Preset p1: Tomato, Wheat|Preset Preset p1 has no seeds for this pot size", notes);
    }

    [Fact]
    public void A_list_of_seeds_uses_the_chinese_list_comma_in_a_chinese_game()
    {
        var game = Home();
        var book = Book(Preset("p1", new() { [2] = new[] { Step(TomatoSeed), Step(WheatSeed) } }));

        game.Robots[0] = game.Robots[0] with { Tiers = new[] { new RobotTier(2, 0, 0), new RobotTier(4, 0, 0), new RobotTier(6, 0, 0) } };

        var page = Opened(game, book, isChinese: true);

        ShowTab(page, "robots");

        Assert.EndsWith("Tomato\u3001Wheat", page.Text("tierNotes()[0]"));
    }

    // Small pots still follow the preset but every seed it lists for them is gone, so the note says they ran out
    // instead of saying the robot uses them. Medium pots hold a seed the player picked, so they say how to go back.
    [Fact]
    public void A_robot_tier_says_when_its_pot_size_seeds_ran_out_and_how_to_undo_a_seed_you_picked()
    {
        var game = Home();
        var book = Book(Preset("p1", new() { [2] = new[] { Step(TomatoSeed), Step(WheatSeed) } }));

        game.Robots[0] = game.Robots[0] with { Tiers = new[] { new RobotTier(2, 0, 0), new RobotTier(4, MelonSeed, 0), new RobotTier(6, 0, 0) } };

        var picked = new Dictionary<(long Robot, int Tier), int> { [(game.Robots[0].Id, 1)] = Picks.PlayerPicked };
        var page = new PageScript();

        game.Stock[TomatoSeed] = 0;
        game.Stock[WheatSeed] = 0;
        page.Catalog(CatalogView.Write(game.World.Catalog));
        page.Open(FarmView.Ready(game.World, book, Settings, picked));

        ShowTab(page, "robots");

        var notes = page.Text("tierNotes().join('|')");

        Assert.StartsWith("Preset Preset p1 is out of seeds for this pot size: Tomato, Wheat|You picked this seed, so the robot doesn't use the preset's seeds for this pot size.", notes);
    }

    // A seed the player picked is replaced with Seeds by pot size, which brings the preset's fertilizer, so no
    // fertilizer is offered and none is sent.
    [Fact]
    public void Seeds_by_pot_size_hands_a_robot_tier_back_to_the_preset()
    {
        var game = Home();

        game.Robots[0] = game.Robots[0] with { Tiers = new[] { new RobotTier(2, TomatoSeed, Basic), new RobotTier(4, 0, 0), new RobotTier(6, 0, 0) } };

        var page = Opened(game);

        ShowTab(page, "robots");
        page.Click("panelButton('tieredit','7|0')");

        Assert.True(page.Is($"panelButton('tierfert','{Basic}')"));

        page.Click("panelButton('tierseed','0')");

        Assert.Contains("Seeds by pot size", page.Text("panelButton('tierseed','0').textContent"));
        Assert.False(page.Is($"panelButton('tierfert','{Basic}')"));

        page.Click("panelButton('settier')");

        Assert.Equal(new PageCommand[] { new PageCommand.RobotTier(7, 0, 0, 0) }, page.Sent);
    }

    [Fact]
    public void The_rot_warning_and_robot_switch_are_set_from_the_window()
    {
        var page = Opened();

        ShowTab(page, "settings");
        page.Click("panelButton('rotwarn','24')");
        page.Status("");
        ShowTab(page, "robots");
        page.Click("panelButton('robots','1')");

        Assert.Equal(new PageCommand[] { new PageCommand.RotWarn(24), new PageCommand.Robots(true) }, page.Sent);
    }

    [Fact]
    public void The_hud_button_shows_in_a_loaded_game_with_a_count_and_opens_the_window()
    {
        var page = new PageScript();

        page.OpenHud();
        page.Poll();

        Assert.False(page.Is("hudButton()"));

        page.Live(true, "G");
        page.Badge(3);

        Assert.Equal("3", page.Text("hudButton().querySelector('.fh-hud-badge').textContent"));
        Assert.True(page.Is("hudPage().querySelector('.vertical-tools').firstChild === hudButton()"));
        Assert.Equal("30", page.Text("hudButton().getAttribute('data-etk-dock')"));

        page.Click("hudButton()");

        Assert.Equal(new PageCommand[] { new PageCommand.Toggle() }, page.Sent);

        page.Live(false, "G");

        Assert.False(page.Is("hudButton()"));
    }

    // ===== Load order (Exiled's Toolkit's page API) =====

    /// <summary>The plugin sends everything again when the page says it is ready, so the page must say it once it can work.</summary>
    [Fact]
    public void With_the_Toolkit_loaded_first_the_page_says_ready_and_shows_its_button()
    {
        var page = new PageScript(isToolkitFirst: true);

        page.OpenHud();
        page.Live(true, "G");

        Assert.True(page.HasSaidReady);
        Assert.True(page.Is("hudButton()"));
    }

    /// <summary>
    /// The game can run Farm Hub's script before the Toolkit's. Until the Toolkit's arrives the page says nothing, and
    /// then it says it is ready and shows the button with what the plugin already sent.
    /// </summary>
    [Fact]
    public void With_the_page_loaded_first_it_waits_for_the_Toolkit_then_says_ready_and_shows_its_button()
    {
        var page = new PageScript(isToolkitFirst: false);

        page.OpenHud();
        page.Live(true, "G");
        page.Badge(4);

        Assert.False(page.HasSaidReady);
        Assert.False(page.Is("hudButton()"));

        page.LoadToolkit();

        Assert.True(page.HasSaidReady);
        Assert.True(page.Is("hudPage().querySelector('.vertical-tools').firstChild === hudButton()"));
        Assert.Equal("4", page.Text("hudButton().querySelector('.fh-hud-badge').textContent"));
    }

    /// <summary>A window opened before the Toolkit's script ran is drawn at once and gets its style when the Toolkit arrives.</summary>
    [Fact]
    public void A_window_opened_before_the_Toolkit_loaded_gets_its_style_when_it_arrives()
    {
        var game = Home();
        var page = new PageScript(isToolkitFirst: false);

        page.Catalog(CatalogView.Write(game.World.Catalog));
        page.Open(FarmView.Ready(game.World, TwoPresets(), Settings));

        Assert.True(page.Is("panel()"));
        Assert.False(page.Is("document.getElementById('fh-style')"));

        page.LoadToolkit();

        Assert.True(page.Is("document.getElementById('fh-style').textContent.indexOf('.fh-pot') >= 0"));
    }

    [Fact]
    public void The_window_speaks_the_games_language()
    {
        var page = new PageScript();

        page.Run(Texts.Words.Script(isChinese: true));
        page.Open(FarmView.Ready(Home().World, TwoPresets(), Settings));

        Assert.Equal(Texts.Page.Single(w => w.Key == "tabPots").Phrase.Zh, page.Text("panelButton('tab','pots').textContent"));
    }

    // ===== UI size (Exiled's Toolkit) =====

    /// <summary>A stand-in for the Toolkit's ExiledUi that records what each mod hands it.</summary>
    private const string FakeUi = "var handed = []; window.ExiledUi = { size: function (el, options) { handed.push({ el: el, options: options }); } }";

    private static void OpenWithToolkit(PageScript page)
    {
        var game = Home();

        page.Run(FakeUi);
        page.Catalog(CatalogView.Write(game.World.Catalog));
        page.Open(FarmView.Ready(game.World, TwoPresets(), Settings));
    }

    /// <summary>
    /// The mask fills the screen at any zoom, so a window measured by the mask would never be shrunk to fit; the window
    /// itself is what must fit. It is handed once, however often the window opens.
    /// </summary>
    [Fact]
    public void The_window_is_what_must_fit_the_screen()
    {
        var page = new PageScript();

        OpenWithToolkit(page);
        page.Run("window.__slfarmhub.close()");
        page.Open(FarmView.Ready(Home().World, TwoPresets(), Settings));

        Assert.Equal("1", page.Text("handed.length"));
        Assert.Equal("FarmHub", page.Text("handed[0].options.mod"));
        Assert.Equal("fh-root", page.Text("handed[0].el.id"));
        Assert.True(page.Is("handed[0].options.fit === document.querySelector('.ex-win')"));
    }

    /// <summary>With the window closed a result line is the plugin's Toolkit toast, so the page draws no box of its own.</summary>
    [Fact]
    public void A_result_with_the_window_closed_draws_nothing_on_the_page()
    {
        var page = new PageScript();

        page.Run("window.__slfarmhub.status('Replanted 3 pots')");

        Assert.False(page.Is("document.getElementById('fh-toast')"));
        Assert.False(page.Is("document.body.textContent.indexOf('Replanted 3 pots') >= 0"));
    }

    /// <summary>The Toolkit drops a window taken out of its page, so the window drawn again in its place must be handed again.</summary>
    [Fact]
    public void A_window_drawn_again_after_the_page_lost_it_is_handed_again()
    {
        var page = new PageScript();

        OpenWithToolkit(page);
        page.Run("document.getElementById('fh-root').remove()");
        page.Open(FarmView.Ready(Home().World, TwoPresets(), Settings));

        Assert.Equal("2", page.Text("handed.length"));
        Assert.True(page.Is("handed[1].el !== handed[0].el && handed[1].el === document.getElementById('fh-root')"));
        Assert.True(page.Is("handed[1].options.fit === document.querySelector('.ex-win')"));
    }

    /// <summary>The Toolkit's script can load after this one; the window waits in the list it reads when it starts.</summary>
    [Fact]
    public void Before_the_toolkit_has_loaded_the_window_waits_for_it()
    {
        var page = Opened();

        Assert.Equal("1", page.Text("window.__exiledUiWait.length"));
        Assert.Equal("fh-root", page.Text("window.__exiledUiWait[0][0].id"));
        Assert.True(page.Is("window.__exiledUiWait[0][1].fit === document.querySelector('.ex-win')"));
    }
}

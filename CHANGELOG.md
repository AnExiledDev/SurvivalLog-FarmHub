# Changelog

## 0.6.1

- Now in Spanish too. This is a machine translation. For Spanish you need Exiled's Toolkit 0.53.1 or later.

## 0.6.0

- The window has a new look, the same as Cooking Hub and Crafting Hub. What needs you is on the left, your pots are in the middle grouped by room, and the pot you pick is on the right.
- Press a job on the left to see only the pots it is about. Press it again to see them all.
- There is a new Ripe button that shows only the crops ready to harvest.
- Each room has its own Plant empty and Fertilize buttons.
- A pot you pick also shows how long its crop takes to grow, how long it keeps once ripe, and an Edit preset button.
- Needs Exiled's Toolkit 0.51.0 or newer.
- Made for Survival Log 1.3.25706.

## 0.5.20

- When a game update stops Farm Hub from reading your pots, Mod Manager now shows Farm Hub in red, and the log says why. Before, the mod just showed nothing.
- Made for Survival Log 1.2.25264.

## 0.5.19

- Now in Korean, Japanese, Russian and French too. These are machine translations. They need Exiled's Toolkit 0.47.0 or later.
- In English, the panel says "Enough" where it said "OK", and "Hotkeys" where it said "Keys".

## 0.5.18

- Made for Survival Log 1.2.24806.
- Works with the Grow Rack from Hydroponics Expanded 0.2.0. A rack stays in the window after you upgrade it, with its new number of spaces.

## 0.5.17

- Made for Survival Log 1.2.24510. Needs Exiled's Toolkit 0.38.0 or newer.
- In Chinese, lists in the window (a pot's problems, names on the to-do list, a preset's bonuses and rooms, and a robot's seeds) use the Chinese list comma.

## 0.5.16

- Made for Survival Log 1.2.24510. Needs Exiled's Toolkit 0.38.0 or newer.
- Counts of one now read right, such as "1 seed" and "1 pot" in place of "1 seeds" and "1 pots".
- In Chinese, status lines no longer put spaces between sentences.

## 0.5.15

- Made for Survival Log 1.2.24510. Needs Exiled's Toolkit 0.34.0 or newer.
- Cleaned up how the mod keeps its text, so it can be translated.
- In the fertilizer list, the choice for when none are left now says "Don't fertilize" in place of "None". A few Chinese labels now use the same words everywhere.

## 0.5.14

- Fixed: auto replant planted every empty pot as soon as a new home loaded, such as right after the disaster. It now only replants a pot after you harvest or clear it. A pot that hasn't had a crop since you loaded the save or came home from a trip is left for you to plant.
- Made for Survival Log 1.2.24402.

## 0.5.13

- Hydroponic pots with a poor crop now show Change Water, like the game does. Soil pots still show Uproot poor crop.
- Made for Survival Log 1.2.24330.

## 0.5.12

- Fixed: on Survival Log 1.1.22650, Farm Hub could not count the seeds and fertilizer in your bag and home storage.
- Made for Survival Log 1.1.22650.

## 0.5.11

- If `farm-hub.json` can't be read, the Farm Hub window now says so. Before, it showed one "My farm" preset, as if your presets were gone.
- While `farm-hub.json` can't be read, Farm Hub tries it again every 10 seconds, and right away when you open the window or press a button. Before, it tried every second or two and wrote a line to the log each time.
- A `farm-hub.json` that can't be read as presets is now replaced with a fresh one right after it's copied aside. Before, every start made another copy of it.
- If that copy can't be made, Farm Hub now leaves the file alone. Before, your next change could save over it.
- Each copy of an unreadable `farm-hub.json` now gets the date and time in its name, so a later copy never replaces an earlier one.
- Made for Survival Log 1.1.21671.

## 0.5.10

- Farm Hub does a little less work while you play.
- Made for Survival Log 1.1.21671.

## 0.5.9

- The Planting presets tab no longer cuts off long seed names or the None button.
- If farm-hub.json can't be read, Farm Hub no longer saves over your presets.
- Made for Survival Log 1.1.21671.

## 0.5.8

- Clearer wording in the window.
- Made for Survival Log 1.1.20719.

## 0.5.7

- Clearer wording in the window, the messages and the settings.
- Made for Survival Log 1.1.20719.

## 0.5.6

- When a planter robot has no seed set for a pot size, it now plants the seeds listed for that pot size in its floor's preset, in order, with the preset's fertilizer. The Robots tab shows which seeds it uses.
- To have a robot use the preset's seeds again, press Change in the Robots tab and pick "Seeds by pot size".
- The Robots tab now says when a pot size has run out of the preset's seeds.
- Under a seed you picked yourself, the Robots tab now says how to switch back to the preset's seeds.
- "Keep robots stocked" now only switches seeds you picked yourself.
- Clearer wording in the window and the settings.
- Made for Survival Log 1.1.20719.

## 0.5.5

- Now uses Exiled's Toolkit for code it shares with other mods, so it needs Exiled's Toolkit 0.19.0 or newer.
- Made for Survival Log 1.1.20719.

## 0.5.4

- The window key is now unbound by default. Open the window with the plant button in the HUD, or set a key in the settings.
- The window key no longer fires while you type in a text box in any mod's window.
- Exiled's Toolkit 0.12.0 or newer is now required.
- Made for Survival Log 1.1.20151.

## 0.5.3

- Fixed: the Tend Garden tip is no longer hidden behind the Home Traps list below it.
- Fixed: the Tend Garden tip and the open plant list are no longer hidden behind the tool buttons on the left of the screen.
- Made for Survival Log 1.1.20151.

## 0.5.2

- Fixed: on Survival Log 1.1.20151, typing Farm Hub's key in the item search no longer opens or closes the Farm Hub window.
- Made for Survival Log 1.1.20151.

## 0.5.1

- With the window closed, Farm Hub's messages (such as auto replant results) now show as Exiled's Toolkit toasts. Those toasts also go to the Notifications history.
- Exiled's Toolkit 0.11.0 or newer is now required.
- Made for Survival Log 1.1.19611.

## 0.5.0

- New: `UiScale` under Interface sets the size of Farm Hub's windows on their own, from 75% to 200%, whatever Exiled's Toolkit's UI size is. At 0, the default, they follow the Toolkit's. Needs Exiled's Toolkit 0.11.0 or newer.
- Made for Survival Log 1.1.19611.

## 0.4.4

- The Farm Hub window and its pop-up messages can be drawn bigger or smaller with the UI size setting of Exiled's Toolkit 0.10.0 or newer. A change shows at once, and the window only grows as far as it still fits on the screen.
- The HUD button and the additions to the game's plant list keep the game's size, like the game's buttons and text around them.
- Made for Survival Log 1.1.19611.

## 0.4.3

- Less stutter: Farm Hub now checks your pots a few at a time over several frames instead of all in one frame.
- Less stutter with the game's plant list open: Farm Hub now redraws only the pots that changed, and does nothing while your farm stays the same.
- The Farm Hub window redraws only the pots that changed when it refreshes, so it stays smooth with many pots.
- The first refresh after loading a save is quicker.
- Made for Survival Log 1.1.19611.

## 0.4.2

- Fixed: the search boxes and text boxes in Farm Hub now accept Chinese and other typing that needs an input method.
- Made for Survival Log 1.1.19611.

## 0.4.1

- Less stutter while Farm Hub checks your pots and while auto replant runs.

## 0.4.0

- The game's plant list in the HUD shows more: each pot's room and what it needs (rots in how long, what it gets replanted with, or the chore or fertilizer it waits for), the empty pots with the seed they would get (click one to plant it), a Needs you / All switch that folds away most of the growing pots, and a link to the Farm Hub window.
- The game's Tend Garden tip lists the chores the next Tend Garden will do and the stamina they take, and warns when your stamina is short or a preset has no seed left.
- Tend Garden can work from your presets: with the game's Replant box on, a harvested pot is replanted from its preset instead of opening the plant screen, and after each Tend Garden the empty pots are planted and the growing ones fertilized from their presets. Turn it on or off with the new "from presets" box next to Replant, or the new TendFromPresets setting (on by default). A pot whose preset has no seed left opens the plant screen as before.
- While the window is closed, the HUD button's count and the plant list now update every 2 seconds.

## 0.3.0

- New window layout, in the style of the other hubs. The pot list is grouped by room, with your floor marked and each room's preset named in its header. Show only the pots that need you, the empty ones or the growing ones, or search by crop, room or pot.
- With no pot picked, the right side lists what needs you (harvest, care, bad spots, empty pots, fertilizer) and what ripens or rots in the next 48 hours. Pick a pot to see its timing, size, bonus, power and robot, change its preset, and do its next chore.
- Tend all now sends the game's Tend Garden (harvest, clear, weed, water), then plants and fertilizes from your presets.
- The window now opens with Shift+G, so G stays the game's Tend Garden. Set the new PanelKeyShift setting to false to open it with G alone, as before.
- The planting preset editor and the seed and fertilizer stock sit side by side on the Planting presets tab. The separate forecast tab is gone, and its 48 hour list is on the Pots tab.
- Checking several pots at once, and grouping or sorting the list another way, were removed.
- Updated for Survival Log 1.1.19611.

## 0.2.0

- The window is much faster: a refresh that only moves the clocks updates the times in place instead of rebuilding the window, and picking or checking a pot no longer redraws the list.
- Pots: filter by state, crop or room from the side list, group by room, crop or state, sort by urgency, ripeness or name, and do a pot's next chore straight from its card.
- With no pot picked, the right side lists every pot waiting on you, soonest first. A picked pot shows its timing, the seeds its next planting will try in order, and its preset.
- Planting presets: seeds are set per pot size in three columns, with the next seed marked, an add-seed picker per size, and a panel that says what the preset will do with the seeds you own.
- Robots are shown side by side. The forecast shows the next 48 hours on a timeline.
- Cleaner layout: rooms, grouping and sorting sit above the crop list, a card leaves out the preset its room header already names, long seed and fertilizer names no longer clip, and forecast entries no longer overlap.
- After a game update, Mod Manager can tell you if this mod may need an update.

## 0.1.1

- With Exiled's Toolkit 0.6.0 or later, the HUD button lines up neatly with other mods' buttons.

## 0.1.0

- First release.
- A window lists every pot at home with its crop, timing, rot warning and problems.
- Plant, Fertilize and Tend all work on every pot at once.
- Planting presets give each pot a seed and fertilizer order to fall back on, with fertilizer set per crop.
- Harvested pots can be replanted on their own.
- The planter robot's sowing can be set from the window.
- A forecast shows what ripens or rots in the next 48 hours.

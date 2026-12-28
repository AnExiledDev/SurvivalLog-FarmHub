// Farm Hub's web half. Runs in Root.html, the document every game page iframe sits in. Draws the Farm Hub window over
// all of them, styled like the game's panels, and puts a plant button with a count badge in the HUD's tool column
// (bottom left, above the phone and bag buttons) through Exiled's Toolkit's page API. Talks to the plugin with
// "slmod|farmhub|<verb>" messages through the same API and is driven by window.__slfarmhub.
(function () {
  if (window.__slfarmhub) return;

  var PREFIX = 'slmod|farmhub|';
  var HUD_CLASS = 'fh-hud-btn';
  // Farm Hub's place in the HUD's tool column when Exiled's Toolkit lays it out in columns of four.
  var DOCK_ORDER = '30';
  var HUD_PAGE = /CoreUI1\.html/;
  var BUSY_TIMEOUT_MS = 5000;
  var MAX_ADD = 30;
  var MAX_KEEP = 99;
  var MAX_COMING = 8;
  var MAX_NAMES = 4;
  var FORECAST_HOURS = 48;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  // A sprout: a stem with two leaves over a pot.
  var SPROUT_PATH = 'M11 21v-7.2C8.4 13.6 6 11.4 6 8c2.9 0 5 1.6 5 4.4V12h2v.4C13 9.6 15.1 8 18 8c0 3.4-2.4 5.6-5 5.8V21h-2zM6 18h12l-1 4H7l-1-4z';
  // The mod's name in Exiled's Toolkit's UI Size.
  var UI_SIZE_NAME = 'FarmHub';
  // How many pots are drawn at first, and how many more each time the list is scrolled to its end.
  var POT_STEP = 60;
  // The game's Tend Garden key, which Farm Hub leaves alone.
  var GAME_TEND_KEY = 'G';
  var TABS = ['pots', 'presets', 'robots', 'settings'];
  var TAB_WORD = { pots: 'tabPots', presets: 'tabPresets', robots: 'tabRobots', settings: 'tabSettings' };
  var STATE_WORD = { empty: 'stEmpty', growing: 'stGrowing', ripe: 'stRipe', withered: 'stWithered', poor: 'stPoor' };
  var PROBLEM_WORD = { pests: 'pPests', weeds: 'pWeeds', dry: 'pDry', dark: 'pDark', bright: 'pBright', cold: 'pCold', feed: 'pFeed' };
  var CHORE_WORD = { harvest: 'tHarvest', clear: 'tClear', uproot: 'tUproot', pests: 'tPests', weeds: 'tWeeds', water: 'tWater', changeWater: 'tChangeWater' };
  // The problem each chore takes care of.
  var CHORE_FIXES = { pests: 'pests', weeds: 'weeds', water: 'dry' };
  var FROM_WORD = { pot: 'fromPot', room: 'fromRoom', floor: 'fromFloor', all: 'fromAll' };
  var SIZE_WORD = { 1: 'szSmall', 2: 'szMedium', 4: 'szLarge' };
  var SIZE_SHORT = { 1: 'szS', 2: 'szM', 4: 'szL' };
  var SHOWS = [['needs', 'fNeeds'], ['empty', 'fEmpty'], ['growing', 'fGrowing'], ['ripe', 'stRipe'], ['all', 'fAll']];
  // The jobs on the left of the Pots tab. Each one also filters the pots: [filter, words, colour of its count].
  var TODOS = [['harvest', 'tHarvest', 'ex-good'], ['care', 'todoCare', 'ex-warn'], ['spot', 'todoSpot', 'ex-warn'], ['plant', 'todoPlant', ''], ['fert', 'fertilize', '']];
  var ROT_WARNS = [6, 12, 24, 48];

  var LOCAL = {
    tab: pickTab, pick: pickPot, pickat: gotoPot, show: toggleShow,
    editpreset: function (id) { state.tab = 'presets'; pickPreset(id); },
    preset: pickPreset, newpreset: newPreset,
    seedup: function (a) { moveSeed(a, -1); }, seeddown: function (a) { moveSeed(a, 1); }, seeddel: removeSeed,
    keepless: function (a) { changeKeep(a, -1); }, keepmore: function (a) { changeKeep(a, 1); },
    addopen: openSeedPicker, seedadd: addSeed,
    fertup: function (i) { moveIn(state.draft.ferts, +i, -1); }, fertdown: function (i) { moveIn(state.draft.ferts, +i, 1); },
    fertdel: function (i) { editDraft(function (d) { d.ferts.splice(+i, 1); }); }, fertadd: addFert,
    cropopen: function () { state.isCropPicking = !state.isCropPicking; render(); },
    cropadd: addCrop, cropdel: removeCrop, cropfert: toggleCropFert, cropout: setCropOut,
    skip: function () { editDraft(function (d) { d.skipUnsuitable = !d.skipUnsuitable; }); },
    fertilizeon: function () { editDraft(function (d) { d.fertilize = !d.fertilize; }); },
    autoreplant: function () { editDraft(function (d) { d.autoReplant = !d.autoReplant; }); },
    use: toggleUse, tieredit: editTier, tierseed: function (v) { pickTierPart('seed', +v); }, tierfert: function (v) { pickTierPart('fert', +v); },
    tierdone: function () { state.tierEdit = null; render(); }, savepreset: savePreset, settier: setTier
  };

  var CONFIRMED = { deletepreset: true };

  var ENGLISH = {
    listComma: ', ',
    tabPots: 'Pots',
    tabPresets: 'Planting presets',
    tabRobots: 'Robots',
    tabSettings: 'Settings',
    plantAll: 'Plant empty ({0})',
    fertAll: 'Fertilize ({0})',
    tendAll: 'Tend all ({0})',
    tHarvest: 'Harvest',
    tClear: 'Clear withered crop',
    tUproot: 'Uproot poor crop',
    tPests: 'Remove Pests',
    tWeeds: 'Remove Weeds',
    tWater: 'Water',
    tChangeWater: 'Change Water',
    fAll: 'All',
    fEmpty: 'Empty',
    noMatch: 'No pot matches these filters.',
    floor: 'Floor {0}',
    otherRoom: 'Elsewhere',
    'nPots.one': '{0} pot',
    nPots: '{0} pots',
    stEmpty: 'Empty',
    stGrowing: 'Growing',
    stRipe: 'Ripe',
    stWithered: 'Withered',
    stPoor: 'Poor',
    pPests: 'Pests',
    pWeeds: 'Weeds',
    pDry: 'Dry',
    pDark: 'Too dark',
    pBright: 'Too bright',
    pCold: 'Too cold',
    pFeed: 'Needs fertilizer today',
    toRipe: '{0} to ripe',
    beforeRot: '{0} before it rots',
    rotSoon: 'Rotting soon',
    noRot: 'Does not rot',
    hours: '{0} h',
    noFert: 'No fertilizer',
    robot: 'Robot',
    queued: 'Queued',
    unpowered: 'No power',
    nextShort: 'Next: {0} x{1}',
    nextNone: 'No seed left in the preset',
    noPreset: 'No preset',
    plant: 'Plant',
    fertilize: 'Fertilize',
    fromPot: 'Picked for this pot',
    fromRoom: 'From its room',
    fromFloor: 'From its floor',
    fromAll: 'From the preset used everywhere',
    useDefault: 'Room or floor preset',
    empty: 'No pots placed at home yet.',
    needsYou: 'Needs you',
    allFine: 'Nothing needs you right now.',
    size: 'Size',
    light: 'Light +{0}',
    heat: 'Heat +{0}',
    power: 'Needs power',
    faster: 'Grows {0}% faster',
    bonus: 'Bonus',
    none: 'None',
    ripeIn: 'Ripe in',
    rotIn: 'Rots in',
    grown: 'Grown',
    fertWord: 'Fertilizer',
    fertNext: 'Next fertilizer',
    nextPlanting: 'Next planting',
    nextBadge: 'next',
    'nSeeds.one': '{0} seed',
    nSeeds: '{0} seeds',
    keepN: 'keep {0}',
    plantNote: 'Plants the first seed on the list that you have more of than you keep.',
    noSaveYet: 'Save the game once to pick presets per pot.',
    confirm: 'Sure?',
    newPreset: 'New preset',
    name: 'Name',
    save: 'Save',
    delete: 'Delete',
    unsaved: 'Unsaved changes',
    presetsHead: 'Presets',
    usedNowhere: 'Not used yet',
    seedsBySize: 'Seeds by pot size',
    seedNote: 'Plants the first seed on the list that you have more of than you keep.',
    szSmall: 'Small pots',
    szMedium: 'Medium pots',
    szLarge: 'Large pots',
    tierCap: '{0}-slot pots',
    keep: 'keep',
    tooBig: 'Too big for this pot',
    addSeed: '+ Add seed',
    search: 'Search',
    more: '{0} more. Search to narrow the list.',
    nothingToAdd: 'Nothing to add. Search for a seed you do not have yet.',
    ferts: 'Fertilizer order',
    fertNote: 'A crop without its own order below gets the first of these you have.',
    noFerts: 'None: crops are planted without fertilizer.',
    addFert: 'Add:',
    owned: '{0} owned',
    perCrop: 'Fertilizer per crop',
    perCropNote: 'A crop listed here uses its own order first.',
    colOut: 'When none are left',
    colTime: 'Grow time',
    woPreset: 'Preset order',
    woNone: 'Don\'t fertilize',
    never: 'Never fertilize',
    addCrop: '+ Add crop',
    skipUnsuitable: 'Skip crops the pot cannot grow',
    skipNote: 'Seeds whose crop needs more light or heat than the pot gives are skipped.',
    fertilizeOn: 'Fertilize when planting',
    fertilizeNote: 'Uses the fertilizer order above.',
    autoReplant: 'Auto replant',
    autoNote: 'After you harvest or clear a pot, plants it again from this preset, as if you pressed Plant. Pots you haven\'t planted since the save loaded or you came home are left for you.',
    usedFor: 'Used for',
    useAll: 'Everywhere',
    usedNote: 'A pot uses the preset chosen under "This pot" first, then its room\'s, then its floor\'s, then the one used everywhere.',
    willDo: 'What this preset does',
    'plantingsLeft.one': '{0} planting left',
    plantingsLeft: '{0} plantings left',
    ok: 'Enough',
    low: 'Low',
    out: 'Out',
    planNote: 'Plantings left counts only the seeds above the keep counts. Enough means you can plant every pot twice.',
    nothingLeft: 'No seed left',
    seedOut: '{0}: not enough seeds, so it is skipped.',
    noPotsUse: 'No pot uses this preset yet.',
    keepStocked: 'Keep robots stocked',
    keepNote: 'When a seed you picked for a robot runs out, switch it to the next seed in the preset for the robot\'s floor.',
    noRobots: 'No planter robots at home.',
    battery: 'Battery {0}%',
    working: 'Working',
    robotOff: 'Switched off',
    noSeed: 'No seed',
    sizeSeeds: 'Seeds by pot size',
    sizeSeedsNote: 'The robot plants the seeds listed for this pot size in the preset for its floor, in that order, with the preset\'s fertilizer.',
    followSeeds: 'Uses the seeds for this pot size from preset {0}: {1}',
    followNone: 'Preset {0} has no seeds for this pot size, so the robot plants nothing here. Add some on the Planting presets tab.',
    followOut: 'Preset {0} is out of seeds for this pot size: {1}',
    pickedNote: 'You picked this seed, so the robot doesn\'t use the preset\'s seeds for this pot size. To go back to them, press Change and pick "Seeds by pot size".',
    change: 'Change',
    cancel: 'Cancel',
    seed: 'Seed',
    stockHead: 'Seeds and fertilizer',
    stockNote: 'How many pots of each size you can fill with what you have, not counting what you keep.',
    colItem: 'Item',
    colHave: 'Have',
    comingUp: 'Next 48 hours',
    nothingSoon: 'Nothing ripens or rots in the next 48 hours.',
    rotWarn: 'Rotting soon means within',
    rotWarnNote: 'Pots this close to rotting are marked red and counted on the plant button.',
    hotkey: 'Hotkey',
    keyOpen: '{0} opens and closes this window.',
    keyNone: 'No key is set. Use the plant button on the left of the screen.',
    presetFile: 'Presets are kept in BepInEx/config/farm-hub.json, shared by every save.',
    escClose: 'Esc to close',
    fNeeds: 'Needs you',
    fGrowing: 'Growing',
    'cNeed.one': '{0} needs you',
    cNeed: '{0} need you',
    keyTend: 'Tend Garden (game)',
    keyThis: 'this window',
    'nJobs.one': '{0} job',
    nJobs: '{0} jobs',
    todoCare: 'Clear, weed or water',
    todoSpot: 'Bad spot',
    todoPlant: 'Plant empty pots',
    inHours: 'in {0}',
    readyPill: 'Ripens',
    rotsPill: 'Rots',
    tendNote: 'Harvests, clears, weeds and waters like the game\'s Tend Garden, then plants and fertilizes from your presets.',
    thisPot: 'This pot',
    afterHarvest: 'After harvest',
    szS: 'S',
    szM: 'M',
    szL: 'L',
    keysHead: 'Hotkeys',
    warnHead: 'Warnings',
    otherHead: 'Other',
    gTwice: 'G opens this window and also runs the game\'s Tend Garden. Set PanelKeyShift to true to open it with Shift+G instead.',
    findPot: 'Find a pot, room or crop',
    here: 'Your floor',
    editPreset: 'Edit preset',
    keepsFor: 'Keeps once ripe',
    tip: 'Your pots: ripe crops, problems and planting',
    fromPresets: 'from presets',
    hNextTend: 'Next Tend:',
    'hChores.one': '{0} chore',
    hChores: '{0} chores',
    hStamina: '{0} of {1} stamina',
    hThen: 'then plant {0}, fertilize {1}',
    hShow: 'Show',
    hNeeds: 'Needs you ({0})',
    hAll: 'All ({0})',
    hMore: '+ {0} more growing',
    hEmptyHead: 'Empty pots: plant from your presets',
    hGrowingHead: 'Growing: ripe soonest',
    hEmptyPot: 'Empty pot',
    hPlantSeed: 'plant {0}',
    hNoSeed: 'no seed',
    hRotsIn: 'rots in {0}',
    hThenCrop: 'then',
    hClean: 'Clean up',
    hNeedsFert: 'needs fertilizer',
    hThenHead: 'Then, from your presets',
    hReplant: 'Replant',
    hPlantEmpty: 'Plant empty pots',
    hShort: 'Not enough stamina for every chore, so some will wait.',
    potIn: '{0}, {1}',
    hNoSeedFor: 'No seed left for {0}',
    hNoSeedMore: 'No seed left for {0} and {1} more',
    hIdle: 'Nothing to tend right now.'
  };

  var state = {
    data: { ready: false, note: '' }, isOpen: false, isLive: false, key: '', badge: 0, tab: 'pots', sel: '', show: 'all', potSearch: '', potRows: POT_STEP,
    presetId: '', draft: null, draftOf: '', pendingNewFrom: null, addCap: 0, addSearch: '', isCropPicking: false, cropSearch: '',
    tierEdit: null, armed: '', typing: null
  };
  var cat = { kinds: {}, crops: {}, seeds: {}, ferts: {}, seedList: [], fertList: [], cropList: [], caps: [] };
  var ui = null;
  var isBusy = false;
  var busyTimer = 0;
  var hasReportedHudPlaced = false;
  // Bumped when the catalog or the words change, so nodes drawn from the old ones are drawn again.
  var catSeq = 0;
  var wordsSeq = 0;
  var seenWords = null;

  function words() {
    return window.__slfarmhubWords || ENGLISH;
  }

  function say(key) {
    var text = words()[key] || ENGLISH[key] || key;

    for (var i = 1; i < arguments.length; i++) text = text.split('{' + (i - 1) + '}').join(String(arguments[i]));

    return text;
  }

  // A count by name, worded for that number: "1 seed", "2 seeds", or a translation's form for it.
  function sayN(key, count) {
    return window.ExiledText.countNamed(words(), key, count);
  }

  // The plugin swaps in a new words object when the game's language changes; this notices the swap.
  function wordsKey() {
    var now = words();

    if (now !== seenWords) {
      seenWords = now;
      wordsSeq++;
    }

    return wordsSeq;
  }

  // Through the Toolkit's bridge. Nothing goes before its page API is there; the page says it is ready once it is.
  function send(message) {
    if (etk) etk.send(PREFIX, message);
  }

  // One press at a time: a double click would otherwise ask twice. Every press is answered by a status line, which
  // frees the buttons; the timer frees them anyway if that answer never comes.
  function sendAction(message) {
    if (isBusy) return;

    isBusy = true;
    clearTimeout(busyTimer);
    busyTimer = setTimeout(clearBusy, BUSY_TIMEOUT_MS);
    send(message);
  }

  function clearBusy() {
    isBusy = false;
    clearTimeout(busyTimer);
  }

  // ---------- pieces ----------

  // The shared look, which the plugin sends ahead of this script.
  function look() {
    return window.ExiledLook;
  }

  function el(tag, className, content) {
    return look().el(document, tag, className, content);
  }

  function put(parent) {
    for (var i = 1; i < arguments.length; i++) {
      if (arguments[i]) parent.appendChild(arguments[i]);
    }

    return parent;
  }

  function write(node, content) {
    look().text(node, content);

    return node;
  }

  // Words that stay the same until the game's language changes. drawWords writes them.
  function word(node, key) {
    ui.words.push([node, key]);

    return node;
  }

  function drawWords() {
    ui.words.forEach(function (pair) {
      if (pair[0].tagName === 'INPUT') look().attr(pair[0], 'placeholder', say(pair[1]));
      else write(pair[0], say(pair[1]));
    });
  }

  function act(node, action, args) {
    look().attr(node, 'data-act', action);
    look().attr(node, 'data-args', args);

    return node;
  }

  // A button that comes and goes. While hidden it has no action either.
  function offer(node, isShown, action, args, isOn) {
    look().show(node, isShown);
    look().off(node, isOn === false);
    act(node, isShown ? action : null, isShown ? args : null);

    return node;
  }

  function textBox(field, key) {
    var input = el('input');

    input.setAttribute('data-field', field);

    return word(input, key);
  }

  // The box the player is typing in keeps what they typed.
  function fill(input, value) {
    if (state.typing !== input && input.value !== value) input.value = value;
  }

  function heading(key) {
    var node = el('div', 'ex-h');

    node.fhCount = el('em');

    return put(node, word(el('span'), key), node.fhCount);
  }

  // An icon in a box of a fixed size. Without a picture, or with a broken one, the box shows the name's first letter.
  function pic(size) {
    var node = el('span', 'fh-pic ' + size);

    node.fhSize = size;
    node.fhImg = node.appendChild(el('img'));

    return node;
  }

  function drawPic(node, item) {
    var src = item && item.icon || '';
    var letter = item ? String(item.name || '?').charAt(0).toUpperCase() : '';

    if (node.fhSrc === src && node.fhLetter === letter) return node;

    node.fhSrc = src;
    node.fhLetter = letter;
    look().cls(node, 'fh-pic ' + node.fhSize + (src ? '' : ' none'));
    look().attr(node, 'data-letter', letter);
    look().img(node.fhImg, src);

    return node;
  }

  function onBrokenPicture(e) {
    var box = e.target && e.target.tagName === 'IMG' && e.target.parentNode;

    if (box && box.fhSize) look().cls(box, 'fh-pic ' + box.fhSize + ' none');
  }

  // A row of small icons.
  function drawPics(parent, items, size) {
    look().list(parent, items, idOf, function () { return pic(size); }, drawPic);
  }

  // Buttons where one or more can be on: {args, label, count, isOn, item}.
  function drawChoices(parent, action, choices, isEnabled) {
    look().list(parent, choices, function (c) { return c.args; }, function (c) {
      var node = el('button', 'ex-chip');

      node.fhPic = c.item ? node.appendChild(pic('p18')) : null;
      node.fhSay = node.appendChild(el('span'));
      node.fhCount = c.count != null ? node.appendChild(el('b')) : null;

      return node;
    }, function (node, c) {
      look().cls(node, 'ex-chip' + (c.isOn ? ' on' : ''));
      look().off(node, isEnabled === false);
      act(node, action, c.args);
      write(node.fhSay, c.label);

      if (node.fhPic) drawPic(node.fhPic, c.item);
      if (node.fhCount) write(node.fhCount, c.count);
    });
  }

  function drawPill(node, content, tone) {
    look().show(node, !!content);
    look().cls(node, 'ex-pill' + (tone ? ' ' + tone : ''));
    write(node, content);
  }

  // Several pills in a row: [words, tone].
  function drawPills(parent, pills) {
    look().show(parent, pills.length > 0);
    look().list(parent, pills, function (p) { return p[0]; }, function () { return el('span'); }, function (node, p) { drawPill(node, p[0], p[1]); });
  }

  function drawSwitch(node, isOn) {
    look().cls(node, 'ex-sw' + (isOn ? ' on' : ''));
  }

  // A name on the left and its value on the right. It is hidden while it has no value.
  function valueRow(key) {
    var row = el('div', 'fh-kv');

    row.fhPic = pic('p22');
    row.fhSay = el('b');

    return put(row, word(el('span'), key), row.fhPic, row.fhSay);
  }

  function drawValue(row, content, item, tone) {
    look().show(row, content !== '');
    look().show(row.fhPic, !!item);

    if (item) drawPic(row.fhPic, item);

    write(row.fhSay, content);
    look().cls(row.fhSay, tone || '');
  }

  // One line of the Settings tab and of a preset's rules.
  function settingRow(key, note, control) {
    return put(el('div', 'fh-setrow'), put(el('div', 'fh-lbl'), word(el('b'), key), note ? word(el('small'), note) : null), control);
  }

  // Puts one node in a place that shows one at a time. The others stay built, out of the page.
  function swap(place, node) {
    if (node.parentNode === place) return;

    place.textContent = '';
    place.appendChild(node);
  }

  function svg(path) {
    var node = document.createElementNS(SVG_NS, 'svg');
    var shape = document.createElementNS(SVG_NS, 'path');

    node.setAttribute('viewBox', '0 0 24 24');
    shape.setAttribute('d', path);
    shape.setAttribute('fill', 'currentColor');
    node.appendChild(shape);

    return node;
  }

  function idOf(thing) {
    return thing.id;
  }

  var CSS = [
    '#fh-root{z-index:2147483000}',
    '.fh-win{width:min(1400px,96vw);height:min(800px,92vh)}',
    '.fh-tabs{gap:4px;margin:0 6px 0 4px;border-radius:9px;overflow:hidden}',
    '.fh-tabs .ex-tab{flex:none;min-width:92px;padding:0 14px}',
    '.fh-need b{color:#ffb02e}.fh-rot b{color:#ff8a78}',
    '.fh-away{display:flex;flex:1}',
    '.fh-page{display:flex;flex:1;min-width:0;min-height:0}',
    '.fh-pic{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;color:#a9a196;font-weight:700}',
    '.fh-pic img{width:100%;height:100%;object-fit:contain}',
    '.fh-pic.none img{display:none}',
    '.fh-pic.none::after{content:attr(data-letter)}',
    '.p18{width:18px;height:18px;font-size:11px}.p22{width:22px;height:22px;font-size:12px}.p32{width:32px;height:32px}.p46{width:46px;height:46px;font-size:20px}.p60{width:60px;height:60px;font-size:26px}',
    '.fh-pics{display:flex;flex:none;gap:4px}.fh-pics:empty{display:none}',
    '.ex-chip .fh-pic{margin:-2px 6px -2px -4px;vertical-align:middle}',
    '.fh-wrap{display:flex;flex-wrap:wrap;gap:6px}',
    '.fh-pad{display:flex;flex-direction:column;flex:none;gap:8px;padding:10px 12px;border-top:1px solid #ffffff1c}',
    '.fh-pad .fh-wrap>*{flex:1 1 auto}.fh-pad .ex-go{width:100%}',
    '.fh-kv{display:flex;align-items:center;gap:8px;min-height:24px}',
    '.fh-kv>span:first-child{flex:1;min-width:0;color:#a9a196}',
    '.fh-kv>b{text-align:right}',
    '.fh-kv .ex-bar{width:150px;flex:none;height:6px}',
    // Pots
    '.fh-left{width:300px}',
    '.fh-left .ex-chip{padding:0 10px}',
    '.fh-left .fh-pad{margin:0 -4px -10px -12px}',
    '.fh-left .ex-scroll>.ex-h{margin:12px 0 6px}',
    '.fh-left .ex-scroll>.ex-note{padding:12px 8px}',
    '.fh-left .ex-row{margin-bottom:4px}',
    '.fh-todo{min-height:52px;border:2px solid transparent}',
    '.fh-todo.on{border-color:#ffc933}',
    '.fh-todo small{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}',
    '.fh-todo>b{min-width:26px;font-size:18px;text-align:center}',
    '.fh-when{display:flex;flex-direction:column;align-items:flex-end;flex:none;gap:2px}.fh-when b{white-space:nowrap}',
    '.fh-grp{margin-bottom:12px}',
    '.fh-grp .ex-h{flex-wrap:wrap;min-height:28px;margin-bottom:6px;padding-right:2px}',
    '.fh-grp .ex-chip{height:26px;padding:0 10px;font-size:12px;font-weight:400}',
    '.fh-grp .ex-btn{height:26px;padding:0 10px;font-size:12px}',
    '.fh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(268px,1fr));gap:8px}',
    '.fh-pot{display:flex;flex-direction:column;gap:7px}',
    '.fh-pot .ex-two>*,.fh-soon .ex-two>*,.fh-todo .ex-two>*{white-space:normal}',
    '.fh-top{display:flex;align-items:center;gap:10px}',
    '.fh-low{display:flex;align-items:center;gap:6px;min-height:28px;color:#d9cfc0;font-size:12px}',
    '.fh-low>span:nth-child(2){flex:1;min-width:0}',
    '.fh-marks{display:flex;flex-wrap:wrap;gap:4px}',
    '.fh-right{width:372px}',
    '.fh-body{display:flex;flex-direction:column;gap:6px;padding:12px 8px 12px 12px}',
    '.fh-body>*{flex:none}',
    '.fh-body>.ex-h{margin-top:8px}',
    '.fh-body .ex-plate{width:68px;height:68px;display:flex;align-items:center;justify-content:center}',
    '.fh-body .ex-plate img{position:static;width:100%;height:100%}',
    '.fh-who{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}',
    '.fh-order .ex-row{min-height:34px;margin-bottom:3px}',
    '.fh-order .ex-row>span:nth-child(3){flex:1;min-width:0}',
    '.fh-order .ex-row.out>*{opacity:.55}',
    '.fh-order .ex-row.next{background:#51442f}',
    '.fh-order small{color:#a9a196;font-size:12px;text-align:right}',
    '.fh-num{width:18px;flex:none;color:#a9a196;text-align:center}',
    // Planting presets
    '.fh-presets{width:290px}',
    '.fh-presets .ex-card{display:flex;flex-direction:column;gap:4px;margin-bottom:6px}',
    '.fh-presets .ex-h{margin:4px 0 8px}.fh-presets .ex-btn{margin-bottom:10px}',
    '.fh-edit{display:flex;flex-direction:column;gap:8px;padding-bottom:12px}.fh-edit>*{flex:none}',
    '.fh-edit>.ex-h{margin-top:8px}',
    '.fh-named{display:flex;align-items:center;gap:8px;padding-right:8px}',
    '.fh-named .ex-in{flex:1;height:38px;font-size:16px;font-weight:700}',
    '.fh-caps{display:grid;grid-template-columns:repeat(auto-fit,minmax(214px,1fr));gap:8px;align-items:start}',
    '.fh-cap{display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px;border-radius:10px;background:#211b16}',
    '.fh-stack{display:flex;flex-direction:column;gap:4px}.fh-stack:empty{display:none}',
    '.fh-seed{display:flex;flex-direction:column;gap:4px;padding:6px;border:2px solid transparent;border-radius:8px;background:#2c251e}',
    '.fh-seed.next{border-color:#4f8e43}.fh-seed.no{border-color:#8f4337}',
    '.fh-line{display:flex;align-items:center;gap:6px}',
    '.fh-seed .ex-two>*{white-space:normal}',
    '.fh-move{width:28px;padding:0}',
    '.fh-cap .fh-move{width:24px;min-width:24px;height:24px}.fh-cap .ex-step{gap:2px}.fh-cap .ex-step b{min-width:24px}',
    '.fh-tools{flex-wrap:wrap;gap:3px}.fh-tools>.ex-soft{margin-right:auto}',
    '.fh-stack .ex-row{min-height:36px}',
    '.fh-picker .ex-row>span:nth-child(2){flex:1;min-width:0}',
    '.fh-stack .ex-row>small{color:#a9a196;font-size:12px;text-align:right}',
    '.fh-picker{max-height:260px;overflow-y:auto}',
    '.fh-picker::-webkit-scrollbar{width:6px}.fh-picker::-webkit-scrollbar-thumb{background:#5a4d3e;border-radius:3px}',
    '.fh-find{margin:0!important}',
    '.fh-crop{display:flex;flex-direction:column;gap:8px;padding:8px 10px;border-radius:10px;background:#211b16}',
    '.fh-crop .fh-line>b{flex:1;min-width:0}',
    '.fh-crop .ex-chip{height:28px}.fh-crop .ex-chips{align-items:center;padding:0}',
    '.fh-setrow{display:flex;align-items:center;gap:12px;min-height:44px;padding:6px 10px;border-radius:8px;background:#211b16}',
    '.fh-lbl{flex:1;min-width:0}.fh-lbl b,.fh-lbl small{display:block}',
    '.fh-lbl small{color:#a9a196;font-size:12px}.fh-lbl small:empty{display:none}',
    '.fh-setrow .ex-chips{flex:none;padding:0}',
    '.fh-plan>span:nth-child(2){flex:1;min-width:0}.fh-plan small{display:block;color:#a9a196;font-size:12px}',
    '.fh-stock{display:grid;align-items:center;gap:6px;min-height:28px}',
    '.fh-cells{display:contents}.fh-cells>span{min-width:0}.fh-cells>b{text-align:right}.fh-cells>b.nil{color:#6f675d}.fh-stock.ex-soft b{font-weight:400}',
    '.fh-planhead,.fh-then{display:flex;align-items:center;gap:8px}.fh-planhead b{flex:1;min-width:0}.fh-then{margin-top:4px;justify-content:space-between}.fh-then small{text-align:right}',
    // Robots
    '.fh-bots{display:grid;grid-template-columns:repeat(auto-fill,minmax(480px,1fr));align-items:start;gap:10px;padding:0 4px 12px 0}',
    '.fh-bot{display:flex;flex-direction:column;gap:8px;padding:12px}',
    '.fh-bot .fh-top .ex-bar{width:90px;flex:none;height:6px}',
    '.fh-tier{display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:8px;background:#2c251e}',
    '.fh-tier .fh-line>b{width:104px;flex:none}.fh-tier .fh-line .ex-two>*{white-space:normal}',
    '.fh-say{flex:1;min-width:0}.fh-tier .fh-line>.ex-pill{min-width:64px;text-align:center}',
    '.fh-robots{gap:10px}',
    // Settings
    '.fh-set{display:flex;flex-direction:column;gap:8px;width:100%;max-width:900px;margin:0 auto;padding-bottom:12px}',
    '.fh-set>*{flex:none}.fh-set>.ex-h{margin-top:10px}',
    '.fh-key{padding:4px 10px;border-radius:7px;background:#40372d;font-weight:700;white-space:nowrap}',
    '.fh-foot b{padding:1px 7px;border-radius:5px;background:#40372d;color:#f4efe6}'
  ].join('\n');

  function build() {
    if (ui && document.body.contains(ui.root)) return;

    var root = el('div', 'ex-ui ex-mask');

    root.id = 'fh-root';
    root.style.display = 'none';
    ui = {
      root: root, win: el('div', 'ex-win fh-win unity-interactive'), sub: el('div', 'ex-sub'), rot: el('div', 'ex-fig fh-rot'), need: el('div', 'ex-fig fh-need'),
      tabs: el('div', 'ex-tabs fh-tabs'), body: el('div', 'ex-cols'), status: el('div', 'ex-say'), tendKey: el('b', '', GAME_TEND_KEY), tendSay: el('span'),
      openKey: el('b'), openSay: el('span'), words: [], seenWords: null, pages: {}, cards: {}
    };
    ui.away = put(el('div', 'fh-away'), ui.awaySay = el('div', 'ex-note'));
    put(ui.rot, ui.rotCount = el('b'), word(el('span'), 'rotSoon'));
    put(ui.need, ui.needSay = el('span'));

    put(ui.win,
      put(el('div', 'ex-head'), put(el('div', 'ex-logo'), svg(SPROUT_PATH)), put(el('div'), el('div', 'ex-title', 'Farm Hub'), ui.sub), el('div', 'ex-gap'), ui.rot, ui.need, ui.tabs, act(el('button', 'ex-x', 'X'), 'close')),
      ui.body,
      put(el('div', 'ex-foot fh-foot'), ui.status, ui.tendKey, ui.tendSay, ui.openKey, ui.openSay, word(el('span'), 'escClose')));
    root.appendChild(ui.win);
    document.body.appendChild(root);

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('focusin', onFocus);
    root.addEventListener('focusout', onBlur);
    root.addEventListener('keydown', onKey);
    // Clicks inside the window must not reach the game pages underneath; the mask itself closes nothing on purpose.
    root.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    // Error events do not bubble, so they are caught on the way down.
    root.addEventListener('error', onBrokenPicture, true);

    if (etk) dressWindow();
  }

  // Drawn at the player's UI size, once per window. The full-screen mask always fills the screen, so the window on it
  // is what must fit. A window made before the Toolkit's page API is there is dressed when the API arrives.
  function dressWindow() {
    look().dress(document);
    etk.addStyle(document, 'fh-style', CSS);
    etk.size(ui.root, { mod: UI_SIZE_NAME, fit: ui.win });
  }

  function onClick(e) {
    var target = e.target.closest('[data-act]');

    if (!target) return;

    e.stopPropagation();

    if (target.disabled) return;

    var action = target.getAttribute('data-act');
    var args = target.getAttribute('data-args');
    var armKey = action + '|' + (args || '');

    if (CONFIRMED[action] && state.armed !== armKey) {
      state.armed = armKey;
      render();

      return;
    }

    var wasArmed = state.armed !== '';

    state.armed = '';

    if (LOCAL[action]) {
      LOCAL[action](args);

      return;
    }

    if (wasArmed) render();

    // Shutting the window gets no status line back, so it must not hold the buttons busy.
    if (action === 'close') {
      send(action);

      return;
    }

    sendAction(args ? action + '|' + args : action);
  }

  // Text boxes: typing pauses the game's keys.
  function onFocus(e) {
    if (!isTextBox(e.target)) return;

    state.typing = e.target;
    send('focus|1');
  }

  function onBlur(e) {
    if (!isTextBox(e.target)) return;

    state.typing = null;
    send('focus|0');
  }

  function onKey(e) {
    if (e.key === 'Escape' && isTextBox(e.target) && e.target.blur) e.target.blur();
  }

  function onInput(e) {
    var field = e.target.getAttribute && e.target.getAttribute('data-field');

    if (field === 'name' && state.draft) {
      state.draft.name = e.target.value;
      drawDirty();
    } else if (field === 'potsearch') {
      state.potSearch = e.target.value;
      showPots(state.show);
    } else if (field === 'addsearch') {
      state.addSearch = e.target.value;
      drawSeedPicker();
    } else if (field === 'cropsearch') {
      state.cropSearch = e.target.value;
      drawCropPicker();
    }
  }

  function isTextBox(node) {
    return !!node && node.tagName === 'INPUT';
  }

  // ---------- data ----------

  function catalog(data) {
    cat = { kinds: {}, crops: {}, seeds: {}, ferts: {}, seedList: [], fertList: [], cropList: [], caps: [] };

    ((data && data.kinds) || []).forEach(function (k) {
      cat.kinds[k.id] = k;

      if (cat.caps.indexOf(k.cap) < 0) cat.caps.push(k.cap);
    });
    ((data && data.crops) || []).forEach(function (c) { cat.crops[c.id] = c; cat.cropList.push(c); });
    ((data && data.seeds) || []).forEach(function (s) { cat.seeds[s.id] = s; cat.seedList.push(s); });
    ((data && data.ferts) || []).forEach(function (f) { cat.ferts[f.id] = f; cat.fertList.push(f); });
    cat.caps.sort(function (a, b) { return a - b; });
    // In name order once, so no picker has to sort by name again.
    cat.seedList.sort(byName);
    cat.cropList.sort(byName);
    catSeq++;

    if (state.isOpen) render();
  }

  function kindOf(id) { return cat.kinds[id] || { id: id, name: '#' + id, cap: 1, light: 0, heat: 0, power: false, faster: 0 }; }

  function cropOf(id) { return cat.crops[id] || { id: id, name: '#' + id, size: 1, grow: 0, harvest: 0, feed: false }; }

  function seedOf(id) { return cat.seeds[id] || { id: id, name: '#' + id, plant: 0 }; }

  function fertOf(id) { return cat.ferts[id] || { id: id, name: '#' + id, speed: 0 }; }

  function cropOfSeed(id) { return cropOf(seedOf(id).plant); }

  function presets() { return state.data.presets || []; }

  function presetById(id) { return find(presets(), function (p) { return p.id === id; }); }

  function owned(itemId) { return (state.data.owned || {})[itemId] || 0; }

  function pots() { return state.data.pots || []; }

  function potById(id) { return find(pots(), function (p) { return p.id === id; }); }

  function robots() { return state.data.robots || []; }

  function settings() { return state.data.settings || {}; }

  function find(list, test) {
    for (var i = 0; i < list.length; i++) {
      if (test(list[i])) return list[i];
    }

    return null;
  }

  function byName(a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; }

  // Hours as the window shows them: one decimal under ten hours, whole hours above.
  function hours(h) {
    return say('hours', h < 10 ? Math.round(h * 10) / 10 : Math.round(h));
  }

  function sizeName(cap) {
    return SIZE_WORD[cap] ? say(SIZE_WORD[cap]) : say('tierCap', cap);
  }

  function perPot(seedId, cap) {
    var size = cropOfSeed(seedId).size || 1;

    return size > cap ? 0 : Math.floor(cap / size);
  }

  // How many pots of a size a seed step can still fill: the seeds above its keep count, a pot's worth at a time.
  function plantings(step, cap) {
    var each = perPot(step.item, cap);

    return each ? Math.floor(Math.max(0, owned(step.item) - step.keep) / each) : 0;
  }

  function firstPlantable(steps, cap) {
    return find(steps, function (s) { return plantings(s, cap) > 0; });
  }

  function stepsOf(preset, cap) {
    return preset && preset.seeds && preset.seeds[cap] || [];
  }

  // A full pot of the crop with this fertilizer and no other bonus.
  function growHours(crop, speed) {
    return crop.grow / (1 + (speed || 0));
  }

  function potName(pot) {
    return pot.plant ? cropOf(pot.plant).name : kindOf(pot.kind).name;
  }

  function roomName(pot) {
    return pot.room || say('otherRoom');
  }

  function roomTitle(pot) {
    return roomName(pot) + ' \u00b7 ' + say('floor', pot.floor);
  }

  function isDead(pot) {
    return pot.state === 'withered' || pot.state === 'poor';
  }

  // Anything the player must walk over for besides a harvest: a dead crop, pests, weeds, water, a bad spot.
  function needsCare(pot) {
    return (!!pot.chore && pot.chore !== 'harvest') || (pot.problems || []).length > 0 || isDead(pot);
  }

  function needsYou(pot) {
    return !!pot.chore || !!pot.rotSoon || needsCare(pot);
  }

  // Lower is sooner: rotting crops, dead crops, ripe ones by how long they keep, other chores, then growing ones by
  // how long they have left.
  function urgency(pot) {
    if (pot.rotSoon) return [0, pot.rotIn || 0];
    if (isDead(pot)) return [1, 0];
    if (pot.state === 'ripe') return [2, pot.rotIn == null ? 1e6 : pot.rotIn];
    if (needsCare(pot)) return [3, 0];
    if (pot.state === 'growing') return [4, pot.ripeIn == null ? 1e6 : pot.ripeIn];

    return [5, 0];
  }

  // Up to a few distinct names, then how many more.
  function names(list) {
    var seen = [];

    list.forEach(function (n) {
      if (n && seen.indexOf(n) < 0) seen.push(n);
    });

    return seen.slice(0, MAX_NAMES).join(say('listComma')) + (seen.length > MAX_NAMES ? ' +' + (seen.length - MAX_NAMES) : '');
  }

  function distinct(items) {
    var seen = {};

    return items.filter(function (item) { return seen[item.id] ? false : seen[item.id] = true; });
  }

  // ---------- frame ----------

  // Every part writes only what changed, so a refresh never loses the cursor, a scroll position or a half-typed word.
  function render() {
    if (!ui || !state.isOpen) return;

    if (ui.seenWords !== words()) {
      ui.seenWords = words();
      drawWords();
    }

    var name = state.tab === 'settings' ? 'settings' : !state.data.ready ? 'away' : state.tab;

    drawHead();
    drawTabs();
    drawKeys();

    if (name === 'away') {
      write(ui.awaySay, state.data.note);
      swap(ui.body, ui.away);

      return;
    }

    if (!ui.pages[name]) {
      ui.pages[name] = PAGES[name].build();
      drawWords();
    }

    swap(ui.body, ui.pages[name]);
    PAGES[name].draw();
  }

  function drawHead() {
    var isReady = !!state.data.ready;
    var need = 0;
    var rot = 0;

    if (isReady) {
      pots().forEach(function (p) {
        if (needsYou(p)) need++;
        if (p.rotSoon) rot++;
      });
    }

    write(ui.sub, isReady ? sayN('nPots', pots().length) : '');
    look().show(ui.rot, rot > 0);
    write(ui.rotCount, rot);
    look().show(ui.need, need > 0);
    write(ui.needSay, sayN('cNeed', need));
  }

  function drawTabs() {
    look().list(ui.tabs, TABS, function (tab) { return tab; }, function (tab) {
      var node = act(el('button'), 'tab', tab);

      node.fhSay = node.appendChild(el('span'));
      node.fhCount = node.appendChild(el('b', 'bad'));

      return node;
    }, function (node, tab) {
      look().cls(node, 'ex-tab' + (state.tab === tab ? ' on' : ''));
      write(node.fhSay, say(TAB_WORD[tab]));
      write(node.fhCount, tab === 'pots' && state.badge > 0 ? state.badge : '');
    });
  }

  // The footer names the game's Tend Garden key, unless Farm Hub's own key is the same one, and the window's key.
  function drawKeys() {
    drawKey(ui.tendKey, ui.tendSay, state.key === GAME_TEND_KEY ? '' : GAME_TEND_KEY, 'keyTend');
    drawKey(ui.openKey, ui.openSay, state.key, 'keyThis');
  }

  function drawKey(key, label, name, does) {
    look().show(key, !!name);
    look().show(label, !!name);
    write(key, name);
    write(label, say(does));
  }

  function pickTab(tab) {
    if (TABS.indexOf(tab) < 0) return;

    state.tab = tab;
    render();
  }

  // ---------- Pots tab ----------

  function buildPots() {
    var left = el('div', 'ex-side fh-left');
    var main = el('div', 'ex-main');
    var right = el('div', 'ex-det fh-right');

    ui.shows = el('div', 'ex-chips');
    ui.todoHead = heading('needsYou');
    ui.fine = word(el('div', 'ex-note'), 'allFine');
    ui.todos = el('div');
    ui.noneSoon = word(el('div', 'ex-note'), 'nothingSoon');
    ui.soon = el('div');
    ui.tendAll = act(el('button', 'ex-go'), 'tendall');
    ui.plantAll = act(el('button', 'ex-btn'), 'plantall');
    ui.fertAll = act(el('button', 'ex-btn'), 'fertall');
    put(left, ui.shows,
      put(el('div', 'ex-scroll'), ui.todoHead, ui.fine, ui.todos, heading('comingUp'), ui.noneSoon, ui.soon),
      put(el('div', 'fh-pad'), ui.tendAll, word(el('div', 'ex-soft'), 'tendNote'), put(el('div', 'fh-wrap'), ui.plantAll, ui.fertAll)));

    ui.potSearch = textBox('potsearch', 'findPot');
    ui.potNote = el('div', 'ex-note');
    ui.potList = el('div', 'ex-scroll');
    put(main, put(el('div', 'ex-find'), ui.potSearch), ui.potNote, ui.potList);
    ui.morePots = look().grow(ui.potList, function () {
      if (!state.isOpen || state.potRows >= ui.potCount) return;

      state.potRows += POT_STEP;
      drawPotList();
    });

    ui.detail = buildDetail(right);

    ui.jobs = left;

    return put(el('div', 'fh-page'), left, main, right);
  }

  function drawPots() {
    var all = pots();
    var counts = {};
    var buckets = {};
    var jobs = 0;

    SHOWS.concat(TODOS).forEach(function (s) { buckets[s[0]] = []; });
    all.forEach(function (pot) {
      SHOWS.concat(TODOS).forEach(function (s) {
        if (shows(pot, s[0])) buckets[s[0]].push(pot);
      });
    });
    SHOWS.concat(TODOS).forEach(function (s) { counts[s[0]] = buckets[s[0]].length; });
    jobs = counts.harvest + counts.care + counts.spot;

    // A job that is done leaves the list, and its filter goes with it.
    if (state.show !== 'all' && !counts[state.show] && isTodo(state.show)) state.show = counts.needs ? 'needs' : 'all';

    var waiting = TODOS.filter(function (todo) { return counts[todo[0]]; });

    drawChoices(ui.shows, 'show', SHOWS.map(function (s) { return { args: s[0], label: say(s[1]), count: counts[s[0]], isOn: state.show === s[0] }; }));
    write(ui.todoHead.fhCount, jobs ? sayN('nJobs', jobs) : '');
    look().show(ui.jobs, all.length > 0);
    look().show(ui.fine, !waiting.length && all.length > 0);
    look().list(ui.todos, waiting, function (todo) { return todo[0]; }, makeTodo, function (row, todo) { drawTodo(row, todo, buckets[todo[0]]); });
    drawSoon(all);
    write(ui.tendAll, say('tendAll', jobs + counts.plant + counts.fert));
    write(ui.plantAll, say('plantAll', counts.plant));
    write(ui.fertAll, say('fertAll', counts.fert));
    look().off(ui.tendAll, !(jobs + counts.plant + counts.fert));
    look().off(ui.plantAll, !counts.plant);
    look().off(ui.fertAll, !counts.fert);
    drawPotList();
    drawDetail();
  }

  function isTodo(show) {
    return TODOS.some(function (todo) { return todo[0] === show; });
  }

  function shows(pot, show) {
    switch (show) {
      case 'needs':
        return needsYou(pot);
      case 'empty':
        return pot.state === 'empty';
      case 'growing':
        return pot.state === 'growing';
      case 'ripe':
        return pot.state === 'ripe';
      case 'harvest':
        return pot.chore === 'harvest';
      case 'care':
        return !!pot.chore && pot.chore !== 'harvest';
      case 'spot':
        return !pot.chore && (pot.problems || []).length > 0;
      case 'plant':
        return !!(pot.canPlant && pot.next);
      case 'fert':
        return pot.nextFert > 0;
      default:
        return true;
    }
  }

  function makeTodo(todo) {
    var row = act(el('div'), 'show', todo[0]);
    var bits = row.fhBits = { count: el('b'), title: el('b'), sub: el('small'), pics: el('span', 'fh-pics') };

    return put(row, bits.count, put(el('div', 'ex-two'), bits.title, bits.sub), bits.pics);
  }

  // What each job is about: the crops to harvest, the chores to do, what is wrong with the spot, the seeds to plant or
  // the fertilizers to use.
  function drawTodo(row, todo, list) {
    var bits = row.fhBits;
    var name = todo[0];
    var items = distinct(name === 'fert' ? list.map(function (p) { return fertOf(p.nextFert); })
      : name === 'plant' ? list.map(function (p) { return cropOfSeed(p.next.seed); })
      : list.filter(function (p) { return p.plant; }).map(function (p) { return cropOf(p.plant); }));
    var says = name === 'care' ? list.map(function (p) { return say(CHORE_WORD[p.chore]); })
      : name === 'spot' ? list.reduce(function (all, p) { return all.concat(p.problems.map(problemName)); }, [])
      : items.map(function (item) { return item.name; });

    look().cls(row, 'ex-row act fh-todo' + (state.show === name ? ' on' : ''));
    write(bits.count, list.length);
    look().cls(bits.count, name === 'harvest' && list.some(function (p) { return p.rotSoon; }) ? 'ex-bad' : todo[2]);
    write(bits.title, say(todo[1]));
    write(bits.sub, names(says));
    drawPics(bits.pics, items.slice(0, 3), 'p22');
  }

  function problemName(problem) {
    return say(PROBLEM_WORD[problem] || problem);
  }

  // What ripens or rots in the next two days, soonest first. A row picks its pot.
  function drawSoon(all) {
    var events = [];

    all.forEach(function (pot) {
      var isRot = pot.state === 'ripe';
      var at = isRot ? pot.rotIn : pot.state === 'growing' ? pot.ripeIn : null;

      if (at != null && at <= FORECAST_HOURS) events.push({ id: pot.id, pot: pot, at: at, isRot: isRot });
    });
    events.sort(function (a, b) { return a.at - b.at; });
    look().show(ui.noneSoon, !events.length);
    look().list(ui.soon, events.slice(0, MAX_COMING), idOf, function () {
      var row = el('div', 'ex-row act');
      var bits = row.fhBits = { pic: pic('p32'), name: el('b'), room: el('small'), at: el('b'), does: el('span') };

      return put(row, bits.pic, put(el('div', 'ex-two'), bits.name, bits.room), put(el('div', 'fh-when'), bits.at, bits.does));
    }, function (row, e) {
      var bits = row.fhBits;

      act(row, 'pickat', e.id);
      drawPic(bits.pic, cropOf(e.pot.plant));
      write(bits.name, potName(e.pot));
      write(bits.room, roomTitle(e.pot));
      write(bits.at, say('inHours', hours(e.at)));
      drawPill(bits.does, say(e.isRot ? 'rotsPill' : 'readyPill'), e.isRot ? 'bad' : 'good');
    });
  }

  // A press on a job that is on already turns it off.
  function toggleShow(show) {
    showPots(state.show === show ? 'all' : show);
  }

  function showPots(show) {
    state.show = show;
    state.potRows = POT_STEP;

    if (ui.potList) ui.potList.scrollTop = 0;

    render();
  }

  function matchesSearch(pot, query) {
    if (!query) return true;

    return [potName(pot), kindOf(pot.kind).name, roomName(pot)].some(function (w) { return String(w).toLowerCase().indexOf(query) >= 0; });
  }

  // Rooms keep the order the plugin sends (floor, then room), so they read as the house does. Inside a room the pots
  // that need the player soonest come first.
  function potGroups() {
    var query = state.potSearch.trim().toLowerCase();
    var byKey = {};
    var groups = [];

    ui.potCount = 0;
    pots().forEach(function (pot, i) {
      var key = pot.floor + '|' + pot.area;
      var group = byKey[key];

      if (!group) groups.push(group = byKey[key] = { key: key, first: pot, pots: [], plant: [], fert: [], preset: '' });
      // The room's preset is the one its pots fall back to, so a pot with its own pick does not speak for the room.
      if (!group.preset && pot.from !== 'pot') group.preset = pot.preset;
      if (pot.canPlant && pot.next && !pot.pending) group.plant.push(pot.id);
      if (pot.nextFert > 0 && !pot.pending) group.fert.push(pot.id);
      if (!shows(pot, state.show) || !matchesSearch(pot, query)) return;

      group.pots.push({ id: pot.id, pot: pot, rank: urgency(pot), i: i });
      ui.potCount++;
    });
    groups = groups.filter(function (group) { return group.pots.length; });
    groups.forEach(function (group) {
      group.pots.sort(function (a, b) { return a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.i - b.i; });
    });

    return groups;
  }

  function drawPotList() {
    var groups = potGroups();
    var left = state.potRows;
    var shown = [];

    groups.forEach(function (group) {
      if (left <= 0) return;

      shown.push({ key: group.key, first: group.first, preset: group.preset, plant: group.plant, fert: group.fert, count: group.pots.length, pots: group.pots.slice(0, left) });
      left -= group.pots.length;
    });

    ui.firstShown = groups.length ? groups[0].pots[0].id : '';
    ui.picked = pickedId();
    ui.cards = {};
    fill(ui.potSearch, state.potSearch);
    look().show(ui.potNote, !ui.potCount);
    write(ui.potNote, ui.potCount ? '' : say(!pots().length ? 'empty' : state.show === 'needs' && !state.potSearch.trim() ? 'allFine' : 'noMatch'));
    look().show(ui.potList, ui.potCount > 0);
    look().list(ui.potList, shown, function (group) { return group.key; }, makeGroup, drawGroup);

    if (state.potRows < ui.potCount) ui.morePots.again();
  }

  function makeGroup() {
    var node = el('div', 'fh-grp');
    var bits = node.fhBits = {
      room: el('b'), floor: el('em'), here: el('span', 'ex-pill warn'), plant: el('button', 'ex-btn'), fert: el('button', 'ex-btn'), preset: el('button', 'ex-chip'), grid: el('div', 'fh-grid')
    };

    return put(node, put(el('div', 'ex-h'), bits.room, bits.floor, bits.here, el('span', 'ex-gap'), bits.plant, bits.fert, bits.preset), bits.grid);
  }

  function drawGroup(node, group) {
    var bits = node.fhBits;
    var isHere = group.first.floor === state.data.floor;
    var preset = presetById(group.preset);

    write(bits.room, roomName(group.first));
    write(bits.floor, say('floor', group.first.floor) + ' \u00b7 ' + sayN('nPots', group.count));
    look().show(bits.here, isHere);
    write(bits.here, isHere ? say('here') : '');
    offer(write(bits.plant, say('plantAll', group.plant.length)), group.plant.length > 0, 'plant', group.plant.join(','));
    offer(write(bits.fert, say('fertAll', group.fert.length)), group.fert.length > 0, 'fert', group.fert.join(','));
    offer(write(bits.preset, preset ? preset.name : ''), !!preset, 'editpreset', preset && preset.id);
    look().list(bits.grid, group.pots, idOf, makeCard, function (card, row) { drawCard(card, row.pot); });
  }

  function makeCard() {
    var card = el('div');
    var bits = card.fhBits = {
      pic: pic('p46'), name: el('b'), kind: el('small'), state: el('span'), bar: put(el('div', 'ex-bar'), el('i')),
      item: pic('p22'), says: el('span'), fert: pic('p22'), plant: el('button', 'ex-btn'), marks: el('div', 'fh-marks')
    };

    return put(card, put(el('div', 'fh-top'), bits.pic, put(el('div', 'ex-two'), bits.name, bits.kind), bits.state), bits.bar,
      put(el('div', 'fh-low'), bits.item, bits.says, bits.fert, bits.plant), bits.marks);
  }

  // Everything a card shows except its clocks, which move all the time.
  function cardKey(pot) {
    return [pot.kind, pot.plant, pot.state, (pot.problems || []).join(), pot.chore, pot.rotSoon, pot.fert, pot.pending, pot.robot, pot.powered, pot.canPlant,
      pot.next ? pot.next.seed + 'x' + pot.next.count : '', catSeq, wordsKey()].join('|');
  }

  // Only the clocks are written on a card whose pot looks the same as last time.
  function drawCard(card, pot) {
    var key = cardKey(pot);
    var bits = card.fhBits;

    ui.cards[pot.id] = card;
    look().cls(card, 'ex-card act fh-pot' + (pot.id === ui.picked ? ' on' : ''));
    drawClock(bits, pot);

    if (card.fhKey === key) return;

    card.fhKey = key;
    act(card, 'pick', pot.id);

    var kind = kindOf(pot.kind);
    var next = pot.canPlant && pot.next ? seedOf(pot.next.seed) : null;

    drawPic(bits.pic, pot.plant ? cropOf(pot.plant) : kind);
    write(bits.name, pot.plant ? cropOf(pot.plant).name : say('stEmpty'));
    write(bits.kind, kind.name);
    drawStatePill(bits.state, pot);
    look().show(bits.item, !!next);

    if (next) drawPic(bits.item, next);

    look().show(bits.fert, pot.fert > 0);

    if (pot.fert) drawPic(bits.fert, fertOf(pot.fert));

    offer(write(bits.plant, say('plant')), pot.state === 'empty' && !!pot.canPlant, 'plant', pot.id, !pot.pending);
    drawPills(bits.marks, marksOf(pot));
  }

  function drawClock(bits, pot) {
    var isGrowing = pot.state === 'growing';

    look().show(bits.bar, isGrowing);
    look().bar(bits.bar, isGrowing ? (pot.progress || 0) / 100 : 0);
    write(bits.says, isGrowing ? growingWords(pot) : pot.state === 'ripe' ? ripeWords(pot) : pot.state === 'empty' ? nextWords(pot) : '');
    look().cls(bits.says, pot.state === 'ripe' ? (pot.rotSoon ? 'ex-bad' : 'ex-good') : pot.state === 'empty' && pot.canPlant && !pot.next ? 'ex-bad' : '');
  }

  function growingWords(pot) {
    return pot.ripeIn != null ? say('toRipe', hours(pot.ripeIn)) : pot.progress + '%';
  }

  function ripeWords(pot) {
    return pot.rotIn != null ? say('beforeRot', hours(pot.rotIn)) : say('noRot');
  }

  function nextWords(pot) {
    if (!pot.canPlant) return '';

    return pot.next ? say('nextShort', cropOfSeed(pot.next.seed).name, pot.next.count) : say('nextNone');
  }

  function marksOf(pot) {
    // A problem the chore beside the pot's name is about, like Water for a dry pot, isn't said twice.
    var marks = (pot.problems || []).filter(function (p) { return CHORE_FIXES[pot.chore] !== p; }).map(function (p) { return [problemName(p), 'warn']; });

    if (!pot.powered) marks.push([say('unpowered'), 'bad']);
    if (pot.robot) marks.push([say('robot'), '']);
    if (pot.pending) marks.push([say('queued'), 'good']);

    return marks;
  }

  function drawStatePill(node, pot) {
    if (pot.rotSoon) drawPill(node, say('rotSoon'), 'bad');
    else if (isDead(pot)) drawPill(node, say(STATE_WORD[pot.state]), 'bad');
    else if (pot.chore && pot.chore !== 'harvest') drawPill(node, say(CHORE_WORD[pot.chore]), 'warn');
    else drawPill(node, say(STATE_WORD[pot.state] || pot.state), pot.state === 'ripe' ? 'good' : '');
  }

  // ----- The picked pot -----

  // The pot the player clicked while it is still there, else the first one in the list.
  function pickedId() {
    return potById(state.sel) ? state.sel : ui.firstShown || '';
  }

  // Picking only touches the two cards involved and the side beside them.
  function pickPot(id) {
    state.sel = id;

    var before = ui.cards[ui.picked];

    ui.picked = pickedId();

    if (before) look().cls(before, 'ex-card act fh-pot');
    if (ui.cards[ui.picked]) look().cls(ui.cards[ui.picked], 'ex-card act fh-pot on');

    drawDetail();
  }

  // Picks a pot the list may not show yet: a filter that hides it goes, and rows are added until its card is there.
  function gotoPot(id) {
    var pot = potById(id);

    if (!pot) return;

    state.sel = id;
    state.tab = 'pots';

    if (!shows(pot, state.show) || !matchesSearch(pot, state.potSearch.trim().toLowerCase())) {
      state.show = 'all';
      state.potSearch = '';
    }

    render();

    while (!ui.cards[id] && state.potRows < ui.potCount) {
      state.potRows += POT_STEP;
      drawPotList();
    }

    if (ui.cards[id] && ui.cards[id].scrollIntoView) ui.cards[id].scrollIntoView({ block: 'nearest' });
  }

  function buildDetail(right) {
    var d = {
      right: right, scroll: el('div', 'ex-scroll'), icon: pic('p60'), name: el('div', 'ex-name'), kind: el('div', 'ex-soft'), room: el('div', 'ex-soft'),
      state: el('span'), marks: el('span', 'fh-marks'), bar: put(el('div', 'ex-bar'), el('i')), grown: valueRow('grown'), ripeIn: valueRow('ripeIn'), rotIn: valueRow('rotIn'),
      fert: valueRow('fertWord'), nextFert: valueRow('fertNext'), growTime: valueRow('colTime'), keeps: valueRow('keepsFor'), size: valueRow('size'), bonus: valueRow('bonus'), power: valueRow('power'),
      presetName: el('b'), presetFrom: el('span', 'ex-soft'), presets: el('div', 'fh-wrap'), noSave: word(el('div', 'ex-soft'), 'noSaveYet'), toPreset: word(el('button', 'ex-btn'), 'editPreset'),
      noOrder: el('div', 'ex-soft'), order: el('div', 'fh-order'), orderNote: word(el('div', 'ex-soft'), 'plantNote'),
      main: el('button', 'ex-go'), plant: word(el('button', 'ex-btn'), 'plant'), feed: word(el('button', 'ex-btn'), 'fertilize')
    };

    d.grown.insertBefore(d.bar, d.grown.fhPic);
    d.body = put(el('div', 'fh-body'),
      put(el('div', 'ex-dtop'), put(el('div', 'ex-plate'), d.icon), put(el('div', 'fh-who'), d.name, d.kind, d.room)),
      put(el('div', 'fh-wrap'), d.state, d.marks),
      d.grown, d.ripeIn, d.rotIn, d.fert, d.nextFert, d.growTime, d.keeps, d.size, d.bonus, d.power,
      heading('thisPot'), put(el('div', 'fh-line'), d.presetName, d.presetFrom, el('span', 'ex-gap'), d.toPreset), d.presets, d.noSave,
      heading('nextPlanting'), d.noOrder, d.order, d.orderNote);
    d.scroll.appendChild(d.body);
    d.others = put(el('div', 'fh-wrap'), d.plant, d.feed);
    d.foot = put(el('div', 'fh-pad'), d.main, d.others);
    put(right, d.scroll, d.foot);

    return d;
  }

  function drawDetail() {
    var pot = potById(ui.picked);
    var d = ui.detail;

    look().show(d.right, !!pot);

    if (!pot) return;

    if (d.shownFor !== pot.id) {
      d.shownFor = pot.id;
      d.scroll.scrollTop = 0;
    }

    var kind = kindOf(pot.kind);
    var crop = pot.plant ? cropOf(pot.plant) : null;
    var canFeed = pot.nextFert > 0;
    var bonus = [];

    if (kind.light) bonus.push(say('light', kind.light));
    if (kind.heat) bonus.push(say('heat', kind.heat));
    if (kind.faster) bonus.push(say('faster', Math.round(kind.faster * 100)));

    drawPic(d.icon, crop || kind);
    write(d.name, crop ? crop.name : say('stEmpty'));
    write(d.kind, kind.name);
    write(d.room, roomTitle(pot));
    drawStatePill(d.state, pot);
    drawPills(d.marks, marksOf(pot));
    drawValue(d.grown, pot.state === 'growing' ? pot.progress + '%' : '');
    look().bar(d.bar, (pot.progress || 0) / 100);
    drawValue(d.ripeIn, pot.state === 'growing' && pot.ripeIn != null ? hours(pot.ripeIn) : '');
    drawValue(d.rotIn, pot.state === 'ripe' ? (pot.rotIn != null ? hours(pot.rotIn) : say('noRot')) : '', null, pot.rotSoon ? 'ex-bad' : '');
    drawValue(d.fert, pot.state === 'empty' ? '' : pot.fert ? fertOf(pot.fert).name : say('noFert'), pot.fert ? fertOf(pot.fert) : null);
    drawValue(d.nextFert, canFeed ? fertOf(pot.nextFert).name : '', canFeed ? fertOf(pot.nextFert) : null);
    drawValue(d.growTime, crop && crop.grow ? hours(crop.grow) : '');
    drawValue(d.keeps, crop && crop.harvest && pot.state === 'growing' ? hours(crop.harvest) : '');
    drawValue(d.size, sizeName(kind.cap));
    drawValue(d.bonus, bonus.length ? bonus.join(say('listComma')) : say('none'));
    drawValue(d.power, kind.power ? say(pot.powered ? 'ok' : 'unpowered') : '', null, pot.powered ? '' : 'ex-bad');
    drawPotPreset(d, pot);
    drawOrder(d, pot, kind);

    offer(write(d.main, pot.chore ? say(CHORE_WORD[pot.chore]) : ''), !!pot.chore, 'tend', pot.id, !pot.pending);
    offer(d.plant, !!pot.canPlant, 'plant', pot.id, !pot.pending);
    offer(d.feed, canFeed, 'fert', pot.id, !pot.pending);
    look().show(d.others, !!pot.canPlant || canFeed);
    look().show(d.foot, !!pot.chore || !!pot.canPlant || canFeed);
  }

  // The pot's preset, where it comes from, and a pick of its own.
  function drawPotPreset(d, pot) {
    var preset = presetById(pot.preset);
    var isOwn = pot.from === 'pot';

    write(d.presetName, preset ? preset.name : say('none'));
    write(d.presetFrom, preset ? say(FROM_WORD[pot.from] || 'fromAll') : '');
    offer(d.toPreset, !!preset, 'editpreset', preset && preset.id);
    drawChoices(d.presets, 'assign', [{ args: '|' + pot.id, label: say('useDefault'), isOn: !isOwn }].concat(presets().map(function (p) {
      return { args: p.id + '|' + pot.id, label: p.name, isOn: isOwn && p.id === pot.preset };
    })), !!state.data.saved);
    look().show(d.noSave, !state.data.saved);
  }

  // The seeds the pot's preset plants in a pot this size, in order, with what the player owns and which one is next.
  function drawOrder(d, pot, kind) {
    var preset = presetById(pot.preset);
    var steps = stepsOf(preset, kind.cap);
    var first = firstPlantable(steps, kind.cap);
    var nextSeed = pot.next ? pot.next.seed : first && first.item;

    look().show(d.noOrder, !steps.length);
    write(d.noOrder, steps.length ? '' : say(preset ? 'nextNone' : 'noPreset'));
    look().show(d.orderNote, steps.length > 0);
    look().list(d.order, steps, function (s) { return s.item; }, function () {
      var row = el('div');
      var bits = row.fhBits = { n: el('span', 'fh-num'), pic: pic('p22'), name: el('span'), keep: el('small'), next: el('span'), own: el('small') };

      return put(row, bits.n, bits.pic, bits.name, bits.keep, bits.next, bits.own);
    }, function (row, step, i) {
      var bits = row.fhBits;
      var isNext = step.item === nextSeed;
      var isOut = !plantings(step, kind.cap);

      look().cls(row, 'ex-row' + (isNext ? ' next' : isOut ? ' out' : ''));
      write(bits.n, i + 1);
      drawPic(bits.pic, seedOf(step.item));
      write(bits.name, cropOfSeed(step.item).name);
      write(bits.keep, step.keep ? say('keepN', step.keep) : '');
      drawPill(bits.next, isNext ? say('nextBadge') : '', 'good');
      write(bits.own, perPot(step.item, kind.cap) ? sayN('nSeeds', owned(step.item)) : say('tooBig'));
      look().cls(bits.own, isOut ? 'ex-bad' : '');
    });
  }

  // ---------- Planting presets tab ----------

  function buildPresets() {
    var list = el('div', 'ex-scroll');
    var side = el('div', 'fh-body');
    var main = el('div', 'ex-main');

    ui.presetCards = el('div');
    ui.newPreset = act(el('button', 'ex-btn'), 'newpreset');
    put(list, heading('presetsHead'), ui.presetCards, ui.newPreset, word(el('div', 'ex-soft'), 'usedNote'));
    ui.editor = buildEditor(main);

    ui.planHead = heading('willDo');
    ui.noUsers = word(el('div', 'ex-soft'), 'noPotsUse');
    ui.plan = el('div', 'fh-stack');
    ui.planNote = word(el('div', 'ex-soft'), 'planNote');
    ui.outs = el('div', 'fh-stack');
    ui.stockTop = el('div', 'fh-stock ex-soft');
    ui.stock = el('div');
    put(side, ui.planHead, ui.noUsers, ui.plan, ui.planNote, ui.outs, heading('stockHead'), ui.stockTop, ui.stock, word(el('div', 'ex-soft'), 'stockNote'));

    return put(el('div', 'fh-page'), put(el('div', 'ex-side fh-presets'), list), main, put(el('div', 'ex-det fh-right'), put(el('div', 'ex-scroll'), side)));
  }

  function drawPresets() {
    var used = {};

    syncDraft();
    pots().forEach(function (p) { used[p.preset] = (used[p.preset] || 0) + 1; });
    write(ui.newPreset, '+ ' + say('newPreset'));
    look().list(ui.presetCards, presets(), idOf, function () {
      var card = el('div');

      card.fhBits = { name: el('b'), uses: el('div', 'ex-soft'), count: el('div', 'ex-soft'), pics: el('div', 'fh-pics') };

      return put(card, card.fhBits.name, card.fhBits.uses, card.fhBits.count, card.fhBits.pics);
    }, function (card, p) {
      var bits = card.fhBits;

      look().cls(card, 'ex-card act' + (p.id === state.presetId ? ' on' : ''));
      act(card, 'preset', p.id);
      write(bits.name, p.name);
      write(bits.uses, (p.uses || []).length ? p.uses.map(useName).join(say('listComma')) : say('usedNowhere'));
      write(bits.count, sayN('nPots', used[p.id] || 0));
      drawPics(bits.pics, cropsOf(p).slice(0, 6), 'p22');
    });
    drawEditor();
    drawPlan();
    drawStock();
  }

  // The crops a preset plants, each once.
  function cropsOf(preset) {
    var crops = [];

    Object.keys(preset.seeds || {}).forEach(function (cap) {
      preset.seeds[cap].forEach(function (s) { crops.push(cropOfSeed(s.item)); });
    });

    return distinct(crops);
  }

  function useName(use) {
    if (use === 'all') return say('useAll');
    if (use.charAt(0) === 'f') return say('floor', use.substring(1));

    var room = find(state.data.rooms || [], function (r) { return 'a' + r.area === use; });

    return room ? room.name : use;
  }

  // The editor works on a copy, so a refresh from the game never throws away what the player is typing.
  function syncDraft() {
    if (state.pendingNewFrom) {
      var fresh = presets().filter(function (p) { return state.pendingNewFrom.indexOf(p.id) < 0; })[0];

      if (fresh) {
        state.pendingNewFrom = null;
        state.presetId = fresh.id;
        state.draft = null;
      }
    }

    if (state.draft && state.draftOf === state.presetId && (state.presetId === '' || presetById(state.presetId))) return;

    var source = presetById(state.presetId) || (state.presetId === '' && state.draft ? null : presets()[0]);

    if (!source) return;

    state.presetId = source.id;
    state.draft = copyPreset(source);
    state.draftOf = source.id;
  }

  function copyPreset(p) {
    var seeds = {};

    Object.keys(p.seeds || {}).forEach(function (cap) {
      seeds[cap] = p.seeds[cap].map(function (s) { return { item: s.item, keep: s.keep }; });
    });

    return {
      id: p.id, name: p.name, seeds: seeds, ferts: (p.ferts || []).slice(),
      perCrop: (p.perCrop || []).map(function (c) { return { plant: c.plant, order: c.order.slice(), whenOut: c.whenOut }; }),
      skipUnsuitable: p.skipUnsuitable, fertilize: p.fertilize, autoReplant: p.autoReplant, uses: (p.uses || []).slice()
    };
  }

  // Empty seed lists are not kept, so a pot size opened and left empty does not count as a change.
  function comparable(d) {
    var copy = JSON.parse(JSON.stringify(d));

    Object.keys(copy.seeds).forEach(function (cap) {
      if (!copy.seeds[cap].length) delete copy.seeds[cap];
    });
    copy.uses.sort();

    return JSON.stringify(copy);
  }

  function isDirty() {
    var saved = presetById(state.draftOf);

    return !saved || comparable(copyPreset(saved)) !== comparable(state.draft);
  }

  function buildEditor(main) {
    var e = {
      scroll: el('div', 'ex-scroll'), name: textBox('name', 'name'), save: word(act(el('button', 'ex-btn on'), 'savepreset'), 'save'), remove: el('button'), dirty: word(el('span', 'ex-pill warn'), 'unsaved'),
      uses: el('div', 'fh-wrap'), caps: el('div', 'fh-caps'), skip: act(el('button'), 'skip'), noFerts: word(el('div', 'ex-soft'), 'noFerts'), ferts: el('div', 'fh-stack'),
      fertAdds: el('div', 'fh-wrap'), addFert: word(el('div', 'ex-soft'), 'addFert'), crops: el('div', 'fh-stack'), addCrop: act(el('button'), 'cropopen'),
      cropPicker: makePicker('cropsearch'), fertilize: act(el('button'), 'fertilizeon'), replant: act(el('button'), 'autoreplant')
    };

    look().cls(e.name, 'ex-in');
    e.body = put(el('div', 'fh-edit'),
      heading('usedFor'), e.uses,
      heading('seedsBySize'), word(el('div', 'ex-soft'), 'seedNote'), e.caps, settingRow('skipUnsuitable', 'skipNote', e.skip),
      heading('ferts'), word(el('div', 'ex-soft'), 'fertNote'), e.noFerts, e.ferts, e.addFert, e.fertAdds,
      heading('perCrop'), word(el('div', 'ex-soft'), 'perCropNote'), e.crops, put(el('div', 'fh-wrap'), e.addCrop), e.cropPicker, settingRow('fertilizeOn', 'fertilizeNote', e.fertilize),
      heading('afterHarvest'), settingRow('autoReplant', 'autoNote', e.replant));
    e.scroll.appendChild(e.body);
    e.head = put(el('div', 'fh-named'), e.name, e.dirty, e.save, e.remove);
    put(main, e.head, e.scroll);

    return e;
  }

  // A search box with the matches under it.
  function makePicker(field) {
    var node = el('div', 'fh-stack');
    var input = el('input');

    input.setAttribute('data-field', field);
    node.fhInput = input;
    node.fhList = el('div', 'fh-stack fh-picker');
    node.fhNote = el('div', 'ex-soft');

    return put(node, put(el('div', 'ex-find fh-find'), input), node.fhList, node.fhNote);
  }

  function drawPicker(node, search, action, found) {
    var more = found.length - MAX_ADD;

    look().attr(node.fhInput, 'placeholder', say('search'));
    fill(node.fhInput, search);
    look().list(node.fhList, found.slice(0, MAX_ADD), function (f) { return f.args; }, function () {
      var row = el('div', 'ex-row act');

      row.fhBits = { pic: pic('p22'), name: el('span'), note: el('small') };

      return put(row, row.fhBits.pic, row.fhBits.name, row.fhBits.note);
    }, function (row, f) {
      act(row, action, f.args);
      drawPic(row.fhBits.pic, f.item);
      write(row.fhBits.name, f.name);
      write(row.fhBits.note, f.note());
    });
    look().show(node.fhNote, !found.length || more > 0);
    write(node.fhNote, !found.length ? say('nothingToAdd') : more > 0 ? say('more', more) : '');
  }

  function drawEditor() {
    var e = ui.editor;
    var d = state.draft;

    look().show(e.head, !!d);
    look().show(e.body, !!d);

    if (!d) return;

    if (e.shownFor !== d) {
      e.shownFor = d;
      e.scroll.scrollTop = 0;
      e.name.value = d.name;
    }

    var isSure = state.armed === 'deletepreset|' + d.id;
    var unused = cat.fertList.filter(function (f) { return d.ferts.indexOf(f.id) < 0; });

    fill(e.name, d.name);
    drawDirty();
    look().cls(e.remove, 'ex-btn danger' + (isSure ? ' on' : ''));
    offer(write(e.remove, say(isSure ? 'confirm' : 'delete')), !!d.id, 'deletepreset', d.id);
    drawChoices(e.uses, 'use', useChoices(d));
    look().list(e.caps, cat.caps, String, makeCap, drawCap);
    drawSwitch(e.skip, d.skipUnsuitable);
    look().show(e.noFerts, !d.ferts.length);
    look().list(e.ferts, d.ferts, String, makeFert, function (row, id, i) { drawFert(row, id, i, d.ferts.length); });
    look().show(e.addFert, unused.length > 0);
    drawChoices(e.fertAdds, 'fertadd', unused.map(function (f) { return { args: String(f.id), label: f.name, item: f }; }));
    look().list(e.crops, d.perCrop, function (c) { return c.plant; }, makeCrop, drawCrop);
    write(e.addCrop, say('addCrop'));
    look().cls(e.addCrop, 'ex-btn' + (state.isCropPicking ? ' on' : ''));
    look().show(e.cropPicker, state.isCropPicking);
    drawCropPicker();
    drawSwitch(e.fertilize, d.fertilize);
    drawSwitch(e.replant, d.autoReplant);
  }

  function drawDirty() {
    look().show(ui.editor.dirty, isDirty());
  }

  function useChoices(d) {
    var uses = [['all', say('useAll')]];

    (state.data.floors || []).forEach(function (f) { uses.push(['f' + f, say('floor', f)]); });
    (state.data.rooms || []).forEach(function (r) { uses.push(['a' + r.area, (r.name || say('otherRoom')) + ' \u00b7 ' + say('floor', r.floor)]); });

    return uses.map(function (use) { return { args: use[0], label: use[1], isOn: d.uses.indexOf(use[0]) >= 0 }; });
  }

  // One column per pot size, each with its own seed order and its own add button.
  function makeCap(cap) {
    var col = el('div', 'fh-cap');
    var bits = col.fhBits = { name: el('b'), steps: el('div', 'fh-stack'), add: act(el('button'), 'addopen', String(cap)), picker: makePicker('addsearch') };

    return put(col, bits.name, bits.steps, bits.add, bits.picker);
  }

  function drawCap(col, cap) {
    var bits = col.fhBits;
    var steps = stepsFor(cap);
    var next = firstPlantable(steps, cap);
    var isAdding = state.addCap === cap;

    write(bits.name, sizeName(cap));
    look().list(bits.steps, steps, function (s) { return s.item; }, makeStep, function (row, step, i) { drawStep(row, step, i, cap, steps.length, step === next); });
    write(bits.add, say('addSeed'));
    look().cls(bits.add, 'ex-btn' + (isAdding ? ' on' : ''));
    look().show(bits.picker, isAdding);

    if (!isAdding) return;

    ui.seedPicker = bits.picker;
    drawSeedPicker();
  }

  function stepsFor(cap) {
    var d = state.draft;

    if (!d.seeds[cap]) d.seeds[cap] = [];

    return d.seeds[cap];
  }

  function makeStep() {
    var row = el('div');
    var b = row.fhBits = {
      n: el('span', 'fh-num'), pic: pic('p32'), name: el('b'), info: el('small'), grow: el('small'), label: el('span', 'ex-soft'),
      less: el('button', 'ex-btn fh-move', '-'), keep: el('b'), more: el('button', 'ex-btn fh-move', '+'),
      up: el('button', 'ex-btn fh-move', '\u2191'), down: el('button', 'ex-btn fh-move', '\u2193'), del: el('button', 'ex-btn danger fh-move', '\u00d7')
    };

    return put(row, put(el('div', 'fh-line'), b.n, b.pic, put(el('div', 'ex-two'), b.name, b.info, b.grow)),
      put(el('div', 'fh-line fh-tools'), b.label, put(el('span', 'ex-step'), b.less, b.keep, b.more), el('span', 'ex-gap'), b.up, b.down, b.del));
  }

  function drawStep(row, step, i, cap, count, isNext) {
    var b = row.fhBits;
    var crop = cropOfSeed(step.item);
    var isShort = !plantings(step, cap);
    var args = cap + '|' + i;

    look().cls(row, 'fh-seed' + (isNext ? ' next' : isShort ? ' no' : ''));
    write(b.n, i + 1);
    drawPic(b.pic, seedOf(step.item));
    write(b.name, crop.name);
    write(b.info, perPot(step.item, cap) ? sayN('nSeeds', owned(step.item)) : say('tooBig'));
    look().cls(b.info, isShort ? 'ex-bad' : isNext ? 'ex-good' : '');
    write(b.grow, say('toRipe', hours(crop.grow)));
    write(b.label, say('keep'));
    write(b.keep, step.keep);
    press(b.less, 'keepless', args, step.keep > 0);
    press(b.more, 'keepmore', args, step.keep < MAX_KEEP);
    press(b.up, 'seedup', args, i > 0);
    press(b.down, 'seeddown', args, i < count - 1);
    press(b.del, 'seeddel', args, true);
  }

  function press(node, action, args, isEnabled) {
    look().off(node, !isEnabled);
    act(node, action, String(args));
  }

  // Every seed that fits the pot size. Without a search, only the ones the player owns.
  function drawSeedPicker() {
    var cap = state.addCap;

    if (!cap || !state.draft || !ui.seedPicker) return;

    var used = {};
    var query = state.addSearch.trim().toLowerCase();

    stepsFor(cap).forEach(function (s) { used[s.item] = true; });

    var found = cat.seedList.filter(function (s) {
      return !used[s.id] && perPot(s.id, cap) > 0 && (query ? s.name.toLowerCase().indexOf(query) >= 0 || cropOfSeed(s.id).name.toLowerCase().indexOf(query) >= 0 : owned(s.id) > 0);
    });

    drawPicker(ui.seedPicker, state.addSearch, 'seedadd', mostOwnedFirst(found).map(function (s) {
      return { args: cap + '|' + s.id, item: s, name: cropOfSeed(s.id).name, note: function () { return sayN('nSeeds', owned(s.id)); } };
    }));
  }

  function mostOwnedFirst(items) {
    return items.sort(function (a, b) { return owned(b.id) - owned(a.id) || byName(a, b); });
  }

  function makeFert() {
    var row = el('div', 'ex-row');
    var b = row.fhBits = {
      n: el('span', 'fh-num'), pic: pic('p22'), name: el('span', 'ex-gap'), own: el('small'),
      up: el('button', 'ex-btn fh-move', '\u2191'), down: el('button', 'ex-btn fh-move', '\u2193'), del: el('button', 'ex-btn danger fh-move', '\u00d7')
    };

    return put(row, b.n, b.pic, b.name, b.own, b.up, b.down, b.del);
  }

  function drawFert(row, id, i, count) {
    var b = row.fhBits;

    write(b.n, i + 1);
    drawPic(b.pic, fertOf(id));
    write(b.name, fertOf(id).name);
    write(b.own, say('owned', owned(id)));
    look().cls(b.own, owned(id) ? '' : 'ex-bad');
    press(b.up, 'fertup', i, i > 0);
    press(b.down, 'fertdown', i, i < count - 1);
    press(b.del, 'fertdel', i, true);
  }

  // A crop with its own fertilizer order: a button per fertilizer, numbered in order, what to do when none are left,
  // and the grow time with no fertilizer against the first one picked.
  function makeCrop() {
    var row = el('div', 'fh-crop');
    var b = row.fhBits = {
      pic: pic('p22'), name: el('b'), time: el('span', 'ex-soft'), faster: el('span', 'ex-good'), del: el('button', 'ex-btn danger fh-move', '\u00d7'),
      order: el('div', 'fh-wrap'), never: el('span'), outSay: el('span', 'ex-soft'), out: el('div', 'fh-wrap')
    };

    return put(row, put(el('div', 'fh-line'), b.pic, b.name, b.never, b.time, b.faster, b.del), b.order, put(el('div', 'fh-line'), b.outSay, b.out));
  }

  function drawCrop(row, entry) {
    var b = row.fhBits;
    var crop = cropOf(entry.plant);
    var isNone = entry.whenOut === 'none';

    drawPic(b.pic, crop);
    write(b.name, crop.name);
    drawPill(b.never, !entry.order.length && isNone ? say('never') : '', 'warn');
    write(b.time, hours(crop.grow));
    write(b.faster, entry.order.length ? '\u2192 ' + hours(growHours(crop, fertOf(entry.order[0]).speed)) : '');
    press(b.del, 'cropdel', entry.plant, true);
    drawChoices(b.order, 'cropfert', cat.fertList.map(function (f) {
      var at = entry.order.indexOf(f.id);

      return { args: entry.plant + '|' + f.id, label: (at >= 0 ? (at + 1) + '. ' : '') + f.name, isOn: at >= 0, item: f };
    }));
    write(b.outSay, say('colOut'));
    drawChoices(b.out, 'cropout', [['preset', 'woPreset'], ['none', 'woNone']].map(function (o) {
      return { args: entry.plant + '|' + o[0], label: say(o[1]), isOn: isNone === (o[0] === 'none') };
    }));
  }

  // The crops the preset plants. A search reaches every crop.
  function drawCropPicker() {
    if (!state.draft || !state.isCropPicking) return;

    var used = {};
    var query = state.cropSearch.trim().toLowerCase();

    state.draft.perCrop.forEach(function (c) { used[c.plant] = true; });

    var found = (query ? cat.cropList.filter(function (c) { return c.name.toLowerCase().indexOf(query) >= 0; }) : cropsOf(state.draft).sort(byName))
      .filter(function (c) { return !used[c.id]; });

    drawPicker(ui.editor.cropPicker, state.cropSearch, 'cropadd', found.map(function (c) {
      return { args: String(c.id), item: c, name: c.name, note: function () { return hours(c.grow); } };
    }));
  }

  // The preset in numbers. For each size: the pots using it, how many plantings the seeds above the Keep numbers still
  // give, and the crop that goes in next.
  function drawPlan() {
    var d = state.draft;
    var counts = {};
    var users = 0;
    var outs = [];
    var rows = [];

    look().show(ui.planHead, !!d);
    look().show(ui.planNote, !!d);

    if (d) {
      pots().forEach(function (p) {
        if (!d.id || p.preset !== d.id) return;

        var cap = kindOf(p.kind).cap;

        counts[cap] = (counts[cap] || 0) + 1;
        users++;
      });
      cat.caps.forEach(function (cap) {
        var steps = stepsOf(d, cap);
        var count = counts[cap] || 0;
        var next = firstPlantable(steps, cap);

        if (!steps.length && !count) return;

        steps.forEach(function (s) {
          if (perPot(s.item, cap) && !plantings(s, cap)) outs.push(seedOf(s.item));
        });
        rows.push({ cap: cap, count: count, left: steps.reduce(function (sum, s) { return sum + plantings(s, cap); }, 0), next: next && cropOfSeed(next.item) });
      });
    }

    look().show(ui.noUsers, !!d && !users);
    look().list(ui.plan, rows, function (r) { return r.cap; }, function () {
      var row = el('div', 'ex-row fh-plan');
      var bits = row.fhBits = { pic: pic('p32'), size: el('b'), pots: el('small'), left: el('small'), next: el('b'), grow: el('small'), verdict: el('span') };

      return put(row, bits.pic, put(el('span'), put(el('div', 'fh-planhead'), bits.size, bits.verdict), put(el('div'), bits.pots, bits.left), put(el('div', 'fh-then'), bits.next, bits.grow)));
    }, function (row, r) {
      var bits = row.fhBits;

      look().show(bits.pic, !!r.next);

      if (r.next) drawPic(bits.pic, r.next);

      write(bits.size, sizeName(r.cap));
      write(bits.pots, sayN('nPots', r.count));
      write(bits.left, sayN('plantingsLeft', r.left));
      write(bits.next, r.next ? r.next.name : say('nothingLeft'));
      look().cls(bits.next, r.next ? '' : 'ex-bad');
      write(bits.grow, r.next ? say('toRipe', hours(r.next.grow)) : '');
      drawPill(bits.verdict, !r.count ? '' : say(r.left >= 2 * r.count ? 'ok' : r.left ? 'low' : 'out'), r.left >= 2 * r.count ? 'good' : r.left ? 'warn' : 'bad');
    });
    look().list(ui.outs, distinct(outs), idOf, function () { return el('div', 'ex-warn'); }, function (node, seed) { write(node, say('seedOut', cropOfSeed(seed.id).name)); });
  }

  // Every seed the presets plant, fewest first, with how many pots of each size what the player owns would fill, then
  // the fertilizers the presets use.
  function drawStock() {
    var bySeed = {};
    var seeds = [];
    var ferts = [];
    var columns = '22px minmax(0,1fr) 44px' + cat.caps.map(function () { return ' 34px'; }).join('');

    presets().forEach(function (p) {
      Object.keys(p.seeds || {}).forEach(function (cap) {
        p.seeds[cap].forEach(function (s) {
          var row = bySeed[s.item];

          if (!row) seeds.push(row = bySeed[s.item] = { id: 's' + s.item, item: seedOf(s.item), name: cropOfSeed(s.item).name, have: owned(s.item), caps: {} });
          if (perPot(s.item, +cap)) row.caps[cap] = Math.max(row.caps[cap] || 0, plantings(s, +cap));
        });
      });
      [p.ferts || []].concat((p.perCrop || []).map(function (c) { return c.order; })).forEach(function (order) {
        order.forEach(function (id) {
          if (ferts.indexOf(id) < 0) ferts.push(id);
        });
      });
    });
    seeds.sort(function (a, b) { return a.have - b.have; });

    drawStockLine(ui.stockTop, columns, [say('colItem'), say('colHave')].concat(cat.caps.map(function (cap) { return SIZE_SHORT[cap] ? say(SIZE_SHORT[cap]) : String(cap); })));
    look().list(ui.stock, seeds.concat(ferts.map(function (id) { return { id: 'f' + id, item: fertOf(id), name: fertOf(id).name, have: owned(id) }; })), idOf, function () {
      var row = el('div', 'fh-stock');

      row.fhPic = row.appendChild(pic('p22'));

      return row;
    }, function (row, r) {
      drawPic(row.fhPic, r.item);
      drawStockLine(row, columns, [r.name, r.have].concat(r.caps ? cat.caps.map(function (cap) { return r.caps[cap] == null ? '-' : r.caps[cap]; }) : []));
    });
  }

  function drawStockLine(row, columns, cells) {
    if (!row.fhPic) row.fhPic = row.appendChild(el('i'));
    if (!row.fhCells) row.fhCells = row.appendChild(el('span', 'fh-cells'));
    if (row.fhColumns !== columns) row.style.gridTemplateColumns = row.fhColumns = columns;

    look().list(row.fhCells, cells.map(function (c, i) { return { i: i, says: c }; }), function (c) { return c.i; }, function (c) { return el(c.i ? 'b' : 'span'); }, function (node, c) {
      write(node, c.says);

      if (c.i) look().cls(node, c.says === 0 ? 'ex-bad' : c.says === '-' ? 'nil' : '');
    });
  }

  function editDraft(change) {
    if (!state.draft) return;

    change(state.draft);
    render();
  }

  function moveIn(list, i, by) {
    editDraft(function () {
      var j = i + by;

      if (j < 0 || j >= list.length) return;

      var item = list[i];
      list[i] = list[j];
      list[j] = item;
    });
  }

  function capAndIndex(args) {
    var parts = String(args).split('|');

    return { cap: +parts[0], i: +parts[1] };
  }

  function moveSeed(args, by) {
    var at = capAndIndex(args);

    moveIn(stepsFor(at.cap), at.i, by);
  }

  function removeSeed(args) {
    var at = capAndIndex(args);

    editDraft(function () { stepsFor(at.cap).splice(at.i, 1); });
  }

  function changeKeep(args, by) {
    var at = capAndIndex(args);

    editDraft(function () {
      var step = stepsFor(at.cap)[at.i];

      if (step) step.keep = Math.max(0, Math.min(MAX_KEEP, step.keep + by));
    });
  }

  function openSeedPicker(cap) {
    state.addCap = state.addCap === +cap ? 0 : +cap;
    state.addSearch = '';
    render();
  }

  function addSeed(args) {
    var at = capAndIndex(args);
    var id = at.i;

    editDraft(function () {
      var steps = stepsFor(at.cap);

      if (steps.every(function (s) { return s.item !== id; })) steps.push({ item: id, keep: 0 });
    });
  }

  function addFert(itemId) {
    var id = +itemId;

    editDraft(function (d) {
      if (d.ferts.indexOf(id) < 0) d.ferts.push(id);
    });
  }

  function cropEntryOf(plantId) {
    return find(state.draft.perCrop, function (c) { return c.plant === plantId; });
  }

  // A new crop entry starts with the fertilizer that grows it fastest.
  function addCrop(plantId) {
    var id = +plantId;
    var fastest = cat.fertList.slice().sort(function (a, b) { return b.speed - a.speed; })[0];

    editDraft(function (d) {
      if (!cropEntryOf(id)) d.perCrop.push({ plant: id, order: fastest ? [fastest.id] : [], whenOut: 'preset' });
    });
  }

  function removeCrop(plantId) {
    var id = +plantId;

    editDraft(function (d) { d.perCrop = d.perCrop.filter(function (c) { return c.plant !== id; }); });
  }

  function toggleCropFert(args) {
    var parts = String(args).split('|');
    var fertId = +parts[1];

    editDraft(function () {
      var entry = cropEntryOf(+parts[0]);

      if (!entry) return;

      var at = entry.order.indexOf(fertId);

      if (at >= 0) entry.order.splice(at, 1);
      else entry.order.push(fertId);
    });
  }

  function setCropOut(args) {
    var parts = String(args).split('|');

    editDraft(function () {
      var entry = cropEntryOf(+parts[0]);

      if (entry) entry.whenOut = parts[1] === 'none' ? 'none' : 'preset';
    });
  }

  function toggleUse(use) {
    editDraft(function (d) {
      var at = d.uses.indexOf(use);

      if (at >= 0) d.uses.splice(at, 1);
      else d.uses.push(use);
    });
  }

  function pickPreset(id) {
    state.presetId = id;
    state.draft = null;
    state.addCap = 0;
    state.isCropPicking = false;
    render();
  }

  function newPreset() {
    state.presetId = '';
    state.draftOf = '';
    state.addCap = 0;
    state.isCropPicking = false;
    state.draft = { id: '', name: say('newPreset'), seeds: {}, ferts: [], perCrop: [], skipUnsuitable: true, fertilize: true, autoReplant: false, uses: [] };
    render();
  }

  function savePreset() {
    if (!state.draft) return;

    // A new preset gets its id from the plugin; the next view shows which one is new, and the editor moves onto it.
    if (!state.draft.id) state.pendingNewFrom = presets().map(function (p) { return p.id; });

    sendAction('savepreset|' + JSON.stringify(state.draft));
  }

  // ---------- Robots tab ----------

  function buildRobots() {
    var well = el('div', 'ex-scroll');

    ui.keep = el('button');
    ui.noRobots = word(el('div', 'ex-note'), 'noRobots');
    ui.bots = el('div', 'fh-bots');
    put(well, ui.noRobots, ui.bots);

    return put(el('div', 'ex-main fh-robots'), settingRow('keepStocked', 'keepNote', ui.keep), well);
  }

  function drawRobots() {
    drawSwitch(ui.keep, settings().robots);
    act(ui.keep, 'robots', settings().robots ? '0' : '1');
    look().show(ui.noRobots, !robots().length);
    look().list(ui.bots, robots(), idOf, function () {
      var card = el('div', 'ex-card fh-bot');
      var bits = card.fhBits = { name: el('b'), floor: el('small'), bar: put(el('div'), el('i')), battery: el('span', 'ex-soft'), on: el('span'), tiers: el('div', 'fh-stack') };

      return put(card, put(el('div', 'fh-top'), put(el('div', 'ex-two'), bits.name, bits.floor), bits.bar, bits.battery, bits.on), bits.tiers);
    }, function (card, robot) {
      var bits = card.fhBits;
      var battery = Math.max(0, Math.min(100, robot.battery | 0));

      write(bits.name, robot.name);
      write(bits.floor, say('floor', robot.floor));
      look().cls(bits.bar, 'ex-bar' + (battery < 20 ? ' bad' : battery < 50 ? ' warn' : ''));
      look().bar(bits.bar, battery / 100);
      write(bits.battery, say('battery', battery));
      drawPill(bits.on, say(robot.on ? 'working' : 'robotOff'), robot.on ? 'good' : 'bad');
      look().list(bits.tiers, robot.tiers, function (tier) { return tier.cap; }, makeTier, function (row, tier, i) { drawTier(row, robot, tier, i); });
    });
  }

  function makeTier() {
    var row = el('div', 'fh-tier');
    var b = row.fhBits = {
      size: el('b'), pic: pic('p32'), seed: el('b'), have: el('small'), fertPic: pic('p22'), fert: el('span', 'fh-say'), verdict: el('span'), change: el('button'), note: el('div', 'ex-soft'),
      edit: el('div', 'fh-stack'), seedSay: el('div', 'ex-soft'), seeds: el('div', 'fh-wrap'), sizeNote: el('div', 'ex-soft'), fertSay: el('div', 'ex-soft'), ferts: el('div', 'fh-wrap'),
      save: act(el('button', 'ex-btn on'), 'settier'), cancel: act(el('button', 'ex-btn'), 'tierdone')
    };

    put(b.edit, b.seedSay, b.seeds, b.sizeNote, b.fertSay, b.ferts, put(el('div', 'fh-wrap'), b.save, b.cancel));

    return put(row, put(el('div', 'fh-line'), b.size, b.pic, put(el('div', 'ex-two'), b.seed, b.have), b.fertPic, b.fert, b.verdict, b.change), b.note, b.edit);
  }

  function drawTier(row, robot, tier, i) {
    var b = row.fhBits;
    var isShort = tier.seed && owned(tier.seed) < perPot(tier.seed, tier.cap);
    var isEditing = !!state.tierEdit && state.tierEdit.robot === robot.id && state.tierEdit.tier === i;

    write(b.size, sizeName(tier.cap));
    look().show(b.pic, !!tier.seed);

    if (tier.seed) drawPic(b.pic, seedOf(tier.seed));

    write(b.seed, tier.seed ? cropOfSeed(tier.seed).name : say('noSeed'));
    write(b.have, tier.seed ? sayN('nSeeds', owned(tier.seed)) : '');
    look().cls(b.have, isShort ? 'ex-bad' : '');
    look().show(b.fertPic, !!tier.fert);

    if (tier.fert) drawPic(b.fertPic, fertOf(tier.fert));

    write(b.fert, tier.fert ? fertOf(tier.fert).name : say('noFert'));
    drawPill(b.verdict, !tier.seed ? '' : say(isShort ? 'out' : 'ok'), isShort ? 'bad' : 'good');
    write(b.change, say('change'));
    look().cls(b.change, 'ex-btn' + (isEditing ? ' on' : ''));
    act(b.change, isEditing ? 'tierdone' : 'tieredit', robot.id + '|' + i);

    var note = tierNote(robot, tier);

    look().show(b.note, !!note);
    write(b.note, note);
    look().show(b.edit, isEditing);

    if (isEditing) drawTierEditor(b, robot, tier);
  }

  // Under a tier with no seed of its own: the preset it sows from and that preset's seeds for the pot size, in order.
  // Under a seed the player picked on a floor with a preset: how to hand the tier back to it.
  function tierNote(robot, tier) {
    var preset = presetById(robot.preset);

    if (!preset) return '';
    if (!tier.follow) return tier.seed ? say('pickedNote') : '';

    var steps = stepsOf(preset, tier.cap);

    if (!steps.length) return say('followNone', preset.name);

    return say(firstPlantable(steps, tier.cap) ? 'followSeeds' : 'followOut', preset.name, steps.map(function (s) { return cropOfSeed(s.item).name; }).join(say('listComma')));
  }

  // The seeds that fit the pot size, owned first, and the fertilizer, both chosen here and sent with one press. The
  // first choice hands the tier back to the pot-size seeds of the floor's preset, which bring their own fertilizer, so
  // it hides the fertilizers. On a floor with no preset it means no seed at all.
  function drawTierEditor(b, robot, tier) {
    var edit = state.tierEdit;
    var hasPreset = !!presetById(robot.preset);
    var isSizeSeeds = edit.seed === 0;
    var fits = mostOwnedFirst(cat.seedList.filter(function (s) { return perPot(s.id, tier.cap) > 0 && (owned(s.id) > 0 || s.id === edit.seed); }));

    write(b.seedSay, say('seed'));
    drawChoices(b.seeds, 'tierseed', [{ args: '0', label: say(hasPreset ? 'sizeSeeds' : 'noSeed'), isOn: isSizeSeeds }].concat(fits.slice(0, MAX_ADD).map(function (s) {
      return { args: String(s.id), label: cropOfSeed(s.id).name, count: owned(s.id), isOn: edit.seed === s.id, item: s };
    })));
    look().show(b.sizeNote, isSizeSeeds && hasPreset);
    write(b.sizeNote, isSizeSeeds && hasPreset ? say('sizeSeedsNote') : '');
    look().show(b.fertSay, !isSizeSeeds);
    write(b.fertSay, say('fertWord'));
    look().show(b.ferts, !isSizeSeeds);
    drawChoices(b.ferts, 'tierfert', [{ args: '0', label: say('noFert'), isOn: edit.fert === 0 }].concat(cat.fertList.map(function (f) {
      return { args: String(f.id), label: f.name, count: owned(f.id), isOn: edit.fert === f.id, item: f };
    })));
    write(b.save, say('save'));
    write(b.cancel, say('cancel'));
  }

  function editTier(args) {
    var parts = String(args).split('|');
    var robot = find(state.data.robots || [], function (r) { return r.id === parts[0]; });
    var tier = robot && robot.tiers[+parts[1]];

    if (!tier) return;

    state.tierEdit = { robot: robot.id, tier: +parts[1], seed: tier.follow ? 0 : tier.seed, fert: tier.follow ? 0 : tier.fert };
    render();
  }

  function pickTierPart(part, id) {
    if (!state.tierEdit) return;

    state.tierEdit[part] = id;
    render();
  }

  function setTier() {
    var edit = state.tierEdit;

    if (!edit) return;

    state.tierEdit = null;
    sendAction('robottier|' + edit.robot + '|' + edit.tier + '|' + edit.seed + '|' + (edit.seed === 0 ? 0 : edit.fert));
  }

  // ---------- Settings tab ----------

  function buildSettings() {
    var set = el('div', 'fh-set');

    ui.gTwice = word(el('div', 'ex-warn'), 'gTwice');
    ui.setKey = el('span', 'fh-key');
    ui.setKeyNote = el('small');
    ui.rotWarn = el('div', 'ex-chips');
    put(set, heading('keysHead'), ui.gTwice, put(el('div', 'fh-setrow'), put(el('div', 'fh-lbl'), word(el('b'), 'hotkey'), ui.setKeyNote), ui.setKey),
      heading('warnHead'), settingRow('rotWarn', 'rotWarnNote', ui.rotWarn),
      heading('otherHead'), word(el('div', 'ex-soft'), 'presetFile'));

    return put(el('div', 'ex-main'), put(el('div', 'ex-scroll'), set));
  }

  function drawSettings() {
    look().show(ui.gTwice, state.key === GAME_TEND_KEY);
    look().show(ui.setKey, !!state.key);
    write(ui.setKey, state.key);
    write(ui.setKeyNote, state.key ? say('keyOpen', state.key) : say('keyNone'));
    drawChoices(ui.rotWarn, 'rotwarn', ROT_WARNS.map(function (h) { return { args: String(h), label: say('hours', h), isOn: settings().rotWarn === h }; }));
  }

  var PAGES = {
    pots: { build: buildPots, draw: drawPots },
    presets: { build: buildPresets, draw: drawPresets },
    robots: { build: buildRobots, draw: drawRobots },
    settings: { build: buildSettings, draw: drawSettings }
  };

  // ---------- driven by the plugin ----------

  function open(data) {
    build();
    state.data = data || state.data;
    state.isOpen = true;
    state.typing = null;
    write(ui.status, '');
    ui.root.style.display = 'flex';
    render();
  }

  // Called about once a second while the window is open. Most calls only move the clocks.
  function setData(data) {
    state.data = data || state.data;
    render();
  }

  function close() {
    state.isOpen = false;
    state.armed = '';
    state.tierEdit = null;

    if (state.typing) send('focus|0');

    state.typing = null;

    if (ui) ui.root.style.display = 'none';
  }

  function status(message) {
    build();
    clearBusy();

    // With the window closed the plugin shows the line as an Exiled's Toolkit toast instead.
    if (state.isOpen) write(ui.status, message);
  }

  // Whether a game with a home is loaded, and the key that opens the window ('' when none): the HUD button is only
  // shown in such a game, and both it and the window name the key.
  function setLive(isLive, key) {
    state.isLive = !!isLive;
    state.key = key || '';

    if (ui && state.isOpen) drawKeys();

    refreshHud();
  }

  // The number on the HUD button and the Pots tab: pots with a chore waiting and empty pots a press of Plant would fill.
  function setBadge(count) {
    state.badge = Math.max(0, count | 0);

    if (ui && state.isOpen) drawTabs();

    refreshHud();
  }

  // ---------- HUD button ----------

  // The Toolkit's page API (window.ExiledToolkit). The game can run its script after this one, so this stays null
  // until it has; the HUD button, the plant panel and the messages to the plugin start then.
  var etk = null;
  // The Farm Hub button in the HUD's tool column. The Toolkit keeps it there and writes changes into it in place.
  var hudButton = null;
  // What the button was last told, so it is told again only when something changed.
  var shownHud = { isLive: null, key: null, badge: null, words: null };
  // The Toolkit's check of the HUD page, which hands that page to patchHud.
  var hudWatch = null;

  // The HUD frame and every node placed in its document. Kept while the Toolkit hands over the same document, so a
  // check that finds nothing changed searches nothing; a new HUD document gets a new record.
  var hudAt = null;

  // Runs once the Toolkit's page API is there: at once when its script ran first, else when it runs.
  function startWithToolkit(api) {
    etk = api;

    // A window drawn before the Toolkit arrived gets its style now.
    if (ui) dressWindow();

    hudButton = etk.addHudButton({
      id: HUD_CLASS, order: DOCK_ORDER, icon: SPROUT_PATH, title: 'Farm Hub', badgeClass: 'fh-hud-badge', shown: false,
      onClick: function () { send('toggle'); },
      onPlace: noteHudPlaced
    });
    showHudState();
    hudWatch = etk.watchPages(HUD_PAGE, patchHud, { everyCheck: true });
    send('ready');
  }

  // What the plugin sent changed what the HUD shows: the button hears it at once, and the plant panel is patched now
  // rather than at the next check.
  function refreshHud() {
    showHudState();

    if (hudWatch) hudWatch.refresh();
  }

  // The HUD page, handed over at every check. Outside a game nothing is shown, so there is nothing to look for unless
  // something placed earlier must go.
  function patchHud(doc, frame) {
    showHudState();

    if (!state.isLive && !(hudAt && hudAt.placed)) return;

    if (!hudAt || hudAt.doc !== doc) hudAt = newHudPage(frame, doc);

    patchPlantPanel(hudAt);
  }

  // Anything of ours already in the document is taken out once, so the nodes in the record are the only ones there.
  // The Toolkit takes out a button an older copy of this script left.
  function newHudPage(frame, doc) {
    ['.fh-hudadd', '#' + FILTER_STYLE_ID].forEach(function (selector) {
      doc.querySelectorAll(selector).forEach(function (node) { node.remove(); });
    });

    return {
      frame: frame, doc: doc, app: null, row: null, replant: null, box: null, boxInput: null, tip: null, plan: null, list: null,
      strip: null, empties: null, more: null, filter: null, rows: [], growing: 0, firstGrowing: null, placed: false, hasPanelStyle: false
    };
  }

  // Shown only in a game, with the count, the key and the tip's words; each is written only when it changed.
  function showHudState() {
    if (!hudButton) return;

    var words = wordsKey();

    if (shownHud.isLive === state.isLive && shownHud.key === state.key && shownHud.badge === state.badge && shownHud.words === words) return;

    shownHud = { isLive: state.isLive, key: state.key, badge: state.badge, words: words };
    hudButton.update({ shown: state.isLive, key: state.key, badge: state.badge, tip: say('tip') });
  }

  function noteHudPlaced() {
    if (!hasReportedHudPlaced) send('diag|HUD button placed in the tool column');
    hasReportedHudPlaced = true;
  }

  function sprout(doc) {
    var svg = doc.createElementNS(SVG_NS, 'svg');
    var path = doc.createElementNS(SVG_NS, 'path');

    svg.setAttribute('class', 'icon-svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    path.setAttribute('d', SPROUT_PATH);
    svg.appendChild(path);

    return svg;
  }

  // ---------- the game's plant panel ----------

  // Additions to the HUD's own Plants panel (the list under the ripe-crop counter): a "from presets" box beside the
  // game's Replant box, the Tend Garden plan in the patrol button's tip, a strip with the plan and a Needs you / All
  // filter, a second line under each row, and the empty pots, which the game does not list. Only our own nodes are
  // added (class fh-hudadd); the game's nodes and classes are never changed, so Vue keeps drawing its rows as before.
  var PANEL_STYLE_ID = 'fh-panel-style';
  var FILTER_STYLE_ID = 'fh-filter-style';
  var SHOWN_GROWING = 3;
  var PANEL_CSS = [
    '.mature-panel .mature-popover{max-width:340px}',
    '.mature-panel .mature-item-row{flex-wrap:wrap}',
    '#maturePatrolBtn .entry-tip{width:260px;max-width:300px;white-space:normal;left:-16px;transform:none;z-index:30}',
    // A hovered toggle row gets a brightness filter, which makes it a stacking context of its own, so the Tend Garden
    // tip inside it drew under the trap panel below. A z-index on the hovered panel puts it on top of its neighbours.
    '.mature-panel:hover{z-index:1}',
    // The HUD's top-left panel is a stacking context at z-index 100 and the tool column (.vertical-tools) sits at 101,
    // so nothing inside the panel can draw over the column whatever its own z-index. While the plant list is open or
    // the plant row is under the mouse, the panel is lifted just above the column.
    '.top-left-panel:has(.mature-toggle-row.is-expanded),.top-left-panel:has(.mature-panel:hover){z-index:102}',
    '.fh-sub{flex-basis:100%;display:flex;align-items:center;gap:5px;padding-left:18px;font-size:9.5px;color:rgba(255,255,255,0.55);white-space:nowrap;text-shadow:1px 1px 2px black}',
    '.fh-sub img,.fh-empty img.fh-pot{width:11px;height:11px;object-fit:contain}',
    '.fh-sub .fh-right{margin-left:auto;display:inline-flex;align-items:center;gap:4px}',
    '.fh-gold{color:#ffd54f}',
    '.fh-red{color:#ef9a9a;font-weight:bold}',
    '.fh-orange{color:#ffb74d}',
    '.fh-sep{color:rgba(255,255,255,0.25)}',
    '.fh-strip{display:flex;flex-wrap:wrap;align-items:center;gap:3px 5px;padding:2px 4px 3px;font-size:9.5px;color:rgba(255,255,255,0.75);text-shadow:1px 1px 2px black}',
    '.fh-strip b{color:#ffd54f}',
    '.fh-strip .fh-plan-line{flex-basis:100%;white-space:normal}',
    '.fh-strip .fh-warn{color:#ffb74d}',
    '.fh-pick{cursor:pointer;padding:0 5px;border-radius:7px;border:1px solid transparent}',
    '.fh-pick.fh-on{border-color:rgba(255,193,7,0.45);color:#ffd54f}',
    '.fh-lnk{margin-left:auto;color:#ffd54f;border:1px solid rgba(255,193,7,0.45);border-radius:8px;padding:0 7px;cursor:pointer}',
    '.fh-lnk:hover,.fh-pick:hover{background:rgba(255,193,7,0.16)}',
    '.fh-sec{font-size:9px;letter-spacing:1px;text-transform:uppercase;color:rgba(255,193,7,0.8);padding:4px 2px 1px;text-shadow:1px 1px 2px black}',
    '.fh-empties{display:flex;flex-direction:column;gap:2px}',
    '.fh-more{font-size:9.5px;color:rgba(255,255,255,0.55);padding:2px 4px;cursor:pointer;text-shadow:1px 1px 2px black}',
    '.fh-more:hover{color:#ffd54f}',
    '.fh-plan{margin-top:4px;font-size:11px;color:#ddd}',
    '.fh-plan-list{margin:4px 0 2px;display:grid;grid-template-columns:16px 1fr auto;gap:2px 8px;align-items:center}',
    '.fh-plan-list img{width:16px;height:16px;object-fit:contain}',
    '.fh-plan-list .fh-n{color:#ffd54f;font-family:Consolas,monospace;text-align:right}',
    '.fh-plan-h{font-size:10px;color:rgba(255,193,7,0.85);letter-spacing:1px;margin-top:6px;text-transform:uppercase}',
    '.fh-plan-foot{margin-top:5px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.12);font-size:10.5px;color:#cfd3d5}',
    '.fh-plan-foot b{color:#ffd54f}',
    '.fh-plan-foot.fh-warn{color:#ffb74d}'
  ].join('\n');
  // In Needs you, growing rows past the first few are hidden. The game lists growing pots last, so this is every
  // growing row after the third.
  var NEEDS_CSS = '.mature-popover .is-growing ~ .is-growing ~ .is-growing ~ .is-growing{display:none}';

  var hudData = { ready: false };
  // Each listed pot by its HUD id as { pot, key }; a pot whose data did not change keeps the same entry, so its row's
  // line is not drawn again.
  var hudById = {};
  // The data without the pots and the empty pots, and the empty pots alone, as text; each seq is bumped when its text
  // changes, so the plan, the strip and the empty pots are drawn again only then.
  var hudPlanKey = '';
  var hudEmptyKey = '';
  var planSeq = 0;
  var emptySeq = 0;
  var panelShow = 'needs';
  var hasReportedVue = false;
  var hasReportedPanel = false;

  // What the plugin sends for the panel when it changes (HudView): each listed pot's room and what it needs, the
  // empty pots, and the Tend Garden plan.
  function hud(data) {
    var before = hudById;

    hudData = data && data.ready ? data : { ready: false };
    hudById = {};
    (hudData.pots || []).forEach(function (p) {
      var key = JSON.stringify(p);
      var kept = before[p.show];

      hudById[p.show] = kept && kept.key === key ? kept : { pot: p, key: key };
    });

    var planKey = JSON.stringify(hudData, function (key, value) { return key === 'pots' || key === 'empty' ? undefined : value; });
    var emptyKey = JSON.stringify(hudData.empty || []);

    if (planKey !== hudPlanKey) planSeq++;
    if (emptyKey !== hudEmptyKey) emptySeq++;

    hudPlanKey = planKey;
    hudEmptyKey = emptyKey;
    refreshHud();
  }

  // The HUD page's Vue state, which holds the plant rows' ids in the order the rows are drawn, and whether the panel,
  // its list and Tend Garden are shown. Null if a game update moved it, and then the rows get no second line and the
  // panel is looked for on every poll; the rest still works.
  function vueState(page) {
    try {
      if (!page.app || !page.app.isConnected) page.app = page.doc.getElementById('app');

      var app = page.app;
      var setup = app && app._vnode && app._vnode.component && app._vnode.component.setupState;

      return (setup && setup.state) || null;
    } catch (e) {
      return null;
    }
  }

  // One of the Vue state's switches: true or false, or null when it is not there to read.
  function vueFlag(vue, name) {
    return vue && typeof vue[name] === 'boolean' ? vue[name] : null;
  }

  // Works from the nodes found last time while they are still in the page, and searches only for one that is gone
  // and that the Vue state says is shown. A poll where nothing changed searches nothing and draws nothing.
  function patchPlantPanel(page) {
    if (!state.isLive || !hudData.ready) {
      clearPanel(page);

      return;
    }

    var vue = vueState(page);

    if (vue && vueFlag(vue, 'maturePlantsActive') !== null && !(vue.maturePlantsActive && vue.maturePlants && vue.maturePlants.length > 0)) {
      clearPanel(page);

      return;
    }

    if (!page.row || !page.row.isConnected) page.row = page.doc.querySelector('.mature-toggle-row');

    if (!page.row) {
      clearPanel(page);

      return;
    }

    if (!vue && !hasReportedVue) send('diag|the HUD plant panel has no Vue state to read, so its rows get no second line');
    hasReportedVue = hasReportedVue || !vue;
    page.placed = true;

    if (!page.hasPanelStyle) {
      etk.addStyle(page.doc, PANEL_STYLE_ID, PANEL_CSS);
      page.hasPanelStyle = true;
    }

    placePresetsBox(page, vue);
    placePlan(page, vue);

    // The list is drawn only while the panel is open; one already found is used until the game takes it away.
    if (page.list && !page.list.isConnected) page.list = null;
    if (!page.list && vueFlag(vue, 'maturePlantsExpanded') !== false) page.list = (page.row.parentNode || page.doc).querySelector('.mature-popover');

    var list = page.list;

    setFilterStyle(page, !!list && panelShow === 'needs');

    if (list) {
      var rows = readRows(page, list);
      var needs = rows.length - page.growing + (hudData.empty || []).length;
      var all = rows.length + (hudData.empty || []).length;

      placeStrip(page, list, vue, needs, all);
      placeRowLines(page, rows, vue);
      placeEmpties(page, list);
      placeMore(page, list);
    }

    if (!hasReportedPanel) send('diag|Farm Hub added to the HUD plant panel');
    hasReportedPanel = true;
  }

  // Takes out everything added to the panel, once: after that there is nothing placed and nothing to look for.
  function clearPanel(page) {
    if (!page.placed) return;

    page.placed = false;
    page.doc.querySelectorAll('.fh-hudadd').forEach(function (node) { node.remove(); });
    setFilterStyle(page, false);
    page.row = page.replant = page.box = page.boxInput = page.tip = page.plan = page.list = page.strip = page.empties = page.more = null;
  }

  // The game's rows, in order, from one walk of the list's children; the growing ones are counted on the way.
  function readRows(page, list) {
    var rows = page.rows;
    var children = list.children;

    rows.length = 0;
    page.growing = 0;
    page.firstGrowing = null;

    for (var i = 0; i < children.length; i++) {
      var node = children[i];

      if (!node.classList.contains('mature-item-row') || node.classList.contains('fh-hudadd')) continue;

      rows.push(node);

      if (node.classList.contains('is-growing')) {
        page.growing++;
        page.firstGrowing = page.firstGrowing || node;
      }
    }

    return rows;
  }

  function isReplantOn(vue) { return !!(vue && vue.matureReplantOn); }

  // Beside the game's Replant box, only while the game shows that box (Tend Garden unlocked). Built once.
  function placePresetsBox(page, vue) {
    var row = page.row;
    var isFromPresets = !!hudData.fromPresets;

    if (page.replant && page.replant.parentNode !== row) page.replant = null;
    if (!page.replant && vueFlag(vue, 'maturePatrolUnlocked') !== false) page.replant = row.querySelector('#matureReplantChk');

    if (!page.replant) {
      if (page.box) page.box.remove();

      page.box = page.boxInput = null;

      return;
    }

    if (!page.box || page.box.parentNode !== row) {
      if (page.box) page.box.remove();

      page.box = presetsBox(page);
      row.insertBefore(page.box, row.querySelector('.mature-toggle-chevron'));
    }

    if (page.boxInput.checked !== isFromPresets) page.boxInput.checked = isFromPresets;
  }

  function presetsBox(page) {
    var doc = page.doc;
    var label = make(doc, 'label', 'mature-replant-chk fh-presets-chk fh-hudadd', '');
    var input = doc.createElement('input');

    page.boxInput = input;
    label.setAttribute('data-interactive', '');
    input.type = 'checkbox';
    label.appendChild(input);
    label.appendChild(make(doc, 'span', '', say('fromPresets')));
    // The click must not reach the toggle row, which would open or close the list.
    label.addEventListener('click', function (e) { e.stopPropagation(); });
    input.addEventListener('change', function () {
      hudData.fromPresets = !!input.checked;
      send('frompresets|' + (input.checked ? '1' : '0'));
    });

    return label;
  }

  // The stamina Tend Garden spends: one chore's cost per chore, two more for each pot it replants (till, then plant),
  // and with the presets one more for each empty pot it plants and each growing pot it fertilizes.
  function plan(vue) {
    var d = hudData;
    var c = d.chores || {};
    var chores = (c.harvest || 0) + (c.water || 0) + (c.pests || 0) + (c.weeds || 0) + (c.clean || 0);
    var replant = isReplantOn(vue) ? d.replant || 0 : 0;
    var extra = d.fromPresets ? (d.plant || 0) + (d.fert || 0) : 0;
    var units = chores + replant * 2 + extra;
    var need = units * (d.cost || 0);

    return { chores: chores, replant: replant, units: units, need: need, hasStamina: d.stamina >= 0 && d.cost > 0, isShort: d.stamina >= 0 && d.cost > 0 && need > d.stamina };
  }

  // Our part of the game's Tend Garden tip, after its title and key.
  function placePlan(page, vue) {
    if (page.tip && !page.tip.isConnected) page.tip = null;

    if (!page.tip && vueFlag(vue, 'maturePatrolUnlocked') !== false) {
      var patrol = page.row.querySelector('#maturePatrolBtn');

      page.tip = patrol && patrol.querySelector('.entry-tip');
    }

    var tip = page.tip;

    if (!tip) return;

    var key = planSeq + '|' + isReplantOn(vue) + '|' + catSeq + '|' + wordsKey();
    var old = page.plan;

    if (old && old.parentNode === tip && old.getAttribute('data-key') === key) return;
    if (old) old.remove();

    page.plan = planTip(page.doc, vue);
    page.plan.setAttribute('data-key', key);
    tip.appendChild(page.plan);
  }

  function planTip(doc, vue) {
    var d = hudData;
    var c = d.chores || {};
    var p = plan(vue);
    var block = make(doc, 'div', 'fh-plan fh-hudadd', '');
    var ic = d.icons || {};
    var lines = [['tHarvest', c.harvest, cropOf(ic.harvest)], ['tWater', c.water, cropOf(ic.water)], ['tPests', c.pests, cropOf(ic.pests)], ['tWeeds', c.weeds, cropOf(ic.weeds)], ['hClean', c.clean, kindOf(ic.clean)]]
      .filter(function (l) { return l[1] > 0; });

    if (lines.length) block.appendChild(planList(doc, lines));

    if (d.fromPresets) {
      var then = [['hReplant', p.replant, seedOf(ic.replant)], ['hPlantEmpty', d.plant, seedOf(ic.plant)], ['fertilize', d.fert, fertOf(ic.fert)]].filter(function (l) { return l[1] > 0; });

      if (then.length) {
        block.appendChild(make(doc, 'div', 'fh-plan-h', say('hThenHead')));
        block.appendChild(planList(doc, then));
      }
    }

    if (!lines.length && !(d.fromPresets && (p.replant || d.plant || d.fert))) {
      block.appendChild(make(doc, 'div', 'fh-plan-foot', say('hIdle')));

      return block;
    }

    var foot = make(doc, 'div', 'fh-plan-foot', '');

    foot.appendChild(boldCount(doc, 'hChores', p.units));

    if (p.hasStamina) {
      foot.appendChild(make(doc, 'span', 'fh-sep', ' \u00b7 '));
      foot.appendChild(boldParts(doc, 'hStamina', [p.need, d.stamina]));
    }

    block.appendChild(foot);

    if (p.isShort) block.appendChild(make(doc, 'div', 'fh-plan-foot fh-warn', say('hShort')));
    if (d.fromPresets && d.noSeed > 0) block.appendChild(make(doc, 'div', 'fh-plan-foot fh-warn', noSeedWords()));

    return block;
  }

  function noSeedWords() {
    var name = hudData.noSeedArea ? say('potIn', hudData.noSeedKind, hudData.noSeedArea) : hudData.noSeedKind;

    return hudData.noSeed > 1 ? say('hNoSeedMore', name, hudData.noSeed - 1) : say('hNoSeedFor', name);
  }

  function planList(doc, lines) {
    var list = make(doc, 'div', 'fh-plan-list', '');

    lines.forEach(function (l) {
      list.appendChild(hudIcon(doc, l[2]));
      list.appendChild(make(doc, 'span', '', say(l[0])));
      list.appendChild(make(doc, 'span', 'fh-n', String(l[1])));
    });

    return list;
  }

  // A phrase with its numbers in bold, in whichever order the language puts them.
  function boldParts(doc, key, numbers) {
    return boldLine(doc, say(key), numbers);
  }

  // A count with its number in bold, worded for that number.
  function boldCount(doc, key, count) {
    return boldLine(doc, window.ExiledText.countNamedLine(words(), key, count), [window.ExiledText.number(count)]);
  }

  function boldLine(doc, line, numbers) {
    var node = make(doc, 'span', '', '');

    line.split(/(\{\d\})/).forEach(function (part) {
      var m = /^\{(\d)\}$/.exec(part);

      if (m) node.appendChild(make(doc, 'b', '', String(numbers[+m[1]])));
      else if (part) node.appendChild(doc.createTextNode(part));
    });

    return node;
  }

  // "Next Tend: 6 chores, 18 of 40 stamina, then plant 2, fertilize 1", the filter, and the way into Farm Hub.
  function placeStrip(page, list, vue, needs, all) {
    var doc = page.doc;
    var key = planSeq + '|' + isReplantOn(vue) + '|' + panelShow + '|' + needs + '|' + all + '|' + wordsKey();
    var strip = page.strip;

    if (strip && strip.parentNode === list && list.firstChild === strip && strip.getAttribute('data-key') === key) return;
    if (strip) strip.remove();

    var d = hudData;
    var p = plan(vue);
    var line = make(doc, 'span', 'fh-plan-line', say('hNextTend') + ' ');

    line.appendChild(boldCount(doc, 'hChores', p.chores + p.replant * 2));

    if (p.hasStamina) {
      line.appendChild(make(doc, 'span', 'fh-sep', ' \u00b7 '));
      line.appendChild(make(doc, 'span', p.isShort ? 'fh-warn' : '', '')).appendChild(boldParts(doc, 'hStamina', [p.need, d.stamina]));
    }

    if (d.fromPresets && (d.plant > 0 || d.fert > 0)) {
      line.appendChild(make(doc, 'span', 'fh-sep', ' \u00b7 '));
      line.appendChild(boldParts(doc, 'hThen', [d.plant || 0, d.fert || 0]));
    }

    strip = make(doc, 'div', 'fh-strip fh-hudadd', '');
    strip.setAttribute('data-key', key);
    strip.appendChild(line);
    strip.appendChild(make(doc, 'span', '', say('hShow')));
    strip.appendChild(pick(doc, 'needs', say('hNeeds', needs)));
    strip.appendChild(make(doc, 'span', 'fh-sep', '\u00b7'));
    strip.appendChild(pick(doc, 'all', say('hAll', all)));

    var link = make(doc, 'span', 'fh-lnk', 'Farm Hub \u2197');

    link.setAttribute('data-interactive', '');
    link.addEventListener('click', function (e) {
      e.stopPropagation();
      send('toggle');
    });
    strip.appendChild(link);
    list.insertBefore(strip, list.firstChild);
    page.strip = strip;
  }

  function pick(doc, mode, words) {
    var node = make(doc, 'span', 'fh-pick' + (panelShow === mode ? ' fh-on' : ''), words);

    node.setAttribute('data-interactive', '');
    node.setAttribute('data-show', mode);
    node.addEventListener('click', function (e) {
      e.stopPropagation();
      setShow(mode);
    });

    return node;
  }

  function setShow(mode) {
    panelShow = mode;
    refreshHud();
  }

  function setFilterStyle(page, isOn) {
    if (!isOn) {
      if (page.filter) page.filter.remove();

      page.filter = null;

      return;
    }

    if (page.filter && page.filter.isConnected) return;

    var doc = page.doc;
    var style = doc.createElement('style');

    style.id = FILTER_STYLE_ID;
    style.textContent = NEEDS_CSS;
    (doc.head || doc.body).appendChild(style);
    page.filter = style;
  }

  // Rows are drawn in the order of the Vue state's plant list, so row i is that list's plant i. Each row remembers its
  // line; the line is drawn again only when that pot's data, the Replant box, the catalog or the words changed.
  function placeRowLines(page, rows, vue) {
    var plants = (vue && vue.maturePlants) || [];
    var replantOn = isReplantOn(vue);
    var shared = replantOn + '|' + !!hudData.fromPresets + '|' + catSeq + '|' + wordsKey();

    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var plant = plants[i];
      var entry = plant ? hudById[String(plant.showInstanceId)] || null : null;
      var sub = row.__fhSub && row.__fhSub.parentNode === row ? row.__fhSub : null;

      if (sub ? sub.__fhEntry === entry && sub.__fhShared === shared : !entry) continue;
      if (sub) sub.remove();

      row.__fhSub = null;

      if (!entry) continue;

      sub = rowLine(page.doc, entry.pot, replantOn);
      sub.__fhEntry = entry;
      sub.__fhShared = shared;
      row.appendChild(sub);
      row.__fhSub = sub;
    }
  }

  // Where the pot is, then the one thing that matters most about it: rotting soon, what it is replanted with, or the
  // chore or fertilizer it waits for.
  function rowLine(doc, p, replantOn) {
    var sub = make(doc, 'span', 'fh-sub fh-hudadd', '');
    var right = make(doc, 'span', 'fh-right', '');

    sub.appendChild(make(doc, 'span', '', place(p)));

    if (p.warn && p.rot != null) {
      right.appendChild(make(doc, 'span', 'fh-red', say('hRotsIn', hours(p.rot))));
    } else if (p.need === 'harvest' && p.then > 0 && hudData.fromPresets && replantOn) {
      var crop = cropOfSeed(p.then);

      right.appendChild(make(doc, 'span', '', say('hThenCrop')));
      right.appendChild(hudIcon(doc, seedOf(p.then).icon ? seedOf(p.then) : crop));
      right.appendChild(make(doc, 'span', 'fh-gold', crop.name));
    } else if (p.need === 'clear' || p.need === 'uproot') {
      right.appendChild(make(doc, 'span', 'fh-orange', say('hClean')));
    } else if (CHORE_WORD[p.need] && p.need !== 'harvest') {
      right.appendChild(make(doc, 'span', 'fh-orange', say(CHORE_WORD[p.need])));
    } else if (p.need === 'feed') {
      right.appendChild(make(doc, 'span', 'fh-orange', say('hNeedsFert')));
    }

    if (right.children.length) sub.appendChild(right);

    return sub;
  }

  function place(p) {
    return p.area ? p.area + ' \u00b7 ' + p.kind : p.kind;
  }

  // The empty pots go between the pots that need the player and the growing ones, as the game sorts growing last. The
  // block is rebuilt only when the empty pots, the catalog or the words changed, and moved back if the game's rows moved
  // around it.
  function placeEmpties(page, list) {
    var empties = hudData.empty || [];
    var block = page.empties;
    var firstGrowing = page.firstGrowing;

    if (!empties.length && !firstGrowing) {
      if (block) block.remove();

      page.empties = null;

      return;
    }

    var key = emptySeq + '|' + (firstGrowing ? 'g' : '') + '|' + catSeq + '|' + wordsKey();

    if (!block || block.__fhKey !== key) {
      if (block) block.remove();

      block = emptiesBlock(page.doc, empties, !!firstGrowing);
      block.__fhKey = key;
      page.empties = block;
    }

    if (block.parentNode !== list || block.nextElementSibling !== firstGrowing) list.insertBefore(block, firstGrowing);
  }

  function emptiesBlock(doc, empties, hasGrowing) {
    var block = make(doc, 'div', 'fh-empties fh-hudadd', '');

    if (empties.length) {
      block.appendChild(make(doc, 'div', 'fh-sec', say('hEmptyHead')));
      empties.forEach(function (e) { block.appendChild(emptyRow(doc, e)); });
    }

    if (hasGrowing) block.appendChild(make(doc, 'div', 'fh-sec', say('hGrowingHead')));

    return block;
  }

  function emptyRow(doc, e) {
    var row = make(doc, 'div', 'mature-item-row fh-empty fh-hudadd', '');
    var kind = kindOf(e.kindId);
    var pot = hudIcon(doc, kind);
    var sub = make(doc, 'span', 'fh-sub', '');

    pot.className = 'fh-pot';
    row.setAttribute('data-interactive', '');
    row.setAttribute('data-pot', e.id);
    row.appendChild(pot);
    row.appendChild(make(doc, 'span', 'mature-item-name', say('hEmptyPot')));

    if (e.seed > 0) {
      row.appendChild(make(doc, 'span', 'mature-item-remain', say('hPlantSeed', cropOfSeed(e.seed).name)));
    } else {
      row.appendChild(make(doc, 'span', 'mature-item-remain fh-orange', say('hNoSeed')));
    }

    sub.appendChild(make(doc, 'span', '', place(e)));

    if (e.seed > 0) {
      var right = make(doc, 'span', 'fh-right', '');

      right.appendChild(hudIcon(doc, seedOf(e.seed)));
      right.appendChild(make(doc, 'span', '', sayN('nSeeds', e.count)));
      sub.appendChild(right);
    }

    row.appendChild(sub);
    row.addEventListener('click', function (ev) {
      ev.stopPropagation();

      if (e.seed > 0) sendAction('plant|' + e.id);
      else send('toggle');
    });

    return row;
  }

  // "+ 4 more growing" under the list while Needs you hides them; a click shows them all.
  function placeMore(page, list) {
    var hidden = panelShow === 'needs' ? Math.max(0, page.growing - SHOWN_GROWING) : 0;
    var more = page.more;
    var key = hidden + '|' + wordsKey();

    if (!hidden) {
      if (more) more.remove();

      page.more = null;

      return;
    }

    if (!more || more.__fhKey !== key) {
      if (more) more.remove();

      more = make(page.doc, 'div', 'fh-more fh-hudadd', say('hMore', hidden));
      more.__fhKey = key;
      more.setAttribute('data-interactive', '');
      more.addEventListener('click', function (e) {
        e.stopPropagation();
        setShow('all');
      });
      page.more = more;
    }

    if (more.parentNode !== list || more.nextElementSibling !== null) list.appendChild(more);
  }

  // An item's picture, or nothing when the game has none. Icon paths are relative to the root document's folder and
  // the HUD page sits in a folder of its own, so they are made absolute first.
  function hudIcon(doc, item) {
    var img = doc.createElement('img');

    if (item && item.icon) img.src = rootUrl(item.icon);
    else img.style.visibility = 'hidden';

    return img;
  }

  function rootUrl(path) {
    if (/^([a-z]+:|\/)/i.test(path)) return path;

    return String(location.href || '').replace(/[^\/]*([?#].*)?$/, '') + path;
  }

  function make(doc, tag, className, words) {
    var node = doc.createElement(tag);

    if (className) node.className = className;
    if (words) node.textContent = words;

    return node;
  }

  window.__slfarmhub = { open: open, setData: setData, close: close, status: status, live: setLive, catalog: catalog, badge: setBadge, hud: hud };
  (window.ExiledToolkitReady = window.ExiledToolkitReady || []).push(startWithToolkit);
})();

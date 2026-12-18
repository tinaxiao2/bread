# Let's Get This

A personal bread-baking log. Each bread has a photo, date, ratings and comments, and
points at the recipe card it followed. Recipes are either baked or "to try", and can be
read in from a photo or screenshot.

## UI copy rules

These are the owner's rules. Follow them on every screen.

- Do not add explanatory text, helper text, subtitles, descriptions, tooltips, or empty-state paragraphs unless I explicitly ask.
- Labels and buttons: 1–3 words. Headings: under 6 words.
- Never describe what a feature does in the UI. The UI should be self-evident.
- Never hardcode facts that can change (counts, dates, statuses, feature lists). Derive them from data or leave them out.
- If you think text is needed, propose it in chat first. Don't add it to the code.
- When editing a screen, remove stale copy rather than adding more.

## How it runs

The app is published as a **private Claude artifact**, the same way the owner's other
apps are. It is not hosted on GitHub Pages or any outside host, and it does not work as
a plain static site: storage, photos and the recipe reader all come from the artifact
runtime.

- Artifact: "Let's Get This". Find it by title with the artifact tools; `tools/publish.md` has the steps.
- The artifact's icon comes from a fixed set chosen by a word passed when publishing. It has no
  bread: `bread` and `food` give a coffee cup, `pizza` gives a concierge bell, `recipe` gives
  a book, and words it does not know (loaf, croissant, wheat, toast, bakery, cake, baking,
  utensils, apple, chef) are ignored, leaving the icon as it was. iPhone's Add to Home Screen
  uses that icon, not the page's own `icons/` or `thumb.png`. **The owner chose the book:
  publish with `icon: "recipe"` or leave `icon` out, never another word.**
- Capabilities declared: `db` (breads and recipes), `assets` (photos), `sample` with
  images (reading a recipe from a picture), `mcp` with the owner's Google Sheets and Google
  Drive connectors (the Inbox).
- There is no build step. The files in `tools/publish.md` are published as they are.
- The page must stay within the artifact rules: classic `<script src>` tags, no service
  worker, no `alert`/`confirm`/`prompt`, no direct camera access (a file input is used),
  no downloads without the `downloads` capability, hash routes limited to plain `#name`.

## Layout

- `index.html` – shell and script tags
- `css/app.css` – all styles
- `data/machine.js` – the bread machine's programs (Cuisinart CBK-110NAS). Program names,
  loaf sizes, crust colour support and times live here as data, never in UI code.
- `js/util.js` – pure helpers: dates, times, amounts, recipe comparison
- `js/achievements.js` – the achievements, each worked out from the log (pure, unit-tested)
- `js/platform.js` – access to the artifact capabilities
- `js/store.js` – data layer: live lists, saving, photo upload
- `js/importer.js` – reading a recipe from an image
- `js/inbox.js` – the Inbox: rows ChatGPT adds to her Google Sheet, read through her connectors
- `js/tomenu.js` – the Menu feed: a row per baked recipe in the same sheet's Menu tab, for her Menu app
- `js/fx.js` – celebrations: sparks, the achievement card, the little loaf for a bake's photos,
  where a page opens from, and the small things that pop out of a tap
- `js/ui.js`, `js/fields.js`, `js/screens.js`, `js/app.js` – the interface
- `js/progress.js` – the "Your progress" graphs on Stats
- `js/vendor/htm-preact.js` – Preact + htm, vendored
- `dev/` – local stand-in for the artifact runtime, and a dev server. Never published.
- `tests/` – unit tests and end-to-end flows

## Data

Two collections and four documents in the artifact database:

- `breads/{id}`: `name`, `date` (YYYY-MM-DD, or '' for "–": not baked yet), `recipeId` (or null), `photos` (list of
  `{full, thumb, stage}` asset ids, cover first; `stage` is `knead`, `proof`, `proofed` or `bake`, or absent;
  `photo` repeats the cover), `ratings` (`crust`,
  `crumb`, `taste`, 0–5 in half steps, 0 = not rated), `notes` (one per rating), `comments`,
  `gifted` (true when the bread or dough was given away),
  `splitFrom` (id of the entry it was split from, or null), `createdAt`, `updatedAt`
- `recipes/{id}`: `name`, `ingredients[]` (`group`, `type`, `amount`, `unit`, `note`, and `part`
  on the rows of a part made ahead: `tangzhong`; groups: `flour`, `water`, `dairy`, `yeast`,
  `salt`, `sugar`, `egg`, `other`),
  `bake` (`programs[]`, `size`, `crust`, `minutes`, `added`, `reason`, and the proofs, one per
  place in the order they happened: the first is `proof[]` (its one place: `machine`, `airfryer`
  or `fridge`), `proofMinutes` and `proofOvernight`; each one after it is an entry of
  `extraProofs[]` (`{proof: [place], minutes, overnight}`); then `ovenTemp`, `ovenMinutes`), `method`, `source`, `link`, `parent` (the label it is filed
  under, or ''), `flag` (ISO country code, or ''), `line` (id of the recipe's first tweak), `tweak` (its number in
  the recipe, 1 for the first), `originals[]` (asset ids of imported images), `basedOn`, `createdAt`, `updatedAt`
- `meta/labels`: `flags` — each label's own country flag, `covers` — the photo (`{full, thumb}`)
  she chose to stand for a label, and `defaults` — the ingredient rows a label's recipes start
  from; all keyed by the label lower-cased.
- `meta/achievements`: `seen` — the achievements already celebrated (id → the day), so each card
  shows once. Whether one is earned is never stored: it is worked out from the log.
- `meta/inbox`: `sheet` (the Inbox spreadsheet's id), `tab` (its tab, `Inbox`), `images` (the
  Drive folder its photos are in), `menu` (the tab the Menu feed writes to, `Menu`) and `app`
  (this app's own claude.ai link, for the feed's links). Kept here, never in this public repository.
- `meta/order`: `toTry` — the owner's ranking of recipes to try, as group keys (`label:<label>` or
  `line:<id>`; keys from before, a lower-cased name, are still read). Recipes not in it come last.

Entries from the first version hold a single `bake.program` instead of `bake.programs`, and
salt as an `other` ingredient named Salt, no `proof` (read as the bread machine), and a single
`photo` instead of `photos`. `LGT.util.cleanBake`, `cleanIngredient` and `photosOf` read both
shapes, so nothing is migrated. Always go through them. `util.regroup` (inside both) also reads
names the way the owner calls them: sugar, brown sugar, honey and molasses named as `other` are
the Sugar row; an `other` named Egg or Egg wash is the Egg row; bread machine yeast is Instant;
canola oil is Oil; ground cinnamon is Cinnamon; hot (warm, cold…) water named as `other` is the
Water row of that kind; powdered skim milk and other dry milks are Milk powder, a kind of dairy.
Cards and summaries show rows read this way (`util.upgradeIngredient`), so a rename needs no
rewrite of what is stored. A proof saved with several places (before each place was its own
proof) is read as a proof per place, the first keeping the time (`util.proofSteps`). Recipes saved before `line` existed are
read as one recipe per name, numbered in the order they were made (`store.lines`); saving one
writes its `line` and `tweak`.

## How the owner's log works

These are decisions the owner made. Keep them.

- **Three levels: label → recipe → tweak.** Example: the label "White bread" holds the recipes
  "Country White Bread" and "Classic White Sandwich Bread"; each recipe holds its tweaks.
  - A **label** is only the text in a recipe's Parent field (`parent`). It has no document of its
    own. A label and a recipe may share a name (label "Mantou" holds the recipes "Mantou" and
    "Milk Mantou").
  - A **recipe** is a line of `recipes` documents sharing a `line`. Its name, label and flag are
    kept the same on every tweak (`store.setShared`). Renaming it renames every tweak, and the
    breads still called by its old name ("Old", "Old II") (`store.renameBreads`).
  - A **tweak** is one document: a distinct set of ingredients and baking details. Tweaks are
    numbered I, II, III in the order made (`util.roman`).
- **Names never join anything** (the Inbox's Overwrite is the one exception, and it asks). A recipe goes under a label only through the Parent field. A
  bread joins a recipe only when it was started from one (Bake again, Bake this, Use recipe, or
  a name suggestion tapped in the bread form). Typing a saved recipe's name makes a new recipe.
- **Where a bread's tweak goes** (`util.planRecipeSave`): on the recipe's tweak with the same
  ingredients and baking details, else a new tweak (the next number). Editing the only bread
  on a tweak edits the tweak in place.
- **A bread's name defaults to its recipe's name plus the tweak's numeral from II on**
  ("Country White Bread", "Country White Bread II") and follows the form as the baking changes
  (`store.previewName`), until she types her own. The recipe keeps its own name.
- **Cover photo** of a group (Gallery tile, Recipes card thumbnail, first in the recipe page's
  carousel): the one chosen in Edit parent, else the first photo of the newest bake
  (`store.groupPhotos`). A chosen cover whose bread is deleted falls back to that.
- **Recipes tab**: one card per label (or per recipe with no label). Baked has a sort like the
  Gallery's (default Most recent, held while the app is open); To try keeps her drag ranking. A label with several recipes
  shows "N recipes" like the rating: icon and text, no background.
- **Recipe page**: at the top, a carousel of every photo of every bake under the label (newest
  bake first; dots, or "3 / 14" past 10 photos); the label as the heading, with a pencil to rename
  it, pick its cover from its photos and set its default ingredients ("Edit parent": every recipe
  under it, its flag, cover, defaults and To try place follow, `store.renameLabel`); arrow buttons step between its recipes (newest
  recipe first; it opens on the one baked last); below, that recipe's tweaks I, II, III, with the
  ingredient lines that differ from I highlighted.
- **Flags**: a recipe can carry a country flag, picked beside the Name field. It is kept the
  same on every tweak (`store.setShared`) and shows before the name everywhere (`ui.Named`).
  A label can have its own flag, picked beside the Parent field (`store.setLabelFlag`, kept in
  `meta/labels`); without one it shows the flag of its first recipe that has one. Stored as the
  ISO code, drawn as the emoji. The first choice after "–" is **Global** (`GLOBAL`, drawn as 🍞)
  for breads made everywhere; it sorts and counts like a country named "Global".
- **Parent is a dropdown**: "–", the labels already in use (never the recipe names), A to Z,
  then "New…" to type a new label.
- **Recipes to try are ranked** by dragging their rows (same hold-then-drag as photos,
  `ui.useDragOrder`).
- **Gallery has a Recipes · All toggle** (top right). The app opens on the view and order last
  chosen, remembered on the device (localStorage); **Recipes, by Rating** the first time. All is every
  entry; Recipes is one tile per label (or recipe with no label) that has been baked. Tiles show the rating at the
  top left, where Dough shows on an entry not baked yet (dough is not rated). In the Recipes view the number of baked entries is a toffee-brown (#C27C3A)
  bubble at the top right, sized like an iPhone badge on an app icon (about a third of the
  tile's width, overlapping the corner; the tiles have extra side margin so it clears the
  screen edge), and one card per extra entry (up to 3) steps
  diagonally up and to the left behind the tile. Under the toggle, **Filter by** (icon +
  brown text naming the current choice; no outline when tapped) sorts either view: Most recent, Most baked,
  Rating (unrated last), A to Z, Country (by country name, no flag last).
  Ties: Most baked goes to the better rated, then the most recent with a photo, then those with
  none. Rating puts ties and the unrated in order of most baked, then the most recent with a
  photo, then those with none.
- **The + button opens two choices: Recipe and Bake.** Recipe is a new recipe (From photo at the
  top, when the reader is available). At the end of a new recipe, and of one being checked after
  reading, is the tick box **Add bake**: ticked, saving the recipe opens the bread form on it
  straight away. Bake is a bake of a recipe already saved: the bread form opens on the list of
  recipes; tapped away, it is a blank bread (with nothing saved yet it opens blank). Add recipe
  on the Recipes tab is unchanged.
- **The Inbox** (`js/inbox.js`): the owner has ChatGPT add recipes to a Google Sheet (tab Inbox:
  added, type, name, recipe — one JSON object —, images, source, link, notes, imported) and
  their photos to a Drive folder. When rows are waiting (`imported` empty), the + button shows a
  third choice, **Inbox** with their count; it opens a sheet of the rows. Tapping one opens Check
  recipe filled from it, its photos (named in `images`, found in the folder) kept as the recipe's
  originals, Add bake ticked for a row of type `bake`; saving writes the day into `imported`.
  When the row's name is a saved recipe's (capitals and spaces aside), it asks first: **Overwrite
  {name}?** with **New recipe** and **Overwrite**. Overwrite opens that recipe's latest tweak in
  Check recipe with the row's ingredients, method, source, link, oven and crust laid over it
  (wherever the row has them); its name, label, flag, programs and proofs stay, and it saves onto
  that tweak, so the breads on it stay with it. The owner chose this: a recipe she logged with
  partial details is completed by ChatGPT. The
  × on a row writes `skipped`. A row marked `example` is never offered. The sheet's columns are
  found by the header row's names. The dev stand-in serves a sheet from `lgt-dev-inbox`.
- **The Menu feed** (`js/tomenu.js`): her Menu app (a separate artifact, its own repository)
  takes baked recipes into its Dishes through an inbox of its own. A few seconds after the log
  loads or changes, every baked recipe (a `line` with a dated bread) that has no row yet in the
  sheet's Menu tab gets one: added, id (the line id), name, label, flag (the emoji), link,
  imported. Rows are only ever added, never changed; Menu writes `imported` (the day, or
  `skipped`). The link is `app#recipe-<id>`, and **`#recipe-<id>` opens that recipe** (its
  latest tweak's page, over the Recipes tab). Dishes from Bread carry no steps: the link is how
  she reads the method. Nothing is written without `menu` in `meta/inbox`.
- **From photo on New bread saves a recipe, not a bread**: it opens Check recipe on top of the
  bread form; saving closes both and the recipe goes to To try. Cancel returns to the bread form.
- **Sources from Reddit are just "Reddit"** (`util.cleanSource`, applied on save, when
  reading a recipe in, and when showing older ones): the link carries the subreddit and user.
- **Baked, To try and Dough are derived, never stored.** A bread counts as **baked once it
  has a date** (`store.isBakedBread`); an entry dated "–" (the button beside Date) is still a
  plan. A recipe is baked when a baked bread points at one of its tweaks, and "Baked n×"
  counts baked breads only. Photos do not decide it. (The owner chose this: recipes read in through New bread were showing as baked
  before anything was baked.) An entry is Dough until a bake is recorded: a program
  that is not a dough program, or an oven step (`LGT.util.isBaked`).
- **Programs can be combined** (for example Dough then Bake). The program marked `manual`
  in `data/machine.js` (Bake) has its time typed in as "added time", so the added time and
  its reason only exist, and only show, when that program is chosen.
- **A blank recipe starts with** flour (AP), water (Room temp), yeast (Instant) and salt, every
  measurement in grams. New rows always start in grams, except eggs: an egg row starts at 1
  with no unit. Salt has its own row. Water has a kind: Room temp, Lukewarm, Warm or Hot; Room temp
  water reads as just "Water" on cards (`util.ingredientName`).
  Yeast: Instant (the default) or Active dry (bread machine yeast is Instant). Dairy, Sugar (Sugar,
  Brown sugar, Honey, Molasses) and **Egg** (Egg, or Egg wash) are rows added on demand, several
  allowed. A second Dairy row after Milk starts as Butter (`util.nextType`). The chips offer
  Flour, Dairy, Sugar, Egg, Tangzhong, then every named ingredient the owner has used before,
  except the ones she does not want offered (`util.UNOFFERED`: Gluten; a recipe may still list it).
- **Tangzhong** is a function, not an ingredient: its chip adds a block of two rows, Bread flour
  20 g and Milk 100 g (`util.PARTS`), each marked `part: 'tangzhong'`. The amounts are a starting
  point, shown in gray until changed (`_hint`), and are saved as they stand. One tangzhong to a
  recipe. On a card its rows come first under the heading Tangzhong; in a one-line summary it is
  the single word. Its flour counts as flour used. (Recipes from before that list "Tangzhong" as
  one named ingredient are left as they are.)
- Rows that were only offered (`_auto`) and left without an amount are not saved.
- **A parent has default ingredients** (Edit parent, "Set default ingredients"): rows with their
  kinds and amounts, each taken away with a − at its left, added with the + chips
  (`store.setLabelDefaults`, kept in `meta/labels`). Choosing that parent in the Parent dropdown
  fills the form with them, gray until changed, but only while nothing has been entered
  (`util.untouched`): amounts she typed are never replaced. A renamed parent keeps them.
- **Proofing** records where and for how long, a row per place: tapping a place (Bread machine,
  Air fryer, Fridge) adds a proof there after the others, with its own time; tapping it again
  takes its row away (`util.toggleProof`). There is no separate "2nd proof" control: the second
  place tapped is the second proof. A different place is a different tweak. Each starts at its
  usual time (`util.proofDefault`): the machine 65 min (`machine.proofMinutes`), the air fryer
  1 h, the fridge **Overnight**. A new form has the machine with no time; it gets its 65 min
  when Dough is chosen. The owner's rule: Dough's 1 h 30 is 25 min of kneading plus a 65 min
  rise, and the rise is logged as the proof, so Dough's time is always 25 min (`kneading`); with
  a machine proof the two add up to 1 h 30, and Stats never counts the rise twice. Times she set
  are kept.
  - The time is set on a **wheel** (her "rolodex"): every 5 minutes to 3 hours, wider steps to
    12 hours, then Overnight (`util.proofTimes`; a time saved off those steps is offered too).
    The row shows the time with the ones either side of it, like the edge of the wheel; tapping
    it opens the wheel in a sheet. It is not left open in the form on purpose: the form scrolls
    the same way, and a wheel under the thumb would be turned by accident, which would change
    the tweak. The same choices are a plain list for a screen reader (and the tests).
  - Overnight is stored as `overnight`, with no minutes. Where time is added up (Time spent, the
    hours achievements) it counts as 8 hours (`util.OVERNIGHT_MINUTES`). **Claude chose 8: ask
    before changing it**, since it moves her totals.
- **Ratings** go in half stars: the left half of a star picks the half.
- **Date** field is narrow with the date centered, and the "–" button beside it.
- Dropdowns in ingredient rows use slightly smaller text (14.5px); the viewport has
  `maximum-scale=1` so iPhone does not zoom in when one is tapped.
- **Several photos per bread.** The first is the cover in the Gallery; the bread page swipes
  through them. In the form the photos wrap in a grid with + last, and are put in order by
  dragging (mouse: drag; phone: hold briefly, then drag, so a quick swipe still scrolls).
  Photos picked together are added in the order picked. iPhone always shows its own menu
  (Photo Library / Take Photo / Choose File) for a web page's file picker; a page cannot
  skip it, so do not try.
- **Stats** (third tab): flour used, loaves, recipes, countries, favorite, highest rated, time spent and the country list, all derived in
  `store.stats`. Tapping Flour used opens it full width with the flour by kind (AP flour, Bread
  flour…), most first. Two more number tiles: Recipes (every recipe, baked or to try) and
  Countries (how many countries they are from). Tapping a tile's heading opens it full width
  (one at a time; the tile beside it goes full width too): Flour used → flour by kind; Loaves →
  the recipes baked, most baked first, with "n×"; Recipes → every recipe A to Z, baked ones in
  brown and the rest in gray. Each recipe in those lists opens its recipe page.
  Every Stats heading starts with an emoji: 🌾 Flour used, 🍞 Loaves, 📖 Recipes, 🌍 Countries,
  ❤️ Most baked (was Favorite), ⭐ Highest rated, 🌟 Average rating (of every rated, dated bake,
  one decimal, with a star), ⏱️ Time spent, 🗺️ Countries (the list). Highest rated is the label (or recipe) with the best-rated bake (ties: more
  baked, then more recent). Tapping the favorite's or highest rated's name opens its recipe page
  (on the recipe of the latest or best bake), or the bread when it has no recipe. Those two names
  stay on one line and at one size: when either is too long, both are set smaller until both
  fit. **Countries** lists where the recipes are from: every recipe once (baked or to try), by its
  flag or else its label's, most first; recipes with no flag are left out. Each row shows
  "baked / all" (no label) and taps open to list its recipes A to Z, the ones not baked yet in
  gray; tapping one opens its recipe page. The list shows five countries (in the chosen order)
  until the "+N" under it is tapped. At the right of the list's heading: recipes tried
  / all recipes, across every country listed. Above the list's box, a sort like the Gallery's (icon +
  brown text, remembered on the device): Most recipes (the default; ties by country name), Most recent
  bake, Most baked (loaves), Rating (best bake, unrated last), A to Z. Loaves and the favorite count baked (dated) entries; flour and time
  count every entry. Flour in cups or spoons is converted at about 120 g a
  cup, and flour is shown in pounds (`util.fmtWeight`). Time is machine programs + Bake's added time + proofing (a night counts as 8 hours) + oven. A split copy's dough
  (flour, machine time, proofing) is counted once, with the entry it came from. The favorite
  is the label (or recipe with no label) with the most entries.
- **Calendar** (🗓️, on Stats; `BakeCalendar`): the month, each day with a bake showing its photo
  (or its bread's emoji), several bakes a small stack with the count in a bubble; one opens its
  bread, several open a sheet of them. The arrows go back to the first bake and up to this month.
- **Your progress** (📈, on Stats after the four number tiles; full width, two tiles tall): graphs
  of the log over time, one at a time, chosen with emoji tabs: 🍞 loaves so far, ⭐ each bake's
  rating, 🌾 flour so far, 📖 recipes baked so far, 🌍 countries so far (`store.progress`,
  `js/progress.js`; only the graphs with something to show). The counts climb like stairs, a
  step at each bake; on Countries a flag stands where each was first baked. Touching or dragging
  across the plot finds the nearest bake (arrow keys step along); the row under the plot names
  it, with its value and day, and opens it: the bake, or for Recipes and Countries the recipe of
  that first bake. It starts on the latest. The emoji of what was baked rides the line.
  - Chart rules followed here (keep them): one series per graph on one scale from zero, so no
    legend and never two scales; the line in toffee (checked for contrast on the card), words and
    numbers in the text colours; solid hairline grid, a few round steps, no number on every
    point; the points are also a table for a screen reader.
- **Achievements** are worked out from the log every time (`achievements.evaluate` from
  `store.achievementFacts`, counted the way Stats counts): each has an emoji, a name, what earns
  it, how far along she is, and the day it was earned. **The names are the owner's own.** The
  catalog is `CATALOG`, `STAMPS` and `COLLECTORS` in `js/achievements.js`; that file is the list.
  - **Hers word for word (name and goal; never change these):** Fifty shades of grain (50
    loaves), Our daily bread (365 loaves), Commercialized (25 lb of flour), Breddit (10 recipes
    baked from Reddit), Chef de Cuisinart (10 from Cuisinart); the first bread from a country:
    Like naan other (India), Gluten tag (Germany), Bing bing (China), Great British Bake-off
    (UK), Challahback girl (Israel), So da-lightful (Ireland), For focaccia’s sake (Italy),
    Pan-chant for baking (Japan), Life is pain (France), On a roll (Sweden), Kaboom pao
    (Brazil), Everything bagel (Poland), Roti, set, go (Malaysia); and Eat, pray, loaf: a bread
    from Italy, one from India and one from Southeast Asia (`SOUTHEAST_ASIA`).
  - **Names she offered, matched to goals by Claude** (ask before changing which name goes with
    which goal): loaves 1 Bread-y or not, 10 Doughmesticated, 13 Baker’s dozen, 25 Yeast mode,
    100 Doughverachiever, 221 221B Baker Street, 500 Kingbaker; days in a row 3 Rise and shine,
    7 Seven minutes in leaven; in one day 2 Dealbaker, 5 Bake no prisoners, one recipe twice
    All’s fair in loaf and war; one recipe 5 times Fleischmann’s Fave; hours 24 Loafing around,
    100 Bread, sweat, and tears; flour 5 lb Flour child, 10 Flour power, 50 Joan of Starch, 100
    Bread equity; 5 kinds of flour Flour rangers; 10 loaves with AP Soft flour, with bread flour
    Submissive and breadable; Eat your wheaties (whole wheat), Catcher in the rye (rye), Yeast of
    Eden (2 kinds of yeast), Butter together (butter), Knead for speed (the machine's fast
    program); Half-baked (a dough logged), Pillsbury doughboy (10 doughs), Reap what you dough (a
    dough baked in the oven), Dough not disturb (proofed in the fridge), The butcher, the...
    (every proofing place), Troublebaker (time added to a bake), My butter half (a Split), Bake
    the rules (a recipe tweaked), Bake it till you make it (tweak V), Bake a leg (all four photo
    stages on one bread); Roll model (10 recipes baked), Easier bread than done (25 saved),
    Knowledge is flour (50 saved), Baking news (a recipe read from a photo); named for what was
    baked: Roll with it (rolls), No bun intended (buns), Mind your biscuits, Unlimited
    breadsticks; ratings: Rising star (4+), In crust we trust / Crumb club / Doughpamine (5 stars
    for Crust / Crumb / Taste), The best thing since sliced (5.0), Upper crust (five 5.0s),
    Well-bread (ten 4+), Loaf at first sight (a first bake rated 5), We’re toast (2 or less);
    gifts: 1 Givers and bakers, 5 Take my bread away, 10 Breaking bread, 25 Made with loaf,
    Heartbaker (a 5-star loaf given away); the calendar: Loaf, actually (Dec 24–25), Don’t go
    baking my heart (Feb 14), Hot cross buns (Good Friday to Easter Monday); countries:
    Bakersfield, CA (US), Bakin my way downtown (5 countries), Let them eat bread (5 breads from
    France), Doughmestic affairs (10 from the US); Master baker (25 achievements earned).
  - Any other country she has a recipe from gets one named for the country.
  - Offered and not used yet: The baker’s wife.
  - A goal must only ever go up: nothing that un-earns itself as the log grows.
  - `since` on an entry is the day its name replaced another (France was "France"): one
    celebrated before that day is celebrated again (`achievements.uncelebrated`).
- **Achievements on Stats** (🏆, after Time spent): "earned / all" at the right; rows with the
  emoji, name, goal, and the day earned or "have / need" with a bar. Earned first (latest on
  top), then the nearest. Five rows until opened, like the country list. Tapping an earned one
  makes it hop and throw sparks.
- **Celebrations** (`js/fx.js`), in the manner of the owner's Throughline app: gold four-point
  sparks where something good just happened, and a dark card that springs up for a milestone.
  - A new bread: its tile (marked `data-fresh`) settles in, the little loaf is baked on it in a few
    quick beats (`fx.lapse`: dough, risen, scored, golden; a dough stops at risen; an entry dated
    "–" is not baked at all), and then it throws sparks, with the emoji for what was baked
    (`fx.breadEmoji`: 🥖 🥐 🥨 … else 🍞) floating up and the recipe's flag among the sparks. If its
    tile is not on the page in front, the Gallery tab catches it instead (no loaf there).
  - A new recipe: the same on its To try row, with 📖; else on the Recipes tab.
  - A rating: the stars up to the one picked pop in turn and throw sparks, the most for five.
  - A photo: the little loaf at the photo's stage (see photo stages): a ball of dough, dough
    risen over a bowl, a scored pale loaf, a golden loaf with steam. Changing a photo's stage
    shows the loaf for the new one.
  - An achievement earned: the card (emoji, name, goal) springs up about a second later (after a
    new bread's own greeting, `fx.settling`), sparks behind it; it leaves by itself or at a tap and
    never takes a tap meant for anything else. Several at once share one card. The very first
    time, that is everything earned so far. A card for one has rays turning behind its emoji. It
    leaves into the Stats tab, which hops as it catches it; with a page open on top it just fades.
  - Small ones: sparks where a dragged row or photo is dropped; a perfect 5.0 chip catches the
    light; a perfect loaf's page sparkles when opened; the tab icon hops when chosen; pages,
    sheets and dialogs arrive rather than appear; tapping the Gallery's title makes it hop, and
    every fifth tap rains bread.
  - More: Gallery tiles arrive in turn (again when the view or order changes), the cards behind
    a tile fan out and its count pops in; Stats numbers run up to their value (`ui.CountUp`),
    bars fill, opened lists arrive a row at a time; a bread's stars fill one after another;
    chips, toggles and the flag pop when chosen; an achievement's emoji rains behind its card
    (`fx.rain`); five stars for crust, crumb and taste together throw stars (`fx.perfect`);
    the first bake of a recipe adds 🎉 to its sparks; marking a gift lifts the box's lid.
  - Waiting is dough too (`ui.Dough`): kneaded while a recipe is read and in the Save button
    while a form saves, rising while the log loads.
  - The third round:
    - **Pages open out of what was tapped** (`fx.origin` → `--ox`/`--oy` on the page, `ui.layer`)
      and shrink away when closed: `nav.close` marks them `leaving` and takes them off 190 ms
      later (at once when nothing should move). A leaving page takes no taps and is not "the page
      in front". A photo opened whole grows from the tap too; a sheet tapped away slides down first.
    - **Tab bar**: a butter pill glides to the tab chosen (`.tabind`), and the tab's page comes in
      from that side. The + button throws a ring.
    - **Opening the app**: the title arrives a word at a time and a 🍞 pops out of the end of it
      (`fx.hello`, once per opening). Some seconds later a pastry looks over the tab bar and ducks
      back (`fx.peek`, once per opening, only while the tabs are all there is to see; the kinds she
      has baked). Tapping it catches it: it bursts and a few more fall. On a day worth marking, its emoji fall once that day (`achievements.occasion`:
      the calendar achievements' days, New Year's Day, World Bread Day on Oct 16, and the day of
      the year of her first bake; remembered in `lgt-occasion`).
    - **Forms**: a small emoji at the end of the Name label follows the name typed
      (`fx.breadEmoji`). Choosing a setting, a proofing place or an ingredient chip throws its
      emoji (`fx.puff`); the emoji are data: `emoji` on each program in `data/machine.js` and each
      of `util.PROOF_PLACES`, and `util.ingredientEmoji` for ingredients. A number that fills
      itself in (a program's time, the machine's proof) flashes, as does the name when it follows
      the recipe (`.filled`); what she types does not. Removing a row, a proof or a photo leaves
      a puff of flour (`fx.poof`). Split throws ✂️. Check recipe opens with sparks (`fx.read`).
    - **Pages**: photos fade in once loaded (`img.ph` → `.in`), and a page's photo comes into
      focus as it does. Where the browser can tie motion to scrolling (`@supports
      (animation-timeline: scroll())`) the photo falls behind a little as the page scrolls. The
      page's flag waves; ingredient lines arrive in turn and the ones that differ glow; a tweak's
      numeral is stamped; tapping a bread's stars makes them blink (`fx.twinkle`); the current
      carousel dot is a pill; stepping between a label's recipes brings the next in from that side.
    - **Lists**: Recipes rows arrive in turn, only while the list appears (`ui.useArriving`: a
      row moved by dragging must not arrive again, because a moved element replays its CSS
      animation); the Baked / To try counts pop when they change. In the Gallery the cards behind
      a tile fan wider under a press, a gift's lid lifts as its tile arrives, and Dough breathes.
    - **Stats**: cards arrive in turn; each heading's emoji has a small life of its own
      (`ALIVE` in `js/screens.js`: the heart beats, the clock ticks, the wheat sways, the globe
      turns through 🌍 🌎 🌏); the average's star spins in; a country's flag waves when its row
      opens; a locked achievement shakes its head when tapped; a bar at 80% or more catches the
      light.
  - Rules: decoration never blocks a tap (`pointer-events: none`; the achievement card and the
    pastry take only the tap meant for them), adds no copy, and stands
    down for `prefers-reduced-motion` (one blanket rule at the end of the stylesheet: cards still
    show, nothing flies, numbers are simply there, pages open and close at once; what is tied
    to scrolling is switched off by name, since no duration shortens it). `window.__lgtQuiet`
    (set by the tests) turns it all off and holds CSS animation still (`html.quiet`); the flows
    about celebrations open with `fx: true`. Anything that must end in a set place is a keyframe
    animation with both ends written out, not a transition from wherever an animation left it
    (the achievement card's flight jumped until it was).
- **Photo stages.** The owner takes a bake's photos at four moments: kneading, proofing, after
  the proof and before the bake, and baked. Each photo keeps its stage (`photos[].stage`;
  `util.STAGES`: Kneading, Proofing, Proofed, Baked). A new photo starts at the stage its place
  stands for (the 1st kneading … the 4th and any after baked, `util.stageAt`); the chip on the
  photo in the form changes it, or takes it off ("–"). The bread's page (and a label's carousel)
  shows the chip on each photo. Photos from before have no stage until she gives them one. The
  cover is still the first photo.
- **Gifted.** The gift box beside the date marks a bread or dough as given away (`gifted`). It
  shows as a small gift on the entry's tile and beside the date on its page, and counts towards
  the gift achievements. A Split copy starts ungifted.
- **Split** on a bread's page opens a copy of the entry (name, date, photo, ratings, comments,
  recipe) that is saved as a new bread. It is for one dough baked two ways: change the
  baking on the copy and it becomes the recipe's next tweak, and the copy's name follows. The copy records
  `splitFrom`. The copies share
  the photo they started with, so a photo is deleted only when no bread uses it any more.

## Working on it

```
npm test            # unit tests + end-to-end flows in a phone-sized browser
npm run dev         # local preview at http://localhost:4173 with stand-in storage
```

The stand-in in `dev/` only imitates the artifact runtime. The real database, photo
storage and recipe reader can only be exercised in the published artifact under the
owner's login, so say so when reporting what was tested.

The repository is public. Never commit the owner's photos, screenshots or recipes.

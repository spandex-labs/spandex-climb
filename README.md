# SPANDEX CLIMB

[![Checks](https://github.com/spandex-labs/spandex-climb/actions/workflows/ci.yml/badge.svg)](https://github.com/spandex-labs/spandex-climb/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

**[Ride in the browser](https://spandex-labs.github.io/spandex-climb/)** · [Report a problem](https://github.com/spandex-labs/spandex-climb/issues) · [Discussions](https://github.com/spandex-labs/spandex-climb/discussions)

Free and open source. Support development on Ko-fi: https://ko-fi.com/spandexlabs

A retro 8-bit indoor cycling app for your smart trainer. It runs in the browser or as a desktop app:
structured workouts, long climbs, chiptune techno and fans painting your name on the road. No
account, no subscription of its own, and your rides stay on your computer.

<!-- Screenshots: add the images to docs/screenshots/ and link them here. -->
> _Screenshot: a climb with the crowd (coming)_
>
> _Screenshot: a workout with the power display (coming)_
>
> _Screenshot: the workout builder (coming)_

## Features

- Smart-trainer control over Bluetooth: ERG, slope simulation, power, cadence and heart rate
- Imports and exports `.zwo` workouts; drag-and-drop workout builder and generator
- Training plans, calendar, FTP tests, fitness chart (CTL, ATL, TSB)
- Four invented climbs and five other sceneries, drawn in code
- Ghosts of your own rides
- A locker room with items to win, one for every completed ride
- `.fit` export; Strava upload in the local and desktop versions
- 100 original tracks and playlists, or ride to your own music with the game's effects on top
- Heart-rate zones, and an optional protection that eases the power near your maximum
- Words of encouragement on hard efforts, levels with medals, and badges

## Supported browsers and trainers

| | |
| --- | --- |
| **Chrome, Edge** (Mac, Windows, Linux, Android) | Everything. Linux may need an extra browser setting, see [pairing problems](docs/pairing-problems.md). |
| **Safari, Firefox, any browser on iPhone or iPad** | No Bluetooth, so no trainer. The mock trainer works. |

- **FTMS** (Fitness Machine Service) gives power, cadence, ERG and slope simulation. Most current
  smart trainers offer it.
- **Cycling Power Service** is the fallback for power and cadence.
- **An older vendor protocol** is used for ERG and slope on some trainers that offer no FTMS control.
- **Heart-rate straps** using the standard Heart Rate Service are optional.

## Quick start in the browser

1. Open <https://spandex-labs.github.io/spandex-climb/> in Chrome or Edge.
2. Press **PAIR MY TRAINER** (pedal a few strokes first), or **TRY WITH MOCK TRAINER**.
3. Set your FTP, weight and name under **SETTINGS → RIDER**, then press **RIDE**.

The hosted web version **does not upload to Strava**. A Strava application only accepts a limited
number of athletes (one at first, 10 on request), so one shared application cannot serve everyone,
and a static page has nowhere safe to keep its secret. Use **.FIT** and upload the file on
strava.com, or run the app locally with your own keys.

## Run locally with Strava

1. Install [Node.js](https://nodejs.org) 22.12 or newer.
2. In this folder:

```bash
npm install
```

```bash
npm run dev
```

3. Open <http://localhost:5173> in Chrome or Edge.

That is enough to ride: no keys or `.env` file are needed. For uploads, add your own keys under
**SETTINGS → CONNECT → STRAVA KEYS** ([how to get them](#setting-up-the-strava-api)).

No trainer at hand? Open <http://localhost:5173/?mock>.

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run build` | Type-check and build into `dist/` |
| `npm run build:pages` | Build the static web version (set `BASE_PATH`, such as `/spandex-climb/`, if it is not served from the root) |
| `npm run preview` | Serve the built app |
| `npm run app` | Build and open the desktop app |
| `npm run dist:mac` / `dist:win` | Make the installers (see [Desktop app](#desktop-app)) |

## Intervals.icu (optional)

Off until you connect it, and it works in the browser and the desktop app.

1. On intervals.icu, open **Settings → Developer settings** and note your athlete ID and API key.
2. In the app, open **SETTINGS → CONNECT**, enter both and press **SAVE AND CHECK**.

You can then send a finished ride from the results screen, put a workout from the builder or the
calendar on your Intervals.icu calendar, and ride the workouts planned there for the next 14 days
(**CALENDAR → BROWSE INTERVALS.ICU CALENDAR**). Treat the API key like a password: it gives access
to your Intervals.icu account. **DISCONNECT INTERVALS.ICU** deletes it from the device. Not
affiliated with Intervals.icu.

## Importing .zwo files and building workouts

- Drop `.zwo` files anywhere on the window, or use **IMPORT .ZWO**.
- Supported: Warmup, Cooldown, Ramp, SteadyState, IntervalsT, FreeRide and textevent.
  MaxEffort is ridden as free ride; other elements are skipped with a warning.
- For Warmup, Cooldown and Ramp, `PowerLow` is the **start** and `PowerHigh` the **end**,
  so a cooldown with `PowerLow="0.5" PowerHigh="0.3"` ramps down.
- **WORKOUT BUILDER** makes your own, saves them and exports `.zwo`. In the graph, drag a block
  to move it, its top to change power, its right edge to change length (repeats for intervals).
  Rows in the list can be dragged too. With the graph focused: ←→ pick, ↑↓ power, Shift+←→ length,
  Alt+←→ move, D duplicate, Delete remove. Text events in imported files are kept, but the builder
  cannot edit them.
- The library at the left of the builder holds every workout, yours included, sorted by kind. Search
  and filter it, pick a length, open, copy or delete. You can put a workout under another kind.
- **TRAINING PLANS** has multi-week plans (Dust Off, Engine Room, Overclock and more) and
  single weeks. A session is ticked off once you ride at least 80 % of it, or tick it yourself.
- **MAKE ME A PLAN** asks three short questions (your goal, you, your time) and lays out a whole plan from your recent rides: which training goes on which day
  and why, a careful rise in load, easy weeks, rest days and a taper before an event. Any workout and
  any day can be changed before you save. **MAKE A NEW ONE LIKE IT** starts again from the same answers. When you miss rides or your fitness moves, the app offers to adjust the weeks to come; it
  never does so unasked. The rules are in `docs/training-science.md`.
- **Your own plans:** **BUILD MY OWN**, or **MAKE MY OWN COPY** of a built-in one, opens a board of weeks
  and days with the workout library beside it. Choose a day and then a workout, or drag workouts and
  `.zwo` files onto days. **EDIT FIRST** changes a workout on its way in, **+ NEW WORKOUT** builds one,
  **SURPRISE ME** picks one. Copy weeks, undo, and see hints about rest days, hard rides on tired legs or jumps in load. They never change your plan.
  Own plans are shared by all riders; each rider has their own progress. They stay in this browser.
- Load Points in the setup and builder screens is an estimate; free ride counts as 60 % FTP.

## Using the app

### Riding

The **◀ ▶** box on the title screen changes the scene.

Menu → connect trainer (you are asked when none is; or **SETTINGS → CONNECT**) → pick scenery, ride mode, ghost and workout →
3-2-1 → ride → results. The screen is kept awake during a ride.

| Key | Action |
| --- | --- |
| Space or P | Pause / resume (Esc pauses) |
| N | Skip interval |
| ↑ / ↓ or + / − | Target ±5 % (flex; going up has no limit) |
| M | Mute |
| . | Next music track |
| ← / → | Slope in free ride (−10 to +15 %) |
| L | Scanlines |
| F3 or \` | Debug overlay with FPS (or add `?debug` to the address) |

Mock trainer only: **W / S** power, **A / D** cadence, **X** stop or start pedalling,
**H** heart-rate sensor on or off.

On climbs, and in a free ride with a slope, the road ramps up above the landscape. A road sign on
the right of the ride screen shows the gradient where you are, with a line for the 200 m behind and
600 m ahead (in free ride, only behind). In a workout on a mountain scene it is the mountain's road: your speed
follows it, while the resistance stays with the workout. Point at a climb's profile to read the gradient anywhere on it.

The rider stands out of the saddle from 108 % of FTP and sits again at 100 %. Finish a workout,
climb or test and the arms go up before the results (any key or click skips). There may also be
something to find on the title screen.

Set your FTP and weight under **SETTINGS** first: every target scales with FTP. Your name there is painted
on the road on the climbs and Grand Boulevard.

### Ride modes

Every ride starts with a last screen for the scene and **ERG on or off**; the choice is remembered
per rider. Climbs, free rides and FTP tests set this themselves.

- **ERG on (trainer sets power).** The trainer forces the target, so power is not judged. You are on
  target by keeping cadence in a window: the workout's own cadence ±5 rpm if it has one, otherwise your
  rolling median ±8 rpm (after the first minute; before that the window from settings, 85–95).
  Target changes ease in over 3–10 s (settings).
- **ERG off (you hold the watts).** The trainer gets a slope, worked out from your weight and wheel
  speed once per target, and you are on target when your 3 s power is within ±5 %. If it feels too light or
  too heavy, move **ERG off: resistance** in settings (above 100 % is heavier). This has only been
  tried on the mock trainer, so expect to calibrate it on a real one.

### Heart rate

Under **SETTINGS → HEART RATE** you can give your age or maximum heart rate and adjust the five zones.
**Protection** is off until you switch it on. The limit is your maximum plus a number of your
choosing (it may be negative). From 5 beats below it the power is eased a little at a time; at the
limit it is cut further and an alarm shows. It returns slowly once your heart rate settles. FTP tests
only warn. It needs a strap, it is not a medical device, and it cannot promise to keep you safe.

### Extras

Switch these on or off under **SETTINGS → EXTRAS**. Levels are on to begin with, the others off.

- **Badges**, shown under **HISTORY**.
- **Levels.** Every ride of five minutes or more earns glitter: one for each minute (at most 180), one
  for every two Load Points (at most 75), and 25 extra on your first three riding days of a week.
  The bar up the left of the ride screen fills from your last level to the next: teal from before, yellow
  from this ride, starting once it is five minutes old.
  Glitter makes levels, and every new level wins something for the locker room. Turning up often
  counts for more than going hard.

The results show how much of the ride you were on target, and what you won for the locker room. The
item is saved with the ride, so history and the ride picture show it too.

### Ghosts

Rides store power, speed and distance for every second. On the ride screen pick **MY BEST**,
**MY LAST** or an imported ghost: a see-through rider shows where it is and the HUD shows the gap.
**GHOST** in history (or **EXPORT GHOST** after a ride) writes a `.json` file a friend can import.

### Cobble Classic

**Weather.** Each ride is either sunny and dusty or rainy with deep mud and puddles, picked at random
at the start and kept to the end. Behind the menus a new day is picked each time the loop starts over.
In the wet, riders get plastered.

**The finish.** A workout or 20 minute test stays on the cobbles for its whole planned time. When the
time is up, the ride is saved and the velodrome comes into sight: 30 seconds up to the entrance, then
10 seconds inside, with one corner and the sprint to the line. Any key skips it. Stopping early skips
it too, and free rides have no set end, so they stay on the cobbles. The menu backdrop shows the same
run in a loop, entering after 50 seconds.

**The rider.** On a ride, drinks, snacks and other routines come about once a minute; behind the menus
they come more often.

### Life on the road

The rider drinks, pours water over their head, eats, collects a musette, takes a bottle from the
roadside or a sticky bottle from the team car, and more. It happens now and then, or when you click
the rider. After the feed zone the empty bag stays on until the next trash zone, and a thrown bottle
bounces down the road. Busy stretches have fans running alongside, and the odd (censored) streaker.
On the climbs and Grand Boulevard, fans paint ALLEZ, GOGOGO and more on both sides of the road.
Give your rider a name and it is painted too.

### Locker room

Every completed ride wins one new item, picked at random: jerseys, shorts, socks, shoes, gloves,
leg warmers, arm warmers, headgear, sunglasses and bikes, all in eighties style. Nothing is rarer than anything else. Put them
on under **LOCKER ROOM**, where the rider dances to the music in the changing room; click for another
move. A ride counts when you finish it, ride at least 80 % of a workout, or free-ride for 10 minutes.
Each rider profile has its own locker.
Everybody starts with three jerseys, shorts, socks and shoes and one of everything else; the rest has
to be won. The arrows show what you own; what there is to
win stays a surprise. **LEVEL AND BADGES** there tells how far you are, as does the level at the top left
of the menu: point at it for more, click it to go there.

To show everything without winning it, set `UNLOCK_ALL` to `true` in `src/config.ts`.

### Fitness, FTP coach and generator

- **HISTORY → FITNESS DASHBOARD** charts fitness (CTL), fatigue (ATL) and form (TSB), weekly hours
  and Load Points, and your FTP over time. Each day, CTL and ATL move towards that day's Load Points:
  `new = old + (Load Points − old) × (1 − e^(−1/N))`, with N = 42 for CTL and 7 for ATL. TSB is
  yesterday's CTL − ATL.
- **Suggest FTP update** appears when 95 % of your best 20 minutes, or your best hour, in the last
  six weeks (and since the FTP was set) is at least 2 % above your FTP. Nothing changes unless you
  press **UPDATE**.
- **Generator** (builder, or calendar): endurance, sweet spot, threshold, VO2, over/unders or
  sprints, 30 to 120 minutes.

### Calendar

**CALENDAR** lays out the plan you follow, starting on a Monday, and shows what you rode. Click a
day to ride, swap, move (one session, or it and all later ones), skip or tick off. Sessions can
also be dragged between days. Add a free ride, a climb, a saved or library workout, a generated
one, or build your own. Click a session's profile and confirm to edit it for that day. The tiles
grow and shrink with the window.

### Scenery and sound

Neon Shore, Cobble Classic, Grand Boulevard, Neon City, Desert Highway, the four climbs, or **Random**.

Sound is **on** from the start (in a browser, from your first click or key press). The speaker button
(top corner, or beside the ride buttons) or the **M** key switches it off, and that is remembered. There are 100 original tracks of about four and a half minutes, from hard
chiptune techno to softer deep, warm, acid and minimal ones. They are synthesized in the browser from
note patterns in `src/audio/` and build up in layers: intro, tune, break, drop, and again.

Without a playlist they play at random: nothing comes back for 60 songs, and hard and mellow tracks
take turns. Changes are mixed like a DJ set, beat on beat: the new hats come in, then its chords and
tune over the old bass, then kick and bass change hands on a downbeat. On a ride that takes about
12–15 seconds; in the menus 2–3. The **next** button (or the **.** key) mixes into another track,
and **− / +** set the tempo (100–160 BPM, 128 to start).

On the main menu, while music plays, the track is named at the bottom of the screen with two thumbs. **Up** adds it to a
playlist called **Favs**. **Down** makes random play offer it less often: about half as often per
press. A line underneath says what happened.

The **list-and-note button** in the top corner opens **MUSIC**, where you make playlists. **OPEN** one to hear its songs, drag them into order or take them out.

### Ride picture

Every finished ride gets a pixel-art picture (1080×1080 and 1200×630): the scenery, you at your
hardest effort, the power profile and the numbers. It is on the results screen and in history.

### History

- **RIDES**: search, filter and sort; **ANALYSE** opens a ride; **TABLE (.CSV)** saves the list.
- **A ride:** a graph to point at and drag across, every interval with what you held, best efforts
  against your earlier ones, heart drift, watts per heartbeat, and the same workout ridden before.
- **TRENDS**: totals against the time before, how hard you ride, watts per heartbeat and heart drift.
- **POWER**: your best power for every duration, critical power, W/kg and a rough VO2max.
- **RECORDS**: your power records and biggest rides.

How each figure is worked out, and how far to trust it, is in `docs/ride-analysis.md`.

### Menus and windows

- Arrow keys move between buttons, Enter presses, **Esc** closes (the first Esc leaves a text field).
  The control you are on turns yellow with a pink glow.
- Drag a window by any empty part to move it (the builder only by its title bar), drag its lower
  right corner to resize, double-click the title to reset. All menu windows share one place and size. Clicking outside closes it.

### Riders

**RIDER** on the title screen adds and switches people. Each has their own FTP, weight, history,
climb records, training plan and Strava sign-in. Workouts are shared. Everything lives in this
browser on this computer.

### The big climbs

Pick Alpine Switchbacks, Moonstone Peak, Shepherd's Pass or Glacier Gate and press **RIDE THE
CLIMB**. The trainer follows the road's gradient, the road bends with it, and the ride ends at the
summit. A workout chosen on the same scenery is ridden in ERG instead.

**Slope feel** (settings) scales how heavy the trainer feels. Speed and times always use the full
gradient.

All four climbs are invented: their names, gradients and bends are not taken from any real road or
map. Best times are kept per profile.

### FTP tests

- **Ramp:** starts at 100 W or 50 % of FTP, +20 W per minute. Ends when power stays below
  85 % of target for 10 s (counted only after you first reach the target), or on **END**.
  FTP = 75 % of the best 1-minute average.
- **20 minute:** warm up, then 20 self-paced minutes. FTP = 95 % of the average. Ending
  early gives no result.

- **2 x 8 minutes:** FTP = 90 % of the better average. **3 + 12 minutes:** critical power from both
  efforts. **60 minutes:** FTP = the average of the hour. Or type in an FTP you know.

A test result is saved as your FTP by itself; **KEEP THE OLD FTP** undoes it. A ramp you end by
hand in the first 6 minutes is not saved.

**Adjust FTP from heart rate** (settings, off by default) compares power per heartbeat above your
resting rate on steady aerobic stretches: the last three weeks against the three weeks after the
FTP was last set. It waits until the FTP is six weeks old, needs three suitable rides in each
period, ignores changes under 3 % and moves at most 5 %. Heat, fatigue and caffeine affect heart
rate, so treat it as an estimate and re-test now and then.

### Ride files

Rides are recorded at 1 Hz and kept under **HISTORY**. **.FIT** downloads a file you can
upload to other training sites; for Strava there is a button (see below). A ride in progress is saved every 30 seconds, so a
crash loses little. Clearing the browser's site data deletes history and saved workouts,
so export what you want to keep (**SETTINGS → DATA → EXPORT ALL DATA** saves everything).

## Music

You can ride to your own music: play it in any other app, on this computer or another device. Switch
on **MY OWN MUSIC** on the ride setup screen, or under **SETTINGS → SOUND**. The game's soundtrack
then stays silent, while the sound effects (countdown and interval beeps, the finish, the bell) carry on.
**Music volume** and **Effects volume** have a slider each under **SETTINGS → SOUND**, and are remembered.

The app leaves your keyboard's media keys alone, so play, pause and skip still reach your music
app. **M** mutes only the game.

## Desktop app

The same app in its own window, with its own local server. No terminal and no `.env` needed.

### Build

```bash
npm install
```

```bash
npm run dist:mac
```

```bash
npm run dist:win
```

The results are in `release/`:

- `Spandex Climb-<version>-arm64.dmg` and `mac-arm64/Spandex Climb.app` for Apple Silicon Macs.
  For an Intel Mac: `npm run dist:mac -- --x64`.
- `Spandex Climb Setup <version>.exe` for 64-bit Windows. It builds on a Mac, but has not been run
  on Windows from such a build.

The first build downloads Electron and packaging tools (a few hundred MB). To build on real
Windows and Mac machines instead, run [**Actions →
Desktop installers**](https://github.com/spandex-labs/spandex-climb/actions/workflows/desktop.yml) (in your own fork, if you are not a maintainer); the installers are attached to the run.

**Releasing:** raise the version in `package.json` and push. Then publish a release on GitHub with a
new tag of the same number (`v0.1.3`). GitHub builds both installers and attaches them to that
release, which takes a while; it is empty until then.

Icons come from `build/icon.png`; after changing it run `npm run icons` (on a Mac, which also
makes the `.icns`).

### Opening an unsigned app

The app is not signed with a paid developer certificate, so the other computer will warn you.
Only do this for a copy you built yourself or got from someone you trust.

- **macOS:** open the `.dmg` and drag the app to Applications. Open it once; macOS says it cannot
  verify it. Go to **System Settings → Privacy & Security**, scroll down and press **Open Anyway**,
  then open the app again. A copy built on the same Mac usually opens straight away.
- **Windows:** run the installer. At "Windows protected your PC" press **More info → Run anyway**.

### First start, Bluetooth and data

- The app asks for your Strava client ID and secret once (**NOT NOW** is fine; later under
  **SETTINGS → CONNECT → STRAVA KEYS**). In your Strava API settings the callback domain stays `localhost`.
  Sign-in opens in your normal browser.
- **SETTINGS → CONNECT → CONNECT TRAINER → PAIR** shows the app's own device list. Pick the name printed on your
  trainer or strap. On a Mac, allow Bluetooth when asked (later: System Settings → Privacy &
  Security → Bluetooth).
- Keys, Strava tokens, rides, workouts and settings are kept in
  `~/Library/Application Support/Spandex Climb` (Mac) or `%APPDATA%\Spandex Climb` (Windows).
  Updating or reinstalling the app keeps them.
- The desktop app starts **empty**. To bring over what you have in Chrome, see below.

### Moving your data

1. Where your data is now (for example Chrome at `localhost:5173`): **SETTINGS → DATA → EXPORT ALL DATA**.
   This saves `spandex-climb-backup-<date>.json`.
2. In the desktop app: **SETTINGS → DATA → IMPORT DATA**, choose that file and press **IMPORT**.

The file holds riders and their settings, rides with their pictures, workouts, your own plans, the
calendar, badges and imported ghosts. Strava keys and sign-in are **not** in it, so connect Strava
again afterwards. Importing never deletes: anything also found in the app is replaced by the file's
version, and the rest stays. The file also works as a backup or for moving to another computer.
It contains your ride and heart-rate data, so share it with care.

### The port

The app serves itself at `http://localhost:47800`, which is also where Strava sends you back after
sign-in. The port is fixed because saved rides belong to that address. If another program uses it,
the app says so and quits. You can set another port by creating `config.json` in the data folder
with `{"port": 47801}`; rides saved on the old port are then hidden until you change it back.

## Setting up the Strava API

Uploading needs your own "API application" on Strava. It is done once and takes about five minutes.
Creating one costs nothing extra, but since June 2026 **Strava requires a paid subscription** for it.
Without it, everything else works and you can upload the exported `.fit` file on strava.com by hand.

### 1. Create the application

1. Sign in at <https://www.strava.com> with the account that should receive the rides.
2. Open <https://www.strava.com/settings/api>.
3. Fill in the form (Strava may word the fields a little differently):

   | Field | What to enter |
   | --- | --- |
   | Application Name | Anything, for example `Spandex Climb` |
   | Category | Any that fits, for example `Training` |
   | Club | Leave empty |
   | Website | `http://localhost` |
   | Application Description | For example `My indoor cycling app` |
   | Authorization Callback Domain | `localhost` (only that: no `http://`, no port) |

4. Accept Strava's API agreement and create it. If Strava asks for an application icon, you can
   upload `build/icon.png`.

### 2. Copy the two values

The **My API Application** page now shows a **Client ID** (a number) and a **Client Secret** (a long
code, hidden until you ask to see it). The access and refresh tokens on that page are not needed.

Treat the secret like a password: do not put it in chats, screenshots or a public repository.

### 3. Give them to the app

Open **SETTINGS → CONNECT → STRAVA KEYS**, paste both and press **SAVE**. No restart is needed. The keys are
stored on your computer only: in `.env.strava-keys` in the app folder (or the desktop app's data
folder). The secret is never shown again and is sent nowhere except to Strava when you sign in.

Instead of the form you can copy `.env.example` to `.env`, fill in the two values and restart
`npm run dev`. Both files are ignored by git.

The same Strava application works for the local and desktop versions, because both come back to
`localhost`.

### 4. Connect

**SETTINGS → CONNECT → CONNECT STRAVA**, leave the upload permission ticked and press **Authorize**.

### A second person

A new application only accepts its owner. To let one more person sign in, use the upgrade on your
API settings page (Strava says it raises the limit to 10 athletes).

## Uploading to Strava

1. **SETTINGS → CONNECT → CONNECT STRAVA** (also offered on the results screen). Strava opens in a new
   tab, so your trainer stays connected. Leave the upload permission ticked, authorize, and
   close that tab.
2. On a results screen, or **HISTORY → VIEW**, press **SHARE TO STRAVA**. Check or edit the name
   and description, then press **CONFIRM UPLOAD**. Nothing is uploaded before that. Rides go up as
   indoor virtual rides, with your account's default privacy.
3. **Photos:** Strava's public API cannot attach a picture to an activity. Press **DOWNLOAD
   PICTURE**, then **OPEN ACTIVITY ON STRAVA** and use **Edit activity → Add photos**.

Sign-in and upload run in the local server (`npm run dev` or `npm run preview`), so they do
not work if you host `dist/` elsewhere. The tokens are kept in `.env.strava-tokens` (and one
`.env.strava-tokens-<rider>` per extra rider), which git ignores and the server does not serve.
**DISCONNECT STRAVA** revokes and deletes them.

**A second rider's Strava:** select that rider, sign out of the other account on strava.com in
this browser (otherwise Strava offers that one), then press **CONNECT STRAVA**. See
[A second person](#a-second-person) if Strava refuses them. Without that, they can download the
**.FIT** and upload it on strava.com themselves.

| Problem | What to try |
| --- | --- |
| Strava shows "Bad Request" or "redirect_uri invalid" | Check the callback domain is `localhost` and the client ID is right. |
| "Strava refused the sign-in" | Check the client secret: enter it again under **SETTINGS → CONNECT → STRAVA KEYS**. |
| "Open the app at http://localhost:5173" | Use that exact address, not `127.0.0.1`. |
| Upload fails from 2027 | Strava is moving its API to `https://api-v3.strava.com` (from 4 January 2027). Change `API` in `server/strava.ts`. |

## Known limitations

- ANT+ is not possible in a browser. Use Bluetooth.
- Riding with ERG off, and the heart-rate protection, have only been tried on the mock trainer.
- Your data lives in one browser at one address. The web version, the local version and the desktop
  app each have their own; move it with **SETTINGS → DATA → EXPORT ALL DATA** and **IMPORT DATA**.
- The installers are not signed, and the Windows one has not been tested on Windows.
- Strava is moving its API address in 2027, see the table above.

## Help and feedback

- Trouble connecting: [pairing problems](docs/pairing-problems.md)
- Bugs and ideas: [Issues](https://github.com/spandex-labs/spandex-climb/issues)
- Questions and chat: [Discussions](https://github.com/spandex-labs/spandex-climb/discussions)
- Want to help? [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md)
- [Privacy](PRIVACY.md) and [security](SECURITY.md)

## Code layout

```
src/
  app.ts, ride.ts  screen flow; one ride's state and recording
  ble/             trainer interface, mock, FTMS/CPS, heart rate, packet parsers
  workout/         types, .zwo, engine, metrics, FTP tests, climbs, library, plans, scoring,
                   ghosts, fitness, generator, calendar
  game/            fixed-step loop, physics, pixel font, road, rider, routines, crowd,
                   ride picture, scenery/
  audio/           synthesizer, the tracks and the mixer
  ui/              HUD, charts, menu screens
  storage/         settings (localStorage), workouts and rides (IndexedDB), .fit, Strava client
server/            Strava sign-in and upload, part of the local server
electron/          desktop app: window, local server, Bluetooth device list
tests/             unit tests
```

All art is drawn in code and all music is synthesized.

## Licence and credits

Copyright (c) 2026 Spandex Labs. MIT, see [`LICENSE`](LICENSE). Third-party software and its licences: [`NOTICE.md`](NOTICE.md).

Not affiliated with or endorsed by Zwift, Wahoo, Strava or TrainingPeaks. All names belong to their owners.

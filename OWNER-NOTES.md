# Owner notes: how releases work, and the standing rules

Wali's apps for the BMW iDrive head unit (MGU). Kept in the private repository `waliworld/apps-archive`, branch
`owner-notes`. Any agent working on these apps should read this first. Last updated 2026-12-16.

## Standing rules (Wali's own words in quotes)

- **"Public release" means publishing an update to customers (the MGU Store / the licensed catalog).** "Public release
  never ever means public repo ever." Never change a repository's visibility, and never offer or ask to.
- **BeeM-Flash and MGU Styles always reach paying customers licensed (sealed).** "It always needs to be licensed."
  The app packages go to the licensing backend only through `mgu-licensing/tools/ship.js` with Wali's keys, never
  with `publish-release.js --unlicensed`. `--unlicensed` is only for root tools that have nothing to seal (BeeM
  Bridge, the `mgu-base` map/renderer helpers), and `ship.js` handles those itself.
- **BeeM-Flash flashing stays entirely on the car.** Nothing about flashing is done server-side.
- **Keys and secrets never go in a chat**, a repository or a log. Wali runs every key step on his own PC (`~/mgu-keys`).
- **Public Beem-Net keeps its safety locks** (video and the page only when parked; the staff PIN). The lock-free build
  exists only as the private DEBUG build below.
- **Safety and release tests are never skipped or weakened** to get a release through. A failing release test means
  the change is wrong, not the test.

## Wali's PC (Windows, Git Bash)

- The repositories are in `C:\Users\Niaz\mgu\`, which is `~/mgu/` in Git Bash: `~/mgu/MGU-Styles`, `~/mgu/mgu-licensing`,
  `~/mgu/BeeM-Flash`. The keys are in `~/mgu-keys`.
- **The GitHub CLI (`gh`) is not installed.** Commands for Wali must not need it, or must say to install it first
  (`winget install --id GitHub.cli -e`, reopen Git Bash, `gh auth login`). Git itself is signed in (Git Credential
  Manager); a command can read that login for GitHub's REST API with
  `printf 'protocol=https\nhost=github.com\n\n' | git credential fill`.
- Commands for Wali start with `cd ~/mgu/<repo>` (a new Git Bash window opens in `~`), are one copy-and-paste block,
  stop at the first failure (`&&`) and end with a clear DONE or STOPPED line.
- After `npm ci` in BeeM-Flash, `terser` is installed; without it one licensing test fails.
- **BeeM-Flash's test suite cannot run on Windows yet:** `test/run.js` (about line 1713) listens on a Unix socket
  in `%TEMP%`, which gives `EACCES` on Windows. Until that test uses a named pipe on Windows, run BeeM-Flash's tests
  on Linux (the BeeM-Flash agent or GitHub), not in Git Bash.

## How each app is released

### BeeM-Flash (private `waliworld/BeeM-Flash`)

1. The change goes to `main` with the version raised (`apps/wali_datalog/app.json` and `APP_VERSION` in
   `apps/wali_datalog/main.js` must match). GitHub Actions (`release.yml`) then builds and publishes the GitHub
   "catalog" release by itself: the app for iDrive 7 and 8, BeeM Bridge, and the signed phone update
   (`BeeM-Flash-Update.beem`, signed with the `BEEM_UPDATE_KEY` repository secret). Never build and upload that
   release by hand: a hand-made one has no signed phone update and removes the existing one.
2. Paying customers: from Wali's PC, with his keys, the sealed build:
   ```sh
   cd ~/mgu/BeeM-Flash && git checkout main && git pull --ff-only && npm ci && cd ~/mgu/mgu-licensing && git pull --ff-only && node tools/ship.js beem live --keys ~/mgu-keys --from ~/mgu/BeeM-Flash && node tools/where.js live
   ```
   `ship.js` seals the app, adds BeeM Bridge, leaves anything already published alone, refuses when nothing is new,
   and can be run again to finish a ship that stopped. `--dry-run` shows what it would publish.

### MGU Styles (private `waliworld/MGU-Styles`) and the licensing backend (private `waliworld/mgu-licensing`)

Both are run by the MGU Styles agent (session "Custom iDrive MGU cluster render"), on branch
`claude/festive-franklin-l64qwt`. It gives the release block (backend deploy, `ship.js backend`, `ship.js mgu`,
`where.js live`). Wait until it says everything is pushed before running a release: a release mid-change ships half a
change. `node tools/where.js live` lists what every paid car is offered.

The map and renderer helpers paying cars get (`mgu-base`: cluster renderer 1.9.x, phone map service, MGU Maps) are
built from the private `faster-apps` repository, which modifies Robert Nisipeanu's GPL-3.0 code. Customers who receive
them must be able to get their source under GPL-3.0 (a source download for customers; no public repository needed).
MGU Styles and BeeM-Flash themselves stay closed.

### Beem-Net (public `waliworld/Beem-Net`) and its DEBUG build (private here)

- **Store version:** a change pushed to Beem-Net `main` (version raised in `apps/mgu_browser/app.json` and
  `package.json`) makes GitHub Actions run every test and publish the release tagged **`catalog`**, which is what the
  Store installs. Only that release matters to cars. A release made by hand with another tag (like the empty
  "1.6.9 / Beta5" deleted on 2026-12-16) is never installed. Keep `beta2` (the fallback).
- **On 2026-12-16** three edits made in GitHub's web editor (to `src/park_gate.js` and `src/display_admin.js`) took the
  park lock and the staff PIN out of the public app. The release tests failed and nothing was published. Both files
  were restored to 1.2.33 (commit `66d1ad7`), and the release passed again.
- **DEBUG build (no park / speed lock, for building and testing only):** `waliworld/apps-archive`, branch
  `beem-net-debug`. It is Beem-Net with `DEBUG_NO_PARK_LOCK = true`, named "Beem-Net DEBUG", and without the release
  workflow, so it can never publish. It must never go into the public Beem-Net: the Store can install any public
  branch, so customers would get video while driving.
  - Install (one source, like Beem-Net today): remove Beem-Net, add the Store source `waliworld/apps-archive`,
    **Releases** (the car needs the GitHub login for a private repository), install **Beem-Net DEBUG**, then
    **restart the head unit** (hold the volume / power knob about 30 s). The Beem-Net service answers only the app user
    ID it found when it started, and each install gets a new one: without a restart the app says "The browser service
    took too long to answer". The same applies when going back.
  - The branch's workflow (`.github/workflows/debug-catalog.yml`, kept in `debug/` and re-added on every sync) builds
    the DEBUG app on every push and publishes apps-archive's release `catalog`: the app by GitHub's API address (the
    Store sends the car's GitHub login only to api.github.com) plus Beem-Net's own service, engine and protected
    playback from Beem-Net's public release, untouched.
  - Update it after any Beem-Net change:
    ```sh
    cd ~ && rm -rf beem-net-debug-sync && git clone -q -b beem-net-debug https://github.com/waliworld/apps-archive beem-net-debug-sync && sh beem-net-debug-sync/debug/sync.sh && rm -rf beem-net-debug-sync
    ```
    `debug/sync.sh [commit]` takes Beem-Net `main` (or a given commit), re-applies `debug/patch.js` and pushes a
    normal commit. It stops, changing nothing, if Beem-Net's lock code changed so the patch no longer fits.

## Other things learned

- **CarPlay audio cutting out**, worst with the phone map on the cluster: likely wireless CarPlay on 2.4 GHz plus the
  cluster's map stream (noted by upstream). Test with a USB cable, or 5 GHz, and with Maps on cluster's "Remove patch".
- **Licences of other iDrive projects:** Robert Nisipeanu's `idrive-apps` (cluster renderer, Maps on cluster) and
  Vizualyse's `idrive-apps` are GPL-3.0: read them for facts, never copy their code into closed apps.
  `cluster_render_client.js` is MPL-2.0 (fine in closed apps, as its own file).
  cauliflowermossgrape's kit, bimmer-lab and asloocod are MIT (usable with credit). Cockpit and eroobeeroo's cluster
  apps are PolyForm Noncommercial (never usable in anything sold).
- **Cloudflare:** the licensing backend runs on the account ending `0401` (production `mgustyles.com`, staging
  `staging.mgustyles.com`). This cloud environment holds a scoped Cloudflare API token for it (Workers, D1, R2).

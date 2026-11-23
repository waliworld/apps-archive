# MGU Styles ⇄ waze-styles: the agreed interface

Two repositories, two owners, one picture on the cluster:

| | Repository | Owns |
|---|---|---|
| **MGU Styles** | [waliworld/MGU-Styles](https://github.com/waliworld/MGU-Styles) | the cluster styles on the panel, their opening for a picture, the app's settings |
| **waze-styles** | this repository, [`native/waze-styles`](../native/waze-styles) | where the phone's map is placed: in the style's opening, or a rect the owner chooses |

MGU Styles comes in two repositories with the same app (`mgustyles_toro`):
[waliworld/mgu-styles2](https://github.com/waliworld/mgu-styles2) is **the
public release** people install from the Store: minified, no source.
MGU-Styles is the private source it is built from. Everything below holds
for both, and **mgu-styles2 is the one this contract is kept for**. Its
installed files have the same names and exports, and waze-styles' tests
pass against it (see "Changing this"). Nothing in this contract may need
MGU Styles' source on the car.

Neither changes the other's code. They work together only through what
this page lists. MGU Styles keeps a copy of this page as
`docs/WAZE-STYLES-CONTRACT.md` in both of its repositories, the source and
mgu-styles2. The public copy holds only this interface, nothing of the
source. When one side changes anything
below, it updates both copies in the same change and tells the other
side first (see "Changing this").

Status: **M1 to M7 confirmed by MGU Styles 2026-11-23** ("all hold in 0.10.1 and in 0.10.2"; it will message before changing any). Waiting for MGU Styles to add its copies, which Wali has still to approve.
Written against MGU Styles 0.10.1 and waze-styles 0.1.0.

## What waze-styles relies on from MGU Styles

| # | What | Where in MGU Styles today | What waze-styles does with it |
|---|---|---|---|
| M1 | Its cluster-render client says hello as **`wali_mgu_styles`** | `src/car/main.js`, `new ClusterRender('wali_mgu_styles')` | finds MGU Styles in cluster-render's status text |
| M2 | Its glyph atlas is an asset on **`panel`** for exactly as long as its layers are up: uploaded when they go up, dropped when they come down | `src/car/cluster.js` `build()`, `stop()` | "asset … of wali_mgu_styles on panel" means a style is on the cluster |
| M3 | **No layer in class `ambient`**; every layer is `content`, z 1 to 210, and none is planned otherwise | `cluster.js`, `klass: L.klass \|\| 'content'` | its own anchor is `ambient`, z -1000, so the hosted map is drawn under every MGU Styles layer |
| M4 | Installed unbundled: `<home>/source/javascript/{theme.js, atlas.js, panel.js, kit/app-spec.json}`, settings in `<home>/data/settings.json`, `source/package.json` name `mgustyles_toro` | `kit/tools/build.py`, `kit/runtime/mgu.js` | finds the app, reads the settings |
| M5 | `Theme.build(atlasMeta, profileId, settings)` with `Panel.profile(settings.profile \|\| Panel.DEFAULT_PROFILE).id` and `Atlas.load().meta` builds the style as the app does, with no side effects | `src/theme/index.js`, `src/car/main.js configure()` | runs it in a child process |
| M6 | The built theme has **`window`** `{x, y, w, h}`, the rect on the panel the picture is seen through; `settings.centre` (`waze`, `map`, `camera`, `turn`, `off`); `id` (`toro`, `track`, `mplus`, `mtrack`); `foot`, the row the style ends above: 646 as a style comes, 646 + the BETA lowering otherwise (720 at most) | each style's `build()` | places the map to cover `window`, only when `centre` is `waze` or `map` |
| M7 | Its centre takes waze-on-cluster's status `target` **`panel`** as the map being on the cluster | `src/car/centre.js wazeLive()` | a hosted map reports `target: "panel"`; the opening stays open |

## What waze-styles promises MGU Styles

| # | Promise |
|---|---|
| W1 | It only **reads** MGU Styles' files and never writes them. It runs MGU Styles' code only in a child process, to build a theme. |
| W2 | One layer on `panel`: 16×16, transparent, class `ambient`, z -1000, never `exclusive`, `contend` 0. It is there only while MGU Styles' atlas is on the panel, or while the owner chose `mode custom` with `over_bmw 1`. |
| W3 | One host of `map` into `panel`, never smaller than 64×32, never at or below y 646 or the style's `foot`. It only hosts while `centre` is `waze` or `map`, so it never covers Turn View's camera or a turn card. |
| W4 | When MGU Styles goes off the cluster (its atlas gone for 2 status polls, about 2 s), the host ends and the anchor goes, and the map is back in its own slot. The same happens when waze-styles stops or is removed. |
| W5 | If anything is unclear (settings unreadable, app not found, cluster-render too old), it does nothing and the map stays in its slot. `waze-styles.sh status` says why. |
| W6 | If the installed theme doesn't build, it uses its table of openings measured from MGU Styles 0.10.1. `status` then says `from: table`. |

## Later, if MGU Styles wants it (not needed now)

- **MGU Styles hosts the map itself:** `cr.host('panel', { target: 'map', … })` at `theme.window`. waze-styles would see the host is someone else's and step aside. Needs a rule for which side does it, agreed here first.
- **A status file of its own** (for example `/run/mgu-styles/window.json`: style, centre, window, foot), so waze-styles needn't build the theme. M4 and M5 would then become optional.

## Answers from MGU Styles (2026-11-23)

- **Where it is installed.** MGU Styles doesn't fix the path: the kit hands it its data folder. The Store's docs put apps under `/var/opt/public/oap/oap_<uid>/`, with the uid given at install (the Store's own is `oap_12201`; names resolve through `oap_12201/security/uids.txt`). This hasn't been checked on a unit. waze-styles looks there first (`search_roots`).
- **Can `hmi_5000` / `tm_oap_app` read `data/settings.json` and `source/javascript/`?** Unknown: MGU Styles only ever reads its settings through the kit. The first run on a car answers it (`waze-styles.sh status`).
- **Can an opening go outside `theme.window`?** No. Measured on 0.10.2 over a marker colour, 12 configurations (every style and size, the M Track wing whole and as a slot, lowered by 74, Toro's new G meter option): no picture outside `window` at a 2 % threshold, and none outside 416,120 1088×480. What is seen is a smaller shape inside it. For example, Toro most: window 416,120 1088×386, seen within 516,172 to 1349,500. The window isn't always inside the slot (M Sport Plus standard starts at y 118), and it moves with settings.
- **Ambient layers planned?** No.
- **Both MGU-Styles and mgu-styles2 installed?** Not supported. The private repository is the source; **mgu-styles2 is the one to install**.

## What waze-styles knows about MGU Styles' timing

- **0.10.1 defect, fixed in 0.10.2.** After the style has stopped once (car off, or cluster-render lost), the next start makes the atlas and layers but sends them no values. The cluster stays black until a setting changes or the head unit restarts. The atlas is present then, so waze-styles counts the style as up. The map is hosted under a black cluster, so nothing wrong shows that the defect doesn't already show.
- **0.10.2 start.** The atlas comes first. The layers are made hidden over about five frames and shown together a frame later, so the atlas leads the visible layers by 0.2 to 0.3 s. waze-styles counts the style as up only after seeing the atlas in **two status replies in a row** (about 1 to 2 s), so the map is never hosted before the style is drawn over it.
- **0.10.2 waits 3 s** after the car reports on before making anything (setting `startWait`: 0, 3, 6 or 10).
- **Stop.** Every layer and the atlas are dropped together. A lost cluster-render is a stop, and the style is made afresh on reconnect.
- **0.10.2 moves some windows,** which the 0.10.1 table doesn't know. Building the installed `theme.js` knows them, which is why the table is only a fallback. The new cases:
  - Toro's new `showGMeter` off: the window's foot goes from 506 to 562 (more, most), and from 516 to 571 (standard).
  - M Track Mode with `kWing slot`, or lowered: the window is wider (419,138 832×391 as it comes).
  - Small covers inside the window over BMW's speed readout and dial arm: with a hosted map they only hide a little of it.
- **centre.js, a legacy path.** If MGU Styles' saved memo still has `wazeMoved` true from a very early version, the first status with target `panel` makes it send `{"cmd":"start","target":"map"}` once to waze-on-cluster's control socket and clear the flag. No current version sets the flag, and it clears itself. waze-on-cluster doesn't have that command any more. It's harmless; removing it is up to Wali.

## Changing this

- A change to anything in a table above is an **interface change**.
  - Message the other session first.
  - Update both copies of this page in the same pull request as the code.
  - Note the change in that repository's CHANGELOG.
- A change that keeps the meaning, such as a new style that still sets `window`, `centre`, `id` and `foot`, needs no agreement. Tell the other side so it can add the new style to its table (W6).
- waze-styles' tests build every MGU Styles style from a checkout and compare each opening with its table (`native/waze-styles/test/mgu_styles_test.js`). Running them after an MGU Styles change shows whether the contract still holds:
  `MGU_STYLES_REPO=<checkout> make -C native/waze-styles test`.
  Against the public release:
  `MGU_STYLES_REPO=<mgu-styles2 checkout> node native/waze-styles/test/mgu_styles_test.js`.
  The end-to-end test needs the source's `src/car/main.js`, so it runs
  against the source repository only.
- MGU Styles' release step (building mgu-styles2 from the source) should
  keep M1 to M6 as they are in the minified files: the app id, the module
  file names `theme.js`, `atlas.js` and `panel.js`, and their exports
  `build`, `load` and `profile`/`DEFAULT_PROFILE`. The theme's fields
  `window`, `settings.centre`, `id` and `foot` must keep their names too,
  so the minifier must not rename them.

## Log

| Date | Who | What |
|---|---|---|
| 2026-11-23 | waze-styles | Proposed, against MGU Styles 0.10.1 |
| 2026-11-23 | MGU Styles | Confirmed M1 to M7 for 0.10.1 and 0.10.2; answered the open questions; described 0.10.2's start timing and its window changes |
| 2026-11-23 | waze-styles | Counts MGU Styles as up only after two status replies with its atlas; looks in /var/opt/public/oap first |
| 2026-11-23 | waze-styles | Checked against the public release mgu-styles2 0.10.1 (b3d8ff6): same id and module names, every opening the table's (64 checks), no layer in class `ambient` (the word there is the outside-temperature readout's name) |

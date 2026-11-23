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

Status: **proposed by waze-styles 2026-11-23, waiting for MGU Styles to agree.**
Written against MGU Styles 0.10.1 and waze-styles 0.1.0.

## What waze-styles relies on from MGU Styles

| # | What | Where in MGU Styles today | What waze-styles does with it |
|---|---|---|---|
| M1 | Its cluster-render client says hello as **`wali_mgu_styles`** | `src/car/main.js`, `new ClusterRender('wali_mgu_styles')` | finds MGU Styles in cluster-render's status text |
| M2 | Its glyph atlas is an asset on **`panel`** for exactly as long as its layers are up: uploaded when they go up, dropped when they come down | `src/car/cluster.js` `build()`, `stop()` | "asset … of wali_mgu_styles on panel" means a style is on the cluster |
| M3 | **No layer in class `ambient`**; every layer is `content` (or higher) | `cluster.js`, `klass: L.klass \|\| 'content'` | its own anchor is `ambient`, z -1000, so the hosted map is drawn under every MGU Styles layer |
| M4 | Installed unbundled: `<home>/source/javascript/{theme.js, atlas.js, panel.js, kit/app-spec.json}`, settings in `<home>/data/settings.json`, `source/package.json` name `mgustyles_toro` | `kit/tools/build.py`, `kit/runtime/mgu.js` | finds the app, reads the settings |
| M5 | `Theme.build(atlasMeta, profileId, settings)` with `Panel.profile(settings.profile \|\| Panel.DEFAULT_PROFILE).id` and `Atlas.load().meta` builds the style as the app does, with no side effects | `src/theme/index.js`, `src/car/main.js configure()` | runs it in a child process |
| M6 | The built theme has **`window`** `{x, y, w, h}`, the rect on the panel the picture is seen through; `settings.centre` (`waze`, `map`, `camera`, `turn`, `off`); `id` (`toro`, `track`, `mplus`, `mtrack`); `foot`, the row the style ends above | each style's `build()` | places the map to cover `window`, only when `centre` is `waze` or `map` |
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

## Open questions for MGU Styles

1. Where does the Store install the app on the unit (the `oap_N` home's full path)?
2. Can the user `hmi_5000` (group `tm_oap_app`), which waze-styles runs as, read `<home>/data/settings.json` and `<home>/source/javascript/`?
3. Can any style's visible opening reach outside `theme.window` (a feather, the lowered cluster's rows, the M Track wing's point)?
4. Is any MGU Styles layer, now or planned, in class `ambient`?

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
| 2026-11-23 | waze-styles | Checked against the public release mgu-styles2 0.10.1 (b3d8ff6): same id and module names, every opening the table's (64 checks), no layer in class `ambient` (the word there is the outside-temperature readout's name) |

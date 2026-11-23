# idrive-apps for MGU Styles

**This is a fork of
[robertnisipeanu/idrive-apps](https://github.com/robertnisipeanu/idrive-apps)
that makes the phone's map on the cluster work with
[MGU Styles](https://github.com/waliworld/mgu-styles2).**

MGU Styles replaces the BMW iDrive 7 instrument cluster with custom styles:
Toro, M Sport, M Sport Plus and M Track Mode. Each style leaves an opening
for a map. Upstream's *Maps on cluster* always draws the phone's map at one
fixed size and place (1088×480 at 416,120), so each style showed only
whatever part of the map was behind its opening. In M Track Mode that's
the left edge, often without your position arrow or route.

This fork adds one tool, **[waze-styles](native/waze-styles)**, which puts
the map *in* the opening:

- **Follows the style on screen.** It reads which MGU Styles style and
  size you've chosen and scales the map to fit that opening, without
  stretching it. When you change the style, the map follows within a
  second.
- **Anywhere you want.** You can set a rect of your own for one style, or
  for every style, or put the map over BMW's own cluster with no MGU Styles
  at all.
- **Never in the way.** When MGU Styles' centre is set to the camera or a
  turn card, when MGU Styles is off the cluster, or when the tool is
  stopped or removed, the map goes back to its normal place.
- **Two separate projects.** It changes neither MGU Styles nor upstream's
  map renderer. The two repositories work together only through an agreed
  interface: [docs/MGU-STYLES-CONTRACT.md](docs/MGU-STYLES-CONTRACT.md).

![M Track Mode, before and after](docs/waze-styles/mtrack-before-after.png)

*M Track Mode: above, the map at its fixed place, seen through the wing;
below, with waze-styles, scaled into the wing. This is MGU Styles' own
preview with a synthetic map put in, not a photo of a car.*

<details><summary>M Sport, before and after</summary>

![M Sport, before and after](docs/waze-styles/track-before-after.png)

</details>

### Status

| | |
|---|---|
| waze-styles | 0.1.0, **not yet run on a car**. Tested end to end on a PC against cluster-render's own service and MGU Styles' own service ([what is tested](native/waze-styles/README.md#testing), [what to check first in a car](native/waze-styles/README.md#not-yet-tried-on-a-car)) |
| Needs | cluster-render 0.8.2 or later, waze-on-cluster 0.14.5 or later (*Maps on cluster*), MGU Styles 0.10.1 or later ([mgu-styles2](https://github.com/waliworld/mgu-styles2), the public release; checked against it) |
| Everything else here | as upstream. To keep a change small to merge back, the rest of this fork stays as upstream has it, and upstream's changes are merged in |

### Install and set up

1. Install *Maps on cluster* as below, and MGU Styles from its public
   Store source, [`waliworld/mgu-styles2`](https://github.com/waliworld/mgu-styles2).
2. In the Store, add the source `waliworld/idrive-apps-ms2` on the branch
   **main**, and install **Maps on cluster for MGU Styles**
   (`waze-styles`) from it. The source lists only this tool
   ([`mgu-repo.json`](mgu-repo.json)). It takes cluster-render and Maps on
   cluster from upstream's source, so nothing is installed twice. There's
   nothing to press after that: in an MGU Styles style whose centre is set
   to the phone map, the map fills the opening.
3. Optional, over SSH:

   ```sh
   sh /var/opt/waze-styles/current/waze-styles.sh status
   sh /var/opt/waze-styles/current/waze-styles.sh place mtrack 416,138,700,391
   ```

   Every setting is listed in [native/waze-styles](native/waze-styles/README.md#settings).

The rest of this page is upstream's.

---

Apps for the iDrive 7 head unit of a BMW, installed from the
[mgu Store](https://github.com/robertnisipeanu/mgu-store).

## Maps on cluster

Shows your phone's navigation map on the instrument cluster: CarPlay (Waze,
Apple Maps or Google Maps) or Android Auto (Google Maps). It can also show it
on the head-up display (experimental).

![The map on the cluster](docs/hud/cluster-map.jpg)

**Install:** in the Store, install **Maps on cluster** from the
`robertnisipeanu/idrive-apps` source (add the source if your Store doesn't
list it). Restart the head unit when the Store asks, and
in the car's settings set **Instrument cluster > Central display area** to
**Map view**. On a
supported car the map turns on by itself; you don't need to press anything
in the app.

Settings, what to do if the map doesn't show, and how to send logs:
[Maps on cluster](apps/robertn_waze_cluster/README.md).

### On the head-up display

Choose **HUD (experimental)** or **Cluster and HUD (experimental)** in the
app's **Show on**. You can set the map's size and position on the HUD. At
night the map's background is black, so only the roads, route and labels
show. Photos from a 2021 X5 xDrive45e (G05); street names blurred.

![The HUD map while driving](docs/hud/hud-on-the-road.jpg)

*The HUD map while driving. (The panel at the bottom right, battery power
and temperatures, is a separate app.)*

| Waze's grey-blue night background on the HUD | The background made black, which the HUD shows as nothing |
|---|---|
| ![Before](docs/hud/hud-before-black-background.jpg) | ![After](docs/hud/hud-night.jpg) |

## For developers

| Path | |
|---|---|
| [`native/cluster-render`](native/cluster-render) | the cluster renderer: one service that draws every app's layers on the instrument cluster and the HUD, on iDrive 7 and iDrive 8 |
| [`native/waze-on-cluster`](native/waze-on-cluster) | the CarPlay map (Waze, Apple Maps or Google Maps), or Android Auto's, on the instrument cluster, drawn through cluster-render |
| [`native/waze-styles`](native/waze-styles) | places that map in the opening of the [MGU Styles](https://github.com/waliworld/mgu-styles2) style on screen, sized to it, or at a rect of your own; changes neither |
| [`apps/robertn_waze_cluster`](apps/robertn_waze_cluster) | the iDrive app for it: where the map shows, the patches' status and buttons, Logs |
| [`release`](release) | builds and publishes the Store catalog |
| `tools` | `oap_pack.js`, `oap_link.js`: pack the app |

Installing the app installs what it requires first: `mgu-deploy` from
mgu-store, then `cluster-render` and `waze-on-cluster` from here. The
`waze-on-cluster` install hook writes the CarPlay patch, and the Android Auto
patch on a car that supports it; one head-unit start activates them. The
Store removes them in the reverse order: the app, then the tool, then the
renderer.

### Build

```sh
make -C native/cluster-render test test-x86 target    # host tests; the unit's toolchain and binary (Docker)
make -C native/waze-on-cluster test test-x86 target
make -C native/waze-styles test                       # needs an MGU-Styles checkout for its MGU Styles tests
node apps/robertn_waze_cluster/tools/test_control.js
node apps/robertn_waze_cluster/tools/test_page.js
node apps/robertn_waze_cluster/tools/test_i18n.js
node release/test/release_test.js
node release/release.js check                         # reproducible artifacts
```

Each folder's README has the details; [`release/README.md`](release/README.md)
covers versions, the catalog and publishing. Before opening a pull request,
read [`CONTRIBUTING.md`](CONTRIBUTING.md): the release sets versions.

### License

GPL-3.0-or-later ([`LICENSE`](LICENSE)), unless a file's SPDX header says
otherwise. What apps compile in or copy from cluster-render, its `include/`,
`client/`, `kit/`, `js/cluster_render_client.js` and `PROTOCOL.md`, is
MPL-2.0 ([`LICENSES/MPL-2.0.txt`](LICENSES/MPL-2.0.txt)). Third-party files
keep their own licenses: the RAMSES and vsomeip interfaces in cluster-render
(MPL-2.0), the Intel Media SDK headers in waze-on-cluster (MIT), Project
Nayuki's QR code generator in robertn_waze_cluster (MIT).

# waze-styles

Puts the phone's map from [Maps on cluster](../../apps/robertn_waze_cluster)
(Waze, Apple Maps or Google Maps over CarPlay, Google Maps over Android
Auto) inside the opening of the [MGU Styles](https://github.com/waliworld/mgu-styles2)
cluster style on screen, sized to that opening, or anywhere on the cluster
you choose.

It is a separate tool. It changes neither MGU Styles nor waze-on-cluster,
and either one works as before without it.

What it reads from MGU Styles, and what it promises in return, is agreed
with MGU Styles in [docs/MGU-STYLES-CONTRACT.md](../../docs/MGU-STYLES-CONTRACT.md).

## The problem it fixes

waze-on-cluster always draws the map at 1088x480 in the cluster's map slot
(416,120). Each MGU Styles style shows that slot through an opening of its
own size and place:

| Style (its size as it comes) | Opening (x,y w×h) | Part of the 1088×480 map seen before |
|---|---|---|
| Toro | 530,206 860×310 | x 114–974, y 86–396: the middle, cut on all four sides |
| M Sport | 594,120 707×385 | x 178–885, y 0–385: two thirds of the width, not the bottom |
| M Sport Plus | 630,118 860×372 | x 214–1074, y 0–370: the right-hand four fifths, not the bottom |
| M Track Mode (whole wing) | 416,138 666×391 | x 0–666, y 18–409: the left 61 %, so the middle, where the navigation app keeps your position, is often out of it |

Because the map is drawn 1:1, the part you see is whatever lands behind the
opening, not the part you need.

With waze-styles the map is scaled into the opening instead. With `fit
fill` (the default) it uses the largest part of the map that has the
opening's shape: Toro gets all 1088 of the width, M Track Mode gets the
middle 820×480 with the position arrow in it. Nothing is stretched.

## How it works

cluster-render (0.8.2 and later) lets an app that draws on the panel *host*
the map at any rect there, showing any part of it ("Hosting from layers"
in [PROTOCOL.md](../cluster-render/PROTOCOL.md)). waze-on-cluster follows such
a host by itself: it crops that part, and the cluster scales it into the
rect. MGU Styles doesn't send a host, so waze-styles sends one for it:

1. Once a second it asks cluster-render for its status. MGU Styles' glyph
   atlas on the panel means its layers are up.
2. It reads which style MGU Styles shows, what that style's middle is set
   to and where its opening is. It reads MGU Styles' saved settings and
   builds the installed style in a child process (`probe.js`), the same way
   MGU Styles' own service does, so the opening matches the installed
   version exactly. If that fails, it uses a table measured from MGU Styles
   0.10.1.
3. It hosts the map at that opening (`placement.js`) and keeps one 16×16
   transparent effect layer there. A host is live only while its app has a
   layer over the rect. The layer is in the lowest class (`ambient`, z
   -1000) and all of MGU Styles' layers are `content`, so the map is drawn
   under MGU Styles' artwork and seen through its opening, as before.
4. In these cases it ends the host and drops its layer, and the map goes
   back to its own slot as it would without this tool:
   - MGU Styles leaves the cluster (car off, style turned off).
   - The style's middle is set to the camera, a turn card or nothing, so
     the map never covers Turn View's camera.
   - waze-styles stops.

It never takes a slot by force (`contend` 0), never uses an exclusive
layer, leaves BMW's turn box to waze-on-cluster's setting, and draws
nothing at or below y 646 (BMW's bottom strip and gear display).

## Install

From the Store, once published: **Maps on cluster for MGU Styles**
(`waze-styles`). It requires cluster-render 0.8.2 or later and
waze-on-cluster 0.14.5 or later, so install Maps on cluster first. It
starts by itself and needs no restart. Removing it puts the map back in
its slot.

## Settings

The defaults (`mode follow`, `fit fill`) need no setup. To change them,
connect over SSH as root:

```sh
W=/var/opt/waze-styles/current/waze-styles.sh
sh $W status                       # where the map is and why
sh $W show                         # the settings in force; yours marked
sh $W set fit fit                  # the whole map, letterboxed, in the opening
sh $W set zoom 1.4                 # a closer map
sh $W set focus_y 0.7              # ...centred lower (Waze's arrow sits low)
sh $W place mtrack 416,138,700,391 # your own rect for one style
sh $W place mtrack none            # back to its opening
sh $W set mode custom              # the map at `rect`, whatever the style
sh $W place custom 1380,150,480,300
sh $W set over_bmw 1               # mode custom: also over BMW's own cluster
sh $W preview /tmp/where.svg       # a drawing: the opening (yellow), the map (blue)
sh $W find                         # where MGU Styles is installed
sh $W reset                        # every setting back to its default
```

The service picks up a change within a second. Your choices are kept in
`/var/opt/waze-styles/placement.conf` and survive updates.
[`waze-styles.conf`](waze-styles.conf) lists every setting and what it
does:

| Setting | Default | |
|---|---|---|
| `mode` | `follow` | `follow`: the style's opening. `custom`: `rect`. `slot`: off, the map in its own slot |
| `fit` | `fill` | `fill`: cover the opening, cropping a little of the map. `fit`: all of the map, centred. `stretch`: all of it, distorted |
| `zoom` | `1` | 1 to 4: a smaller part of the map, closer |
| `focus_x`, `focus_y` | `0.5` | where that part is (0 left or top, 1 right or bottom) |
| `rect` | `416,120,1088,480` | `mode custom`: the rect |
| `rect_toro`, `rect_track`, `rect_mplus`, `rect_mtrack` | `none` | `mode follow`: a rect of your own for one style |
| `over_bmw` | `0` | `mode custom`: also with MGU Styles off, while the phone's map is live. The cluster takes BMW's media widget off screen while it shows |
| `centres` | `waze,map` | which MGU Styles middles get the map moved |
| `mgu_styles_dir` | (found by itself) | MGU Styles' app folder, if it isn't found |

## Logs and status

- `journalctl -u waze-styles` has every host sent and ended, and why.
- `/run/waze-styles/status.json` is what `status` shows.

## Not yet tried on a car

Everything below was run on a PC (see Testing), not in a car:

- **The app folder.** Where the Store puts MGU Styles' app folder. The
  Store's docs say `/var/opt/public/oap/oap_<uid>/`, which is looked through
  first, then `/var/opt`, `/var/data`, `/opt`, `/data` and `/mnt/data`. If `status` says `MGU Styles not found`, run `find`, then
  set `mgu_styles_dir`.
- **Read access.** Whether the service's user (`hmi_5000`, group
  `tm_oap_app`) can read MGU Styles' `data/settings.json` and modules. If
  `status` says `cannot read MGU Styles' settings`, it can't. The map then
  stays in its slot.
- **Looks.** How the KOMBI's scaling looks, and its cost. The map is
  scaled down in every default opening, from at most 1088×480, which is no
  more upload than now.
- **Car on.** MGU Styles counts as on the cluster after its atlas is seen
  in two status replies in a row (1 to 2 s), so the map is never shown
  before the style is drawn over it (MGU Styles 0.10.2 shows its layers
  0.2 to 0.3 s after its atlas).
- **Car off.** When MGU Styles leaves the cluster, the host ends within
  about 2 s. Until then the map may show at its hosted rect for up to two
  status polls.

## Testing

```sh
make test                                   # everything below
make test-e2e                               # builds cluster-render's host service first
```

- `test/placement_test.js`: the rect and the part of the map for every
  MGU Styles opening and every fit, the panel's limits and the 4 px grid.
- `test/config_test.js`: the settings files, invalid values, the command
  line's writes, and reading cluster-render's status text.
- `test/mgu_styles_test.js`: finds MGU Styles installed as the Store lays
  it out. Builds every style and size with its own installed code and
  checks each against the table. Covers the cache and the fallback.
- `test/e2e_test.js`: cluster-render's own service (its host build, fake
  display), MGU Styles' own service unchanged, this service as a process,
  and a client in waze-on-cluster's place. Checks:
  - the host sent and live for Toro, M Sport and an own rect;
  - the host ended for the camera, the car off and `mode slot`;
  - `mode custom` over BMW's cluster;
  - the map back in its slot when the service stops.

`mgu_styles_test.js` also runs against the public release:
`MGU_STYLES_REPO=<mgu-styles2 checkout> node test/mgu_styles_test.js`
(64 passed against 0.10.1). The end-to-end test needs MGU Styles' source.

The MGU Styles tests need a checkout of its repository at
`../../../MGU-Styles` or `MGU_STYLES_REPO`; without one they are skipped.
Nothing of MGU Styles is copied into this repository.

## License

GPL-3.0-or-later (`LICENSE`).

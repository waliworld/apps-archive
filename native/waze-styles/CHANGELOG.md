# Changelog

## Unreleased

First version. With MGU Styles on the cluster, the phone's map is scaled
into the style's opening (Toro, M Sport, M Sport Plus, M Track Mode, at any
of their sizes), so all of the map's width, or the middle of it with your
position arrow, shows. It can also be put at a rect of your own, for one
style or for all of them, and over BMW's own cluster. Set it over SSH with
`waze-styles.sh`. The map goes back to its own slot when MGU Styles is off
the cluster, when its middle shows the camera or a turn card, and when this
tool is stopped or removed. MGU Styles counts as on the cluster only once
its style is drawn, so the map never shows bare, and its install folder
under /var/opt/public/oap is looked through first.

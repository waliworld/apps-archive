# Beem-Net DEBUG (no park / speed lock)

This branch is for building and testing only. It is Beem-Net 1.2.33 (the last release that built, Beem-Net commit
fc21f03) with one change: the park and speed lock is off, so the page, video and the cluster picture work in any gear
and at any speed.

- It lives only here, in the private repository waliworld/apps-archive, branch `beem-net-debug`, so customers can never
  find or install it. Never merge it into waliworld/Beem-Net or push it there.
- The app shows as **Beem-Net DEBUG** in the Store and on the head unit.
- It cannot publish anything: the release workflow is removed from this branch.
- The change is in `apps/mgu_browser/chromium_frontend.js`: `DEBUG_NO_PARK_LOCK = true` makes `parkedState()` answer
  "allowed" the way the PC emulator already does. Set it to `false` to get the lock back on this branch.
- Do not watch video while driving with it. Test parked, on a bench, or as a passenger.

## Install on the head unit

1. Remove the normal Beem-Net first (same app id `mgu_browser`, same version 1.2.33).
2. Store -> Settings -> Add source: `waliworld/apps-archive`, **Branch** -> `beem-net-debug`. The repository is private,
   so the Store needs the GitHub login on the car.
3. Also add the HTTPS source (service, engine and protected playback, unchanged):
   `https://raw.githubusercontent.com/waliworld/Beem-Net/main/runtime.json`
4. Install **Beem-Net DEBUG**.

To go back: remove Beem-Net DEBUG and this source, then install Beem-Net from its normal source.

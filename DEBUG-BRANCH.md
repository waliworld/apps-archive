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

One source installs everything, as Beem-Net does today: the DEBUG app (built here) and Beem-Net's own service, engine
and protected playback (from Beem-Net's public release, untouched). This repository's GitHub Actions workflow
(`.github/workflows/debug-catalog.yml`, copied from `debug/` on every sync) builds it on every push to this branch and
publishes this private repository's release `catalog`.

1. In the Store, remove **Beem-Net** (the app). Remove any earlier `apps-archive` **Branch** source, and the
   `runtime.json` HTTPS source if you added one: they are not needed any more.
2. Store -> Settings -> Add source: `waliworld/apps-archive`, **Releases**. The repository is private, so the Store
   needs the GitHub login on the car.
3. Install **Beem-Net DEBUG**. The Store installs the service, engine and protected playback with it if they are not
   there already.
4. **Restart the head unit** (hold the volume / power knob about 30 s). The Beem-Net service answers only the app
   user ID it found when it started, and every install gets a new one: without a restart the app shows "The browser
   service took too long to answer". Do the same after going back to the normal Beem-Net.

To go back: remove Beem-Net DEBUG and the apps-archive source, install Beem-Net from its normal source, restart.

## Keeping it up to date with Beem-Net

Every update goes into public Beem-Net first (with its locks, as customers get it). To bring the DEBUG build up to the
same code, run in Git Bash, from anywhere:

```sh
cd ~ && rm -rf beem-net-debug-sync && git clone -q -b beem-net-debug https://github.com/waliworld/apps-archive beem-net-debug-sync && sh beem-net-debug-sync/debug/sync.sh && rm -rf beem-net-debug-sync
```

It takes Beem-Net's `main`, re-applies the debug changes with `debug/patch.js` (lock off, named DEBUG, no release
workflow) and pushes the result here as a new commit. To match a particular Beem-Net version instead of `main`, put
its commit after `sync.sh` (e.g. `sh .../debug/sync.sh 66d1ad7`). If Beem-Net changed the lock's code so that the
debug change no longer fits, it stops with an error and changes nothing: `debug/patch.js` then needs updating.
Then, in the Store on the car: refresh the apps-archive source and update Beem-Net DEBUG.

#!/usr/bin/env node
'use strict';
// Turns a checkout of public Beem-Net into the DEBUG build (run from the checkout's root):
//   - the park / speed lock off (parkedState() answers "allowed", as the PC emulator already does)
//   - the app named "Beem-Net DEBUG" so it is never mistaken for the Store release
//   - the release workflow removed, so this copy can never publish anything
// Stops with an error if Beem-Net's code no longer matches what it expects, rather than leave the lock on.
const fs = require('fs');
function die(m) { console.error('debug/patch.js: ' + m); process.exit(1); }
function edit(file, from, to) {
    const s = fs.readFileSync(file, 'utf8'), n = s.split(from).length - 1;
    if (n !== 1) die(file + ': expected the text once, found it ' + n + ' times: ' + JSON.stringify(from.slice(0, 80)) +
        '\nBeem-Net changed this code: update debug/patch.js before syncing.');
    fs.writeFileSync(file, s.replace(from, to));
}
const F = 'apps/mgu_browser/chromium_frontend.js';
edit(F, "    const emulator=process.env.MGU_EMULATOR_MODE==='1';\n    const admin=new DisplayAdmin();\n",
    "    const emulator=process.env.MGU_EMULATOR_MODE==='1';\n" +
    "    // DEBUG BUILD ONLY (apps-archive beem-net-debug): no park or speed lock - video and the page in any gear, at any\n" +
    "    // speed. For building and testing. Never published to the Store catalog; never merge into Beem-Net.\n" +
    "    const DEBUG_NO_PARK_LOCK=true;\n    const admin=new DisplayAdmin();\n");
edit(F, 'const state=emulator?{allowed:true,centerAllowed:true}:park?',
    'const state=emulator||DEBUG_NO_PARK_LOCK?{allowed:true,centerAllowed:true}:park?');
edit('apps/mgu_browser/app.json', '"title": "Beem-Net"', '"title": "Beem-Net DEBUG"');
edit('mgu-repo.json', '"title": "Beem-Net"', '"title": "Beem-Net DEBUG"');
const repo = fs.readFileSync('mgu-repo.json', 'utf8'), d = repo.match(/"description": "[^"]*"/);
if (!d) die('mgu-repo.json: no description');
fs.writeFileSync('mgu-repo.json', repo.replace(d[0], '"description": "DEBUG BUILD - no park or speed lock, for testing only. Not for driving. Also add https://raw.githubusercontent.com/waliworld/Beem-Net/main/runtime.json"'));
try { fs.unlinkSync('.github/workflows/release.yml'); } catch (e) { /* none */ }
// the DEBUG build's own workflow: builds it and publishes this private repository's release "catalog" (one Store source)
fs.mkdirSync('.github/workflows', { recursive: true });
fs.copyFileSync('debug/debug-catalog.yml', '.github/workflows/debug-catalog.yml');
const out = fs.readFileSync(F, 'utf8');
if (!/const DEBUG_NO_PARK_LOCK=true;/.test(out) || !/emulator\|\|DEBUG_NO_PARK_LOCK\?/.test(out)) die('the lock change did not apply');
if (fs.existsSync('.github/workflows') && fs.readdirSync('.github/workflows').some((f) => /release/i.test(f))) die('a release workflow is still there');
if (!fs.existsSync('.github/workflows/debug-catalog.yml')) die('the debug catalog workflow is missing');
console.log('debug build ready: park lock off, named Beem-Net DEBUG, no release workflow');

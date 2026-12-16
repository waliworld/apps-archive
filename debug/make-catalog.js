#!/usr/bin/env node
'use strict';
// The DEBUG build's catalog.json for its own release "catalog" in waliworld/apps-archive:
//   - the DEBUG app (built here), its package and icon in this release, its package by GitHub's API address so the
//     Store sends the car's GitHub login with it (the repository is private; github.com/.../releases/download links
//     are fetched without a login);
//   - Beem-Net's own service, engine and protected playback, exactly as Beem-Net's catalog.json lists them (its public
//     release), untouched.
// node debug/make-catalog.js <app.tgz> <app package API url> <icon.png> <out catalog.json>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [tgz, apiUrl, icon, out] = process.argv.slice(2);
function die(m) { console.error('debug/make-catalog.js: ' + m); process.exit(1); }
if (!tgz || !/^https:\/\/api\.github\.com\/repos\/waliworld\/apps-archive\/releases\/assets\/\d+$/.test(apiUrl || '') || !icon || !out) die('usage: <app.tgz> <api url> <icon> <out>');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const base = JSON.parse(fs.readFileSync('catalog.json', 'utf8'));
const app = (base.components || []).find((c) => c.id === 'mgu_browser' && c.kind === 'app');
if (!app) die('catalog.json lists no mgu_browser app');
const version = JSON.parse(fs.readFileSync('apps/mgu_browser/app.json', 'utf8')).version;
const name = 'mgu_browser@' + version + '.tgz';
if (path.basename(tgz) !== name) die('the package is ' + path.basename(tgz) + ', expected ' + name);
app.version = version;
app.title = 'Beem-Net DEBUG';
app.description = 'DEBUG BUILD - no park or speed lock, for building and testing only. Not for driving.';
app.artifact = { name, size: fs.statSync(tgz).size, sha256: sha(tgz), url: apiUrl };
app.icon = 'beem_net.png';
app.iconSha256 = sha(icon);
// every requirement of the app must be in the catalog at that version or newer (the service, engine, protected playback),
// or be one of the Store's own parts (mgu-render, mgu-deploy, mgu-uplink)
const listed = {}; for (const c of base.components) listed[c.id] = c.version;
const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
for (const [dep, min] of Object.entries(app.requires || {})) {
    if (listed[dep] !== undefined && cmp(listed[dep], min) < 0) die(dep + ' ' + listed[dep] + ' is older than the app needs (' + min + ')');
    if (listed[dep] === undefined && !/^mgu-(render|deploy|uplink)$/.test(dep)) die('the app needs ' + dep + ', which this catalog does not list');
}
for (const c of base.components) if (c !== app && c.artifact && !/^https:\/\/github\.com\/waliworld\/Beem-Net\/releases\/download\/catalog\//.test(c.artifact.url)) die(c.id + ' is not from Beem-Net\'s public release: ' + c.artifact.url);
fs.writeFileSync(out, JSON.stringify(base, null, 2) + '\n');
console.log('catalog: ' + base.components.map((c) => c.id + ' ' + c.version).join(', '));

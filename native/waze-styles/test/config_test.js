#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/* config.js and status_text.js.
 *
 *   node test/config_test.js
 */
'use strict';

var fs = require('fs');
var os = require('os');
var path = require('path');
var t = require('./harness.js');
var C = require('../src/config.js');
var S = require('../src/status_text.js');

var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waze-styles-'));
var INSTALLED = path.join(__dirname, '..', 'waze-styles.conf');

/* the installed file holds every setting, each valid, each its default */
var base = C.load([INSTALLED]);
t.eq('the installed file reads without a problem', base.problems, []);
Object.keys(C.DEFAULTS).forEach(function (k) {
    t.eq('installed ' + k + ' is the default', base.config[k], C.DEFAULTS[k]);
});
var named = Object.keys(C.parseText(fs.readFileSync(INSTALLED, 'utf8')).values).sort();
t.eq('the installed file names every setting', named, Object.keys(C.DEFAULTS).sort());

/* the owner's file over it */
var own = path.join(dir, 'placement.conf');
fs.writeFileSync(own, [
    '# mine',
    'mode = custom',
    'fit=fit',
    'zoom = 1.5   # closer',
    'rect = 600,140,720,400',
    'rect_track = 500,120,900,400',
    'over_bmw = yes',
    'centres = waze',
    'focus_y = 2',                 /* not valid: the default holds */
    'rect_toro = 0,0,5000,10',     /* off the panel */
    'colour = red',                /* unknown */
    'what is this'
].join('\n'));
var l = C.load([INSTALLED, own]);
t.eq('mode', l.config.mode, 'custom');
t.eq('fit', l.config.fit, 'fit');
t.eq('zoom (a comment after it)', l.config.zoom, 1.5);
t.eq('rect', l.config.rect, { x: 600, y: 140, w: 720, h: 400 });
t.eq('rect_track', l.config.rect_track, { x: 500, y: 120, w: 900, h: 400 });
t.eq('over_bmw yes', l.config.over_bmw, true);
t.eq('centres', l.config.centres, ['waze']);
t.eq('focus_y 2 is not taken', l.config.focus_y, 0.5);
t.eq('a rect off the panel is not taken', l.config.rect_toro, null);
t.eq('four problems named', l.problems.length, 4, l.problems);
t.ok('... each with the file', l.problems.every(function (p) { return /^placement\.conf/.test(p); }), l.problems);
t.eq('a missing file is skipped', C.load([INSTALLED, path.join(dir, 'none.conf')]).problems, []);

/* writeKey */
var w = path.join(dir, 'w.conf');
C.writeKey(w, 'fit', 'stretch');
C.writeKey(w, 'rect_toro', '416,120,1088,400');
C.writeKey(w, 'fit', 'fill');
var wl = C.load([w]).config;
t.eq('set twice: the last one', wl.fit, 'fill');
t.eq('set a rect', wl.rect_toro, { x: 416, y: 120, w: 1088, h: 400 });
t.eq('one line for fit', fs.readFileSync(w, 'utf8').split('\n').filter(function (x) { return /^fit/.test(x); }).length, 1);
C.writeKey(w, 'fit', null);
t.eq('unset: the default again', C.load([w]).config.fit, 'fill');
t.ok('unset: the line gone', !/^fit/m.test(fs.readFileSync(w, 'utf8')));
var threw = function (fn) { try { fn(); return null; } catch (e) { return e.message; } };
t.ok('an invalid value is refused', /not valid/.test(threw(function () { C.writeKey(w, 'zoom', '9'); })));
t.ok('an installer setting is refused', /not a setting you can change/.test(threw(function () { C.writeKey(w, 'socket', '/tmp/x'); })));
t.ok('nothing half-written is left', fs.readdirSync(dir).every(function (f) { return !/\.tmp$/.test(f); }));

/* status_text: the lines as server.cpp writes them */
var text = [
    'upload: cap 5500 KB/s (ceiling 5500, floor 900): idle',
    'target map: slot 0x100 scene 0x10004f0 1088x480: shown; verified',
    'target panel: slot 0x203 scene 0x10004f8 1920x720: shown (stock) ; verified',
    'target hud: slot 0x323 scene 0x1000400 800x480: idle',
    'waze-styles hosts map from its layers on panel at 864x312+528+206 from 1088x392+0+44; live',
    'asset 3 r8 1024x1024 of wali_mgu_styles on panel: 1048576 bytes written',
    'asset 4 rgba8 256x256 (9 mip levels) of other app on hud: x'
].join('\n');
var p = S.parse(text);
t.ok('MGU Styles\' atlas on the panel', S.appOn(p, 'wali_mgu_styles', 'panel'));
t.ok('... not on the hud', !S.appOn(p, 'wali_mgu_styles', 'hud'));
t.ok('an app name with a space, mip levels', S.appOn(p, 'other app', 'hud'));
t.eq('target states', p.targets, { map: 'shown', panel: 'shown', hud: 'idle' });
t.ok('nothing in an empty text', !S.appOn(S.parse(''), 'wali_mgu_styles', 'panel'));

t.done();

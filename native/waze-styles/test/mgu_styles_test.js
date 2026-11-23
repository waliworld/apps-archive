#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/* mgu_styles.js and probe.js against MGU Styles as the Store installs it
 * (built from a checkout of its repository: test/fixture.js).
 *
 *   MGU_STYLES_REPO=<checkout> node test/mgu_styles_test.js
 */
'use strict';

var fs = require('fs');
var os = require('os');
var path = require('path');
var t = require('./harness.js');
var M = require('../src/mgu_styles.js');
var F = require('./fixture.js');

if (!F.repo()) {
    process.stdout.write('skip: no MGU-Styles checkout (MGU_STYLES_REPO)\n');
    t.done();
    return;
}

var quiet = { info: function () {}, warn: function () {} };
var root = fs.mkdtempSync(path.join(os.tmpdir(), 'waze-styles-mgu-'));
var inst = F.install(path.join(root, 'var', 'opt'), { enabled: true, style: 'track', mCentre: 'waze', mCentreSize: 'more' });

/* finding it */
t.eq('homeOf the home', M.homeOf(inst.home), { home: inst.home, js: inst.js });
t.eq('homeOf its javascript folder', M.homeOf(inst.js), { home: inst.home, js: inst.js });
t.eq('homeOf another folder', M.homeOf(root), null);
t.eq('found under the search roots', M.search([path.join(root, 'nothing'), path.join(root, 'var')]), { home: inst.home, js: inst.js });
t.eq('not found deeper than it looks', M.search([path.join(root, 'var', 'opt', 'oap_9', 'source', 'javascript', 'kit')]), null);
var other = path.join(root, 'other', 'oap_3');
fs.mkdirSync(path.join(other, 'source', 'javascript'), { recursive: true });
fs.writeFileSync(path.join(other, 'source', 'javascript', 'theme.js'), '');
fs.writeFileSync(path.join(other, 'source', 'package.json'), '{"name":"someone_else"}');
t.eq('another app with a theme.js is not taken for it', M.search([path.join(root, 'other')]), null);
t.eq('locate with mgu_styles_dir', M.locate({ mgu_styles_dir: inst.home }), { home: inst.home, js: inst.js });

/* its settings */
var s = M.readSettings({ home: inst.home, js: inst.js });
t.eq('a saved setting', s.settings.mCentreSize, 'more');
t.eq('a setting never saved has its default', s.settings.tCentreSize, 'standard');
t.eq('the version', s.version, inst.version);

/* every opening, built by the installed theme, against the table */
var SIZES = { toro: ['tCentreSize', ['standard', 'more', 'most']], track: ['mCentreSize', ['standard', 'more', 'full']],
              mplus: ['pCentreSize', ['standard', 'more', 'most', 'full']], mtrack: ['kWing', ['whole', 'slot']] };
var CENTRE = { toro: 'tCentre', track: 'mCentre', mplus: 'pCentre', mtrack: 'kCentre' };
var jobs = [];
Object.keys(SIZES).forEach(function (style) {
    SIZES[style][1].forEach(function (size) {
        jobs.push({ style: style, size: size });
    });
});

function next(i) {
    if (i >= jobs.length) return afterProbes();
    var j = jobs[i], set = { enabled: true, style: j.style };
    set[SIZES[j.style][0]] = j.size;
    set[CENTRE[j.style]] = 'waze';
    inst.save(set);
    M.probe({ home: inst.home, js: inst.js }, function (err, r) {
        var k = j.style + ':' + j.size;
        t.ok(k + ': the installed style builds', !err, err && err.message);
        if (r) {
            var tb = M.TABLE[k];
            t.eq(k + ': its opening is the table\'s', [r.window.x, r.window.y, r.window.w, r.window.h], tb);
            t.eq(k + ': style, middle, on', [r.style, r.centre, r.enabled], [j.style, 'waze', true]);
            var ft = M.fromTable(set);
            t.eq(k + ': the table read from the same settings', [ft.style, ft.centre, ft.window], [r.style, r.centre, r.window]);
        }
        next(i + 1);
    });
}

function afterProbes() {
    /* the reader: once per change, the table when the installed theme does not build */
    inst.save({ enabled: true, style: 'toro', tCentre: 'camera', tCentreSize: 'most' });
    var cfg = { mgu_styles_dir: '', search_roots: [path.join(root, 'var')] };
    var reader = M.createReader(function () { return cfg; }, quiet);
    reader.read(1000, function (r1) {
        t.eq('the reader: Toro, camera, the most', r1.info && [r1.info.style, r1.info.centre, r1.info.source],
             ['toro', 'camera', 'theme']);
        reader.read(2000, function (r2) {
            t.ok('read again without a change: the same answer, not built again', r2 === r1);
            setTimeout(function () {
                inst.save({ enabled: true, style: 'mplus', pCentre: 'waze', pCentreSize: 'full' });
                reader.read(3000, function (r3) {
                    t.eq('a setting saved: read again', r3.info && [r3.info.style, r3.info.window.w], ['mplus', 1088]);
                    fs.writeFileSync(path.join(inst.js, 'theme.js'), 'throw new Error("a version that builds otherwise");\n');
                    reader.read(4000, function (r4) {
                        t.eq('the installed theme fails: the table', r4.info && [r4.info.style, r4.info.source, r4.info.window],
                             ['mplus', 'table', { x: 416, y: 120, w: 1088, h: 434 }]);
                        t.ok('... and no problem reported (it still places the map)', r4.problem === null);
                        var gone = M.createReader(function () { return { mgu_styles_dir: path.join(root, 'none'), search_roots: [] }; }, quiet);
                        gone.read(0, function (r5) {
                            t.ok('not installed: a problem that says where it looked', !r5.info && /not in/.test(r5.problem), r5.problem);
                            t.done();
                        });
                    });
                });
            }, 20);
        });
    });
}

next(0);

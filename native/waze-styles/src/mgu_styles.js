// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * What MGU Styles shows: which style, what its middle is set to show, and
 * where its opening is on the panel. Only read, never written: MGU Styles
 * is a separate app (and repository) and nothing here changes it.
 *
 * Where it is. The Store installs an app into a home of its own,
 * <home>/source/javascript/ (its modules, unbundled: theme.js, atlas.js,
 * panel.js, kit/app-spec.json) and <home>/data/settings.json (what the
 * owner chose; settings never chosen are not in it, their defaults are in
 * the spec). mgu_styles_dir names it (the home or its javascript folder);
 * otherwise the search roots are looked through, a few levels deep, for a
 * home whose source/package.json is MGU Styles'.
 *
 * Where its opening is. Every style reports its opening as theme.window,
 * the rect on the panel the picture is seen through, for the settings it
 * was built with. The installed theme.js is run in a child process
 * (tools: probe.js) with the owner's settings, so the rect is the one the
 * installed version draws, whatever version that is. If that fails (a
 * version that builds differently, a missing file) the rect comes from the
 * table below, measured from MGU Styles 0.10.1 with its other settings as
 * they come, and the status says so.
 *
 * Node 8.
 */

var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var APP_ID = 'mgustyles_toro';
var PROBE = path.join(__dirname, 'probe.js');
var PROBE_MS = 10000;
var MAX_DEPTH = 4;
var MAX_VISITS = 4000;

/* style -> the setting that sizes its opening, and its default (MGU Styles 0.10.1 app.json) */
var SIZE_KEY = { toro: ['tCentreSize', 'standard'], track: ['mCentreSize', 'standard'],
                 mplus: ['pCentreSize', 'standard'], mtrack: ['kWing', 'whole'] };
/* style -> the setting for what its middle shows, and its default */
var CENTRE_KEY = { toro: ['tCentre', 'off'], track: ['mCentre', 'off'], mplus: ['pCentre', 'waze'], mtrack: ['kCentre', 'off'] };
/* the openings, x, y, w, h on the panel: MGU Styles 0.10.1, profile x3m40i, everything else as it comes */
var TABLE = {
    'toro:standard': [530, 206, 860, 310], 'toro:more': [450, 140, 1020, 366], 'toro:most': [416, 120, 1088, 386],
    'track:standard': [594, 120, 707, 385], 'track:more': [469, 120, 980, 385], 'track:full': [416, 120, 1088, 434],
    'mplus:standard': [630, 118, 860, 372], 'mplus:more': [443, 118, 1047, 372], 'mplus:most': [439, 120, 1050, 430],
    'mplus:full': [416, 120, 1088, 434],
    'mtrack:whole': [416, 138, 666, 391], 'mtrack:slot': [419, 138, 470, 391]
};

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function isFile(f) { try { return fs.statSync(f).isFile(); } catch (e) { return false; } }

/* A home or a javascript folder -> { home, js } when it holds MGU Styles, else null. */
function homeOf(dir) {
    if (!dir) return null;
    var candidates = [{ home: dir, js: path.join(dir, 'source', 'javascript') },
                      { home: path.join(dir, '..', '..'), js: dir }];
    for (var i = 0; i < candidates.length; i++) {
        var c = candidates[i];
        if (!isFile(path.join(c.js, 'theme.js'))) continue;
        var pkg = null;
        try { pkg = readJson(path.join(c.js, '..', 'package.json')); } catch (e) { /* a checkout: no package.json */ }
        var spec = specFile(c.js);
        var id = pkg && pkg.name ? pkg.name : spec ? readJsonSafe(spec).id : null;
        if (id && id !== APP_ID) continue;
        return { home: path.resolve(c.home), js: path.resolve(c.js) };
    }
    return null;
}

function readJsonSafe(f) { try { return readJson(f); } catch (e) { return {}; } }

/* The spec with the settings and their defaults: the kit's copy as installed, or app.json in a checkout. */
function specFile(js) {
    var f = [path.join(js, 'kit', 'app-spec.json'), path.join(js, 'app.json')];
    for (var i = 0; i < f.length; i++) if (isFile(f[i])) return f[i];
    return null;
}

/* Looks through the roots for MGU Styles' home; the first found, or null. */
function search(roots) {
    var visits = 0;
    function walk(dir, depth) {
        if (visits++ > MAX_VISITS || depth > MAX_DEPTH) return null;
        var found = homeOf(dir);
        if (found && found.home === path.resolve(dir)) return found;
        var names;
        try { names = fs.readdirSync(dir).sort(); } catch (e) { return null; }
        for (var i = 0; i < names.length; i++) {
            var n = names[i];
            if (n[0] === '.' || n === 'proc' || n === 'sys' || n === 'dev' || n === 'node_modules') continue;
            var p = path.join(dir, n), st;
            try { st = fs.lstatSync(p); } catch (e) { continue; }
            if (!st.isDirectory()) continue;          /* never through a link: no loops */
            var r = walk(p, depth + 1);
            if (r) return r;
        }
        return null;
    }
    for (var i = 0; i < (roots || []).length; i++) {
        var r = walk(roots[i], 0);
        if (r) return r;
    }
    return null;
}

function locate(cfg) {
    if (cfg.mgu_styles_dir) return homeOf(cfg.mgu_styles_dir);
    return search(cfg.search_roots);
}

/*
 * The settings as MGU Styles' app hands them to its styles: every setting
 * in the spec at its default, then what the owner saved (only the spec's
 * own keys, as the app takes them).
 */
function readSettings(found) {
    var specPath = specFile(found.js);
    if (!specPath) throw new Error('no app-spec.json or app.json in ' + found.js);
    var spec = readJson(specPath);
    var out = {};
    (spec.settings || []).forEach(function (s) { out[s.key] = s.default; });
    var saved = {};
    var file = path.join(found.home, 'data', 'settings.json');
    try { saved = readJson(file); } catch (e) { if (e.code !== 'ENOENT') throw new Error(file + ': ' + e.message); }
    (spec.settings || []).forEach(function (s) {
        if (Object.prototype.hasOwnProperty.call(saved, s.key)) out[s.key] = saved[s.key];
    });
    return { settings: out, version: spec.version || '', spec: specPath, file: file };
}

/* What changes the answer: the version installed and the settings saved. */
function stamp(found) {
    var parts = [found.js];
    [specFile(found.js), path.join(found.home, 'data', 'settings.json'), path.join(found.js, 'theme.js')].forEach(function (f) {
        try { var st = fs.statSync(f); parts.push(st.ino + ':' + st.mtime.getTime() + ':' + st.size); } catch (e) { parts.push('-'); }
    });
    return parts.join('|');
}

function styleOf(settings) {
    return SIZE_KEY[settings.style] ? settings.style : 'toro';
}

/* From the table: { style, centre, enabled, window, source } */
function fromTable(settings) {
    var style = styleOf(settings);
    var size = settings[SIZE_KEY[style][0]] || SIZE_KEY[style][1];
    var r = TABLE[style + ':' + size] || TABLE[style + ':' + SIZE_KEY[style][1]];
    return { style: style, centre: String(settings[CENTRE_KEY[style][0]] || CENTRE_KEY[style][1]),
             enabled: settings.enabled === true, window: { x: r[0], y: r[1], w: r[2], h: r[3] },
             foot: 646, source: 'table' };
}

/* The installed theme, built in a child: cb(err, { style, centre, enabled, window, foot, source: 'theme' }) */
function probe(found, cb) {
    cp.execFile(process.execPath, [PROBE, found.js, found.home], { timeout: PROBE_MS, maxBuffer: 65536 },
        function (err, stdout, stderr) {
            if (err) return cb(new Error((String(stderr || '').trim().split('\n').pop() || err.message).slice(0, 200)));
            var r;
            try { r = JSON.parse(stdout); } catch (e) { return cb(new Error('the probe said: ' + String(stdout).slice(0, 120))); }
            if (!r || !r.window || !(r.window.w > 0) || !(r.window.h > 0)) return cb(new Error('no opening in the built style'));
            r.source = 'theme';
            cb(null, r);
        });
}

/*
 * A reader that keeps the last answer until the version or the settings
 * change. read(cb): cb({ found, info, problem })
 *   found   { home, js } or null
 *   info    { style, centre, enabled, window, foot, source, version } or null
 */
function createReader(getConfig, log) {
    var found = null, lastSearch = -Infinity, lastStamp = null, last = { found: null, info: null, problem: 'not looked yet' };
    var busy = false;
    var SEARCH_EVERY = 300000;

    function read(now, cb) {
        var cfg = getConfig();
        if (busy) return cb(last);
        if (!found || (cfg.mgu_styles_dir && path.resolve(cfg.mgu_styles_dir) !== found.home &&
                       path.resolve(cfg.mgu_styles_dir) !== found.js)) {
            if (cfg.mgu_styles_dir || now - lastSearch >= SEARCH_EVERY || lastSearch === -Infinity) {
                lastSearch = now;
                found = locate(cfg);
                if (found) log.info('mgu-styles: found in ' + found.home);
            }
            if (!found) {
                last = { found: null, info: null, problem: cfg.mgu_styles_dir ? 'MGU Styles is not in ' + cfg.mgu_styles_dir
                    : 'MGU Styles not found (set mgu_styles_dir)' };
                return cb(last);
            }
        }
        if (!fs.existsSync(found.js)) { found = null; lastStamp = null; return read(now, cb); }
        var st = stamp(found);
        if (st === lastStamp && last.info) return cb(last);
        var s;
        try { s = readSettings(found); } catch (e) {
            last = { found: found, info: null, problem: 'cannot read MGU Styles\' settings: ' + e.message };
            return cb(last);
        }
        busy = true;
        probe(found, function (err, r) {
            busy = false;
            var info;
            if (err) {
                info = fromTable(s.settings);
                log.warn('mgu-styles: its opening from the table, the installed style did not build here (' + err.message + ')');
            } else info = r;
            info.version = s.version;
            lastStamp = st;
            last = { found: found, info: info, problem: null };
            cb(last);
        });
    }
    return { read: read, current: function () { return last; } };
}

module.exports = { createReader: createReader, locate: locate, homeOf: homeOf, search: search, readSettings: readSettings,
                   fromTable: fromTable, probe: probe, TABLE: TABLE, APP_ID: APP_ID };

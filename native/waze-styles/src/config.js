// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * The settings: waze-styles.conf as installed (every key, its default and
 * what it does), then the owner's choices in placement.conf, which updates
 * keep. Both are "key = value" lines; # starts a comment.
 *
 * Every value is checked here. A value that is not valid is left out with
 * a warning, so the default holds for it: a typo can never move the map
 * somewhere it may not be drawn.
 *
 * Node 8.
 */

var fs = require('fs');
var path = require('path');
var Placement = require('./placement.js');

var STYLES = ['toro', 'track', 'mplus', 'mtrack'];
var MODES = ['follow', 'custom', 'slot'];
var CENTRES = ['waze', 'map', 'camera', 'turn', 'off'];

var DEFAULTS = {
    mode: 'follow',
    fit: 'fill',
    zoom: 1,
    focus_x: 0.5,
    focus_y: 0.5,
    rect: { x: 416, y: 120, w: 1088, h: 480 },
    rect_toro: null,
    rect_track: null,
    rect_mplus: null,
    rect_mtrack: null,
    over_bmw: false,
    centres: ['waze', 'map'],
    styles_app: 'wali_mgu_styles',
    mgu_styles_dir: '',
    search_roots: ['/var/opt/public/oap', '/var/opt', '/var/data', '/opt', '/data', '/mnt/data'],
    poll_ms: 1000,
    socket: '/dev/shm/cluster-render/render.sock',
    client: '/var/opt/cluster-render/current/cluster_render_client.js',
    waze_status: '/run/waze-on-cluster/status.json',
    status_file: '/run/waze-styles/status.json'
};

/* key -> (text) -> value, or undefined when not valid */
function numIn(lo, hi) {
    return function (t) { var v = Number(t); return t !== '' && isFinite(v) && v >= lo && v <= hi ? v : undefined; };
}
function oneOf(list) { return function (t) { return list.indexOf(t) >= 0 ? t : undefined; }; }
function rectOrNone(t) { return t === '' || t === 'none' || t === 'auto' ? null : (Placement.parseRect(t) || undefined); }
function flag(t) { return t === '1' || t === 'true' || t === 'on' || t === 'yes' ? true : t === '0' || t === 'false' || t === 'off' || t === 'no' ? false : undefined; }
function list(allowed) {
    return function (t) {
        var v = t.split(/[\s,]+/).filter(function (s) { return s !== ''; });
        return v.every(function (s) { return !allowed || allowed.indexOf(s) >= 0; }) ? v : undefined;
    };
}
function absPath(t) { return t === '' || path.isAbsolute(t) ? t : undefined; }
function absPaths(t) { var v = list(null)(t); return v && v.every(function (p) { return path.isAbsolute(p); }) ? v : undefined; }
function appName(t) { return /^[A-Za-z0-9_.-]{1,64}$/.test(t) ? t : undefined; }

var PARSE = {
    mode: oneOf(MODES),
    fit: oneOf(Placement.FITS),
    zoom: numIn(1, 4),
    focus_x: numIn(0, 1),
    focus_y: numIn(0, 1),
    rect: function (t) { return Placement.parseRect(t) || undefined; },
    rect_toro: rectOrNone,
    rect_track: rectOrNone,
    rect_mplus: rectOrNone,
    rect_mtrack: rectOrNone,
    over_bmw: flag,
    centres: list(CENTRES),
    styles_app: appName,
    mgu_styles_dir: absPath,
    search_roots: absPaths,
    poll_ms: numIn(250, 10000),
    socket: absPath,
    client: absPath,
    waze_status: absPath,
    status_file: absPath
};

/* The settings the owner may change with the command line (the rest are for the installer and tests). */
var OWNER_KEYS = ['mode', 'fit', 'zoom', 'focus_x', 'focus_y', 'rect', 'rect_toro', 'rect_track', 'rect_mplus',
                  'rect_mtrack', 'over_bmw', 'centres', 'mgu_styles_dir'];

/* "key = value" lines -> { key: text }, with the lines it could not read */
function parseText(text) {
    var out = {}, bad = [];
    String(text || '').split('\n').forEach(function (line, i) {
        var s = line.replace(/#.*$/, '').trim();
        if (!s) return;
        var m = /^([a-z_]+)\s*=\s*(.*)$/.exec(s);
        if (!m) { bad.push('line ' + (i + 1) + ': not "key = value"'); return; }
        out[m[1]] = m[2].trim();
    });
    return { values: out, bad: bad };
}

/* One value checked: { value } or { problem }. */
function check(key, text) {
    if (!Object.prototype.hasOwnProperty.call(PARSE, key)) return { problem: 'unknown setting "' + key + '"' };
    var v = PARSE[key](String(text).trim());
    if (v === undefined) return { problem: key + ' = ' + text + ' is not valid' };
    return { value: v };
}

function copyDefaults() {
    var out = {};
    Object.keys(DEFAULTS).forEach(function (k) {
        var v = DEFAULTS[k];
        out[k] = Array.isArray(v) ? v.slice() : v && typeof v === 'object' ? Object.assign({}, v) : v;
    });
    return out;
}

/*
 * files: the files to read, in order, later ones over earlier ones
 * (missing ones are skipped). Returns { config, problems, mtimes }.
 */
function load(files) {
    var config = copyDefaults(), problems = [], mtimes = [];
    (files || []).forEach(function (file) {
        var text;
        try {
            mtimes.push(fs.statSync(file).mtime.getTime());
            text = fs.readFileSync(file, 'utf8');
        } catch (e) { mtimes.push(0); return; }
        var p = parseText(text);
        p.bad.forEach(function (b) { problems.push(path.basename(file) + ' ' + b); });
        Object.keys(p.values).forEach(function (k) {
            var c = check(k, p.values[k]);
            if (c.problem) problems.push(path.basename(file) + ': ' + c.problem + ', the default kept');
            else config[k] = c.value;
        });
    });
    return { config: config, problems: problems, mtimes: mtimes };
}

/* A value as it is written in a file. */
function textOf(key, v) {
    if (v === null || v === undefined) return 'none';
    if (Array.isArray(v)) return v.join(',');
    if (typeof v === 'boolean') return v ? '1' : '0';
    if (typeof v === 'object') return Placement.rectText(v);
    return String(v);
}

/*
 * The owner's file with one key set (value text) or taken out (null),
 * written whole or not at all. Comments and other lines are kept.
 */
function writeKey(file, key, text) {
    if (OWNER_KEYS.indexOf(key) < 0) throw new Error('"' + key + '" is not a setting you can change (' + OWNER_KEYS.join(', ') + ')');
    if (text !== null) {
        var c = check(key, text);
        if (c.problem) throw new Error(c.problem);
        text = textOf(key, c.value);
    }
    var old = '';
    try { old = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    var lines = old ? old.replace(/\n$/, '').split('\n') : ['# waze-styles: your settings (waze-styles.sh set/unset); updates keep this file'];
    var re = new RegExp('^\\s*' + key + '\\s*=');
    var kept = lines.filter(function (l) { return !re.test(l); });
    if (text !== null) kept.push(key + ' = ' + text);
    var tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, kept.join('\n') + '\n', { mode: 420 });
    fs.renameSync(tmp, file);
}

module.exports = { load: load, check: check, parseText: parseText, writeKey: writeKey, textOf: textOf,
                   DEFAULTS: DEFAULTS, OWNER_KEYS: OWNER_KEYS, STYLES: STYLES, MODES: MODES, CENTRES: CENTRES };

// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * waze-styles.sh: the owner's commands (over SSH, as root).
 *
 *   status                 what the service is doing: where the map is and why
 *   show                   the settings in force, and which are yours
 *   set <key> <value>      change a setting (placement.conf); the service takes it within a second
 *   unset <key>            back to the default
 *   reset                  every setting back to its default
 *   place <style|custom> <x,y,w,h|none>   shorthand for set rect_<style> / rect
 *   preview [file.svg]     a drawing of the panel: MGU Styles' opening and where the map goes
 *   find                   where MGU Styles is installed
 *
 * Node 8.
 */

var fs = require('fs');
var path = require('path');
var Config = require('./config.js');
var Mgu = require('./mgu_styles.js');
var Service = require('./service.js');
var Placement = require('./placement.js');

var HERE = __dirname;
var DEFAULT_CONF = path.join(HERE, 'waze-styles.conf');
var OWNER_CONF = process.env.WAZE_STYLES_CONF || '/var/opt/waze-styles/placement.conf';

function out(s) { process.stdout.write(s + '\n'); }
function fail(s) { process.stderr.write('waze-styles: ' + s + '\n'); process.exitCode = 1; }

function load() { return Config.load([DEFAULT_CONF, OWNER_CONF]); }

function readStatus(cfg) {
    try { return JSON.parse(fs.readFileSync(cfg.status_file, 'utf8')); } catch (e) { return null; }
}

function cmdStatus() {
    var cfg = load().config;
    var s = readStatus(cfg);
    if (!s) return fail('no status at ' + cfg.status_file + ': is waze-styles.service running?');
    var m = s.mgu_styles || {};
    out('Map:          ' + (s.state === 'placed' ? 'placed at ' + Placement.rectText(s.rect) + ' (x,y,w,h), showing its ' +
        Placement.rectText(s.src) : s.state === 'waiting' ? 'asked for ' + Placement.rectText(s.rect) + ', waiting: ' + s.reason
        : 'in its own slot: ' + s.reason));
    out('Mode:         ' + s.mode + ', fit ' + s.fit + ', zoom ' + s.zoom + (s.source ? ', from ' + s.source : ''));
    out('MGU Styles:   ' + (m.on_cluster ? 'on the cluster' : 'not on the cluster') +
        (m.style ? ', ' + m.style + ', middle "' + m.centre + '", opening ' + Placement.rectText(m.opening) +
         ' (' + m.from + (m.version ? ', ' + m.version : '') + ')' : '') + (m.problem ? ' - ' + m.problem : ''));
    out('Phone map:    ' + s.waze);
    out('Renderer:     ' + (s.renderer.connected ? 'connected' : 'not connected') +
        (s.renderer.connected && !s.renderer.host_layers ? ', too old to host the map (needs cluster-render 0.8.2)' : ''));
    out('Updated:      ' + s.at);
}

function cmdShow() {
    var l = load();
    var own = {};
    try { own = Config.parseText(fs.readFileSync(OWNER_CONF, 'utf8')).values; } catch (e) { /* none */ }
    Config.OWNER_KEYS.forEach(function (k) {
        var mine = Object.prototype.hasOwnProperty.call(own, k);
        var v = Config.textOf(k, l.config[k]);
        if (k === 'mgu_styles_dir' && !v) v = '(found by itself)';
        out((k + '              ').slice(0, 14) + ' ' + v + (mine ? '   (yours)' : ''));
    });
    l.problems.forEach(function (p) { out('! ' + p); });
}

function cmdSet(key, value) {
    if (!key || value === undefined) return fail('usage: set <key> <value>   (keys: ' + Config.OWNER_KEYS.join(', ') + ')');
    try {
        fs.mkdirSync(path.dirname(OWNER_CONF));
    } catch (e) { /* there already */ }
    try { Config.writeKey(OWNER_CONF, key, value); } catch (e) { return fail(e.message); }
    out(key + ' = ' + Config.textOf(key, Config.check(key, value).value) + '  (the service takes it within a second)');
}

function cmdUnset(key) {
    if (!key) return fail('usage: unset <key>');
    try { Config.writeKey(OWNER_CONF, key, null); } catch (e) { return fail(e.message); }
    out(key + ' back to its default');
}

function cmdReset() {
    try { fs.unlinkSync(OWNER_CONF); } catch (e) { if (e.code !== 'ENOENT') return fail(e.message); }
    out('every setting back to its default');
}

function cmdPlace(which, rect) {
    if (!which || !rect) return fail('usage: place <toro|track|mplus|mtrack|custom> <x,y,w,h|none>');
    if (which === 'custom') return cmdSet('rect', rect);
    if (Config.STYLES.indexOf(which) < 0) return fail('no style "' + which + '" (' + Config.STYLES.join(', ') + ', custom)');
    cmdSet('rect_' + which, rect);
}

function cmdFind() {
    var cfg = load().config;
    var f = Mgu.locate(cfg);
    if (!f) return fail('MGU Styles not found' + (cfg.mgu_styles_dir ? ' in ' + cfg.mgu_styles_dir : ' under ' + cfg.search_roots.join(', ')) +
                        ': set mgu_styles_dir to its folder');
    out('home:     ' + f.home);
    out('modules:  ' + f.js);
    try {
        var s = Mgu.readSettings(f);
        out('version:  ' + s.version);
        out('settings: ' + s.file);
    } catch (e) { out('settings: cannot read (' + e.message + ')'); }
}

/* An SVG of the panel: its drawable part, MGU Styles' opening, the map's rect. */
function svg(opening, plan, label) {
    var W = Placement.PANEL.w, H = Placement.PANEL.h;
    var r = function (q, attrs) { return q ? '<rect x="' + q.x + '" y="' + q.y + '" width="' + q.w + '" height="' + q.h + '" ' + attrs + '/>' : ''; };
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="960" height="360">' +
        '<rect width="' + W + '" height="' + H + '" fill="#0b0d12"/>' +
        '<rect y="' + Placement.BOTTOM_CUT + '" width="' + W + '" height="' + (H - Placement.BOTTOM_CUT) + '" fill="#2a1d1d"/>' +
        r({ x: 416, y: 120, w: 1088, h: 480 }, 'fill="none" stroke="#555" stroke-dasharray="12 8" stroke-width="3"') +
        r(plan && plan.rect, 'fill="#1f6feb" fill-opacity="0.45" stroke="#58a6ff" stroke-width="4"') +
        r(opening, 'fill="none" stroke="#f0b429" stroke-width="5"') +
        '<text x="24" y="44" fill="#ccc" font-family="sans-serif" font-size="30">' + label + '</text>' +
        '<text x="24" y="' + (H - 30) + '" fill="#999" font-family="sans-serif" font-size="24">' +
        'dashed: the map slot (416,120 1088x480) · yellow: MGU Styles\' opening · blue: the map · red: BMW\'s strip (never used)</text>' +
        '</svg>\n';
}

function cmdPreview(file, done) {
    var cfg = load().config;
    var reader = Mgu.createReader(function () { return cfg; }, { info: function () {}, warn: function () {} });
    reader.read(Date.now(), function (r) {
        var info = r.info;
        var d = Service.decide(cfg, !!info, r, { live: true, text: '' }, { connected: true, hostLayers: true });
        var label = d.plan ? 'map at ' + Placement.rectText(d.plan.rect) + ' showing ' + Placement.rectText(d.plan.src) +
            (info ? ' (' + info.style + ', ' + d.plan.fit + ')' : '') : 'the map stays in its slot: ' + d.reason;
        var text = svg(info ? info.window : null, d.plan, label.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
        if (file) { fs.writeFileSync(file, text); out(label); out('written to ' + file); }
        else process.stdout.write(text);
        if (done) done();
    });
}

function main(argv) {
    var cmd = argv[0], a = argv.slice(1);
    switch (cmd) {
    case 'status': return cmdStatus();
    case 'show': return cmdShow();
    case 'set': return cmdSet(a[0], a.slice(1).join(' ') || undefined);
    case 'unset': return cmdUnset(a[0]);
    case 'reset': return cmdReset();
    case 'place': return cmdPlace(a[0], a.slice(1).join(' '));
    case 'preview': return cmdPreview(a[0]);
    case 'find': return cmdFind();
    default:
        out('waze-styles.sh status | show | set <key> <value> | unset <key> | reset | place <style|custom> <x,y,w,h|none> | preview [file.svg] | find');
        if (cmd && cmd !== 'help' && cmd !== '-h' && cmd !== '--help') process.exitCode = 2;
    }
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { main: main, svg: svg };

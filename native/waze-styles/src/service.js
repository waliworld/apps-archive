// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * The phone's map, placed in MGU Styles' opening.
 *
 * waze-on-cluster draws the phone's map at 1088x480 in the cluster's map
 * slot, under the panel. MGU Styles draws its styles on the panel and
 * leaves an opening over that slot - but an opening of its own size and
 * place (860x310 for Toro, 707x385 for M Sport, ...), so only the middle
 * of the map is seen, and Waze's own position arrow, route and readouts
 * are often behind the style's art. That is the sizing problem.
 *
 * cluster-render lets a client with layers on the panel host the map
 * there, at any rect, with any part of it (PROTOCOL.md "Hosting from
 * layers"), and waze-on-cluster follows such a host by itself. This
 * service is that client, on MGU Styles' behalf, so neither MGU Styles nor
 * waze-on-cluster changes:
 *
 *   1. It asks cluster-render once a second for its status, which lists
 *      MGU Styles' atlas on the panel while its layers are up.
 *   2. It reads which style MGU Styles shows, what its middle is set to and
 *      where its opening is (mgu_styles.js).
 *   3. It places the map in that opening (placement.js), or in a rect of
 *      the owner's (mode custom), and sends one host of the map into the
 *      panel, with one invisible effect layer of its own over the rect: a
 *      host is live only while its client has a layer drawn there, and
 *      the hosted map is drawn just under that layer. The layer is in the
 *      lowest class (ambient, z -1000), under every layer of MGU Styles
 *      (all of them content), so the map stays under the style's art and
 *      shows through its opening, exactly as before, only sized to it.
 *   4. When MGU Styles goes off the cluster, its middle is set to show
 *      something else (its camera, a turn card, nothing), or anything is
 *      unclear, it ends the host and drops its layer: the map goes back to
 *      its own slot, as without this service. Nothing is ever forced:
 *      no contend, no exclusive layer, no change to BMW's turn box.
 *
 * Node 8.
 */

var Placement = require('./placement.js');
var StatusText = require('./status_text.js');

var INTO = 'panel';
var TARGET = 'map';
/* drawn nothing: alpha 0 with the default alpha blending */
var CLEAR_FS = '#version 100\nprecision mediump float;\nvarying vec2 v_uv;\nvoid main() { gl_FragColor = vec4(0.0); }\n';
var ANCHOR = 16;                 /* the invisible layer's size, px, in the middle of the rect */
var GONE_AFTER = 2;              /* status replies without MGU Styles' layers before it counts as gone */
/* status replies with them before it counts as up: from MGU Styles 0.10.2 its atlas comes 0.2-0.3 s
   before its layers are shown, and a map hosted in that time would show with no style over it */
var UP_AFTER = 2;
var WAZE_STALE_MS = 10000;

function sameRect(a, b) { return !!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h; }

/*
 * What should happen now. Pure: inputs in, { plan, reason } out.
 *   cfg     the settings (config.js)
 *   up      MGU Styles' layers are on the panel
 *   mgu     { info, problem } from mgu_styles.js
 *   waze    { live, text } of waze-on-cluster
 *   renderer { connected, hostLayers }
 * plan: { rect, src, style, source } or null.
 */
function decide(cfg, up, mgu, waze, renderer) {
    if (cfg.mode === 'slot') return { plan: null, reason: 'mode slot: the map in its own slot' };
    if (!renderer.connected) return { plan: null, reason: 'cluster-render not connected' };
    if (!renderer.hostLayers) return { plan: null, reason: 'cluster-render cannot host from layers (needs 0.8.2 or later)' };
    var info = mgu && mgu.info;
    var rect, style = info ? info.style : null, source;
    if (up) {
        if (!info) return { plan: null, reason: (mgu && mgu.problem) || 'MGU Styles\' settings unknown' };
        if (cfg.centres.indexOf(info.centre) < 0) {
            return { plan: null, reason: 'MGU Styles\' middle is set to "' + info.centre + '", not the phone map' };
        }
    }
    if (cfg.mode === 'follow') {
        if (!up) return { plan: null, reason: 'MGU Styles is not on the cluster' };
        var own = cfg['rect_' + style];
        rect = own || info.window;
        source = own ? 'rect_' + style : 'opening (' + info.source + ')';
    } else {
        if (!up && !cfg.over_bmw) return { plan: null, reason: 'MGU Styles is not on the cluster (over_bmw 0)' };
        if (!up && !waze.live) return { plan: null, reason: 'no phone map to show over BMW\'s cluster' };
        rect = cfg.rect;
        source = 'rect';
    }
    var p = Placement.place(rect, { fit: cfg.fit, zoom: cfg.zoom, focus_x: cfg.focus_x, focus_y: cfg.focus_y,
                                    foot: up && info ? info.foot : undefined });
    if (!p.ok) return { plan: null, reason: p.reason };
    return { plan: { rect: p.rect, src: p.src, asked: rect, style: style, source: source, fit: p.fit, zoom: p.zoom },
             reason: null };
}

/* The phone map's state from waze-on-cluster's status file text. */
function wazeOf(text, ageMs) {
    if (text === null || ageMs > WAZE_STALE_MS) return { live: false, text: 'Maps on cluster is not running' };
    var j;
    try { j = JSON.parse(text); } catch (e) { return { live: false, text: 'Maps on cluster: unreadable status' }; }
    var cluster = !(j.cluster === 0 || j.cluster === false || j.cluster === '0');
    var state = String(j.state || '');
    var live = cluster && (state === 'showing' || state === 'frozen' || state === 'starting');
    return { live: live, state: state, target: j.target == null ? null : String(j.target),
             text: !cluster ? 'cluster map switched off in Maps on cluster' : 'phone map ' + (state || 'unknown') };
}

/*
 * deps: {
 *   cr        a ClusterRender (cluster-render's js client) or a stand-in
 *   config()  the current settings
 *   mgu       { read(now, cb) } (mgu_styles.createReader)
 *   waze()    { live, text, ... }
 *   now()     ms
 *   log       { info, warn }
 *   report(s) optional: the status object, whenever it changes
 * }
 */
function create(deps) {
    var cr = deps.cr, log = deps.log, now = deps.now || Date.now;
    var connected = false;
    var up = false, missed = GONE_AFTER, seen = 0, statusAt = 0;
    var mgu = { info: null, problem: 'not read yet' };
    var anchor = 0, anchorRect = null;
    var hosted = null;                /* the plan whose host was sent */
    var hosting = { state: 'none', reason: '' };
    var mapHost = null;               /* the last host event of the map */
    var decision = { plan: null, reason: 'starting' };
    var timer = null, stopped = false, lastReport = '';
    var refusedKey = null;            /* a host the service refused: not sent again until the plan changes */

    function planKey(p) { return Placement.rectText(p.rect) + '/' + Placement.rectText(p.src); }

    function anchorFor(r) {
        var w = Math.min(ANCHOR, r.w), h = Math.min(ANCHOR, r.h);
        return { x: r.x + Math.floor((r.w - w) / 2), y: r.y + Math.floor((r.h - h) / 2), w: w, h: h };
    }

    function apply(plan) {
        if (plan) {
            var a = anchorFor(plan.rect);
            if (!anchor) {
                anchor = cr.effect({ target: INTO, klass: 'ambient', z: -1000, x: a.x, y: a.y, w: a.w, h: a.h,
                                     fs: CLEAR_FS, contend: false, guide_hold: false });
                anchorRect = a;
                if (!anchor) log.warn('the anchor layer was refused by the client');
            } else if (!sameRect(a, anchorRect)) {
                cr.set(anchor, { x: a.x, y: a.y, w: a.w, h: a.h });
                anchorRect = a;
            }
            if ((!hosted || !sameRect(hosted.rect, plan.rect) || !sameRect(hosted.src, plan.src)) &&
                    planKey(plan) !== refusedKey) {
                refusedKey = null;
                cr.host(INTO, { target: TARGET, x: plan.rect.x, y: plan.rect.y, w: plan.rect.w, h: plan.rect.h,
                                src_x: plan.src.x, src_y: plan.src.y, src_w: plan.src.w, src_h: plan.src.h, shown: true });
                log.info('the map hosted at ' + Placement.rectText(plan.rect) + ' showing its ' +
                         Placement.rectText(plan.src) + ' (' + plan.source + ', ' + plan.fit + ')');
                hosted = plan;
            }
        } else {
            if (hosted) {
                cr.unhost(TARGET);
                log.info('host ended: the map back in its own slot (' + decision.reason + ')');
                hosted = null;
                hosting = { state: 'none', reason: '' };
            }
            if (anchor) { cr.drop(anchor); anchor = 0; anchorRect = null; }
        }
    }

    function report() {
        if (!deps.report) return;
        var s = status();
        var key = JSON.stringify(s);
        if (key === lastReport) return;
        lastReport = key;
        try { deps.report(s); } catch (e) { log.warn('status: ' + e.message); }
    }

    function status() {
        var cfg = deps.config();
        var info = mgu.info;
        var refused = !hosted && decision.plan && refusedKey === planKey(decision.plan);
        return {
            state: hosted ? (hosting.state === 'live' ? 'placed' : 'waiting') : 'slot',
            reason: hosted ? (hosting.state === 'live' ? '' : hosting.reason || 'cluster-render has not answered yet')
                : refused ? 'cluster-render refused the host at ' + Placement.rectText(decision.plan.rect) : decision.reason,
            mode: cfg.mode, fit: cfg.fit, zoom: cfg.zoom,
            rect: hosted ? hosted.rect : null, src: hosted ? hosted.src : null, asked: hosted ? hosted.asked : null,
            source: hosted ? hosted.source : null,
            mgu_styles: { on_cluster: up, style: info ? info.style : null, centre: info ? info.centre : null,
                          opening: info ? info.window : null, from: info ? info.source : null,
                          version: info ? info.version : null, problem: mgu.problem || null },
            waze: deps.waze().text,
            renderer: { connected: connected, host_layers: !!cr.hostLayers },
            map_host: mapHost
        };
    }

    function step() {
        var cfg = deps.config();
        var d = decide(cfg, up, mgu, deps.waze(), { connected: connected, hostLayers: !!cr.hostLayers });
        decision = d;
        apply(d.plan);
        report();
    }

    function poll() {
        if (stopped) return;
        try {
            if (connected) cr.status();
            /* no answer for a while: MGU Styles' state is not known, so it is not taken as up */
            if (now() - statusAt > 5000 && up) { up = false; missed = GONE_AFTER; seen = 0; }
            deps.mgu.read(now(), function (r) { mgu = r; if (!stopped) step(); });
        } catch (e) { log.warn('poll: ' + (e && e.stack || e)); }
    }

    function guard(name, fn) {
        return function () {
            try { return fn.apply(null, arguments); } catch (e) { log.warn(name + ': ' + (e && e.stack || e)); }
        };
    }

    cr.on('ready', guard('ready', function () {
        connected = true;
        log.info('cluster-render connected' + (cr.hostLayers ? '' : ' (it cannot host from layers: the map stays in its slot)'));
        cr.status();
    }));
    cr.on('disconnected', guard('disconnected', function () {
        connected = false;
        up = false; missed = GONE_AFTER; seen = 0;
        /* the client sends the layer and the host again once it is back; what the service held went with it */
        hosting = { state: 'none', reason: '' };
        report();
    }));
    cr.on('status', guard('status', function (text) {
        statusAt = now();
        var p = StatusText.parse(text);
        var cfg = deps.config();
        if (StatusText.appOn(p, cfg.styles_app, INTO)) {
            missed = 0;
            if (++seen >= UP_AFTER && !up) { up = true; log.info('MGU Styles is on the cluster'); }
        } else {
            seen = 0;
            if (++missed >= GONE_AFTER && up) { up = false; log.info('MGU Styles is off the cluster'); }
        }
        step();
    }));
    cr.on('hosting', guard('hosting', function (target, ev) {
        if (target !== TARGET) return;
        var was = hosting.state + hosting.reason;
        hosting = { state: ev.state === 'live' ? 'live' : 'waiting', reason: ev.reason || '' };
        if (was !== hosting.state + hosting.reason) {
            log.info('host ' + hosting.state + (hosting.reason ? ': ' + hosting.reason : '') + (ev.by ? ' (' + ev.by + ')' : ''));
        }
        report();
    }));
    cr.on('host', guard('host', function (target, ev) {
        if (target !== TARGET) return;
        mapHost = ev.into ? { into: ev.into, x: ev.x, y: ev.y, w: ev.w, h: ev.h } : null;
        report();
    }));
    cr.on('refused', guard('refused', function (op, ref, reason) {
        log.warn('cluster-render refused ' + op + ' ' + ref + ': ' + reason);
        /* the client forgets a refused host: not sent again until the placement changes */
        if (op === 'host' && hosted) { refusedKey = planKey(hosted); hosted = null; }
        if (ref === anchor && op === 'layer') { anchor = 0; anchorRect = null; }
    }));
    cr.on('layer', guard('layer', function (ref, st, reason) {
        if (ref === anchor && st === 'error') log.warn('the anchor layer: ' + reason);
    }));
    cr.on('error', guard('error', function (e) { log.warn('cluster-render: ' + (e && e.message || e)); }));

    return {
        start: function () {
            cr.connect();
            timer = setInterval(poll, deps.config().poll_ms);
            poll();
        },
        /* the map back in its slot, then cb */
        stop: function (cb) {
            stopped = true;
            if (timer) clearInterval(timer);
            timer = null;
            decision = { plan: null, reason: 'stopping' };
            try { apply(null); } catch (e) { /* closing anyway */ }
            /* a moment for the socket to carry the unhost before the process goes; the service
               ends the host with the connection anyway */
            setTimeout(function () { try { cr.close(); } catch (e) { /* closed */ } if (cb) cb(); }, 200);
        },
        poll: poll,
        status: status,
        /* tests */
        _state: function () { return { up: up, anchor: anchor, hosted: hosted, decision: decision }; }
    };
}

module.exports = { create: create, decide: decide, wazeOf: wazeOf, CLEAR_FS: CLEAR_FS, INTO: INTO, TARGET: TARGET };

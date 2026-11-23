// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * Where the phone's map goes on the panel, and which part of it: pure
 * geometry, no I/O.
 *
 * The map comes from waze-on-cluster as one 1088x480 picture (the size the
 * patch advertises to the phone). A host from layers (cluster-render
 * PROTOCOL.md "Hosting from layers") names a rect on the panel and a part
 * of that picture (src); waze-on-cluster crops the part and the cluster
 * scales it into the rect. This file turns "this opening, filled this way"
 * into that rect and part.
 *
 *   fill     the part of the map with the opening's shape, as large as
 *            the map allows, scaled to cover the whole opening (nothing
 *            of the stock slot shows through; a little of the map's top
 *            and bottom, or sides, is left out)
 *   fit      the whole map, as large as it fits inside the opening,
 *            centred (what is left of the opening shows the slot behind)
 *   stretch  the whole map stretched to the opening (no crop, distorted)
 *
 * zoom (1-4) takes a smaller part of the map, around focus_x / focus_y
 * (0 left or top, 1 right or bottom, 0.5 the middle), for a closer map.
 *
 * The rect is held to what may be drawn on the panel: above the car's
 * bottom strip (y < 646: below it the KOMBI draws its black fallback gear
 * box, MGU Styles docs/CLUSTER-CONSTRAINTS.md) and inside 1920 wide. Rects
 * are whole pixels, x and w multiples of 4 and y and h even, as the
 * producer sizes its video; the part is even on every side (4:2:0).
 *
 * Node 8.
 */

var MAP = { w: 1088, h: 480 };
var PANEL = { w: 1920, h: 720 };
var BOTTOM_CUT = 646;
var MIN = { w: 64, h: 32 };
var FITS = ['fill', 'fit', 'stretch'];

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function num(v, dflt) { return typeof v === 'number' && isFinite(v) ? v : dflt; }
function even(v) { return Math.round(v / 2) * 2; }

/* A rect of whole pixels covering r: x down and w up to multiples of 4, y down and h up to even. */
function snapOut(r) {
    var x0 = Math.floor(r.x / 4) * 4, y0 = Math.floor(r.y / 2) * 2;
    var x1 = Math.ceil((r.x + r.w) / 4) * 4, y1 = Math.ceil((r.y + r.h) / 2) * 2;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/* The part of the panel a rect may take: inside it and above the strip. */
function limitOf(opts) {
    var foot = num(opts && opts.foot, BOTTOM_CUT);
    return { x: 0, y: 0, w: PANEL.w, h: Math.min(foot, BOTTOM_CUT) };
}

/*
 * rect: { x, y, w, h } on the panel (the opening).
 * opts: { fit, zoom, focus_x, focus_y, map: { w, h }, foot }
 * Returns { ok: true, rect, src, fit } or { ok: false, reason }.
 */
function place(rect, opts) {
    opts = opts || {};
    var map = opts.map || MAP;
    if (!rect || !(rect.w > 0) || !(rect.h > 0)) return { ok: false, reason: 'no opening to place the map in' };
    var fit = FITS.indexOf(opts.fit) >= 0 ? opts.fit : 'fill';
    var zoom = clamp(num(opts.zoom, 1), 1, 4);
    var fx = clamp(num(opts.focus_x, 0.5), 0, 1), fy = clamp(num(opts.focus_y, 0.5), 0, 1);

    /* the destination, first as asked, then held to the panel */
    var dst = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
    /* the part of the map: the whole of it, or the opening's shape of it */
    var sw = map.w, sh = map.h;
    if (fit === 'fill') {
        var a = dst.w / dst.h;
        if (map.w / map.h > a) { sh = map.h; sw = sh * a; } else { sw = map.w; sh = sw / a; }
    } else if (fit === 'fit') {
        var s = Math.min(dst.w / map.w, dst.h / map.h);
        var w = map.w * s, h = map.h * s;
        dst = { x: dst.x + (dst.w - w) / 2, y: dst.y + (dst.h - h) / 2, w: w, h: h };
    }
    sw /= zoom; sh /= zoom;
    var src = { x: (map.w - sw) * fx, y: (map.h - sh) * fy, w: sw, h: sh };

    /* held to the panel: what is cut off the rect is cut off the part in proportion */
    var lim = limitOf(opts);
    var cx0 = Math.max(dst.x, lim.x), cy0 = Math.max(dst.y, lim.y);
    var cx1 = Math.min(dst.x + dst.w, lim.x + lim.w), cy1 = Math.min(dst.y + dst.h, lim.y + lim.h);
    if (cx1 <= cx0 || cy1 <= cy0) return { ok: false, reason: 'the opening is outside the part of the panel the map may use' };
    var kx = src.w / dst.w, ky = src.h / dst.h;
    src = { x: src.x + (cx0 - dst.x) * kx, y: src.y + (cy0 - dst.y) * ky, w: (cx1 - cx0) * kx, h: (cy1 - cy0) * ky };
    dst = { x: cx0, y: cy0, w: cx1 - cx0, h: cy1 - cy0 };

    /* whole pixels: the rect grown to the grid (it covers the opening), then held again */
    var out = snapOut(dst);
    if (out.x + out.w > lim.x + lim.w) out.w = Math.floor((lim.x + lim.w - out.x) / 4) * 4;
    if (out.y + out.h > lim.y + lim.h) out.h = Math.floor((lim.y + lim.h - out.y) / 2) * 2;
    /* the part follows the rect's growth, so the scale stays as planned */
    src = { x: src.x - (dst.x - out.x) * kx, y: src.y - (dst.y - out.y) * ky, w: out.w * kx, h: out.h * ky };
    var part = { x: even(clamp(src.x, 0, map.w)), y: even(clamp(src.y, 0, map.h)) };
    part.w = even(clamp(src.w, 0, map.w - part.x));
    part.h = even(clamp(src.h, 0, map.h - part.y));

    if (out.w < MIN.w || out.h < MIN.h) return { ok: false, reason: 'the opening is smaller than 64x32 on the panel' };
    if (part.w < MIN.w || part.h < MIN.h) return { ok: false, reason: 'the part of the map is smaller than 64x32 (zoom too far in)' };
    return { ok: true, rect: out, src: part, fit: fit, zoom: zoom };
}

/* "x,y,w,h" -> { x, y, w, h }, or null. */
function parseRect(text) {
    if (typeof text !== 'string') return null;
    var p = text.split(/[\s,x]+/).filter(function (s) { return s !== ''; }).map(Number);
    if (p.length !== 4 || p.some(function (v) { return !isFinite(v) || v < 0 || Math.floor(v) !== v; })) return null;
    if (!(p[2] > 0 && p[3] > 0) || p[0] + p[2] > PANEL.w || p[1] + p[3] > PANEL.h) return null;
    return { x: p[0], y: p[1], w: p[2], h: p[3] };
}

function rectText(r) { return r ? r.x + ',' + r.y + ',' + r.w + ',' + r.h : ''; }

module.exports = { place: place, parseRect: parseRect, rectText: rectText, MAP: MAP, PANEL: PANEL,
                   BOTTOM_CUT: BOTTOM_CUT, FITS: FITS };

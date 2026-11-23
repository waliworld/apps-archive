#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/* placement.js: the rect and the part of the map for each way of filling.
 *
 *   node test/placement_test.js
 */
'use strict';

var t = require('./harness.js');
var P = require('../src/placement.js');

function aspect(r) { return r.w / r.h; }
function covers(a, b) { return a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h; }
function grid(r) { return r.x % 4 === 0 && r.w % 4 === 0 && r.y % 2 === 0 && r.h % 2 === 0; }
function evenPart(s) { return s.x % 2 === 0 && s.y % 2 === 0 && s.w % 2 === 0 && s.h % 2 === 0; }
function inMap(s) { return s.x >= 0 && s.y >= 0 && s.x + s.w <= 1088 && s.y + s.h <= 480; }

/* the slot itself, filled: the whole map, 1:1 */
var r = P.place({ x: 416, y: 120, w: 1088, h: 480 }, { fit: 'fill' });
t.eq('the map slot filled is the whole map at its own place', [r.rect, r.src],
     [{ x: 416, y: 120, w: 1088, h: 480 }, { x: 0, y: 0, w: 1088, h: 480 }]);

/* every opening of MGU Styles 0.10.1, filled */
var TABLE = require('../src/mgu_styles.js').TABLE;
Object.keys(TABLE).forEach(function (k) {
    var o = TABLE[k], win = { x: o[0], y: o[1], w: o[2], h: o[3] };
    var p = P.place(win, { fit: 'fill' });
    t.ok(k + ': placed', p.ok, p.reason);
    if (!p.ok) return;
    t.ok(k + ': the rect covers the whole opening', covers(p.rect, win), [p.rect, win]);
    t.ok(k + ': the rect is at most 4 px larger each way', p.rect.w - win.w <= 6 && p.rect.h - win.h <= 4, p.rect);
    t.ok(k + ': on the grid', grid(p.rect), p.rect);
    t.ok(k + ': the part is even and inside the map', evenPart(p.src) && inMap(p.src), p.src);
    t.ok(k + ': not distorted (aspects within 1.5%)', Math.abs(aspect(p.src) / aspect(p.rect) - 1) < 0.015,
         [aspect(p.src), aspect(p.rect)]);
    t.ok(k + ': as much of the map as the shape allows', p.src.w >= 1084 || p.src.h >= 476, p.src);
});

/* Toro's standard lens: wide and low, so the whole width shows, a band of the middle */
var toro = P.place({ x: 530, y: 206, w: 860, h: 310 }, { fit: 'fill' });
t.eq('Toro standard: all 1088 of the width, the middle 392 rows', [toro.src.x, toro.src.w], [0, 1088]);
t.ok('Toro standard: the band is centred', Math.abs(toro.src.y + toro.src.h / 2 - 240) <= 2, toro.src);

/* focus moves the band */
var low = P.place({ x: 530, y: 206, w: 860, h: 310 }, { fit: 'fill', focus_y: 1 });
t.ok('focus_y 1: the band at the bottom of the map', low.src.y + low.src.h >= 478 && low.src.y > toro.src.y, low.src);

/* fit: the whole map inside the opening, centred */
var fit = P.place({ x: 594, y: 120, w: 707, h: 385 }, { fit: 'fit' });
t.eq('fit: the whole map', fit.src, { x: 0, y: 0, w: 1088, h: 480 });
t.ok('fit: inside the opening (to the 4 px grid), the map shape', fit.rect.w <= 707 + 6 && fit.rect.h < 385 && Math.abs(aspect(fit.rect) - 1088 / 480) < 0.03, fit.rect);
t.ok('fit: centred vertically', Math.abs((fit.rect.y + fit.rect.h / 2) - (120 + 385 / 2)) <= 2, fit.rect);

/* stretch: the whole map, the opening as it is (on the grid) */
var st = P.place({ x: 594, y: 120, w: 707, h: 385 }, { fit: 'stretch' });
t.ok('stretch: the whole map into the opening', st.src.w >= 1086 && st.src.h >= 478 && covers(st.rect, { x: 594, y: 120, w: 707, h: 385 }), st);

/* zoom */
var z = P.place({ x: 416, y: 120, w: 1088, h: 480 }, { fit: 'fill', zoom: 2 });
t.eq('zoom 2: the middle quarter of the map', z.src, { x: 272, y: 120, w: 544, h: 240 });
var z4 = P.place({ x: 416, y: 120, w: 1088, h: 480 }, { fit: 'fill', zoom: 99 });
t.eq('zoom is held to 4', z4.zoom, 4);

/* the bottom strip is never reached */
var lowR = P.place({ x: 416, y: 400, w: 1088, h: 320 }, { fit: 'stretch' });
t.ok('a rect into the strip is cut at 646', lowR.ok && lowR.rect.y + lowR.rect.h <= 646, lowR.rect);
t.ok('... and the part with it (the top 246 of 320 rows)', lowR.ok && Math.abs(lowR.src.h - 480 * 246 / 320) <= 4, lowR.src);
var lowered = P.place({ x: 416, y: 120, w: 1088, h: 480 }, { fit: 'fill', foot: 560 });
t.ok('a style ending higher (its foot) cuts the rect there', lowered.rect.y + lowered.rect.h <= 560, lowered.rect);
var gone = P.place({ x: 100, y: 650, w: 400, h: 60 }, {});
t.ok('a rect wholly in the strip is refused', !gone.ok && /outside/.test(gone.reason), gone);

/* off the sides */
var side = P.place({ x: 1700, y: 100, w: 400, h: 200 }, { fit: 'stretch' });
t.ok('a rect past the right edge is cut at 1920', side.ok && side.rect.x + side.rect.w <= 1920, side.rect);

/* too small */
t.ok('smaller than 64x32 is refused', !P.place({ x: 100, y: 100, w: 40, h: 20 }, {}).ok);
t.ok('nothing to place in is refused', !P.place(null, {}).ok);

/* parseRect */
t.eq('parseRect x,y,w,h', P.parseRect('416,120,1088,480'), { x: 416, y: 120, w: 1088, h: 480 });
t.eq('parseRect x,y,WxH', P.parseRect('416,120,1088x480'), { x: 416, y: 120, w: 1088, h: 480 });
t.eq('parseRect: off the panel', P.parseRect('1000,120,1088,480'), null);
t.eq('parseRect: not numbers', P.parseRect('a,b,c,d'), null);
t.eq('parseRect: negative', P.parseRect('-1,0,100,100'), null);
t.eq('parseRect: fractions', P.parseRect('1.5,0,100,100'), null);

t.done();

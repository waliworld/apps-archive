// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * Reading cluster-render's status text (PROTOCOL.md "status" event;
 * server.cpp status_text) for the two things this service needs:
 *
 *   - whether an app's layers are up on a target: its assets are listed,
 *     "asset N FORMAT WxH[ (k mip levels)] of APP on TARGET: ...". MGU
 *     Styles uploads its glyph atlas to the panel when it puts its layers
 *     up and drops it with them, so its asset there means its style is
 *     drawn (src/car/cluster.js there);
 *   - a target's state: "target NAME: slot ... WxH: STATE ...".
 *
 * Node 8.
 */

var ASSET = /^asset \d+ \S+ \d+x\d+(?: \(\d+ mip levels\))? of (.+) on ([A-Za-z0-9_-]+): /;
var TARGET = /^target ([A-Za-z0-9_-]+): slot \S+ scene \S+ \d+x\d+: ([a-z]+)/;

function parse(text) {
    var out = { assets: [], targets: {} };
    String(text || '').split('\n').forEach(function (line) {
        var m = ASSET.exec(line);
        if (m) { out.assets.push({ app: m[1], target: m[2] }); return; }
        m = TARGET.exec(line);
        if (m) out.targets[m[1]] = m[2];
    });
    return out;
}

/* Has app something on target (its layers are up)? */
function appOn(parsed, app, target) {
    return parsed.assets.some(function (a) { return a.app === app && a.target === target; });
}

module.exports = { parse: parse, appOn: appOn };

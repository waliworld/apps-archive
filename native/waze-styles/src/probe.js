// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * Run by mgu_styles.js in a child process:
 *
 *   node probe.js <MGU Styles' javascript folder> <its home>
 *
 * Builds the style MGU Styles' own settings choose, with its own installed
 * theme.js, exactly as its app does (src/car/main.js there: the panel's
 * profile, the atlas, Theme.build), and prints what is needed of it as
 * one JSON line: the style, what its middle is set to, whether it is on,
 * its opening on the panel and the row it ends above. Nothing is drawn,
 * written or connected to; a child, so nothing it loads stays in the
 * service. Node 8.
 */

var path = require('path');
var Mgu = require('./mgu_styles.js');

function main() {
    var js = path.resolve(process.argv[2] || '');
    var home = path.resolve(process.argv[3] || path.join(js, '..', '..'));
    var s = Mgu.readSettings({ js: js, home: home }).settings;
    var Theme = require(path.join(js, 'theme.js'));
    var Atlas = require(path.join(js, 'atlas.js'));
    var Panel = require(path.join(js, 'panel.js'));
    var profile = Panel.profile(s.profile || Panel.DEFAULT_PROFILE);
    var theme = Theme.build(Atlas.load().meta, profile.id, s);
    var w = theme.window;
    process.stdout.write(JSON.stringify({
        style: theme.id,
        centre: String(theme.settings.centre || 'off'),
        enabled: theme.settings.enabled === true,
        hasCentre: theme.hasCentre === true,
        window: w ? { x: Math.round(w.x), y: Math.round(w.y), w: Math.round(w.w), h: Math.round(w.h) } : null,
        foot: typeof theme.foot === 'number' ? theme.foot : 646
    }) + '\n');
}

try { main(); } catch (e) {
    process.stderr.write('probe: ' + (e && e.message || e) + '\n');
    process.exitCode = 1;
}

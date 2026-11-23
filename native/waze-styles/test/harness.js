// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/* A few lines of test harness, as the repository's other node tests have. */

var fails = 0, count = 0;
function ok(name, cond, detail) {
    count++;
    process.stdout.write((cond ? 'ok   ' : 'FAIL ') + name + (!cond && detail !== undefined ? '  - ' + JSON.stringify(detail) : '') + '\n');
    if (!cond) fails++;
}
function eq(name, got, want) {
    var g = JSON.stringify(got), w = JSON.stringify(want);
    ok(name, g === w, { got: got, want: want });
}
function done() {
    process.stdout.write((fails ? fails + ' of ' + count + ' failed' : count + ' passed') + '\n');
    process.exitCode = fails ? 1 : 0;
}
module.exports = { ok: ok, eq: eq, done: done, fails: function () { return fails; } };

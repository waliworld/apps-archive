// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * An MGU Styles installed as the Store installs an app, built from a
 * checkout of the MGU-Styles repository, for the tests: <root>/oap_9/
 * source/javascript/ (its staged app, apps/mgustyles_toro, with
 * kit/app-spec.json from its app.json), source/package.json and
 * data/settings.json. Nothing of MGU Styles is in this repository: the
 * checkout is MGU_STYLES_REPO, or ../../../MGU-Styles beside this one;
 * without it the tests that need it are skipped.
 */

var fs = require('fs');
var path = require('path');

function repo() {
    var dirs = [process.env.MGU_STYLES_REPO, path.join(__dirname, '..', '..', '..', '..', 'MGU-Styles')];
    for (var i = 0; i < dirs.length; i++) {
        if (dirs[i] && fs.existsSync(path.join(dirs[i], 'apps', 'mgustyles_toro', 'theme.js'))) return path.resolve(dirs[i]);
    }
    return null;
}

/* Makes the installed layout under root; returns { home, js, settings(obj) }. */
function install(root, settings) {
    var src = path.join(repo(), 'apps', 'mgustyles_toro');
    var home = path.join(root, 'oap_9');
    var js = path.join(home, 'source', 'javascript');
    fs.mkdirSync(path.join(js, 'kit'), { recursive: true });
    fs.mkdirSync(path.join(home, 'data'), { recursive: true });
    fs.readdirSync(src).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
        fs.copyFileSync(path.join(src, f), path.join(js, f === 'main.js' ? 'app.js' : f));
    });
    var app = JSON.parse(fs.readFileSync(path.join(src, 'app.json'), 'utf8'));
    fs.writeFileSync(path.join(js, 'kit', 'app-spec.json'), JSON.stringify(app));
    fs.writeFileSync(path.join(home, 'source', 'package.json'), JSON.stringify({ name: 'mgustyles_toro', version: app.version }));
    function save(s) { fs.writeFileSync(path.join(home, 'data', 'settings.json'), JSON.stringify(s)); }
    save(settings || {});
    return { home: home, js: js, save: save, version: app.version };
}

module.exports = { repo: repo, install: install };

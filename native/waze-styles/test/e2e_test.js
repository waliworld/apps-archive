#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/*
 * End to end on the host, nothing of it a stand-in but the display and the
 * phone:
 *
 *   - cluster-render itself, its host build with fake display backends
 *     (cluster-render/test/host_service.cpp: make -C ../cluster-render
 *     build/host/host_service);
 *   - MGU Styles' own cluster service, unchanged, from a checkout of its
 *     repository (MGU_STYLES_REPO, or ../../../MGU-Styles), driven as its
 *     tests drive it: settings in, the car switched on;
 *   - this tool's service, main.js, as its own process;
 *   - in place of waze-on-cluster (a native producer that needs the car's
 *     decoder), a client of cluster-render named as it is that records the
 *     `host` events of the map, which waze-on-cluster follows by itself
 *     (map_feed.cpp set_host), and a fake status file of its map.
 *
 *   node test/e2e_test.js
 */
'use strict';

var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');
var t = require('./harness.js');
var F = require('./fixture.js');

var CR = path.join(__dirname, '..', '..', 'cluster-render');
var HOST_SERVICE = process.env.CR_HOST_SERVICE || path.join(CR, 'build', 'host', 'host_service');
var CLIENT = path.join(CR, 'js', 'cluster_render_client.js');

if (!F.repo() || !fs.existsSync(HOST_SERVICE)) {
    process.stdout.write('skip: ' + (!F.repo() ? 'no MGU-Styles checkout (MGU_STYLES_REPO)' :
        'no ' + HOST_SERVICE + ' (make -C ../cluster-render build/host/host_service)') + '\n');
    t.done();
    return;
}

var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'waze-styles-e2e-'));
var SOCK = path.join(tmp, 'render.sock');
var WAZE = path.join(tmp, 'waze-status.json');
var STATUS = path.join(tmp, 'waze-styles-status.json');
var OWNER = path.join(tmp, 'placement.conf');
var CONF = path.join(tmp, 'waze-styles.conf');
var children = [];
var timers = [];

function cleanup() {
    timers.forEach(clearInterval);
    children.forEach(function (c) { try { c.kill('SIGKILL'); } catch (e) { /* gone */ } });
}
process.on('exit', cleanup);
var deadline = setTimeout(function () { t.ok('finished in time', false); cleanup(); t.done(); process.exit(1); }, 60000);

/* the phone's map, live on the cluster (waze-on-cluster's status file), refreshed */
function wazeStatus(state) {
    fs.writeFileSync(WAZE, JSON.stringify({ ev: 'status', state: state, target: 'map', cluster: 1 }));
}
wazeStatus('showing');
timers.push(setInterval(function () { fs.utimesSync(WAZE, new Date(), new Date()); }, 1000));

/* MGU Styles, installed, Toro with the phone map in its standard lens */
var settings = { enabled: true, profile: 'x3m40i', style: 'toro', tCentre: 'waze', tCentreSize: 'standard' };
var inst = F.install(path.join(tmp, 'oap'), settings);

fs.writeFileSync(CONF, fs.readFileSync(path.join(__dirname, '..', 'waze-styles.conf'), 'utf8') + [
    'socket = ' + SOCK, 'client = ' + CLIENT, 'waze_status = ' + WAZE, 'status_file = ' + STATUS,
    'mgu_styles_dir = ' + inst.home, 'poll_ms = 250', ''].join('\n'));

function step(name, cond, ms) {
    return new Promise(function (resolve) {
        var until = Date.now() + (ms || 8000);
        (function look() {
            var v = null;
            try { v = cond(); } catch (e) { v = null; }
            if (v) { t.ok(name, true); return resolve(v); }
            if (Date.now() > until) { t.ok(name, false, lastStatus()); return resolve(null); }
            setTimeout(look, 50);
        })();
    });
}
function lastStatus() { try { return JSON.parse(fs.readFileSync(STATUS, 'utf8')); } catch (e) { return null; } }
function rectOf(e) { return e && e.into ? [e.into, e.x, e.y, e.w, e.h, e.src_x, e.src_y, e.src_w, e.src_h] : ['']; }

function startRenderer() {
    return new Promise(function (resolve, reject) {
        var c = cp.spawn(HOST_SERVICE, [SOCK], { stdio: ['pipe', 'pipe', 'pipe'] });
        children.push(c);
        c.stdout.on('data', function (d) { if (/ready/.test(String(d))) resolve(c); });
        c.on('exit', function (code) { reject(new Error('host_service exited ' + code)); });
    });
}

var ClusterRender = require(CLIENT).ClusterRender;

async function main() {
    await startRenderer();

    /* waze-on-cluster's place: what it is told about the map's host */
    var producer = new ClusterRender('waze-on-cluster', SOCK);
    var hostEv = null, statusText = '';
    producer.on('host', function (target, ev) { if (target === 'map') hostEv = ev; });
    producer.on('status', function (text) { statusText = text; });
    producer.on('error', function () {});
    producer.connect();
    timers.push(setInterval(function () { if (producer.ready) producer.status(); }, 200));

    /* MGU Styles' own service, unchanged */
    process.env.WAZE_STATUS = WAZE;
    process.env.TURNVIEW_CTL = path.join(tmp, 'no-turnview.sock');
    var Main = require(path.join(F.repo(), 'src', 'car', 'main.js'));
    var MguClient = require(path.join(F.repo(), 'src', 'car', 'cluster_render_client.js')).ClusterRender;
    var mguCr = new MguClient('wali_mgu_styles', SOCK);
    var onValue = null, changed = null, mguSettings = Object.assign({}, settings);
    var mgu = Main.start({
        dataDir: path.join(inst.home, 'data'),
        log: { info: function () {}, warn: function () {} },
        settings: function () { return mguSettings; },
        onSettingsChanged: function (fn) { changed = fn; },
        subscribe: function (sig, cb) { onValue = cb; }
    }, { cr: mguCr });
    mguCr.on('error', function () {});
    mguCr.connect();
    function car(on) {
        onValue('de.bmw.infrastructure.VehicleCondition', 'VehicleCondition', { statusConditionVehicle: on ? 10 : 2 });
        if (on) onValue('de.bmw.infotainment.vehicle.CDS', 'statusEngineSpeed2', { actualValueRPMEngineCrankshaft: 800 * 4 });
    }
    function mguSet(next) {
        mguSettings = Object.assign({}, mguSettings, next);
        inst.save(mguSettings);               /* what the app saves, which this tool reads */
        changed();                            /* what the app tells its service */
    }

    /* this tool */
    var svc = cp.spawn(process.execPath, [path.join(__dirname, '..', 'src', 'main.js'), '-c', CONF, '-o', OWNER],
                       { stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(svc);
    var svcLog = '';
    svc.stdout.on('data', function (d) { svcLog += d; });
    svc.stderr.on('data', function (d) { svcLog += d; });

    await step('MGU Styles off the cluster: the map stays in its slot', function () {
        var s = lastStatus();
        return s && s.state === 'slot' && /not on the cluster/.test(s.reason);
    });
    t.eq('... and nothing is hosted', rectOf(hostEv), ['']);

    car(true);
    var s1 = await step('Toro on, middle "waze": the map placed and live', function () {
        var s = lastStatus(); return s && s.state === 'placed' ? s : null;
    });
    await step('waze-on-cluster is told: the map on the panel at Toro\'s lens, the whole width of it', function () {
        return rectOf(hostEv).join() === ['panel', 528, 206, 864, 310, 0, 44, 1088, 392].join();
    });
    if (rectOf(hostEv).join() !== ['panel', 528, 206, 864, 310, 0, 44, 1088, 392].join()) t.ok('host event', false, hostEv);
    t.eq('the status names the style and where its opening came from', s1 && [s1.mgu_styles.style, s1.mgu_styles.from, s1.source],
         ['toro', 'theme', 'opening (theme)']);
    await step('cluster-render: hosted from waze-styles\' layers on the panel, live', function () {
        return /waze-styles hosts map from its layers on panel at 864x310\+528\+206 from 1088x392\+0\+44; live/.test(statusText);
    });
    t.ok('MGU Styles\' layers stay up', /of wali_mgu_styles on panel/.test(statusText));

    /* MGU Styles' middle set to the camera: the map goes back, so it can never cover it */
    mguSet({ tCentre: 'camera' });
    await step('middle "camera": the host ended', function () { return rectOf(hostEv)[0] === ''; });
    await step('... the status says why', function () { var s = lastStatus(); return s && /middle is set to "camera"/.test(s.reason); });
    await step('... cluster-render holds no host of waze-styles any more', function () {
        return /of wali_mgu_styles on panel/.test(statusText) && !/waze-styles hosts map/.test(statusText);
    });

    /* another style: M Sport, the middle "more" */
    mguSet({ style: 'track', mCentre: 'waze', mCentreSize: 'more' });
    await step('M Sport "more": placed at its opening (469,120 980x385), the map\'s shape cut to it', function () {
        var r = rectOf(hostEv);
        /* 1088 wide, as tall as 984x386's shape allows (426.8 rows), centred */
        return r[0] === 'panel' && r[1] === 468 && r[2] === 120 && r[3] === 984 && r[4] === 386 && r[7] === 1088 &&
            Math.abs(r[8] - 1088 * 386 / 984) <= 2 && Math.abs(r[6] + r[8] / 2 - 240) <= 2;
    });

    /* the owner's own rect for M Sport */
    fs.writeFileSync(OWNER, 'rect_track = 600,140,720,400\nfit = stretch\n');
    await step('rect_track and fit stretch from placement.conf: taken within a second', function () {
        return rectOf(hostEv).join() === ['panel', 600, 140, 720, 400, 0, 0, 1088, 480].join();
    });
    fs.writeFileSync(OWNER, '');

    /* the phone stops: nothing changes here (MGU Styles closes its own opening) */
    wazeStatus('idle');
    await new Promise(function (r) { setTimeout(r, 600); });
    t.eq('the phone map idle in mode follow: the host kept (MGU Styles closes its opening itself)', rectOf(hostEv)[0], 'panel');
    wazeStatus('showing');

    /* the car off: MGU Styles hands the cluster back, so does this */
    car(false);
    await step('the car off: MGU Styles off the cluster, the host ended', function () {
        return rectOf(hostEv)[0] === '' && /not on the cluster/.test((lastStatus() || {}).reason || '');
    });

    /* mode custom over BMW's own cluster, while the phone's map is live */
    fs.writeFileSync(OWNER, 'mode = custom\nover_bmw = 1\nrect = 1400,160,400,300\n');
    await step('mode custom, over_bmw 1: the map at its rect with MGU Styles off', function () {
        var r = rectOf(hostEv);
        return r[0] === 'panel' && r[1] === 1400 && r[2] === 160 && r[3] === 400 && r[4] === 300;
    });
    await step('... and live: its own invisible layer holds it', function () { return (lastStatus() || {}).state === 'placed'; });
    wazeStatus('off');
    await step('... the phone map gone: the host ended, the panel not held', function () { return rectOf(hostEv)[0] === ''; });
    wazeStatus('showing');

    /* mode slot */
    fs.writeFileSync(OWNER, 'mode = slot\n');
    car(true);
    await new Promise(function (r) { setTimeout(r, 800); });
    t.eq('mode slot: MGU Styles on, nothing hosted', rectOf(hostEv)[0], '');

    /* back to follow, then the service stopped */
    fs.writeFileSync(OWNER, '');
    await step('back to follow: placed again', function () { return rectOf(hostEv)[0] === 'panel'; });
    svc.kill('SIGTERM');
    await step('waze-styles stopped: the map back in its slot', function () { return rectOf(hostEv)[0] === ''; });
    var exited = await step('... and it exits', function () { return svc.exitCode !== null; }, 4000);
    t.eq('... with 0', exited && svc.exitCode, 0);
    t.ok('its log says what it did', /the map hosted at 528,206,864,310/.test(svcLog) && /host ended/.test(svcLog), svcLog.slice(-800));

    mgu.stop();
    producer.close();
    mguCr.close();
    clearTimeout(deadline);
    cleanup();
    t.done();
}

main().catch(function (e) { t.ok('no exception', false, e.stack); cleanup(); t.done(); });

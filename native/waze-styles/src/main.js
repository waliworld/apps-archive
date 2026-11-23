// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';
/*
 * waze-styles: the service (systemd: waze-styles.service).
 *
 *   node main.js [-c <installed conf>] [-o <owner's conf>]
 *
 * Reads the settings (config.js) and reads them again when either file
 * changes, connects to cluster-render with its own installed client, and
 * runs service.js. Writes what it is doing to the status file
 * (/run/waze-styles/status.json), which `waze-styles.sh status` shows.
 * Logs to stdout (the journal). Node 8.
 */

var fs = require('fs');
var path = require('path');
var Config = require('./config.js');
var Mgu = require('./mgu_styles.js');
var Service = require('./service.js');

var HERE = __dirname;
var DEFAULT_CONF = path.join(HERE, 'waze-styles.conf');
var OWNER_CONF = '/var/opt/waze-styles/placement.conf';

function arg(flag, dflt) {
    var i = process.argv.indexOf(flag);
    return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
}

function stamp() { return new Date().toISOString().replace('T', ' ').replace(/\.\d+Z$/, 'Z'); }
var log = {
    info: function (m) { process.stdout.write(stamp() + ' I ' + m + '\n'); },
    warn: function (m) { process.stdout.write(stamp() + ' W ' + m + '\n'); }
};

function main() {
    var files = [arg('-c', DEFAULT_CONF), arg('-o', process.env.WAZE_STYLES_CONF || OWNER_CONF)];
    var loaded = Config.load(files);
    loaded.problems.forEach(function (p) { log.warn(p); });

    function config() {
        var m = files.map(function (f) { try { return fs.statSync(f).mtime.getTime(); } catch (e) { return 0; } });
        if (m.join() !== loaded.mtimes.join()) {
            loaded = Config.load(files);
            loaded.problems.forEach(function (p) { log.warn(p); });
            log.info('settings read again: mode ' + loaded.config.mode + ', fit ' + loaded.config.fit);
        }
        return loaded.config;
    }

    var cfg = config();
    var ClusterRender;
    try { ClusterRender = require(cfg.client).ClusterRender; } catch (e) {
        log.warn('cluster-render\'s client is not at ' + cfg.client + ' (' + e.message + '): nothing to do');
        process.exitCode = 1;
        return;
    }
    var cr = new ClusterRender('waze-styles', cfg.socket);

    function waze() {
        var c = config();
        try {
            var st = fs.statSync(c.waze_status);
            return Service.wazeOf(fs.readFileSync(c.waze_status, 'utf8'), Date.now() - st.mtime.getTime());
        } catch (e) { return Service.wazeOf(null, 0); }
    }

    function report(s) {
        var file = config().status_file;
        s.at = new Date().toISOString();
        try {
            var tmp = file + '.tmp';
            fs.writeFileSync(tmp, JSON.stringify(s, null, 1) + '\n');
            fs.renameSync(tmp, file);
        } catch (e) { /* no runtime folder (a test run): the log has it */ }
    }

    var svc = Service.create({
        cr: cr, config: config, mgu: Mgu.createReader(config, log), waze: waze, log: log, report: report
    });
    log.info('waze-styles started: mode ' + cfg.mode + ', fit ' + cfg.fit);
    svc.start();

    var ending = false;
    function end(sig) {
        if (ending) return;
        ending = true;
        log.info(sig + ': the map back in its own slot');
        svc.stop(function () { process.exit(0); });
        setTimeout(function () { process.exit(0); }, 2000);
    }
    process.on('SIGTERM', function () { end('SIGTERM'); });
    process.on('SIGINT', function () { end('SIGINT'); });
    process.on('uncaughtException', function (e) {
        log.warn('uncaught: ' + (e && e.stack || e));
        end('error');
    });
}

if (require.main === module) main();
module.exports = { main: main };

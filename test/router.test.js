import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesPattern, isExcluded } from '../src/lib/config.js';
import { routePath, deletionRemotePath } from '../src/lib/router.js';
import { rewriteIndexPhp } from '../src/lib/index-php.js';

const CONFIG = {
    local: { publicDir: 'public' },
    remote: { root: '/arak', public: '/arak.svcyar.ir' },
    exclude: ['.env', '.env.*', 'node_modules/**', 'vendor/**', 'storage/logs/**', '*.map'],
};

test('matchesPattern: exact file', () => {
    assert.equal(matchesPattern('.env', '.env'), true);
    assert.equal(matchesPattern('.env.backup', '.env'), false);
});

test('matchesPattern: dir/**', () => {
    assert.equal(matchesPattern('node_modules/foo/bar.js', 'node_modules/**'), true);
    assert.equal(matchesPattern('node_modules', 'node_modules/**'), true);
});

test('matchesPattern: wildcard extension', () => {
    assert.equal(matchesPattern('app.css.map', '*.map'), true);
    assert.equal(matchesPattern('app.css', '*.map'), false);
});

test('isExcluded: always excludes .env and config', () => {
    const cfg = { exclude: [] };
    assert.equal(isExcluded('.env', cfg), true);
    assert.equal(isExcluded('.env.production', cfg), true);
    assert.equal(isExcluded('deploy.config.json', cfg), true);
    assert.equal(isExcluded('.git/config', cfg), true);
});

test('routePath: public file → remote.public, prefix stripped', () => {
    const r = routePath({ localFile: 'public/build/manifest.json', config: CONFIG });
    assert.equal(r.remoteDir, '/arak.svcyar.ir/build');
    assert.equal(r.remotePath, '/arak.svcyar.ir/build/manifest.json');
});

test('routePath: root file → remote.root', () => {
    const r = routePath({ localFile: 'app/Http/Controllers/LoginController.php', config: CONFIG });
    assert.equal(r.remoteDir, '/arak/app/Http/Controllers');
    assert.equal(r.remotePath, '/arak/app/Http/Controllers/LoginController.php');
});

test('routePath: root-level file like artisan', () => {
    const r = routePath({ localFile: 'artisan', config: CONFIG });
    assert.equal(r.remoteDir, '/arak');
    assert.equal(r.remotePath, '/arak/artisan');
});

test('routePath: public/index.php → public root', () => {
    const r = routePath({ localFile: 'public/index.php', config: CONFIG });
    assert.equal(r.remotePath, '/arak.svcyar.ir/index.php');
});

test('deletionRemotePath: public delete', () => {
    assert.equal(deletionRemotePath({ localFile: 'public/old.css', config: CONFIG }), '/arak.svcyar.ir/old.css');
});

test('deletionRemotePath: root delete', () => {
    assert.equal(deletionRemotePath({ localFile: 'app/old.php', config: CONFIG }), '/arak/app/old.php');
});

test('routePath: windows backslash normalized', () => {
    const r = routePath({ localFile: 'public\\build\\app.css', config: CONFIG });
    assert.equal(r.remotePath, '/arak.svcyar.ir/build/app.css');
});

test('rewriteIndexPhp: inserts remote.root into __DIR__ /../ references', () => {
    const original = `<?php
if (file_exists($maintenance = __DIR__.'/../storage/framework/maintenance.php')) {
    require $maintenance;
}
require __DIR__.'/../vendor/autoload.php';
$app = require_once __DIR__.'/../bootstrap/app.php';
`;
    const rewritten = rewriteIndexPhp(original, CONFIG);
    assert.match(rewritten, /__DIR__ \. '\/\.\.\/arak\/storage\/framework\/maintenance\.php'/);
    assert.match(rewritten, /__DIR__ \. '\/\.\.\/arak\/vendor\/autoload\.php'/);
    assert.match(rewritten, /__DIR__ \. '\/\.\.\/arak\/bootstrap\/app\.php'/);
});

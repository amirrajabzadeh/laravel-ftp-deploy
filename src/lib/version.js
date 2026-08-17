import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function getVersion() {
    const pkgPath = path.join(__dirname, '..', '..', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    return pkg.version;
}

export function computeAppVersion({ cwd, format = '1.0.{commitCount}' }) {
    const count = execSync('git rev-list --count HEAD', { cwd, encoding: 'utf-8' }).trim();
    const hash = execSync('git rev-parse --short=7 HEAD', { cwd, encoding: 'utf-8' }).trim();
    return {
        version: format.replace('{commitCount}', count).replace('{shortHash}', hash),
        commitCount: count,
        shortHash: hash,
    };
}

export function renderVersionFile({ version, commitCount, shortHash }) {
    const now = new Date().toISOString();
    return `<?php

return [
    'version' => '${version}',
    'commit_count' => ${commitCount},
    'commit' => '${shortHash}',
    'built_at' => '${now}',
];
`;
}

export function writeVersionFile({ cwd, config, versionInfo }) {
    const target = path.join(cwd, config.versionFile.path);
    const content = renderVersionFile(versionInfo);
    fs.writeFileSync(target, content, 'utf-8');
    return target;
}
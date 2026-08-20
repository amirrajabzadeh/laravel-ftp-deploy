import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isExcluded } from './config.js';

export function isGitRepo(cwd) {
    try {
        execSync('git rev-parse --is-inside-work-tree', { cwd, stdio: 'pipe' });
        return true;
    } catch {
        return false;
    }
}

export function currentHead(cwd) {
    return execSync('git rev-parse HEAD', { cwd, encoding: 'utf-8' }).trim();
}

export function commitCount(cwd) {
    return execSync('git rev-list --count HEAD', { cwd, encoding: 'utf-8' }).trim();
}

export function gitShortHash(cwd, length = 7) {
    return currentHead(cwd).slice(0, length);
}

export function trackedFiles(cwd) {
    return execSync('git -c core.quotepath=false ls-files', { cwd, encoding: 'utf-8' })
        .split('\n')
        .filter(Boolean);
}

export function diffFiles(cwd, fromHash, toHash = 'HEAD') {
    return execSync(`git -c core.quotepath=false diff --name-status ${fromHash} ${toHash}`, { cwd, encoding: 'utf-8' })
        .split('\n')
        .filter(Boolean)
        .map((line) => {
            const [status, ...rest] = line.split('\t');
            return { status, file: rest.join('\t') };
        });
}

export function lastDeployedHash(cwd) {
    const file = path.join(cwd, '.last_deployed');
    if (!fs.existsSync(file)) return null;
    const hash = fs.readFileSync(file, 'utf-8').trim();
    return hash || null;
}

export function saveLastDeployed(cwd, hash) {
    fs.writeFileSync(path.join(cwd, '.last_deployed'), hash, 'utf-8');
}

export function buildFilePlan({ cwd, config, forceUpload = false }) {
    const lastHash = lastDeployedHash(cwd);
    const head = currentHead(cwd);

    let changes;
    let isFullUpload = false;

    if (forceUpload || !lastHash) {
        // آپلود کامل: همه فایل‌های ردیابی‌شده
        changes = trackedFiles(cwd).map((file) => ({ status: 'A', file }));
        isFullUpload = true;
    } else {
        changes = diffFiles(cwd, lastHash, head);
        if (changes.length === 0) {
            return { files: [], deletions: [], isFullUpload: false, lastHash, head, noChanges: true };
        }
    }

    const files = [];
    const deletions = [];

    for (const change of changes) {
        if (change.status.startsWith('D')) {
            deletions.push(change.file);
            continue;
        }

        if (change.status.startsWith('R')) {
            const [oldPath, newPath] = change.file.split('\t');
            if (!isExcluded(oldPath, config)) deletions.push(oldPath);
            if (!isExcluded(newPath, config)) files.push(newPath);
            continue;
        }

        // A, M
        if (isExcluded(change.file, config)) continue;
        files.push(change.file);
    }

    return { files, deletions, isFullUpload, lastHash, head };
}

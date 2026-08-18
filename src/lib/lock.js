import fs from 'node:fs';
import path from 'node:path';

const LOCK_DIR = '.laravel-ftp-deploy';
const LOCK_FILE = 'deploy.lock';
const LOCK_MAX_AGE_MS = 30 * 60 * 1000; // 30 دقیقه

export function acquireLock(cwd) {
    const dir = path.join(cwd, LOCK_DIR);
    const file = path.join(dir, LOCK_FILE);
    fs.mkdirSync(dir, { recursive: true });

    if (fs.existsSync(file)) {
        const existing = JSON.parse(fs.readFileSync(file, 'utf-8'));
        const pidAlive = isProcessAlive(existing.pid);
        const stale = Date.now() - existing.timestamp > LOCK_MAX_AGE_MS;

        if (pidAlive && !stale) {
            throw new Error(
                `Another deployment is running (PID: ${existing.pid} since ${new Date(existing.timestamp).toLocaleString()}). If you are sure it is finished, delete the file ${file}.`
            );
        }
        // قفل قدیمی/مرده: بازنویسی می‌شود
    }

    fs.writeFileSync(
        file,
        JSON.stringify({ pid: process.pid, timestamp: Date.now() }, null, 2),
        'utf-8'
    );
    return () => releaseLock(cwd);
}

function isProcessAlive(pid) {
    if (!pid) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

function releaseLock(cwd) {
    const file = path.join(cwd, LOCK_DIR, LOCK_FILE);
    try {
        fs.unlinkSync(file);
    } catch {}
}
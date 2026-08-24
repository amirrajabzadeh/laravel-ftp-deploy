import path from 'node:path';

export class RouteError extends Error {}

export function routePath({ localFile, config }) {
    const { publicDir } = config.local;
    const normalized = localFile.replace(/\\/g, '/');

    if (normalized === publicDir || normalized.startsWith(publicDir + '/')) {
        // فایل در پوشه public → حذف پیشوند و ارسال به remote.public
        const relative = normalized.slice(publicDir.length).replace(/^\/+/, '');
        const remotePath = joinRemote(config.remote.public, relative);
        return {
            remoteDir: path.posix.dirname(remotePath),
            remotePath,
            localPath: path.join(process.cwd(), normalized),
        };
    }

    // سایر فایل‌ها → remote.root
    const remotePath = joinRemote(config.remote.root, normalized);
    return {
        remoteDir: path.posix.dirname(remotePath),
        remotePath,
        localPath: path.join(process.cwd(), normalized),
    };
}

export function deletionRemotePath({ localFile, config }) {
    const { publicDir } = config.local;
    const normalized = localFile.replace(/\\/g, '/');

    if (normalized === publicDir || normalized.startsWith(publicDir + '/')) {
        const relative = normalized.slice(publicDir.length).replace(/^\/+/, '');
        return joinRemote(config.remote.public, relative);
    }
    return joinRemote(config.remote.root, normalized);
}

export function joinRemote(base, relative) {
    if (!relative) return base;
    const b = base.replace(/\/+$/, '');
    const r = relative.replace(/^\/+/, '');
    return b === '/' ? '/' + r : b + '/' + r;
}
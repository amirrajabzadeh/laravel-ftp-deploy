import path from 'node:path';

export class RouteError extends Error {}

export function routePath({ localFile, config }) {
    const { publicDir } = config.local;
    const normalized = localFile.replace(/\\/g, '/');

    if (normalized === publicDir || normalized.startsWith(publicDir + '/')) {
        // فایل در پوشه public → حذف پیشوند و ارسال به remote.public
        const relative = normalized.slice(publicDir.length).replace(/^\/+/, '');
        return {
            remoteDir: config.remote.public,
            remotePath: joinRemote(config.remote.public, relative),
            localPath: path.join(process.cwd(), normalized),
        };
    }

    // سایر فایل‌ها → remote.root
    return {
        remoteDir: config.remote.root,
        remotePath: joinRemote(config.remote.root, normalized),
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

function joinRemote(base, relative) {
    if (!relative) return base;
    const b = base.replace(/\/+$/, '');
    const r = relative.replace(/^\/+/, '');
    return b === '/' ? '/' + r : b + '/' + r;
}
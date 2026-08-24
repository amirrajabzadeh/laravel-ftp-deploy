import { Client } from 'basic-ftp';
import { Readable } from 'node:stream';

const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 1500;
const NEW_DIR_SETTLE_MS = 300;
const THROTTLE_MS = 50;
// This host (behind a proxy in front of the real FTP server) hard-kills the control
// connection ~60s after it was opened, no matter how active it is. Reconnect proactively
// a bit before that wall instead of reacting to the ECONNRESET it causes mid-upload.
const SESSION_MAX_MS = 45000;

function cleanHost(host) {
    if (!host) return '';
    let cleaned = host.trim();
    cleaned = cleaned.replace(/^[^:]+:\/\//, '');
    cleaned = cleaned.split('/')[0];
    cleaned = cleaned.split(':')[0];
    return cleaned;
}

export class FtpClient {
    constructor({ host, port, user, password, secure }) {
        this.client = new Client(180000, { allowSeparateTransferHost: true });
        this.client.ftp.verbose = false;
        this.host = cleanHost(host);
        this.port = port || 21;
        this.user = user;
        this.password = password;
        this.secure = secure === true;
        this.ensuredDirs = new Set();
    }

    async connect() {
        await this.client.access({
            host: this.host,
            port: this.port,
            user: this.user,
            password: this.password,
            secure: this.secure,
            secureOptions: this.secure ? { rejectUnauthorized: false } : undefined,
        });
        this.sessionStartedAt = Date.now();
    }

    async reconnect() {
        try {
            await this.client.close();
        } catch {}
        this.client = new Client(180000, { allowSeparateTransferHost: true });
        this.client.ftp.verbose = false;
        await this.connect();
    }

    async uploadFile({ localPath, remoteDir, remotePath }) {
        return this._uploadWithRetry(remoteDir, remotePath, () => localPath);
    }

    async uploadContent({ content, remoteDir, remotePath }) {
        return this._uploadWithRetry(remoteDir, remotePath, () => Readable.from([content]));
    }

    async _uploadWithRetry(remoteDir, remotePath, getSource) {
        let lastError;
        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                if (Date.now() - this.sessionStartedAt > SESSION_MAX_MS) {
                    await this.reconnect();
                }
                if (!this.ensuredDirs.has(remoteDir)) {
                    await this.client.ensureDir(remoteDir);
                    this.ensuredDirs.add(remoteDir);
                    await new Promise((resolve) => setTimeout(resolve, NEW_DIR_SETTLE_MS));
                }
                await this.client.uploadFrom(getSource(), remotePath);
                await new Promise((resolve) => setTimeout(resolve, THROTTLE_MS));
                return;
            } catch (err) {
                lastError = err;
                this.ensuredDirs.delete(remoteDir);
                if (attempt < MAX_RETRIES) {
                    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
                    await this.reconnect();
                }
            }
        }
        throw lastError;
    }

    async clearDir(remotePath) {
        try {
            await this.client.cd(remotePath);
            await this.client.clearWorkingDir();
        } catch (err) {
            const message = String(err?.message || '');
            if (!message.includes('550')) throw err;
        }
    }

    async deleteFile(remotePath) {
        try {
            await this.client.remove(remotePath);
        } catch (err) {
            // 550 = فایل وجود ندارد — قابل چشم‌پوشی
            const message = String(err?.message || '');
            if (!message.includes('550')) throw err;
        }
    }

    async close() {
        try {
            await this.client.close();
        } catch {}
    }
}

export async function withFtpClient(config, fn) {
    const ftp = new FtpClient(config.ftp);
    await ftp.connect();
    try {
        return await fn(ftp);
    } finally {
        await ftp.close();
    }
}
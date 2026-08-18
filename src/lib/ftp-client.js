import { Client } from 'basic-ftp';

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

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
        this.client = new Client();
        this.client.ftp.verbose = false;
        this.host = cleanHost(host);
        this.port = port || 21;
        this.user = user;
        this.password = password;
        this.secure = secure === true;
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
    }

    async uploadFile({ localPath, remoteDir, remotePath }) {
        let lastError;
        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                await this.client.ensureDir(remoteDir);
                await this.client.uploadFrom(localPath, remotePath);
                return;
            } catch (err) {
                lastError = err;
                if (attempt < MAX_RETRIES) {
                    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
                    // تلاش دوباره با اتصال جدید
                    try {
                        await this.client.close();
                    } catch {}
                    await this.connect();
                }
            }
        }
        throw lastError;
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
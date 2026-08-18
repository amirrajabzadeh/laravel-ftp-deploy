import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class ConfigError extends Error {}

const ALWAYS_EXCLUDED = [
    '.env',
    '.env.*',
    'deploy.config.json',
    '.last_deployed',
    '.laravel-ftp-deploy/**',
    '.git/**',
    '.claude/**',
];

function getDefaultConfig() {
    return {
        ftp: {
            host: '',
            port: 21,
            user: '',
            password: '',
            secure: true,
        },
        remote: {
            root: '/',
            public: '/public',
        },
        local: {
            publicDir: 'public',
        },
        build: {
            command: 'npm run build',
            skip: false,
        },
        exclude: [],
        versionFile: {
            path: 'config/app_version.php',
            format: '1.0.{commitCount}',
        },
    };
}

export function configTemplate() {
    return {
        $schema: './deploy.config.schema.json',
        ftp: {
            host: 'ftp.example.com',
            port: 21,
            user: 'your_username',
            password: 'your_password',
            secure: true,
        },
        remote: {
            root: '/test',
            public: '/public_html',
        },
        local: {
            publicDir: 'public',
        },
        build: {
            command: 'npm run build',
            skip: false,
        },
        exclude: [
            'node_modules/**',
            'vendor/**',
            '.env',
            '.env.*',
            'storage/logs/**',
            'storage/framework/**',
            '.git/**',
            '.claude/**',
            'tests/**',
            '*.map',
        ],
        versionFile: {
            path: 'config/app_version.php',
            format: '1.0.{commitCount}',
        },
    };
}

export function loadConfig(cwd) {
    const configPath = path.join(cwd, 'deploy.config.json');
    if (!fs.existsSync(configPath)) {
        throw new ConfigError(
            'deploy.config.json not found. Run `laravel-ftp-deploy init` in the project root first.'
        );
    }

    let raw;
    try {
        raw = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    } catch (err) {
        throw new ConfigError(`Error reading deploy.config.json: ${err.message}`);
    }

    const defaults = getDefaultConfig();
    const config = {
        ...defaults,
        ...raw,
        ftp: { ...defaults.ftp, ...(raw.ftp || {}) },
        remote: { ...defaults.remote, ...(raw.remote || {}) },
        local: { ...defaults.local, ...(raw.local || {}) },
        build: { ...defaults.build, ...(raw.build || {}) },
        versionFile: { ...defaults.versionFile, ...(raw.versionFile || {}) },
        exclude: [...(raw.exclude || [])],
    };

    validate(config);
    return config;
}

function validate(config) {
    if (!config.ftp.host) {
        throw new ConfigError('FTP host (ftp.host) is not configured in deploy.config.json.');
    }
    if (!config.ftp.user) {
        throw new ConfigError('FTP user (ftp.user) is not configured in deploy.config.json.');
    }
    if (!config.remote.root) {
        throw new ConfigError('Remote root path (remote.root) is not configured.');
    }
    if (!config.remote.public) {
        throw new ConfigError('Remote public path (remote.public) is not configured.');
    }
}

export function isExcluded(relativePath, config) {
    // ALWAYS_EXCLUDED در سطح ابزار — حتی اگر config از loadConfig عبور نکرده باشد
    if (ALWAYS_EXCLUDED.some((pattern) => matchesPattern(relativePath, pattern))) {
        return true;
    }
    return config.exclude.some((pattern) => matchesPattern(relativePath, pattern));
}

export function matchesPattern(filePath, pattern) {
    if (!pattern) return false;

    // ساده‌سازی: تبدیل pattern به regex
    const cleanPattern = pattern.replace(/\/$/, '');
    if (cleanPattern.endsWith('/**')) {
        const base = cleanPattern.slice(0, -3);
        return filePath === base || filePath.startsWith(base + '/');
    }
    if (cleanPattern.endsWith('/*')) {
        const base = cleanPattern.slice(0, -2);
        return filePath.startsWith(base + '/') && !filePath.slice(base.length + 1).includes('/');
    }
    if (cleanPattern.includes('*')) {
        const regex = new RegExp(
            '^' + cleanPattern.split('*').map(escapeRegex).join('.*') + '$'
        );
        return regex.test(filePath);
    }
    if (cleanPattern.endsWith('/')) {
        return filePath.startsWith(cleanPattern);
    }
    // الگوی مسیر پوشه: فایل یا هر چیزی زیر آن
    if (cleanPattern.endsWith('/**')) {
        return filePath.startsWith(cleanPattern.slice(0, -2));
    }
    return filePath === cleanPattern || filePath.startsWith(cleanPattern + '/');
}

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

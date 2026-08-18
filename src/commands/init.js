import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configTemplate } from '../lib/config.js';
import { Logger } from '../lib/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const VERSION_FILE_STUB = `<?php

return [
    'version' => '0.0.0',
    'commit_count' => 0,
    'commit' => null,
    'built_at' => null,
];
`;

export async function initCommand() {
    const cwd = process.cwd();
    Logger.step('Initializing laravel-ftp-deploy in the current project');

    // 1) deploy.config.json
    const configPath = path.join(cwd, 'deploy.config.json');
    if (fs.existsSync(configPath)) {
        Logger.info('deploy.config.json already exists; skipping.');
    } else {
        fs.writeFileSync(configPath, JSON.stringify(configTemplate(), null, 2) + '\n', 'utf-8');
        Logger.success('deploy.config.json created. Configure it with your FTP credentials.');
    }

    // 2) deploy.config.example.json
    const examplePath = path.join(cwd, 'deploy.config.example.json');
    if (fs.existsSync(examplePath)) {
        Logger.info('deploy.config.example.json already exists.');
    } else {
        const exampleTemplate = configTemplate();
        exampleTemplate.ftp = { host: '', port: 21, user: '', password: '', secure: true };
        const example = {
            $comment: 'This is a template file - enter FTP credentials in deploy.config.json (git-ignored)',
            ...exampleTemplate,
        };
        fs.writeFileSync(examplePath, JSON.stringify(example, null, 2) + '\n', 'utf-8');
        Logger.success('deploy.config.example.json created (to commit in git).');
    }

    // 3) version file
    const versionFileDir = path.join(cwd, 'config');
    const versionFilePath = path.join(versionFileDir, 'app_version.php');
    if (fs.existsSync(versionFilePath)) {
        Logger.info('config/app_version.php already exists; skipping.');
    } else {
        if (!fs.existsSync(versionFileDir)) {
            fs.mkdirSync(versionFileDir, { recursive: true });
        }
        fs.writeFileSync(versionFilePath, VERSION_FILE_STUB, 'utf-8');
        Logger.success('config/app_version.php created (initial dev version).');
    }

    // 4) .gitignore
    const gitignorePath = path.join(cwd, '.gitignore');
    const entries = ['deploy.config.json', '.last_deployed', '.laravel-ftp-deploy/', 'config/app_version.php'];
    let content = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf-8') : '';
    const missing = entries.filter((e) => !content.includes(e));
    if (missing.length > 0) {
        if (content && !content.endsWith('\n')) content += '\n';
        content += '\n# laravel-ftp-deploy\n' + missing.map((e) => e).join('\n') + '\n';
        fs.writeFileSync(gitignorePath, content, 'utf-8');
        Logger.success(`.gitignore updated: ${missing.join(', ')}`);
    } else {
        Logger.info('.gitignore already includes all items.');
    }

    // 5) Vite build tip
    Logger.step('Usage in views:');
    Logger.info("Version in sidebar/login: <span>{{ config('app_version.version', 'dev') }}</span>");
    Logger.info('To display on all built Vite tags: automatic updates occur during each deployment.');
    Logger.success('Initialization complete. Edit deploy.config.json and run: laravel-ftp-deploy deploy');
}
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
    Logger.step('راه‌اندازی laravel-ftp-deploy در پروژه جاری');

    // 1) deploy.config.json — در صورت نبود
    const configPath = path.join(cwd, 'deploy.config.json');
    if (fs.existsSync(configPath)) {
        Logger.info('deploy.config.json از قبل وجود دارد؛ دست نمی‌زنیم.');
    } else {
        fs.writeFileSync(configPath, JSON.stringify(configTemplate(), null, 2) + '\n', 'utf-8');
        Logger.success('deploy.config.json ساخته شد. آن را با اطلاعات FTP خود پر کنید.');
    }

    // 2) deploy.config.example.json — در صورت نبود (قابل commit)
    const examplePath = path.join(cwd, 'deploy.config.example.json');
    if (fs.existsSync(examplePath)) {
        Logger.info('deploy.config.example.json از قبل وجود دارد.');
    } else {
        const exampleTemplate = configTemplate();
        exampleTemplate.ftp = { host: '', port: 21, user: '', password: '', secure: true };
        const example = {
            $comment: 'این فایل نمونه است — مقادیر FTP را در deploy.config.json (git-ignored) وارد کنید.',
            ...exampleTemplate,
        };
        fs.writeFileSync(examplePath, JSON.stringify(example, null, 2) + '\n', 'utf-8');
        Logger.success('deploy.config.example.json ساخته شد (برای commit در گیت).');
    }

    // 3) فایل نسخه
    const versionFileDir = path.join(cwd, 'config');
    const versionFilePath = path.join(versionFileDir, 'app_version.php');
    if (fs.existsSync(versionFilePath)) {
        Logger.info('config/app_version.php از قبل وجود دارد; دست نمی‌زنیم.');
    } else {
        if (!fs.existsSync(versionFileDir)) {
            fs.mkdirSync(versionFileDir, { recursive: true });
        }
        fs.writeFileSync(versionFilePath, VERSION_FILE_STUB, 'utf-8');
        Logger.success('config/app_version.php ساخته شد (نسخه اولیه dev).');
    }

    // 4) .gitignore — افزودن اگر لازم باشد
    const gitignorePath = path.join(cwd, '.gitignore');
    const entries = ['deploy.config.json', '.last_deployed', '.laravel-ftp-deploy/', 'config/app_version.php'];
    let content = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf-8') : '';
    const missing = entries.filter((e) => !content.includes(e));
    if (missing.length > 0) {
        if (content && !content.endsWith('\n')) content += '\n';
        content += '\n# laravel-ftp-deploy\n' + missing.map((e) => e).join('\n') + '\n';
        fs.writeFileSync(gitignorePath, content, 'utf-8');
        Logger.success(`.gitignore به‌روزرسانی شد: ${missing.join(', ')}`);
    } else {
        Logger.info('.gitignore از قبل شامل همه آیتم‌هاست.');
    }

    // 5) وزیر بلید — نکته استفاده
    Logger.step('استفاده در ویوها:');
    Logger.info("نسخه در سایدبار/لاگین: <span>{{ config('app_version.version', 'dev') }}</span>");
    Logger.info('برای نمایش در همه تگ‌های Vite بیلدشده: به‌روزرسانی خودکار در هر دیپلوی صورت می‌گیرد.');
    Logger.success('راه‌اندازی کامل شد. حالا deploy.config.json را ویرایش کنید و سپس: laravel-ftp-deploy deploy');
}
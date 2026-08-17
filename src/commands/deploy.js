import { execSync } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { loadConfig, ConfigError } from '../lib/config.js';
import { buildFilePlan, saveLastDeployed, currentHead, isGitRepo } from '../lib/git-diff.js';
import { computeAppVersion, writeVersionFile } from '../lib/version.js';
import { routePath, deletionRemotePath } from '../lib/router.js';
import { withFtpClient } from '../lib/ftp-client.js';
import { acquireLock } from '../lib/lock.js';
import { Logger } from '../lib/logger.js';

function confirm(question) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question(`${question} (y/N) `, (answer) => {
            rl.close();
            resolve(['y', 'Y', 'yes', 'YES'].includes(answer.trim()));
        });
    });
}

export async function deployCommand(options) {
    const cwd = process.cwd();
    const { dryRun = false, forceUpload = false, skipBuild = false, prune = false, yes = false } = options;

    try {
        if (!isGitRepo(cwd)) {
            throw new Error('پوشه جاری یک مخزن گیت نیست. این ابزار فقط روی پروژه‌های گیت کار می‌کند.');
        }

        const config = loadConfig(cwd);
        Logger.info('deploy.config.json خوانده شد.');

        const releaseLock = acquireLock(cwd);
        Logger.info('قفل دیپلوی گرفته شد.');

        try {
            // 1) بیلد
            if (!skipBuild && !config.build.skip) {
                Logger.step('اجرای دستور بیلد...');
                try {
                    execSync(config.build.command, { cwd, stdio: 'inherit' });
                    Logger.success('بیلد با موفقیت انجام شد.');
                } catch {
                    throw new Error('دستور بیلد با خطا مواجه شد. دیپلوی متوقف شد.');
                }
            } else {
                Logger.warn('بیلد اجرا نشد (skip-build یا config.build.skip).');
            }

            // 2) نسخه از گیت
            Logger.step('محاسبه نسخه از گیت...');
            const versionInfo = computeAppVersion({
                cwd,
                format: config.versionFile.format,
            });
            Logger.info(`نسخه جدید: ${versionInfo.version}`);

            const versionFilePath = writeVersionFile({ cwd, config, versionInfo });
            Logger.success(`فایل نسخه به‌روزرسانی شد: ${path.relative(cwd, versionFilePath)}`);

            // 3) پلن فایل‌ها
            Logger.step('تشخیص فایل‌های تغییریافته...');
            const plan = buildFilePlan({ cwd, config, forceUpload });

            if (plan.isFullUpload) {
                Logger.warn(
                    forceUpload
                        ? 'حالت --force-upload: همه فایل‌های ردیابی‌شده آپلود می‌شوند.'
                        : 'اولین دیپلوی (یا .last_deployed موجود نیست): آپلود کامل انجام می‌شود.'
                );
            }

            if (plan.noChanges) {
                Logger.info('هیچ تغییری نسبت به آخرین دیپلوی وجود ندارد.');
            }

            // فایل نسخه همیشه در پلن است
            const versionFileNormalized = config.versionFile.path.replace(/\\/g, '/');
            if (!plan.files.includes(versionFileNormalized)) {
                plan.files.push(versionFileNormalized);
            }

            // 4) مسیریابی
            const uploads = plan.files.map((localFile) => routePath({ localFile, config }));

            // 5) گزارش
            Logger.step('برنامه آپلود:');
            Logger.info(`تعداد فایل‌های آپلودی: ${uploads.length}`);
            for (const u of uploads) {
                Logger.file(u.remotePath, 'upload');
            }

            if (plan.deletions.length > 0) {
                Logger.warn(`فایل‌های حذف‌شده لوکال (${plan.deletions.length} مورد) — روی سرور حذف نشدند:`);
                for (const del of plan.deletions) {
                    Logger.file(deletionRemotePath({ localFile: del, config }), 'delete');
                }
                if (prune) {
                    Logger.warn('--prune فعال شد: این فایل‌ها از روی سرور حذف خواهند شد.');
                }
            }

            if (dryRun) {
                Logger.warn('حالت خشک (--dry-run): اتصال به FTP انجام نشد.');
                Logger.info('برای اجرای واقعی: laravel-ftp-deploy deploy');
                return;
            }

            // 6) تأیید در صورت آپلود کامل
            if (plan.isFullUpload && uploads.length > 0 && !yes) {
                const ok = await confirm('این یک آپلود کامل است. ادامه می‌دهید؟');
                if (!ok) {
                    Logger.warn('دیپلوی توسط کاربر لغو شد.');
                    return;
                }
            }

            // 7) آپلود
            Logger.step('اتصال به FTP و آپلود...');
            const head = currentHead(cwd);
            let uploadedCount = 0;
            const failed = [];

            await withFtpClient(config, async (ftp) => {
                for (const u of uploads) {
                    try {
                        await ftp.uploadFile(u);
                        uploadedCount++;
                        process.stdout.write(`\r  ↑ ${uploadedCount}/${uploads.length} ${u.remotePath}          `);
                    } catch (err) {
                        failed.push({ path: u.remotePath, error: err.message });
                        Logger.error(`شکست در آپلود ${u.remotePath}: ${err.message}`);
                    }
                }
                process.stdout.write('\n');

                if (prune && plan.deletions.length > 0) {
                    Logger.step('حذف فایل‌های حذف‌شده از سرور (--prune)...');
                    for (const del of plan.deletions) {
                        const remote = deletionRemotePath({ localFile: del, config });
                        try {
                            await ftp.deleteFile(remote);
                            Logger.file(remote, 'delete');
                        } catch (err) {
                            failed.push({ path: remote, error: err.message, delete: true });
                        }
                    }
                }
            });

            // 8) نتیجه
            if (failed.length > 0) {
                Logger.error(`دیپلوی ناقص: ${uploadedCount} فایل موفق، ${failed.length} فایل ناموفق.`);
                for (const f of failed) {
                    Logger.error(`  ${f.path}: ${f.error}`);
                }
                Logger.warn('.last_deployed به‌روزرسانی نشد؛ اجرای بعدی از همان نقطه تلاش می‌کند.');
            } else {
                saveLastDeployed(cwd, head);
                Logger.success(`دیپلوی کامل شد: ${uploadedCount} فایل آپلود شد.`);
                Logger.success(`نسخه: ${versionInfo.version} — کامیت: ${head.slice(0, 7)}`);
                Logger.success('.last_deployed به‌روزرسانی شد.');
            }
        } finally {
            releaseLock();
        }
    } catch (err) {
        if (err instanceof ConfigError) {
            Logger.error(err.message);
        } else {
            Logger.error(`خطا: ${err.message}`);
        }
        process.exitCode = 1;
    }
}
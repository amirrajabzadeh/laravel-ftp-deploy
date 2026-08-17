import { loadConfig, ConfigError } from '../lib/config.js';
import { buildFilePlan, isGitRepo, currentHead, saveLastDeployed, lastDeployedHash } from '../lib/git-diff.js';
import { computeAppVersion } from '../lib/version.js';
import { routePath, deletionRemotePath } from '../lib/router.js';
import { Logger } from '../lib/logger.js';

export async function statusCommand() {
    const cwd = process.cwd();
    try {
        if (!isGitRepo(cwd)) {
            throw new Error('پوشه جاری یک مخزن گیت نیست.');
        }

        const config = loadConfig(cwd);
        const head = currentHead(cwd);
        const lastHash = lastDeployedHash(cwd);

        Logger.step('وضعیت دیپلوی:');
        Logger.info(`کامیت فعلی: ${head.slice(0, 7)} (${head})`);
        Logger.info(
            lastHash
                ? `آخرین دیپلوی: ${lastHash.slice(0, 7)} (${lastHash})`
                : 'آخرین دیپلوی: هیچ (اولین دیپلوی کامل خواهد بود)'
        );

        const versionInfo = computeAppVersion({ cwd, format: config.versionFile.format });
        Logger.info(`نسخه آینده: ${versionInfo.version}`);

        const plan = buildFilePlan({ cwd, config });
        if (plan.noChanges) {
            Logger.success('هیچ تغییری نسبت به آخرین دیپلوی وجود ندارد.');
            return;
        }

        Logger.info(`فایل‌های آپلودی: ${plan.files.length}`);
        for (const f of plan.files) {
            const routed = routePath({ localFile: f, config });
            Logger.file(routed.remotePath, 'upload');
        }

        if (plan.deletions.length > 0) {
            Logger.warn(`فایل‌های حذف‌شده لوکال (${plan.deletions.length}) — فقط برای آگاهی:`);
            for (const d of plan.deletions) {
                Logger.file(deletionRemotePath({ localFile: d, config }), 'delete');
            }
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
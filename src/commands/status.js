import { loadConfig, ConfigError } from '../lib/config.js';
import { buildFilePlan, isGitRepo, currentHead, saveLastDeployed, lastDeployedHash } from '../lib/git-diff.js';
import { computeAppVersion } from '../lib/version.js';
import { routePath, deletionRemotePath } from '../lib/router.js';
import { Logger } from '../lib/logger.js';

export async function statusCommand() {
    const cwd = process.cwd();
    try {
        if (!isGitRepo(cwd)) {
            throw new Error('Current directory is not a git repository.');
        }

        const config = loadConfig(cwd);
        const head = currentHead(cwd);
        const lastHash = lastDeployedHash(cwd);

        Logger.step('Deployment status:');
        Logger.info(`Current commit: ${head.slice(0, 7)} (${head})`);
        Logger.info(
            lastHash
                ? `Last deploy: ${lastHash.slice(0, 7)} (${lastHash})`
                : 'Last deploy: None (first deploy will be a full upload)'
        );

        const versionInfo = computeAppVersion({ cwd, format: config.versionFile.format });
        Logger.info(`Future version: ${versionInfo.version}`);

        const plan = buildFilePlan({ cwd, config });
        if (plan.noChanges) {
            Logger.success('No changes since last deployment.');
            return;
        }

        Logger.info(`Upload files: ${plan.files.length}`);
        for (const f of plan.files) {
            const routed = routePath({ localFile: f, config });
            Logger.file(routed.remotePath, 'upload');
        }

        if (plan.deletions.length > 0) {
            Logger.warn(`Local deleted files (${plan.deletions.length}) — for awareness only:`);
            for (const d of plan.deletions) {
                Logger.file(deletionRemotePath({ localFile: d, config }), 'delete');
            }
        }
    } catch (err) {
        if (err instanceof ConfigError) {
            Logger.error(err.message);
        } else {
            Logger.error(`Error: ${err.message}`);
        }
        process.exitCode = 1;
    }
}
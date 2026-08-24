import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { loadConfig, ConfigError } from '../lib/config.js';
import { buildFilePlan, saveLastDeployed, currentHead, isGitRepo, lastDeployedHash, diffFiles } from '../lib/git-diff.js';
import { computeAppVersion, writeVersionFile } from '../lib/version.js';
import { routePath, deletionRemotePath, joinRemote } from '../lib/router.js';
import { withFtpClient } from '../lib/ftp-client.js';
import { acquireLock } from '../lib/lock.js';
import { rewriteIndexPhp } from '../lib/index-php.js';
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
            throw new Error('Current directory is not a git repository. This tool only works on git projects.');
        }

        const config = loadConfig(cwd);
        Logger.info('deploy.config.json loaded.');

        const releaseLock = acquireLock(cwd);
        Logger.info('Acquired deployment lock.');

        try {
            // 1) file plan (Detecting changes first)
            Logger.step('Detecting changed files...');
            const plan = buildFilePlan({ cwd, config, forceUpload });

            if (plan.noChanges) {
                Logger.success('No changes detected since last deployment. Everything is up to date.');
                return;
            }

            if (plan.isFullUpload) {
                Logger.warn(
                    forceUpload
                        ? '--force-upload active: uploading all tracked files.'
                        : 'First deployment (or .last_deployed missing): performing full upload.'
                );
            }

            // 2) build
            if (!skipBuild && !config.build.skip) {
                let runBuild = false;
                if (plan.isFullUpload) {
                    runBuild = true;
                } else {
                    const frontendPatterns = [
                        /^resources\//,
                        /^package\.json$/,
                        /^package-lock\.json$/,
                        /^vite\.config\.(js|ts)$/,
                        /^tailwind\.config\.js$/,
                        /^postcss\.config\.js$/
                    ];
                    runBuild = plan.files.some((file) =>
                        frontendPatterns.some((pattern) => pattern.test(file))
                    );
                }

                if (runBuild) {
                    Logger.step('Running build command...');
                    try {
                        execSync(config.build.command, { cwd, stdio: 'inherit' });
                        Logger.success('Build completed successfully.');
                    } catch {
                        throw new Error('Build command failed. Deployment aborted.');
                    }
                } else {
                    Logger.info('No frontend changes detected. Skipping build.');
                }
            } else {
                Logger.warn('Build skipped (via --skip-build or config.build.skip).');
            }

            // 3) version from git
            Logger.step('Calculating version from git...');
            const versionInfo = computeAppVersion({
                cwd,
                format: config.versionFile.format,
            });
            Logger.info(`New version: ${versionInfo.version}`);

            const versionFilePath = writeVersionFile({ cwd, config, versionInfo });
            Logger.success(`Version file updated: ${path.relative(cwd, versionFilePath)}`);

            // version file must always be uploaded
            const versionFileNormalized = config.versionFile.path.replace(/\\/g, '/');
            if (!plan.files.includes(versionFileNormalized)) {
                plan.files.push(versionFileNormalized);
            }

            // build artifacts (e.g. public/build/) — not git-tracked, inject from disk
            const buildDir = path.join(cwd, config.local.publicDir, 'build');
            if (fs.existsSync(buildDir)) {
                const buildFiles = fs.readdirSync(buildDir, { recursive: true })
                    .map((f) => path.join(config.local.publicDir, 'build', f).replace(/\\/g, '/'))
                    .filter((f) => fs.statSync(path.join(cwd, f)).isFile());
                for (const bf of buildFiles) {
                    if (!plan.files.includes(bf)) {
                        plan.files.push(bf);
                    }
                }
            }

            // 4) routing
            const uploads = [];
            for (const localFile of plan.files) {
                uploads.push(routePath({ localFile, config }));

                // اگر فایل بیلد بود، یک کپی هم به remote.root/public/build بفرستیم
                const normalized = localFile.replace(/\\/g, '/');
                if (normalized.startsWith(config.local.publicDir + '/build/')) {
                    const rootRemotePath = joinRemote(config.remote.root, normalized);
                    uploads.push({
                        remoteDir: path.posix.dirname(rootRemotePath),
                        remotePath: rootRemotePath,
                        localPath: path.join(cwd, normalized),
                    });
                }
            }

            // 5) upload plan log
            Logger.step('Upload plan:');
            Logger.info(`Files to upload: ${uploads.length}`);
            for (const u of uploads) {
                Logger.file(u.remotePath, 'upload');
            }

            if (plan.deletions.length > 0) {
                Logger.warn(`Local deleted files (${plan.deletions.length}) — not deleted on server:`);
                for (const del of plan.deletions) {
                    Logger.file(deletionRemotePath({ localFile: del, config }), 'delete');
                }
                if (prune) {
                    Logger.warn('--prune active: these files will be deleted from the server.');
                }
            }

            if (dryRun) {
                Logger.warn('Dry run mode (--dry-run): FTP connection skipped.');
                Logger.info('For live deployment, run: laravel-ftp-deploy deploy');
                return;
            }

            // 6) confirmation prompt
            if (plan.isFullUpload && uploads.length > 0 && !yes) {
                const ok = await confirm('This is a full upload. Do you want to proceed?');
                if (!ok) {
                    Logger.warn('Deployment cancelled by user.');
                    return;
                }
            }

            // 7) upload
            Logger.step('Connecting to FTP and uploading...');
            const head = currentHead(cwd);
            let uploadedCount = 0;
            const failed = [];

            await withFtpClient(config, async (ftp) => {
                // Clean old build assets before uploading new ones (Vite hashes change every build)
                const hasBuildFiles = uploads.some((u) => u.remotePath.includes('/build/'));
                if (hasBuildFiles) {
                    const cleanDirs = [
                        config.remote.public.replace(/\/+$/, '') + '/build',
                        joinRemote(config.remote.root, config.local.publicDir + '/build')
                    ];
                    for (const dir of cleanDirs) {
                        Logger.step(`Clearing old build assets: ${dir}`);
                        try {
                            await ftp.clearDir(dir);
                            Logger.success(`Old build assets cleared: ${dir}`);
                        } catch (err) {
                            Logger.warn(`Could not clear build dir ${dir} (may not exist yet): ${err.message}`);
                        }
                    }
                }

                for (const u of uploads) {
                    try {
                        const localIndexPhp = path.join(cwd, config.local.publicDir, 'index.php');
                        if (path.resolve(u.localPath).replace(/\\/g, '/') === path.resolve(localIndexPhp).replace(/\\/g, '/')) {
                            // Rewrite __DIR__.'/../' references so they point at remote.root,
                            // then upload the rewritten copy — the local file is never touched.
                            const originalContent = fs.readFileSync(u.localPath, 'utf-8');
                            const rewrittenContent = rewriteIndexPhp(originalContent, config);

                            await ftp.uploadContent({
                                content: rewrittenContent,
                                remoteDir: u.remoteDir,
                                remotePath: u.remotePath,
                            });
                        } else {
                            await ftp.uploadFile(u);
                        }
                        uploadedCount++;
                        process.stdout.write(`\r  ↑ ${uploadedCount}/${uploads.length} ${u.remotePath}          `);
                    } catch (err) {
                        failed.push({ path: u.remotePath, error: err.message });
                        Logger.error(`Upload failed for ${u.remotePath}: ${err.message}`);
                    }
                }
                process.stdout.write('\n');

                if (prune && plan.deletions.length > 0) {
                    Logger.step('Deleting removed files from server (--prune)...');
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

            // 8) result
            if (failed.length > 0) {
                Logger.error(`Partial deployment: ${uploadedCount} files succeeded, ${failed.length} files failed.`);
                for (const f of failed) {
                    Logger.error(`  ${f.path}: ${f.error}`);
                }
                Logger.warn('.last_deployed was not updated; next run will retry from this state.');
            } else {
                saveLastDeployed(cwd, head);
                Logger.success(`Deployment completed: ${uploadedCount} files uploaded.`);
                Logger.success(`Version: ${versionInfo.version} — Commit: ${head.slice(0, 7)}`);
                Logger.success('.last_deployed updated.');
            }
        } finally {
            releaseLock();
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
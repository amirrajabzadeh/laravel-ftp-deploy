#!/usr/bin/env node

import { Command } from 'commander';
import { deployCommand } from '../src/commands/deploy.js';
import { initCommand } from '../src/commands/init.js';
import { statusCommand } from '../src/commands/status.js';
import { getVersion } from '../src/lib/version.js';
import { Logger } from '../src/lib/logger.js';

const program = new Command();

program
    .name('laravel-ftp-deploy')
    .description('Smart CLI tool to deploy Laravel applications to shared hosting via FTP with automatic Git-based versioning')
    .version(getVersion(), '-v, --version', 'output the version number');

program
    .command('init')
    .description('Create deploy.config.json and version file in current project')
    .action(initCommand);

program
    .command('status')
    .description('Show summary of changes compared to last deployment (no upload)')
    .action(statusCommand);

program
    .command('deploy')
    .description('Execute deployment: build, compute version, upload modified files via FTP')
    .option('--dry-run', 'Show upload plan without connecting to FTP')
    .option('--force-upload', 'Upload all files regardless of last_deployed tracking')
    .option('--skip-build', 'Skip building assets')
    .option('--prune', 'Remove deleted local files from the server (default: list only)')
    .option('--yes', 'Automatically approve all prompts')
    .action((options) => deployCommand(options));

program.parse(process.argv);

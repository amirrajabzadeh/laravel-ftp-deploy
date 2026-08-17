import chalk from 'chalk';

export class Logger {
    static info(message) {
        console.log(chalk.cyan(`ℹ ${message}`));
    }

    static success(message) {
        console.log(chalk.green(`✔ ${message}`));
    }

    static warn(message) {
        console.log(chalk.yellow(`⚠ ${message}`));
    }

    static error(message) {
        console.error(chalk.red(`✖ ${message}`));
    }

    static step(message) {
        console.log(chalk.bold(`\n→ ${message}`));
    }

    static file(remotePath, action = 'upload') {
        const icon = action === 'delete' ? chalk.red('🗑') : chalk.blue('↑');
        console.log(`  ${icon} ${remotePath}`);
    }
}

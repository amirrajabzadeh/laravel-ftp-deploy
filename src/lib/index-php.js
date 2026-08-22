import path from 'node:path';

/**
 * Rewrites `__DIR__.'/../...'` references in Laravel's public/index.php so they resolve
 * correctly when public/ and the Laravel root are deployed to separate remote directories.
 * Only the `/../` prefix is replaced (e.g. with `/../arak/`) — the rest of each path is untouched.
 */
export function rewriteIndexPhp(content, config) {
    let rel = path.posix.relative(config.remote.public, config.remote.root);
    if (!rel) rel = '..';

    return content.replace(
        /__DIR__\s*\.\s*(['"])\/\.\.\//g,
        (match, quote) => `__DIR__ . ${quote}/${rel}/`
    );
}

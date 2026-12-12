const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/**
 * Keeps the JellyfinMod entry from silently drifting away from the stock one (P7.S2).
 *
 * `src/jellyfinmod.jsx` mirrors `src/index.ts`'s start-up sequence and `ModApp.tsx` mirrors `RootApp.tsx`'s
 * provider stack, rather than both entries importing a shared module. That choice keeps those two upstream files
 * unedited, which is what keeps an upstream merge small (PHASE7 §3.1, boot option 1) — but it means an upstream
 * change to either one has to be mirrored by hand, and a mirroring that nobody remembers is a bug that only shows
 * up as a subtly broken interface much later.
 *
 * So the build refuses to be the place that stays quiet. The sources are hashed; if a hash no longer matches the
 * recorded one, the build fails and names the file, what to do, and the value to record once it is done.
 *
 * Updating a hash here without actually mirroring the change defeats the entire mechanism. The commit that
 * updates a hash is the commit that mirrors the change.
 */

const PLUGIN_NAME = 'JellyfinModBootGuard';

/** Upstream files the mod entry mirrors, and the hash of the version it was last mirrored against. */
const MIRRORED = [
    {
        file: 'src/index.ts',
        mirroredBy: 'src/jellyfinmod.jsx',
        what: 'the start-up sequence',
        sha256: '3d890876a6fbf813c5345c6458be6500fa4639faac73d05e5da589812e061461'
    },
    {
        file: 'src/RootApp.tsx',
        mirroredBy: 'src/apps/modern/features/jellyfinmod/shell/ModApp.tsx',
        what: 'the provider stack',
        sha256: 'd143be1b1119c95d1984e856f78bdfeeb394dd76d7a31e2e966fd35ba74efc51'
    },
    {
        file: 'src/components/viewManager/ViewManagerPage.tsx',
        mirroredBy: 'src/apps/modern/features/jellyfinmod/routes/DetailsPage.tsx',
        what: 'the legacy view load/restore sequence',
        sha256: '9d6855d56f8ef66ecdd4f39680514c921522e405effc2067448130d5805ee98b'
    },
    {
        // Not a mirror: ModApp.tsx wraps this file's persister and, when the page is left, writes the cache itself under the
        // same key (TVR14). A change to the key, or to how the cache is written or read back, has to be followed there.
        file: 'src/utils/query/queryClient.ts',
        mirroredBy: 'src/apps/modern/features/jellyfinmod/shell/ModApp.tsx',
        what: 'the stored query cache: its key and its persister (CACHE_KEY and the leave write)',
        sha256: '71a062c5a66151d083908b7c7718f78abaeacc332c26883899998331443c7705'
    }
];

/**
 * Installed packages whose internals the mod names. The leave write (ModApp.tsx, TVR14) opens idb-keyval's default database
 * and store by name ('keyval-store', 'keyval'); another version may keep the cache elsewhere.
 */
const PINNED = [
    {
        name: 'idb-keyval',
        version: '6.3.0',
        usedBy: 'src/apps/modern/features/jellyfinmod/shell/ModApp.tsx',
        what: 'the default database and store names (CACHE_DATABASE, CACHE_STORE)'
    }
];

const hash = contents => crypto.createHash('sha256').update(contents).digest('hex');

// Line endings differ between checkouts; the content does not.
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

class JellyfinModBootGuardPlugin {
    constructor({ root = process.cwd() } = {}) {
        this.root = root;
    }

    check() {
        const drifted = MIRRORED
            .map(entry => ({ ...entry, actual: hash(read(path.resolve(this.root, entry.file))) }))
            .filter(entry => entry.actual !== entry.sha256);

        const moved = PINNED
            .map(entry => ({ ...entry, actual: JSON.parse(read(path.resolve(this.root, 'node_modules', entry.name, 'package.json'))).version }))
            .filter(entry => entry.actual !== entry.version);

        if (drifted.length === 0 && moved.length === 0) return null;

        return [
            'JellyfinMod: an upstream file the mod entry mirrors, or a package it names the internals of, has changed.',
            '',
            ...drifted.flatMap(entry => [
                `  ${entry.file} (${entry.what})`,
                `    mirrored by: ${entry.mirroredBy}`,
                `    recorded:    ${entry.sha256}`,
                `    now:         ${entry.actual}`
            ]),
            ...moved.flatMap(entry => [
                `  ${entry.name} (${entry.what})`,
                `    used by:  ${entry.usedBy}`,
                `    recorded: ${entry.version}`,
                `    now:      ${entry.actual}`
            ]),
            '',
            'Mirror the change into the file listed above, then record the new hash or version in',
            'scripts/jellyfinmod-build/bootGuard.js in the same commit. Do not update the record on its own:',
            'that turns this check off without fixing anything. See PHASE7 §3.1 and §3.4 step 3.'
        ].join('\n');
    }

    apply(compiler) {
        compiler.hooks.beforeCompile.tap(PLUGIN_NAME, () => {
            const problem = this.check();
            if (problem) throw new Error(problem);
        });
    }
}

module.exports = JellyfinModBootGuardPlugin;
module.exports.MIRRORED = MIRRORED;
module.exports.PINNED = PINNED;

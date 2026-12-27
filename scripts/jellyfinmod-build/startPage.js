const fs = require('fs');
const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

const PLUGIN_NAME = 'JellyfinModStartPage';
const START = path.resolve(__dirname, '../../src/apps/modern/features/jellyfinmod/shell/start.html');
const SPLASH = /<div id="?reactRoot"?>\s*<div class="?splashLogo"?><\/div>\s*<\/div>/;

/** Puts the mod's startup page in the mod's document in place of Jellyfin's splash logo; the stock document and its template keep theirs. */
class JellyfinModStartPagePlugin {
    apply(compiler) {
        compiler.hooks.compilation.tap(PLUGIN_NAME, compilation => {
            compilation.fileDependencies.add(START);
            HtmlWebpackPlugin.getHooks(compilation).beforeEmit.tap(PLUGIN_NAME, data => {
                if (data.outputName !== 'jellyfinmod.html') return data;
                if (!SPLASH.test(data.html)) throw new Error('JellyfinMod: the splash logo in src/index.html has moved; see scripts/jellyfinmod-build/startPage.js');
                data.html = data.html.replace(SPLASH, () => fs.readFileSync(START, 'utf8').trim() + '<div id="reactRoot"></div>');
                return data;
            });
        });
    }
}

module.exports = JellyfinModStartPagePlugin;

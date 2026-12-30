const fg = require('fast-glob');
const path = require('path');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');
const CopyPlugin = require('copy-webpack-plugin');
const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const { ContextReplacementPlugin, DefinePlugin, IgnorePlugin } = require('webpack');
const packageJson = require('./package.json');
const JellyfinModBootGuardPlugin = require('./scripts/jellyfinmod-build/bootGuard');
const JellyfinModBundleManifestPlugin = require('./scripts/jellyfinmod-build/bundleManifest');
const JellyfinModPatchSurfacePlugin = require('./scripts/jellyfinmod-build/patchSurface');
const JellyfinModStartPagePlugin = require('./scripts/jellyfinmod-build/startPage');

const Assets = [
    'native-promise-only/npo.js',
    'libarchive.js/dist/worker-bundle.js',
    'libarchive.js/dist/libarchive.wasm',
    '@jellyfin/libass-wasm/dist/js/default.woff2',
    '@jellyfin/libass-wasm/dist/js/subtitles-octopus-worker.js',
    '@jellyfin/libass-wasm/dist/js/subtitles-octopus-worker.wasm',
    '@jellyfin/libass-wasm/dist/js/subtitles-octopus-worker-legacy.js',
    'pdfjs-dist/build/pdf.worker.js'
];

const DEV_MODE = process.env.NODE_ENV !== 'production';
let COMMIT_SHA = '';
try {
    COMMIT_SHA = require('child_process')
        // eslint-disable-next-line sonarjs/no-os-command-from-path
        .execSync('git describe --always --dirty')
        .toString()
        .trim();
} catch (err) {
    console.warn('Failed to get commit sha. Is git installed?', err);
}

// JellyfinMod: recorded in the bundle manifest so a merge can be traced from a deployed build (PHASE7 3.1).
let UPSTREAM_MERGE_BASE = '';
try {
    UPSTREAM_MERGE_BASE = require('child_process')
        // eslint-disable-next-line sonarjs/no-os-command-from-path
        .execSync('git merge-base HEAD upstream/master', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim();
} catch {
    // No upstream remote in this checkout; the field stays empty rather than guessing.
}

// JellyfinMod: how the bundle expresses which servers it runs on. The minimum matches the plugin's targetAbi;
// `testedOn` lists versions a real acceptance run has passed against (PHASE7 3.5, corrected 2026-09-20).
// Retargeted to Jellyfin 12.2.0 with the plugin on 2026-10-18 (P0.FU1), and to 12.4.0 on 2026-11-30 (P0.V124).
// eslint-disable-next-line sonarjs/no-hardcoded-ip -- a Jellyfin version, not an address
const JELLYFINMOD_MINIMUM_SERVER = '12.4.0.0';
const JELLYFINMOD_TESTED_SERVERS = ['12.4.0'];

const NODE_MODULES_REGEX = /[\\/]node_modules[\\/]/;
// Test files and directories that must never be included in the bundle.
const TEST_FILES_REGEX = /(?:[\\/]__(?:tests|mocks|snapshots)__(?:[\\/]|$))|(?:\.(?:test|spec)\.[cm]?[jt]sx?$)/;

const THEMES = fg.globSync('themes/**/*.scss', { cwd: path.resolve(__dirname, 'src') });
const THEMES_BY_ID = THEMES.reduce((acc, theme) => {
    acc[theme.substring(0, theme.lastIndexOf('/'))] = `./${theme}`;
    return acc;
}, {});

// JellyfinMod (ip.33): the oldest browser is webOS 6's, Chrome 79 (and iOS 14), not upstream's Chrome 27: a fifth less code to read at a start.
// Babel, webpack and the styles take it from here; TypeScript from `compilerOptions.target` below.
process.env.BROWSERSLIST ||= 'last 2 Chrome versions, last 2 ChromeAndroid versions, last 2 Edge versions, last 2 Firefox versions, Firefox ESR, last 2 Safari versions, iOS >= 14, Chrome 79';

const config = {
    context: path.resolve(__dirname, 'src'),
    target: 'browserslist',
    entry: {
        'main.jellyfin': './index.ts',
        // JellyfinMod: the mod interface is a second entry sharing every chunk with the stock one (P7.S2).
        'main.jellyfinmod': './jellyfinmod.jsx',
        ...THEMES_BY_ID
    },
    resolve: {
        extensions: ['.tsx', '.ts', '.js'],
        modules: [
            path.resolve(__dirname, 'src'),
            path.resolve(__dirname, 'node_modules')
        ],
        alias: {
            // Keep in sync with tsconfig.json.
            '@': path.resolve(__dirname, 'src')
        }
    },
    plugins: [
        new DefinePlugin({
            __COMMIT_SHA__: JSON.stringify(COMMIT_SHA),
            __JF_BUILD_VERSION__: JSON.stringify(
                process.env.WEBPACK_SERVE ?
                    'Dev Server' :
                    process.env.JELLYFIN_VERSION || 'Release'),
            __PACKAGE_JSON_NAME__: JSON.stringify(packageJson.name),
            __PACKAGE_JSON_VERSION__: JSON.stringify(packageJson.version),
            __USE_SYSTEM_FONTS__: !!JSON.parse(process.env.USE_SYSTEM_FONTS || '0'),
            __WEBPACK_SERVE__: !!JSON.parse(process.env.WEBPACK_SERVE || '0')
        }),
        new CleanWebpackPlugin(),
        new HtmlWebpackPlugin({
            filename: 'index.html',
            template: 'index.html',
            // Append file hashes to bundle urls for cache busting
            hash: true,
            chunks: [
                'main.jellyfin'
            ]
        }),
        // JellyfinMod: the mod entry's document, from the same template as the stock one (P7.S2).
        new HtmlWebpackPlugin({
            filename: 'jellyfinmod.html',
            template: 'index.html',
            hash: true,
            chunks: [
                'main.jellyfinmod',
                'serviceworker'
            ]
        }),
        new JellyfinModStartPagePlugin(),
        new CopyPlugin({
            patterns: [
                {
                    from: 'assets',
                    to: 'assets'
                },
                {
                    from: 'config.json',
                    // The LG TV app's server list starts from JELLYFIN_WEB_TV_SERVERS
                    // ("Name=http://host:port,…"), set at deploy time so no address is in the source.
                    transform: content => {
                        const servers = (process.env.JELLYFIN_WEB_TV_SERVERS || '').split(',').filter(Boolean).map(entry => {
                            const at = entry.indexOf('=');
                            return { name: entry.slice(0, at).trim(), address: entry.slice(at + 1).trim() };
                        }).filter(server => server.name && server.address);
                        if (!servers.length) return content;
                        return JSON.stringify({ ...JSON.parse(content.toString()), tvServers: servers }, null, 2) + '\n';
                    }
                },
                'robots.txt',
                {
                    from: 'touchicon*.png',
                    context: path.resolve(__dirname, 'node_modules/@jellyfin/ux-web/favicons'),
                    to: 'favicons'
                },
                ...Assets.map(asset => {
                    return {
                        from: path.resolve(__dirname, `node_modules/${asset}`),
                        to: 'libraries'
                    };
                })
            ]
        }),
        // The libarchive.js worker-bundle is copied manually.
        // If it is automatically bundled, escheck will fail since it uses import.meta.url.
        new IgnorePlugin({
            resourceRegExp: /worker-bundle\.js$/,
            contextRegExp: /libarchive.js/
        }),
        // Dynamic imports using template strings (e.g. import(`../routes/${page}`)) create a context module that
        // bundles every file in the directory, including colocated tests. Exclude test files from these contexts.
        new ContextReplacementPlugin(/[\\/]src[\\/]/, context => {
            context.exclude = context.exclude ?
                new RegExp(`${context.exclude.source}|${TEST_FILES_REGEX.source}`) :
                TEST_FILES_REGEX;
        }),
        new ForkTsCheckerWebpackPlugin({
            typescript: {
                configFile: path.resolve(__dirname, 'tsconfig.json')
            }
        }),
        new MiniCssExtractPlugin({
            filename: pathData => {
                if (pathData.chunk?.name?.startsWith('themes/')) {
                    return '[name]/theme.css';
                }
                return '[name].[contenthash].css';
            },
            chunkFilename: '[name].[contenthash].css'
        }),
        // JellyfinMod: refuse to build when an upstream file the mod entry mirrors has changed (P7.S2).
        new JellyfinModBootGuardPlugin({ root: __dirname }),
        // JellyfinMod: refuse to build when PHASE7 §3.2 no longer lists exactly the upstream files changed (P7-R1).
        new JellyfinModPatchSurfacePlugin(),
        // JellyfinMod: stamp the bundle's identity so the plugin can package, serve and recognise it (P7.S2).
        new JellyfinModBundleManifestPlugin({
            webCommit: COMMIT_SHA,
            upstreamMergeBase: UPSTREAM_MERGE_BASE,
            minimumServer: JELLYFINMOD_MINIMUM_SERVER,
            testedOnServers: JELLYFINMOD_TESTED_SERVERS
        })
    ],
    output: {
        filename: '[name].bundle.js',
        chunkFilename: '[name].[contenthash].chunk.js',
        assetModuleFilename: pathData => {
            if (pathData.filename === 'manifest.json') {
                return '[base]';
            }
            if (pathData.filename.startsWith('assets/') || pathData.filename.startsWith('themes/')) {
                return '[path][base][query]';
            }
            return '[name].[hash][ext][query]';
        },
        path: path.resolve(__dirname, 'dist'),
        // JellyfinMod: 'auto' roots chunks and dictionaries at the runtime script's own URL, so the same files
        // work served from /web/ (stock entry, archive shape) and from the plugin's path (P7.S2, §3.1).
        publicPath: 'auto'
    },
    optimization: {
        // JellyfinMod (ip.33): left to itself the minifier writes ES2020 for Chrome 79, which cannot read its `??`.
        minimizeOptions: { javascript: { ecma: 2017, compress: { passes: 2 } } },
        runtimeChunk: 'single',
        removeAvailableModules: false,
        removeEmptyChunks: false,
        splitChunks: {
            chunks: 'all',
            maxInitialRequests: Infinity,
            cacheGroups: {
                // JellyfinMod (ip.31): what the mod's start needs of the libraries is one file, not forty, which a TV reads six at a time.
                modStart: {
                    test(module) {
                        return NODE_MODULES_REGEX.test(module.context);
                    },
                    chunks: chunk => chunk.name === 'main.jellyfinmod',
                    name: 'jellyfinmod.libraries',
                    priority: 10,
                    enforce: true
                },
                node_modules: {
                    test(module) {
                        return NODE_MODULES_REGEX.test(module.context);
                    },
                    name(module) {
                        // get the name. E.g. node_modules/packageName/not/this/part.js
                        // or node_modules/packageName
                        const packageName = module.context.match(/[\\/]node_modules[\\/](.*?)([\\/]|$)/)[1];
                        // if "packageName" is a namespace (i.e. @jellyfin) get the namespace + packageName
                        if (packageName.startsWith('@')) {
                            const parts = module.context
                                .substring(module.context.lastIndexOf(packageName))
                                .split(/[\\/]/);
                            return `node_modules.${parts[0]}.${parts[1]}`;
                        }

                        if (packageName === 'date-fns') {
                            const parts = module.context
                                .substring(module.context.lastIndexOf(packageName))
                                .split(/[\\/]/);

                            let name = `node_modules.${parts[0]}`;
                            if (parts[1]) {
                                name += `.${parts[1]}`;

                                if (parts[1] === 'locale' && parts[2]) {
                                    name += `.${parts[2]}`;
                                }
                            }

                            return name;
                        }

                        return `node_modules.${packageName}`;
                    }
                }
            }
        }
    },
    module: {
        rules: [
            {
                test: /\.(html)$/,
                use: {
                    loader: 'html-loader'
                }
            },
            {
                test: /\.(js|jsx|mjs)$/,
                include: [
                    path.resolve(__dirname, 'node_modules/@jellyfin/libass-wasm'),
                    path.resolve(__dirname, 'node_modules/@jellyfin/sdk'),
                    path.resolve(__dirname, 'node_modules/@mui/base'),
                    path.resolve(__dirname, 'node_modules/@mui/lab'),
                    path.resolve(__dirname, 'node_modules/@mui/material'),
                    path.resolve(__dirname, 'node_modules/@mui/private-theming'),
                    path.resolve(__dirname, 'node_modules/@mui/styled-engine'),
                    path.resolve(__dirname, 'node_modules/@mui/system'),
                    path.resolve(__dirname, 'node_modules/@mui/utils'),
                    path.resolve(__dirname, 'node_modules/@mui/x-date-pickers'),
                    path.resolve(__dirname, 'node_modules/@react-hook/latest'),
                    path.resolve(__dirname, 'node_modules/@react-hook/passive-layout-effect'),
                    path.resolve(__dirname, 'node_modules/@react-hook/resize-observer'),
                    path.resolve(__dirname, 'node_modules/@remix-run/router'),
                    path.resolve(__dirname, 'node_modules/@tanstack/match-sorter-utils'),
                    path.resolve(__dirname, 'node_modules/@tanstack/query-core'),
                    path.resolve(__dirname, 'node_modules/@tanstack/query-persist-client-core'),
                    path.resolve(__dirname, 'node_modules/@tanstack/react-query'),
                    path.resolve(__dirname, 'node_modules/@tanstack/react-table'),
                    path.resolve(__dirname, 'node_modules/@tanstack/react-virtual'),
                    path.resolve(__dirname, 'node_modules/@tanstack/table-core'),
                    path.resolve(__dirname, 'node_modules/@tanstack/virtual-core'),
                    path.resolve(__dirname, 'node_modules/@uupaa/dynamic-import-polyfill'),
                    path.resolve(__dirname, 'node_modules/axios'),
                    path.resolve(__dirname, 'node_modules/blurhash'),
                    path.resolve(__dirname, 'node_modules/compare-versions'),
                    path.resolve(__dirname, 'node_modules/date-fns'),
                    path.resolve(__dirname, 'node_modules/dom7'),
                    path.resolve(__dirname, 'node_modules/epubjs'),
                    path.resolve(__dirname, 'node_modules/flv.js'),
                    path.resolve(__dirname, 'node_modules/highlight-words'),
                    path.resolve(__dirname, 'node_modules/idb-keyval'),
                    path.resolve(__dirname, 'node_modules/libarchive.js'),
                    path.resolve(__dirname, 'node_modules/libbitsub'),
                    path.resolve(__dirname, 'node_modules/linkify-it'),
                    path.resolve(__dirname, 'node_modules/markdown-it'),
                    path.resolve(__dirname, 'node_modules/material-react-table'),
                    path.resolve(__dirname, 'node_modules/mdurl'),
                    path.resolve(__dirname, 'node_modules/proxy-polyfill'),
                    path.resolve(__dirname, 'node_modules/punycode'),
                    path.resolve(__dirname, 'node_modules/react-blurhash'),
                    path.resolve(__dirname, 'node_modules/react-lazy-load-image-component'),
                    path.resolve(__dirname, 'node_modules/react-router'),
                    path.resolve(__dirname, 'node_modules/remove-accents'),
                    path.resolve(__dirname, 'node_modules/screenfull'),
                    path.resolve(__dirname, 'node_modules/ssr-window'),
                    path.resolve(__dirname, 'node_modules/swiper'),
                    path.resolve(__dirname, 'node_modules/usehooks-ts'),
                    path.resolve(__dirname, 'src')
                ],
                use: [{
                    loader: 'babel-loader',
                    options: {
                        cacheCompression: false,
                        cacheDirectory: true
                    }
                }]
            },
            // Strict EcmaScript modules require additional flags
            {
                test: /\.(js|jsx|mjs)$/,
                include: [
                    path.resolve(__dirname, 'node_modules/@tanstack/query-devtools')
                ],
                resolve: {
                    fullySpecified: false
                },
                use: [{
                    loader: 'babel-loader',
                    options: {
                        cacheCompression: false,
                        cacheDirectory: true
                    }
                }]
            },
            {
                test: /\.worker\.ts$/,
                exclude: /node_modules/,
                use: [
                    'worker-loader',
                    {
                        loader: 'ts-loader',
                        options: {
                            transpileOnly: true,
                            compilerOptions: { sourceMap: DEV_MODE, target: 'ES2019' }
                        }
                    }
                ]
            },
            {
                test: /\.(ts|tsx)$/,
                exclude: /node_modules/,
                use: [{
                    loader: 'ts-loader',
                    options: {
                        transpileOnly: true,
                        compilerOptions: { sourceMap: DEV_MODE, target: 'ES2019' }
                    }
                }]
            },
            /* modules that Babel breaks when transforming to ESM */
            {
                test: /\.js$/,
                include: [
                    path.resolve(__dirname, 'node_modules/pdfjs-dist'),
                    path.resolve(__dirname, 'node_modules/xmldom')
                ],
                use: [{
                    loader: 'babel-loader',
                    options: {
                        cacheCompression: false,
                        cacheDirectory: true,
                        plugins: [
                            '@babel/transform-modules-umd'
                        ]
                    }
                }]
            },
            {
                test: /\.(sa|sc|c)ss$/i,
                oneOf: [
                    {
                        // Themes always need to use the MiniCssExtractPlugin since they are loaded directly
                        include: [
                            path.resolve(__dirname, 'src/themes/')
                        ],
                        use: [
                            {
                                loader: MiniCssExtractPlugin.loader,
                                options: {
                                    publicPath: '../../'
                                }
                            },
                            'css-loader',
                            {
                                loader: 'postcss-loader',
                                options: {
                                    postcssOptions: {
                                        config: path.resolve(__dirname, 'postcss.config.js')
                                    }
                                }
                            },
                            'sass-loader'
                        ]
                    },
                    {
                        use: [
                            DEV_MODE ? 'style-loader' : MiniCssExtractPlugin.loader,
                            'css-loader',
                            {
                                loader: 'postcss-loader',
                                options: {
                                    postcssOptions: {
                                        config: path.resolve(__dirname, 'postcss.config.js')
                                    }
                                }
                            },
                            'sass-loader'
                        ]
                    }
                ]
            },
            {
                // The mod's media marks are imported as source text (`?raw`), so they draw inline in currentColor with no request.
                test: /\.svg$/i,
                resourceQuery: /raw/,
                type: 'asset/source'
            },
            {
                test: /\.(ico|png|jpg|gif|svg)$/i,
                resourceQuery: { not: [/raw/] },
                type: 'asset/resource'
            },
            {
                test: /\.(woff|woff2|eot|ttf|otf)$/,
                type: 'asset/resource'
            },
            {
                test: /\.(mp3)$/i,
                type: 'asset/resource'
            }
        ]
    }
};

module.exports = config;

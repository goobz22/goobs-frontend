import { defineConfig, normalizePath } from 'vite'
import react from '@vitejs/plugin-react'
import dts from 'vite-plugin-dts'
import { resolve } from 'path'
import pkg from './package.json' with { type: 'json' }

/**
 * Two builds share this config (`npm run build` runs both):
 *
 * - the ES build, what every bundler takes: ONE FILE PER SOURCE MODULE, so a
 *   page that draws one button downloads one button. As a single file it could
 *   not be cut up, and a page paid for the whole library (ThothOS #8281).
 *   What package.json lists under `dependencies` stays an import, so an app
 *   that uses the same package has it once.
 * - `--mode umd`: the single file for a script tag, everything inlined.
 */
const ENTRY = resolve(import.meta.dirname, 'src/index.ts')
/** Compared with forward slashes: on Windows `resolve` answers backslashes. */
const isEntry = (id: string | null) =>
  id !== null && normalizePath(id) === normalizePath(ENTRY)
const PEERS = [/^react(\/.*)?$/, /^react-dom(\/.*)?$/, /^next(\/.*)?$/]
const DEPENDENCIES = Object.keys(pkg.dependencies).map(
  name => new RegExp(`^${name.replaceAll('.', '\\.')}(/.*)?$`)
)

export default defineConfig(({ mode }) => {
  const umd = mode === 'umd'
  return {
    resolve: {
      tsconfigPaths: true,
    },
    plugins: [
      react(),
      // The types are the ES build's; the UMD build only adds its own file.
      !umd &&
        dts({
          insertTypesEntry: true,
          include: ['src'],
          exclude: ['**/*.stories.tsx', '**/*.stories.ts'],
        }),
      {
        name: 'add-use-client',
        generateBundle(_options, bundle) {
          for (const chunk of Object.values(bundle)) {
            // Not on the index: marked there, a server page that imports one
            // component is given every component. It only re-exports. (The
            // UMD file is the entry too, but holds the components.)
            if (
              chunk.type !== 'chunk' ||
              (!umd && isEntry(chunk.facadeModuleId))
            )
              continue
            // A source file's own directive is already in its output.
            if (!/^['"]use client['"]/.test(chunk.code))
              chunk.code = `'use client';\n${chunk.code}`
          }
        },
      },
    ],
    // A page that loads the UMD file by a script tag has no `process`.
    ...(umd && {
      define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    }),
    build: {
      lib: {
        // ESM config (`"type": "module"`): `__dirname` is a CJS global that Vite's
        // upcoming default `configLoader: 'native'` cannot provide (vite ≥8.2 warns).
        entry: ENTRY,
        name: 'GoobsFrontend',
        formats: [umd ? 'umd' : 'es'],
        fileName: format => `goobs-frontend.${format}.js`,
      },
      emptyOutDir: !umd,
      cssCodeSplit: false,
      // Vite 8 (rolldown): `build.rollupOptions` is a @deprecated alias of
      // `build.rolldownOptions` (Vite shims `rolldownOptions ??= rollupOptions`).
      // Rolldown's `checks` is an INPUT option, so it lives here — a top-level
      // `checks` key is not a Vite UserConfig field and was silently ignored.
      rolldownOptions: {
        checks: {
          // Rolldown's plugin-timing heuristic flags any build where plugins
          // dominate wall-clock. For a library build that is ALWAYS the case:
          // unplugin-dts (declaration emit — required package output) is ~75%
          // of the build. The warning carries no actionable signal here.
          // (`bundlerTimings` replaced the deprecated `pluginTimings` alias.)
          bundlerTimings: false,
        },
        external: umd ? PEERS : [...PEERS, ...DEPENDENCIES],
        output: umd
          ? {
              globals: {
                react: 'React',
                'react/jsx-runtime': 'ReactJSXRuntime',
                'react-dom': 'ReactDOM',
                'next/link': 'NextLink',
                'next/image': 'NextImage',
              },
            }
          : {
              preserveModules: true,
              preserveModulesRoot: 'src',
              entryFileNames: chunk =>
                isEntry(chunk.facadeModuleId)
                  ? 'goobs-frontend.es.js'
                  : '[name].js',
            },
        treeshake: {
          moduleSideEffects: true,
        },
      },
      minify: 'esbuild',
      sourcemap: true,
      target: 'esnext',
      // The stylesheet gets an explicit browser floor; the JS stays esnext.
      // The floor is the newest CSS the stylesheet relies on: color-mix()
      // (Chrome/Edge 111, Safari 16.2), :has() (Firefox 121: the Switch's focus
      // ring) and @container (Safari 16). browser-floor.test.ts holds this list
      // and the README to the CSS that ships.
      // Naming an older floor would claim support the stylesheet cannot give.
      // It also keeps every breakpoint parseable: Vite 8 minifies CSS with
      // lightningcss, which at the default `cssTarget` (= `target`, esnext)
      // REWRITES the authored `@media (max-width: 768px)` into the range form
      // `(width<=768px)`, and Safari < 16.4 cannot parse that and drops the
      // whole block. Below 16.4 lightningcss keeps the prefix form, and it adds
      // the -webkit- prefixes Safari still needs (backdrop-filter until 18,
      // user-select). README "Browser support" states the same floor.
      cssTarget: [
        'chrome111',
        'edge111',
        'firefox121',
        'safari16.2',
        'ios16.2',
      ],
    },
    optimizeDeps: {
      include: ['react', 'react-dom'],
    },
  }
})

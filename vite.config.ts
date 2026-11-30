import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import dts from 'vite-plugin-dts'
import { resolve } from 'path'

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    react(),
    dts({
      insertTypesEntry: true,
      include: ['src'],
      exclude: ['**/*.stories.tsx', '**/*.stories.ts'],
    }),
    {
      name: 'add-use-client',
      generateBundle(options, bundle) {
        for (const fileName in bundle) {
          const chunk = bundle[fileName]
          if (chunk.type === 'chunk' && fileName.endsWith('.js')) {
            chunk.code = `'use client';\n${chunk.code}`
          }
        }
      },
    },
  ],
  build: {
    lib: {
      // ESM config (`"type": "module"`): `__dirname` is a CJS global that Vite's
      // upcoming default `configLoader: 'native'` cannot provide (vite ≥8.2 warns).
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      name: 'GoobsFrontend',
      formats: ['es', 'umd'],
      fileName: format => `goobs-frontend.${format}.js`,
    },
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
      external: [/^react(\/.*)?$/, /^react-dom(\/.*)?$/, /^next(\/.*)?$/],
      output: {
        globals: {
          react: 'React',
          'react/jsx-runtime': 'ReactJSXRuntime',
          'react-dom': 'ReactDOM',
          'next/link': 'NextLink',
          'next/image': 'NextImage',
        },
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
    cssTarget: ['chrome111', 'edge111', 'firefox121', 'safari16.2', 'ios16.2'],
  },
  optimizeDeps: {
    include: ['react', 'react-dom'],
  },
})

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
    // Vite 8 minifies CSS with lightningcss, which at the default
    // `cssTarget` (= `target`, esnext) REWRITES the authored
    // `@media (max-width: 768px)` into the range form `(width<=768px)`.
    // Safari < 16.4 (iOS 15, 16.0-16.3) cannot parse that form and drops the
    // whole block, so dist/goobs-frontend.css shipped none of its breakpoints
    // there. At this floor (spring-2022 releases; Chrome < 104 lacks the range
    // form too) lightningcss keeps the prefix form and adds the -webkit-
    // prefixes those Safaris need (backdrop-filter, user-select).
    cssTarget: ['chrome100', 'edge100', 'firefox100', 'safari15', 'ios15'],
  },
  optimizeDeps: {
    include: ['react', 'react-dom'],
  },
})

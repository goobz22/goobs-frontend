// @ts-check

/**
 * goobs-frontend stylelint configuration.
 *
 * Purpose: keep the tokenized theme honest. Every component .module.css must
 * author against the shared --goobs-* custom properties defined in
 * src/styles/global.css. This config forbids the raw, pre-tokenization literals
 * from reappearing in declaration values so a future brand retune stays a
 * single-file edit in global.css.
 *
 * Forbidden literals (mapped to their canonical token in global.css):
 *   - raw sacred-gold rgb triplet `255, 215, 0`  -> use var(--goobs-gold-rgb)
 *     or one of the --goobs-gold-a** alpha tokens / --goobs-gold.
 *   - `#ffd700`                                   -> var(--goobs-gold)
 *   - shared easing cubic-bezier(0.4, 0, 0.2, 1)  -> var(--goobs-ease)
 *     (or a --goobs-transition-* convenience token).
 *   - severity hex #ef4444 / #f59e0b / #22c55e    -> var(--goobs-danger) /
 *     var(--goobs-warn) / var(--goobs-success) (+ their -bg / -border tokens).
 *
 * The token-literal rule (the override below) covers every stylesheet,
 * src/styles/global.css included: that file defines each literal as a
 * --goobs-* custom property, which the rule does not guard, so the token
 * definitions pass and a raw literal in a guarded property there still reds.
 * No file is exempt from any rule: no override turns a rule off
 * (scripts/lint-no-suppressions.ts reds on a file-scoped null or false).
 */

const disallowedValuePatterns = [
  // Raw sacred-gold rgb triplet, e.g. rgb(255, 215, 0) / rgba(255,215,0, .3).
  // Use var(--goobs-gold-rgb) inside rgb()/rgba(), or a --goobs-gold(-a**) token.
  '/255\\s*,\\s*215\\s*,\\s*0/',
  // Literal sacred-gold hex -> var(--goobs-gold).
  '/#ffd700/i',
  // Shared easing curve -> var(--goobs-ease) (or --goobs-transition-*).
  '/cubic-bezier\\(\\s*0\\.4\\s*,\\s*0\\s*,\\s*0\\.2\\s*,\\s*1\\s*\\)/',
  // Severity hexes -> var(--goobs-danger) / -warn / -success (+ -bg / -border).
  '/#ef4444/i',
  '/#f59e0b/i',
  '/#22c55e/i',
];

// Properties that carry color / motion literals and must therefore route
// through the shared tokens.
const guardedProperties = [
  'color',
  'background',
  'background-color',
  'border',
  'border-color',
  'box-shadow',
  'transition',
  'transition-timing-function',
];

/** @type {import('stylelint').Config} */
const config = {
  extends: ['stylelint-config-standard'],
  ignoreFiles: [
    '**/node_modules/**',
    'node_modules/**',
    'dist/**',
    'storybook-static/**',
    // Build output only. Every authored stylesheet is linted: no file or
    // directory is exempt (the old "in-flight" directory list was removed
    // once its tokenization landed; global.css gets every rule too).
  ],
  overrides: [
    {
      // Every stylesheet, global.css included. global.css DEFINES each literal
      // as a --goobs-* custom property, and a custom property is not one of
      // the guarded properties, so the definitions pass while a raw literal in
      // a real `color:` / `box-shadow:` there still reds. (A negated glob
      // cannot carve a file out here: stylelint ORs the `files` list, so
      // '!x' matches every OTHER file and x still matches 'src/**/*.css'.)
      files: ['src/**/*.css'],
      rules: {
        'declaration-property-value-disallowed-list': [
          guardedProperties.reduce((acc, property) => {
            acc[property] = disallowedValuePatterns;
            return acc;
          }, /** @type {Record<string, string[]>} */ ({})),
          {
            message:
              'Raw theme literal is disallowed — map it to the matching --goobs-* token defined in src/styles/global.css.',
          },
        ],
      },
    },
  ],
  rules: {
    // ---------------------------------------------------------------------
    // stylelint-config-standard stylistic opinions that conflict with this
    // codebase's established, intentional conventions. Turning them off keeps
    // `lint:css` focused on REAL problems (the token-leak rule above and
    // genuine CSS-validity rules) instead of thousands of false positives on
    // patterns that are correct-by-design here. These are convention mismatches,
    // not suppressed bugs.
    // ---------------------------------------------------------------------

    // CSS Modules are consumed as `styles.myClass`, so every class selector is
    // camelCase by design (1200+ across the library). config-standard expects
    // kebab-case; that opinion does not apply to a CSS-Modules codebase.
    'selector-class-pattern': null,
    // Keyframes are referenced from camelCase JS/TS identifiers (e.g.
    // progressIndeterminate) and intentionally match those names.
    'keyframes-name-pattern': null,

    // Color / alpha NOTATION preferences only — they do not change the rendered
    // value. The library authors rgba()/decimal-alpha throughout; config-standard
    // prefers rgb()/percentage-alpha. Purely cosmetic, left as authored.
    'color-function-notation': null,
    'color-function-alias-notation': null,
    'alpha-value-notation': null,
    'hue-degree-notation': null,
    'color-hex-length': null,

    // Empty-line-before formatting is owned by Prettier (`npm run format`),
    // not stylelint, to avoid two tools fighting over blank lines.
    'rule-empty-line-before': null,
    'custom-property-empty-line-before': null,
    'comment-empty-line-before': null,
    'declaration-empty-line-before': null,

    // Specificity ordering and duplicate-selector grouping are deliberate in
    // the theme-override (sacred/light/dark) blocks; flagging them would force
    // re-ordering that breaks the cascade these components rely on.
    'no-descending-specificity': null,
    'no-duplicate-selectors': null,
    'declaration-block-no-redundant-longhand-properties': null,

    // CSS Modules syntax — config-standard is written for plain CSS and does
    // not know the CSS-Modules composition features this codebase is built on.
    // `:global(...)` scopes a selector globally; `composes:` inherits classes.
    'selector-pseudo-class-no-unknown': [
      true,
      { ignorePseudoClasses: ['global', 'local'] },
    ],
    'property-no-unknown': [true, { ignoreProperties: ['composes'] }],
    // `composes:` values are case-sensitive CLASS NAMES — the lower-case
    // autofix corrupts them into dangling references that break the build.
    'value-keyword-case': ['lower', { ignoreProperties: ['composes'] }],

    // `(max-width: 768px)` parses in every browser; the range form
    // `(width <= 768px)` is dropped whole by Safari < 16.4 (iOS 15, 16.0-16.3).
    'media-feature-range-notation': 'prefix',
  },
};

export default config;

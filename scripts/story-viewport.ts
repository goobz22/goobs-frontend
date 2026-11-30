/**
 * A story's declared viewport (`globals.viewport`, Storybook 9+), resolved the
 * way the Storybook toolbar applies it: a key of the story's viewport options
 * (over Storybook's defaults), or `'{width}-{height}'` in px, optionally
 * rotated. Used by scripts/test-story-plays.ts in the browser bundle (one
 * story at a time, so one bad declaration fails only that story) and by its
 * selftest in Bun.
 */

/** What a story may set as `globals.viewport`. */
export type ViewportGlobal =
  | string
  | { value?: string | undefined; isRotated?: boolean | undefined }
  | undefined

/** A viewport option: its CSS sizes. */
export interface ViewportOption {
  styles: { width: string; height: string }
}

export type ResolvedViewport =
  | { width: number; height: number }
  | { error: string }
  | null

const pixels = (size: unknown): number | null =>
  /^\d+(px)?$/.test(String(size)) ? parseInt(String(size), 10) : null

/**
 * The pixel size a story asks for, null when it declares none, or an error
 * naming a declaration that does not resolve to pixels.
 */
export function resolveStoryViewport(
  global: ViewportGlobal,
  options: Readonly<Record<string, ViewportOption>>
): ResolvedViewport {
  const state = typeof global === 'string' ? { value: global } : global
  const value = state?.value
  if (!value) return null
  const option = options[value]
  const [w, h] = option
    ? [option.styles.width, option.styles.height]
    : value.split('-')
  const width = pixels(w)
  const height = pixels(h)
  if (width === null || height === null)
    return {
      error: `viewport ${JSON.stringify(value)} does not resolve to pixel sizes`,
    }
  return state.isRotated ? { width: height, height: width } : { width, height }
}

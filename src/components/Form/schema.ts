/**
 * =============================================================================
 * FORM SCHEMA INTROSPECTION — zod-native, defensive
 * =============================================================================
 *
 * Helpers that read structure out of a zod schema WITHOUT hard-coupling the
 * form surface to a specific zod minor version. Everything here is wrapped in
 * try/catch and falls back to a safe default — schema introspection must never
 * throw during render (FieldShell calls `deriveRequiredFromSchema` on every
 * render when bound).
 *
 * zod v4 specifics this relies on (verified against zod ^4.4.3):
 *   - `schema.shape` is the per-field record on an object schema.
 *   - A field schema exposes `isOptional()` / `isNullable()` predicates.
 *   - `fieldSchema.safeParse(undefined).success === true` is an
 *     optional-detection FALLBACK for schemas whose `isOptional` is unreliable.
 *   - The internal kind is at `fieldSchema._zod.def.type`, with wrapper kinds
 *     (`optional` / `nullable` / `default`) exposing `def.innerType`.
 */

/** The field kinds AutoFields knows how to render. */
export type FieldKind =
  'text' | 'email' | 'number' | 'date' | 'enum' | 'boolean' | 'stringArray'

/** Structural view of a zod object schema's `.shape`. */
interface ZodObjectLike {
  shape?: Record<string, unknown>
}

/** Structural view of a zod field schema's introspection surface. */
interface ZodFieldLike {
  isOptional?: () => boolean
  isNullable?: () => boolean
  safeParse?: (value: unknown) => {
    success: boolean
    data?: unknown
    error?: { issues?: readonly ZodIssueLike[] }
  }
  _zod?: {
    def?: {
      type?: string
      format?: string
      innerType?: unknown
      element?: unknown
    }
  }
}

/** Structural view of a zod issue (zod v4: `code`, `expected`, `values`, `errors`). */
interface ZodIssueLike {
  code?: string
  expected?: string
  values?: readonly unknown[]
  errors?: readonly (readonly ZodIssueLike[])[]
}

/** The kinds zod names when it refuses a number as a number (NaN, 3.5 for an int). */
const NUMBER_KINDS = new Set(['number', 'int', 'nan'])

/**
 * Whether a number was refused only for its type: every issue says the
 * schema wants another kind (`invalid_type` naming no number kind), a value
 * list with no number in it (`invalid_value`: an enum of strings), or a
 * union whose every branch refused it for its type. A range or a number
 * literal refuses it for its value.
 */
function refusedForType(issues: readonly ZodIssueLike[] | undefined): boolean {
  return (
    Array.isArray(issues) &&
    issues.length > 0 &&
    issues.every(issue => {
      switch (issue.code) {
        case 'invalid_type':
          return !NUMBER_KINDS.has(issue.expected ?? '')
        case 'invalid_value':
          return (
            Array.isArray(issue.values) &&
            !issue.values.some((value: unknown) => typeof value === 'number')
          )
        case 'invalid_union':
          return (
            Array.isArray(issue.errors) &&
            issue.errors.length > 0 &&
            issue.errors.every(refusedForType)
          )
        default:
          return false
      }
    })
  )
}

/** Read `.shape` off a schema, or `undefined` if it isn't object-shaped. */
function getShape(schema: unknown): Record<string, unknown> | undefined {
  const shape = (schema as ZodObjectLike | null | undefined)?.shape
  if (shape && typeof shape === 'object') return shape
  return undefined
}

/** Read the field schema for `name` off a schema's shape. */
function getFieldSchema(schema: unknown, name: string): unknown {
  const shape = getShape(schema)
  if (!shape) return undefined
  return shape[name]
}

/**
 * Whether a field, a nested one (`items.0.name`) included, is required (not
 * optional and not nullable). Defensive:
 * returns `false` for anything it can't introspect, and never throws.
 *
 * Detection order:
 *   1. `isOptional()` / `isNullable()` predicates when present.
 *   2. `safeParse(undefined).success` as an optional-detection fallback —
 *      a schema that accepts `undefined` is treated as not-required.
 */
export function deriveRequiredFromSchema(
  schema: unknown,
  name: string
): boolean {
  try {
    const fieldSchema = (getFieldSchema(schema, name) ??
      fieldSchemaAtPath(schema, name)) as ZodFieldLike | undefined
    if (!fieldSchema) return false

    const isOptional =
      typeof fieldSchema.isOptional === 'function'
        ? fieldSchema.isOptional()
        : undefined
    const isNullable =
      typeof fieldSchema.isNullable === 'function'
        ? fieldSchema.isNullable()
        : undefined

    if (isOptional === true || isNullable === true) return false

    // Fallback: a field whose schema accepts `undefined` is optional. This
    // covers zod versions / wrappers where the predicates above are missing.
    if (typeof fieldSchema.safeParse === 'function') {
      const acceptsUndefined = fieldSchema.safeParse(undefined).success
      if (acceptsUndefined) return false
    }

    // If predicates were present and both explicitly false, it's required.
    if (isOptional === false && isNullable === false) return true

    // Predicates absent and safeParse didn't prove optional → assume required
    // only when we at least have a real field schema. (We returned false above
    // for a missing field.)
    return isOptional !== undefined || isNullable !== undefined
      ? !(isOptional || isNullable)
      : false
  } catch {
    return false
  }
}

/**
 * Turn a camelCase / snake_case field key into a human label.
 *   'contractName'   -> 'Contract Name'
 *   'address_line_1' -> 'Address Line 1'
 *   'customerId'     -> 'Customer Id'
 */
export function humanize(key: string): string {
  if (!key) return ''
  const withSpaces = key
    // snake_case / kebab-case separators → space
    .replace(/[_-]+/g, ' ')
    // camelCase / PascalCase boundary → space
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    // letter→digit boundary → space (address1 -> address 1)
    .replace(/([A-Za-z])([0-9])/g, '$1 $2')
    .trim()
  return withSpaces
    .split(/\s+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

/**
 * Unwrap optional/nullable/default wrappers to reach the inner field schema,
 * so kind detection sees `string` rather than `optional`.
 */
function unwrapFieldSchema(fieldSchema: unknown): ZodFieldLike | undefined {
  let current = fieldSchema as ZodFieldLike | undefined
  // Bound the loop — wrappers are shallow, but never spin forever.
  for (let depth = 0; depth < 10 && current; depth += 1) {
    const def = current._zod?.def
    const kind = def?.type
    if (
      (kind === 'optional' || kind === 'nullable' || kind === 'default') &&
      def?.innerType !== undefined
    ) {
      current = def.innerType as ZodFieldLike
      continue
    }
    break
  }
  return current
}

/**
 * Map a zod field schema to the goobs field kind AutoFields renders. Defensive:
 * unknown / unintrospectable schemas fall back to `'text'`, and it never throws.
 */
export function zodTypeToFieldKind(fieldSchema: unknown): FieldKind {
  try {
    const unwrapped = unwrapFieldSchema(fieldSchema)
    const def = unwrapped?._zod?.def
    const kind = def?.type
    const format = def?.format

    switch (kind) {
      case 'number':
      case 'bigint':
        return 'number'
      case 'boolean':
        return 'boolean'
      case 'date':
        return 'date'
      case 'enum':
      case 'literal':
        return 'enum'
      case 'array':
        return 'stringArray'
      case 'string': {
        if (format === 'email') return 'email'
        if (format === 'date' || format === 'datetime') return 'date'
        return 'text'
      }
      default:
        return 'text'
    }
  } catch {
    return 'text'
  }
}

/** The field schema at a dotted path (`items.0.name`), or undefined. */
function fieldSchemaAtPath(schema: unknown, path: string): unknown {
  let node: unknown = schema
  for (const segment of path.split('.')) {
    const unwrapped = unwrapFieldSchema(node)
    node = /^\d+$/.test(segment)
      ? unwrapped?._zod?.def?.element
      : getShape(unwrapped)?.[segment]
    if (node === undefined) return undefined
  }
  return node
}

/**
 * The value a bound field stores for `name`: `value` itself when the field's
 * schema accepts it, else the string form of a number the schema refused only
 * for its type, when the schema accepts that string, else `value` (the
 * schema's own error then shows). A dropdown's option value keeps its type (a
 * numeric schema refused '2', code review round 20 of goobs-frontend#87), and
 * a string schema refused that number with an error the user could not fix
 * (round 27): the schema says which it accepts. A number refused for its
 * value (out of range, not an integer) stays a number, so that error shows: a
 * schema that also takes strings let its string pass (round 30).
 * Defensive like the rest of this module: anything it cannot read stores
 * `value` unchanged, and it never throws.
 */
export function valueForField(
  schema: unknown,
  name: string,
  value: unknown
): unknown {
  if (typeof value !== 'number') return value
  try {
    const fieldSchema = fieldSchemaAtPath(schema, name) as
      ZodFieldLike | undefined
    if (typeof fieldSchema?.safeParse !== 'function') return value
    const parsed = fieldSchema.safeParse(value)
    if (parsed.success || !refusedForType(parsed.error?.issues)) return value
    const text = String(value)
    return fieldSchema.safeParse(text).success ? text : value
  } catch {
    return value
  }
}

/** Whether `name`'s schema accepts `value`; false when it cannot be read. */
export function fieldAccepts(
  schema: unknown,
  name: string,
  value: unknown
): boolean {
  try {
    const fieldSchema = fieldSchemaAtPath(schema, name) as
      ZodFieldLike | undefined
    return fieldSchema?.safeParse?.(value).success ?? false
  } catch {
    return false
  }
}

/**
 * The first of `forms` that `name`'s schema accepts; else the first it refuses
 * only for its value (too early, too short), so that error is the one that
 * shows. A date refused that way is not tried as text: a schema that also takes
 * strings would let it pass. Undefined when the schema takes none of them for
 * its type; the first form when there is no schema. `null` that the schema
 * coerces to a date (1 January 1970) is not accepted.
 */
export function firstFormFor<T>(
  schema: unknown,
  name: string,
  forms: readonly T[]
): T | undefined {
  try {
    const fieldSchema = fieldSchemaAtPath(schema, name) as
      ZodFieldLike | undefined
    if (typeof fieldSchema?.safeParse !== 'function') return forms[0]
    let refusedText: T | undefined
    for (const form of forms) {
      const { success, data, error } = fieldSchema.safeParse(form)
      if (success) {
        if (form === null && data instanceof Date) continue
        return form
      }
      if (refusedForType(error?.issues)) continue
      if (typeof form !== 'string') return form
      refusedText ??= form
    }
    return refusedText
  } catch {
    return forms[0]
  }
}

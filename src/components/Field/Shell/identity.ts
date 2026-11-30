/**
 * A form field's test selector has one home: this module.
 *
 * Every form field root (FieldShell, and the components that render their own
 * root: Checkbox, Switch, Select, RadioGroup, DateRange, ...) emits
 * `data-field-name`, the TEST SELECTOR: `dataFieldName ?? name`, so a field
 * can be renamed for tests (`dataFieldName`). Tests and ThothOS locate fields
 * by it, so its value never changes here. It is a selector, never a binding:
 * which field a control is bound to is the field's `name` prop, and nothing
 * may decide validation from the selector.
 *
 * The selector used to be hand-rolled at about 40 roots (as
 * `data-field-name={dataFieldName ?? name}` and four other spellings), and
 * the `<Form>` once read ownership from it (code review round 12 of
 * goobs-frontend#87, wrong for a renamed field). The Form decides nothing
 * from it now: the engine validates first and every native constraint holds
 * after (round 15). lint:field-identity reds on the attribute emitted
 * anywhere else in src (story files excepted).
 *
 * Internal: not exported from the package barrel.
 */

/** The selector attribute: `dataFieldName ?? name`. */
export const FIELD_SELECTOR_ATTRIBUTE = 'data-field-name'

/** The attribute an identity spreads onto an element (undefined = omitted). */
export interface FieldIdentityAttributes {
  'data-field-name': string | undefined
}

/**
 * A form field root's identity, spread onto it:
 * `<div {...fieldIdentity(name, dataFieldName)}>`. The selector is
 * `dataFieldName ?? name`, exactly as the roots emitted it.
 */
export function fieldIdentity(
  name: string | undefined,
  dataFieldName?: string | undefined
): FieldIdentityAttributes {
  return { 'data-field-name': dataFieldName ?? name }
}

/**
 * The identity of a control inside a FieldShell that already carries the
 * field's selector: it repeats the selector only when the field was renamed
 * (`dataFieldName`), as these controls always emitted it.
 */
export function innerControlIdentity(
  dataFieldName: string | undefined
): FieldIdentityAttributes {
  return { 'data-field-name': dataFieldName }
}

/**
 * A DataGrid cell or creation wrapper keyed by its column's `field`: the
 * selector. The grid validates its own creation row and edit modal.
 */
export function columnCellIdentity(field: string): {
  'data-field-name': string
} {
  return { 'data-field-name': field }
}

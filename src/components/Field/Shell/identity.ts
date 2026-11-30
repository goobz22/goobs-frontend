/**
 * A form field's identity attributes have one home: this module.
 *
 * Every form field root (FieldShell, and the components that render their own
 * root: Checkbox, Switch, Select, RadioGroup, DateRange, ...) emits two
 * attributes, and they answer different questions:
 *
 *   - `data-field-name` is the TEST SELECTOR: `dataFieldName ?? name`, so a
 *     field can be renamed for tests (`dataFieldName`). Tests and ThothOS
 *     locate fields by it, so its value never changes here.
 *   - `data-form-field` is the BINDING: the field's `name` prop, the key the
 *     `<Form>` engine binds it by. The Form decides which controls the engine
 *     validates from this, never from the selector (code review round 14 of
 *     goobs-frontend#87).
 *
 * The two used to be hand-rolled at about 40 roots as
 * `data-field-name={dataFieldName ?? name}`, so the DOM said how a field was
 * selected but never what it was bound to: the Form read ownership from the
 * selector (round 12, wrong for a renamed field) and then from "is a goobs
 * field at all" (round 13, wrong for a goobs field the schema does not have).
 * Emitting both from here means a root cannot emit the selector without the
 * binding. lint:field-identity reds on either attribute emitted anywhere else
 * in src (story files excepted).
 *
 * Internal: not exported from the package barrel.
 */

/** The selector attribute: `dataFieldName ?? name`. */
export const FIELD_SELECTOR_ATTRIBUTE = 'data-field-name'

/** The binding attribute: the `name` a field binds to the form engine by. */
export const FIELD_BINDING_ATTRIBUTE = 'data-form-field'

/** Every element this module gave an identity to (a field root or control). */
export const FIELD_IDENTITY_SELECTOR = `[${FIELD_SELECTOR_ATTRIBUTE}], [${FIELD_BINDING_ATTRIBUTE}]`

/** The attributes an identity spreads onto an element (undefined = omitted). */
export interface FieldIdentityAttributes {
  'data-field-name': string | undefined
  'data-form-field': string | undefined
}

/** The binding a `name` gives: none for an absent or empty name. */
const binding = (name: string | undefined): string | undefined =>
  name === undefined || name === '' ? undefined : name

/**
 * A form field root's identity, spread onto it:
 * `<div {...fieldIdentity(name, dataFieldName)}>`. The selector is
 * `dataFieldName ?? name`, exactly as the roots emitted it; the binding is
 * `name`, omitted when the field has none (an unbound field).
 */
export function fieldIdentity(
  name: string | undefined,
  dataFieldName?: string | undefined
): FieldIdentityAttributes {
  return {
    'data-field-name': dataFieldName ?? name,
    'data-form-field': binding(name),
  }
}

/**
 * The identity of a control inside a FieldShell that already carries the
 * field's selector: it repeats the selector only when the field was renamed
 * (`dataFieldName`), as these controls always emitted it, and carries the
 * same binding as its shell.
 */
export function innerControlIdentity(
  name: string | undefined,
  dataFieldName: string | undefined
): FieldIdentityAttributes {
  return {
    'data-field-name': dataFieldName,
    'data-form-field': binding(name),
  }
}

/**
 * A DataGrid cell or creation wrapper keyed by its column's `field`: the
 * selector only. The grid validates its own creation row and edit modal; no
 * grid cell is bound to a `<Form>` engine, so a cell carries no binding and a
 * control inside one is never the engine's because of the cell.
 */
export function columnCellIdentity(field: string): {
  'data-field-name': string
} {
  return { 'data-field-name': field }
}

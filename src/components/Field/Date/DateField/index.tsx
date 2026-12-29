'use client'

import React, { useRef, useEffect, useMemo } from 'react'
import cssStyles from './DateField.module.css'
import FieldShell, { type FieldStyleOverrides } from '../../Shell'
import {
  useFieldBinding,
  type FieldBindingAdapter,
} from '../../Shell/useFieldBinding'
import { useOptionalFormContext } from '../../../Form/context'
import { fieldIdentity } from '../../Shell/identity'
import { dateForField, useHeldDate } from '../dateForField'
import { DATE_INPUT_MAX, readStoredDate, useDateInputText } from '../dateInput'
import { useLatestRef } from '../../../../utils/useLatestRef'

export interface DateFieldProps {
  label?: string
  /**
   * Accessible name for the input when no visible `label` renders (bare date
   * fields in toolbars, data-table cells, …). Forwarded to FieldShell, which
   * applies it as `aria-label` on the input ONLY when no visible label is
   * present — a visible `label` stays the name source (WCAG 2.5.3 Label in
   * Name). A placeholder is NOT an accessible name; prefer a visible `label`
   * when the layout allows.
   */
  ariaLabel?: string
  /**
   * A moment, shown as its day where the person is. A day kept as midnight UTC
   * is the caller's to convert: here it cannot be told from 6 PM the day before.
   */
  value?: Date | null
  onChange: (date: Date | null) => void
  variant?: string
  disableFutureDateValidation?: boolean
  placeholder?: string
  helperText?: string
  /** Error message rendered below the input; sets aria-invalid. */
  error?: string | boolean
  /** Stable test selector — emitted as `data-field` on the wrapper. */
  dataField?: string
  /** Stable test selector — emitted as `data-field-name` on the wrapper. */
  dataFieldName?: string
  /** HTML-style field name. Alias for dataFieldName so the test contract can target the field by either; data-field-name is emitted from dataFieldName ?? name. */
  name?: string
  styles?: FieldStyleOverrides & {
    // DateField-local layout overrides forwarded as inline styles on the
    // input itself, since FieldShell only forwards layout props onto the
    // outer wrapper.
    height?: string
    fontSize?: string
    borderRadius?: string
    padding?: string
  }
}

const DateField: React.FC<DateFieldProps> = ({
  label,
  ariaLabel,
  value: valueProp,
  onChange: onChangeProp,
  helperText,
  error,
  dataField,
  dataFieldName,
  name,
  styles,
}) => {
  // Tier-1 form binding: when rendered inside a <Form> with a `name` and no
  // explicit `value`, value/onChange/onBlur come from the form engine.
  // Outside a form (or with an explicit value) this is a byte-for-byte
  // pass-through of the caller's props. The bound results take the bare
  // value/onChange/bindingOnBlur names so all downstream code is unchanged.
  // A form can hold the date as text, and gets the picked one back that way.
  const form = useOptionalFormContext()
  const held = useHeldDate(form && name ? form.engine.getValue(name) : null)
  const adapter = useMemo<FieldBindingAdapter<Date | null>>(
    () => ({
      valueFromStore: readStoredDate,
      payloadToStore: date =>
        form && name ? dateForField(form.schema, name, date, held) : date,
    }),
    [form, name, held]
  )
  const {
    value: rebindValue,
    onChange: rebindOnChange,
    onBlur: bindingOnBlur,
  } = useFieldBinding<Date | null>({
    name,
    value: valueProp,
    onChange: onChangeProp,
    adapter,
  })
  const value = rebindValue
  // onChange is required on DateFieldProps, so it is always defined when
  // unbound; the binding hook supplies a bound handler when bound.
  const onChange = rebindOnChange ?? onChangeProp

  const disabled = styles?.disabled || false
  const required = styles?.required || false
  const inputRef = useRef<HTMLInputElement>(null)

  const { text, change, leave, keyDown } = useDateInputText(value, onChange)

  // Listen for native 'input' events from browser-automation tools that
  // bypass React's synthetic-event system. Without this, agent-driven
  // input doesn't sync into the controlled value.
  const changeRef = useLatestRef(change)
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    const handleNativeInput = (event: Event) =>
      changeRef.current(el.value, event)
    el.addEventListener('input', handleNativeInput)
    return () => el.removeEventListener('input', handleNativeInput)
  }, [changeRef])

  // DateField-local input style overrides. FieldShell handles layout
  // overrides on the outer wrapper; per-input overrides (height,
  // fontSize, padding, borderRadius) still need direct inline styles
  // because the input is a sibling of the shell label/helper, not the
  // wrapper itself.
  const inputStyleOverrides: React.CSSProperties = {}
  if (styles?.height) inputStyleOverrides.minHeight = styles.height
  if (styles?.fontSize) inputStyleOverrides.fontSize = styles.fontSize
  if (styles?.padding) inputStyleOverrides.padding = styles.padding
  if (styles?.borderRadius) {
    inputStyleOverrides.borderRadius = styles.borderRadius
  }

  return (
    <FieldShell
      label={label}
      ariaLabel={ariaLabel}
      helperText={helperText}
      error={error}
      disabled={disabled}
      required={required}
      dataField={dataField}
      dataFieldName={dataFieldName}
      name={name}
      filled={value != null}
      styles={styles}
    >
      {({ inputId, inputAriaProps }) => (
        <input
          ref={inputRef}
          id={inputId}
          {...fieldIdentity(name, dataFieldName)}
          type="date"
          className={cssStyles.input}
          max={DATE_INPUT_MAX}
          value={text}
          onChange={e => change(e.target.value, e.nativeEvent)}
          onKeyDown={keyDown}
          onBlur={() => {
            leave()
            bindingOnBlur?.()
          }}
          disabled={disabled}
          required={required}
          style={
            Object.keys(inputStyleOverrides).length > 0
              ? inputStyleOverrides
              : undefined
          }
          {...inputAriaProps}
        />
      )}
    </FieldShell>
  )
}

DateField.displayName = 'DateField'

export default DateField

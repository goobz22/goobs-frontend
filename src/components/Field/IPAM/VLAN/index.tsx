'use client'
import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import cssStyles from './VLAN.module.css'
import FieldShell, { type FieldStyleOverrides } from '../../Shell'
import { useFieldBinding } from '../../Shell/useFieldBinding'
import ArrowDropUpIcon from '../../../Icons/ArrowDropUp'
import ArrowDropDownIcon from '../../../Icons/ArrowDropDown'
import { fieldIdentity } from '../../Shell/identity'

// VLAN ID constraints
const MIN_VLAN_ID = 1
const MAX_VLAN_ID = 4094

export interface VLANFieldProps {
  initialValue?: string
  /**
   * Emits the new VLAN ID as a number. Was previously polymorphic
   * `(event | number) => void` — collapsed to `(value: number) => void`
   * during the FieldShell migration.
   */
  onChange?: (value: number) => void
  label?: string
  helperText?: string
  /** Error message rendered below the input; sets aria-invalid. */
  error?: string | boolean
  /** Stable test selector — emitted as `data-field` on the wrapper. */
  dataField?: string
  /** Stable test selector — emitted as `data-field-name` on the wrapper. */
  dataFieldName?: string
  required?: boolean
  disabled?: boolean
  styles?: FieldStyleOverrides
  /** Array of reserved VLAN IDs that can't be used */
  reservedVLANs?: number[]
  initialDelay?: number
  repeatInterval?: number
  placeholder?: string
  /**
   * Programmatic accessible name applied when no visible label renders.
   * Forwarded to FieldShell, which sets it as the input's `aria-label` ONLY
   * when `label` is absent (WCAG 2.5.3 Label in Name); ignored when a visible
   * label is set.
   */
  ariaLabel?: string
  id?: string
  /**
   * Form-engine binding key. Forwarded to the native input for submission and,
   * inside a `<Form>`, used to write the numeric VLAN ID into the engine on
   * change and mark the field touched on blur; the shell auto-derives
   * error/required for this name. Outside a form this is inert.
   */
  name?: string
  autoComplete?: string
}

// Button + input chrome lives in VLAN.module.css. Disabled state is
// driven by the native :disabled pseudo-class.

/**
 * A specialized field for VLAN ID entry
 * - Validates VLAN ID ranges (1-4094)
 * - Provides increment/decrement buttons
 * - Supports reserved VLAN ID validation
 * - Prevents entry of non-numeric characters
 */
const VLANField: React.FC<VLANFieldProps> = ({
  initialValue = '',
  onChange: onChangeProp,
  label = 'VLAN ID',
  helperText,
  error: errorProp,
  dataField,
  dataFieldName,
  required,
  disabled,
  styles,
  reservedVLANs = [],
  initialDelay = 500,
  repeatInterval = 100,
  placeholder = `${MIN_VLAN_ID}-${MAX_VLAN_ID}`,
  ariaLabel,
  id,
  name,
  autoComplete,
}) => {
  // Tier-1 form binding: inside a <Form> with `name`, the numeric VLAN ID is
  // written into the engine on change (original onChange still fires) and the
  // field is marked touched via boundOnBlur. No controlled `value` prop exists
  // — this field renders from internal state — so the hook's value-from-store
  // is unused; only onChange/onBlur are taken over when bound.
  const { onChange, onBlur: boundOnBlur } = useFieldBinding<number>({
    name,
    onChange: onChangeProp,
  })
  const [currentValue, setCurrentValue] = useState(initialValue)
  const inputRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const initialTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Pure validation — returns the canonical error message for a given
  // input string (or undefined if the input is empty / valid). Kept as
  // a memoized callback so it doesn't churn on every keystroke.
  const getValidationError = useCallback(
    (vlanStr: string): string | undefined => {
      if (!vlanStr) return undefined

      const vlanId = parseInt(vlanStr, 10)
      if (isNaN(vlanId)) return 'VLAN ID must be a number'
      if (vlanId < MIN_VLAN_ID) return `VLAN ID must be at least ${MIN_VLAN_ID}`
      if (vlanId > MAX_VLAN_ID) return `VLAN ID cannot exceed ${MAX_VLAN_ID}`
      if (reservedVLANs.includes(vlanId)) {
        return `VLAN ID ${vlanId} is reserved and cannot be used`
      }

      return undefined
    },
    [reservedVLANs]
  )

  // Derived state — the validation error for the current input. Errors
  // from the caller (`errorProp`) override local validation so server-
  // side errors (duplicate VLAN, etc.) can surface.
  const localError = useMemo(
    () => getValidationError(currentValue),
    [currentValue, getValidationError]
  )
  const shellError = errorProp ?? localError

  // Sync incoming initialValue → state (parent-controlled value flow).
  const [prevInitialValue, setPrevInitialValue] = useState(initialValue)
  if (initialValue !== prevInitialValue) {
    setPrevInitialValue(initialValue)
    if (initialValue) {
      setCurrentValue(initialValue)
    }
  }

  // Skip-reserved helper: when incrementing/decrementing past a reserved
  // VLAN, walk forward (wrapping at MAX → MIN) until we find an unused
  // ID. Matches the legacy behaviour from the pre-migration component.
  const skipReserved = useCallback(
    (start: number): number => {
      if (!reservedVLANs.includes(start)) return start
      let next = start
      const maxIterations = MAX_VLAN_ID - MIN_VLAN_ID
      let iterations = 0
      while (reservedVLANs.includes(next) && iterations < maxIterations) {
        next = next >= MAX_VLAN_ID ? MIN_VLAN_ID : next + 1
        iterations++
      }
      return next
    },
    [reservedVLANs]
  )

  const clearTimers = useCallback(() => {
    if (initialTimerRef.current) clearTimeout(initialTimerRef.current)
    if (timerRef.current) clearInterval(timerRef.current)
    initialTimerRef.current = null
    timerRef.current = null
  }, [])

  const handleIncrement = useCallback(() => {
    setCurrentValue(prev => {
      const num = parseInt(prev, 10)
      const next = Math.min(MAX_VLAN_ID, isNaN(num) ? MIN_VLAN_ID : num + 1)
      const final = skipReserved(next)
      onChange?.(final)
      return final.toString()
    })
  }, [onChange, skipReserved])

  const handleDecrement = useCallback(() => {
    setCurrentValue(prev => {
      const num = parseInt(prev, 10)
      const next = Math.max(MIN_VLAN_ID, isNaN(num) ? MIN_VLAN_ID : num - 1)
      const final = skipReserved(next)
      onChange?.(final)
      return final.toString()
    })
  }, [onChange, skipReserved])

  const handleIncrementMouseDown = useCallback(() => {
    handleIncrement()
    initialTimerRef.current = setTimeout(() => {
      timerRef.current = setInterval(handleIncrement, repeatInterval)
    }, initialDelay)
    document.addEventListener('mouseup', clearTimers)
    document.addEventListener('mouseleave', clearTimers)
  }, [handleIncrement, initialDelay, repeatInterval, clearTimers])

  const handleDecrementMouseDown = useCallback(() => {
    handleDecrement()
    initialTimerRef.current = setTimeout(() => {
      timerRef.current = setInterval(handleDecrement, repeatInterval)
    }, initialDelay)
    document.addEventListener('mouseup', clearTimers)
    document.addEventListener('mouseleave', clearTimers)
  }, [handleDecrement, initialDelay, repeatInterval, clearTimers])

  // Keyboard activation for the stepper buttons (WCAG 2.1.1). The +/- steppers
  // previously only had `onMouseDown` (to drive the press-and-hold repeat), so
  // a keyboard Enter/Space — which dispatches a `click`, never a mousedown —
  // left the focusable buttons completely inert. A keyboard-synthesised click
  // has `detail === 0`; a real pointer click has `detail >= 1` and its step has
  // already fired on mousedown, so this guard adds one keyboard step without
  // double-firing for the mouse.
  const handleIncrementClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (event.detail === 0) handleIncrement()
    },
    [handleIncrement]
  )
  const handleDecrementClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (event.detail === 0) handleDecrement()
    },
    [handleDecrement]
  )

  // Spinbutton keyboard completeness (WCAG 2.1.1). This field is functionally a
  // spinbutton (a numeric VLAN ID plus +/- steppers), so a keyboard user who
  // focuses the input expects Up/Down arrows to step the value — otherwise the
  // only keyboard path to a step is Tab-ing away to the separate +/- buttons.
  // ArrowUp/ArrowDown reuse the existing clamp + skip-reserved increment
  // handlers. The input carries role="spinbutton" + aria-valuemin/max/now (see
  // the JSX below) so assistive tech announces the current VLAN ID and its
  // bounds as a spinner; the stable `data-field-name` machine-test selector on
  // the same element is unchanged, so `[data-field-name="…"]` locators keep
  // resolving it.
  const handleInputKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        handleIncrement()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        handleDecrement()
      }
    },
    [handleIncrement, handleDecrement]
  )

  useEffect(() => {
    return () => {
      clearTimers()
      document.removeEventListener('mouseup', clearTimers)
      document.removeEventListener('mouseleave', clearTimers)
    }
  }, [clearTimers])

  const handleTextFieldChange = useCallback(
    (val: string) => {
      const stripped = val.replace(/[^0-9]/g, '')
      setCurrentValue(stripped)
      // Only emit when we have a complete-and-valid value so consumers
      // don't see in-progress numbers like `1` (briefly < MIN) when the
      // user is mid-typing `15`.
      const parsed = parseInt(stripped, 10)
      if (!isNaN(parsed) && getValidationError(stripped) === undefined) {
        onChange?.(parsed)
      }
    },
    [onChange, getValidationError]
  )

  // Listen for native 'input' events from browser-automation tools that
  // bypass React's synthetic-event system.
  useEffect(() => {
    const el = inputRef.current
    if (!el) return

    const handleNativeInput = (e: Event) => {
      const target = e.target as HTMLInputElement
      if (target.value !== currentValue) {
        handleTextFieldChange(target.value)
      }
    }

    el.addEventListener('input', handleNativeInput)
    return () => el.removeEventListener('input', handleNativeInput)
  }, [currentValue, handleTextFieldChange])

  // Filled when a numeric VLAN ID is present in the input.
  const hasValue =
    currentValue !== '' && !Number.isNaN(parseInt(currentValue, 10))

  // Numeric VLAN ID backing the spinbutton `aria-valuenow`; omitted while the
  // input is empty (a spinbutton with no current value). The display value is
  // the plain number itself, so no `aria-valuetext` is needed (APG: only supply
  // valuetext when the number alone doesn't convey the value).
  const vlanValueNow = parseInt(currentValue, 10)

  return (
    <FieldShell
      id={id}
      ariaLabel={ariaLabel}
      label={label}
      helperText={helperText}
      error={shellError}
      disabled={disabled}
      required={required}
      dataField={dataField}
      dataFieldName={dataFieldName}
      name={name}
      filled={hasValue}
      styles={styles}
    >
      {({ inputId, inputAriaProps }) => (
        <div className={cssStyles.inputContainer}>
          <input
            ref={inputRef}
            id={inputId}
            name={name}
            {...fieldIdentity(name, dataFieldName)}
            autoComplete={autoComplete}
            value={currentValue}
            disabled={disabled}
            required={required}
            onChange={e => handleTextFieldChange(e.target.value)}
            onKeyDown={handleInputKeyDown}
            onBlur={() => boundOnBlur?.()}
            placeholder={placeholder}
            type="text"
            inputMode="numeric"
            // Semantically a spinbutton (numeric ID + steppers + ArrowUp/Down
            // stepping) — mirrors the CIDR field; aria-valuenow is omitted
            // while empty (a spinbutton with no current value).
            role="spinbutton"
            aria-valuemin={MIN_VLAN_ID}
            aria-valuemax={MAX_VLAN_ID}
            {...(hasValue && { 'aria-valuenow': vlanValueNow })}
            className={cssStyles.input}
            {...inputAriaProps}
          />
          <div className={cssStyles.buttonContainer}>
            <button
              type="button"
              aria-label="Increase VLAN ID"
              data-action="increment"
              onMouseDown={handleIncrementMouseDown}
              onClick={handleIncrementClick}
              disabled={disabled}
              className={cssStyles.button}
            >
              <ArrowDropUpIcon aria-hidden style={{ fontSize: '1.25rem' }} />
            </button>
            <button
              type="button"
              aria-label="Decrease VLAN ID"
              data-action="decrement"
              onMouseDown={handleDecrementMouseDown}
              onClick={handleDecrementClick}
              disabled={disabled}
              className={cssStyles.button}
            >
              <ArrowDropDownIcon aria-hidden style={{ fontSize: '1.25rem' }} />
            </button>
          </div>
        </div>
      )}
    </FieldShell>
  )
}

VLANField.displayName = 'VLANField'

export default VLANField

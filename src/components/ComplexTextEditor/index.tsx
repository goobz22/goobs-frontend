/**
 * @fileoverview Defines the ComplexTextEditor, a versatile text editor with multiple modes.
 */
'use client'
import React, {
  useState,
  useCallback,
  useEffect,
  useId,
  lazy,
  Suspense,
} from 'react'
import type { EditorMode } from './Toolbars/Complex'
import SimpleEditor from './SimpleEditor'
import Accordion from '../Accordion'
import { useFieldBinding } from '../Field/Shell/useFieldBinding'
import { useOptionalFormContext } from '../Form/context'
import { deriveRequiredFromSchema } from '../Form/schema'
import type { ComplexTextEditorStyles, EditorFieldAria } from './theme'
import cssStyles from './ComplexTextEditor.module.css'
import { fieldIdentity } from '../Field/Shell/identity'

const ComplexToolbar = lazy(() => import('./Toolbars/Complex'))

export interface ComplexTextEditorProps {
  /** The current value of the editor (for controlled usage). */
  value?: string
  /** The type of editor to render. */
  editorType?: 'simple' | 'markdown' | 'rich' | 'complex'
  /** The initial value of the editor (for uncontrolled usage). */
  initialValue?: string
  /** The initial mode for complex editors. */
  initialMode?: EditorMode
  /** The label for the editor. */
  label?: string
  /** The minimum number of rows for the editor. */
  minRows?: number
  /** Callback fired when the editor value changes. */
  onChange?: (value: string) => void
  /** Helper text to display below the editor. */
  helperText?: React.ReactNode
  /**
   * Marks the field required: the indicator beside the label, `aria-required`
   * on the editor. Left out, a field bound by `name` follows the form's schema.
   */
  required?: boolean | undefined
  /** Error message, shown in place of `helperText`; sets `aria-invalid` on the editor. */
  error?: string | undefined
  /** Stable test selector — emitted as `data-field-name` on the wrapper. */
  dataFieldName?: string
  /** HTML-style field name. Alias for dataFieldName so the test contract can target the field by either; data-field-name is emitted from dataFieldName ?? name. */
  name?: string
  /** Comprehensive styling options including theme, custom colors, and layout properties. */
  styles?: ComplexTextEditorStyles
  /** Persist the draft as plaintext in localStorage. Requires `autoSaveKey`. */
  autoSave?: boolean
  /**
   * Caller-owned, user/tenant-namespaced storage key. Never use one shared key
   * across accounts on a shared browser profile; omit to disable persistence.
   */
  autoSaveKey?: string
}

const ComplexTextEditor: React.FC<ComplexTextEditorProps> = ({
  value: valueProp,
  editorType,
  initialValue = '',
  initialMode,
  label,
  minRows = 5,
  onChange,
  helperText,
  required: requiredProp,
  error,
  dataFieldName,
  name,
  styles,
  autoSave,
  autoSaveKey,
}) => {
  // Tier-1 form binding. Inside a <Form> with a `name` and no explicit `value`,
  // the editor's string value + onChange come from the form engine; otherwise
  // the caller's explicit value/onChange pass through unchanged (back-compat).
  const formContext = useOptionalFormContext()
  const {
    value: boundValue,
    onChange: boundOnChange,
    onBlur: boundOnBlur,
  } = useFieldBinding<string>({
    name,
    value: valueProp,
    onChange,
  })
  // Left out, it follows the form's schema, as in every other bound field.
  const required =
    requiredProp ??
    (formContext && name
      ? deriveRequiredFromSchema(formContext.schema, name)
      : false)
  const isBound = boundOnChange !== undefined && boundValue !== undefined

  // Extract settings from styles
  const accordion = styles?.accordionMode || false
  const accordionSummary = styles?.accordionSummary || label || 'Text Editor'
  const defaultExpanded = styles?.accordionDefaultExpanded || false
  const isSacredTheme = styles?.theme === 'sacred'

  // A stable id links the visible <label> to the editor surface for assistive
  // tech. The editor's accessible name prefers the visible label (linked by id)
  // when one is rendered (non-accordion mode); in accordion mode the label
  // lives in the summary, so we fall back to an aria-label string. It always
  // resolves to *some* name so the textarea / contenteditable is never left
  // unlabeled (WCAG 1.3.1 / 3.3.2 / 4.1.2).
  const reactId = useId()
  const labelId = `${reactId}-label`
  // Stable id placed on whichever editing surface is currently rendered (only
  // one renders at a time). The visible <label> points its `htmlFor` at it so
  // the caption is a REAL associated label — clicking it focuses the editor
  // (native for the textarea modes) instead of being a semantically-inert
  // <label> that labels no control.
  const editorId = `${reactId}-editor`
  const errorId = `${reactId}-error`
  // The caller's error, or the form's own when the editor is bound by `name`.
  const shownError =
    error ??
    (formContext && name ? formContext.engine.getError(name) : undefined)
  const fieldAria: EditorFieldAria = {
    ...(required && { 'aria-required': true }),
    ...(shownError && { 'aria-invalid': true, 'aria-describedby': errorId }),
  }
  const hasVisibleLabel = Boolean(label) && !accordion
  const editorAriaLabelledBy = hasVisibleLabel ? labelId : undefined
  const editorAriaLabel = hasVisibleLabel
    ? undefined
    : label ||
      (typeof accordionSummary === 'string' ? accordionSummary : undefined) ||
      'Text editor'

  const startMode = determineStartMode(
    editorType,
    initialMode,
    styles?.defaultMode
  )

  // Use lazy initialization to load draft from localStorage on mount
  // This avoids the need for an effect that calls setState
  const [valueState, setValueState] = useState<string>(() => {
    if (autoSave && autoSaveKey && typeof window !== 'undefined') {
      try {
        const draft = localStorage.getItem(autoSaveKey)
        if (draft && !initialValue) return draft
      } catch {
        // Storage may be blocked by browser privacy policy.
      }
    }
    return initialValue
  })
  // When bound, the engine value drives the editor; otherwise the legacy
  // controlled (valueProp) / uncontrolled (valueState) resolution is kept.
  const value = isBound
    ? (boundValue ?? '')
    : valueProp !== undefined
      ? valueProp
      : valueState
  const [mode, setMode] = useState<EditorMode>(startMode)
  const [accordionExpanded, setAccordionExpanded] =
    useState<boolean>(defaultExpanded)

  // Container theme follows getComplexTextEditorStyles' old default ('light'
  // when unset); label/helper follow getFormFieldTheme's default ('sacred'
  // when unset) via the CSS base class, so their data-theme is the raw value.
  const containerTheme = styles?.theme || 'light'
  const helperTextType = styles?.helperTextType || 'info'

  // Caller-supplied layout overrides + runtime CSS vars stay in JS. These are
  // the FormFieldStyles passthroughs the old containerStyle applied inline;
  // visual theming now lives in the CSS module.
  //
  // The `--ct-cb-*` custom properties surface the caller's FormField colour /
  // border / padding overrides (textColor, borderColor, borderFocusedColor,
  // borderWidth, padding). They're set on the OUTER container and inherit down
  // through the nested `.container` wrappers to every rendered editor surface
  // (`.editorArea` for rich/markdown, `.simpleTextarea` for simple), where the
  // module CSS reads them as `var(--ct-cb-*, <themed default>)` so an unset
  // override leaves the contrast-checked theme default in place, and the more
  // specific editor-area props (editorBorderColor/editorPadding, applied inline
  // by buildEditorAreaOverrideStyle) still win over these container defaults.
  const containerDynamicStyle = {
    margin: styles?.margin,
    marginTop: styles?.marginTop,
    marginBottom: styles?.marginBottom,
    marginLeft: styles?.marginLeft,
    marginRight: styles?.marginRight,
    width: styles?.width,
    maxWidth: styles?.maxWidth,
    minWidth: styles?.minWidth,
    height: styles?.height,
    maxHeight: styles?.maxHeight,
    minHeight: styles?.minHeight,
    ...(styles?.backgroundColor && { background: styles.backgroundColor }),
    ...(styles?.borderRadius && { borderRadius: styles.borderRadius }),
    ...(styles?.fontFamily && { fontFamily: styles.fontFamily }),
    ...(styles?.textColor && { ['--ct-cb-text']: styles.textColor }),
    ...(styles?.borderColor && { ['--ct-cb-border']: styles.borderColor }),
    ...(styles?.borderFocusedColor && {
      ['--ct-cb-border-focused']: styles.borderFocusedColor,
    }),
    ...(styles?.borderWidth && {
      ['--ct-cb-border-width']: styles.borderWidth,
    }),
    ...(styles?.padding && { ['--ct-cb-padding']: styles.padding }),
  } as React.CSSProperties

  // Label caller overrides. The font-family (was getSharedLabelStyles'
  // fontFamily, derived from styles.fontFamily) surfaces as
  // --ct-label-font-family; the caller `labelColor` surfaces as
  // --ct-label-color. The label is rendered OUTSIDE the container in
  // non-accordion mode, so the caller override must sit on the label element
  // itself (container `--ct-cb-*` vars can't inherit to a sibling). The module
  // CSS reads `var(--ct-label-color, <themed default>)` so an unset override
  // keeps the contrast-checked per-theme default.
  const labelStyle: React.CSSProperties | undefined = (() => {
    const overrides: Record<string, string> = {}
    if (styles?.fontFamily)
      overrides['--ct-label-font-family'] = styles.fontFamily
    if (styles?.labelColor) overrides['--ct-label-color'] = styles.labelColor
    return Object.keys(overrides).length > 0
      ? (overrides as React.CSSProperties)
      : undefined
  })()

  // Helper text overrides: font-size (was styles?.fontSize || '12px'),
  // caller font-family (--ct-label-font-family), and the footerTextColor
  // caller override (old getSharedFormFieldStyles footerTextColor branch).
  const helperTextStyle: React.CSSProperties | undefined = (() => {
    const overrides: Record<string, string> = {}
    if (styles?.fontSize) overrides['--ct-helper-font-size'] = styles.fontSize
    if (styles?.fontFamily)
      overrides['--ct-label-font-family'] = styles.fontFamily
    if (styles?.footerTextColor) overrides.color = styles.footerTextColor
    return Object.keys(overrides).length > 0
      ? (overrides as React.CSSProperties)
      : undefined
  })()

  // Auto-save to localStorage with debounce
  useEffect(() => {
    if (autoSave && autoSaveKey) {
      const timeout = setTimeout(() => {
        try {
          localStorage.setItem(autoSaveKey, value)
        } catch {
          // Auto-save is optional and must not break editing.
        }
      }, 1000)
      return () => clearTimeout(timeout)
    }
  }, [autoSave, autoSaveKey, value])

  const handleChange = useCallback(
    (newValue: string) => {
      // When bound to the form engine, write through boundOnChange (which also
      // chains the caller's original onChange). Otherwise preserve the legacy
      // controlled/uncontrolled behavior exactly.
      if (isBound) {
        boundOnChange?.(newValue)
        return
      }
      if (valueProp === undefined) setValueState(newValue)
      if (onChange) onChange(newValue)
    },
    [isBound, boundOnChange, onChange, valueProp]
  )

  const createEditorContent = () => {
    if (editorType === 'simple') {
      return (
        <SimpleEditor
          value={value}
          onChange={handleChange}
          minRows={minRows}
          styles={styles as ComplexTextEditorStyles}
          ariaLabel={editorAriaLabel}
          ariaLabelledBy={editorAriaLabelledBy}
          fieldAria={fieldAria}
          editorId={editorId}
        />
      )
    }
    return (
      <Suspense
        fallback={
          <div role="status" aria-live="polite">
            Loading editor…
          </div>
        }
      >
        <ComplexToolbar
          mode={mode}
          setMode={setMode}
          value={value}
          onChange={handleChange}
          minRows={minRows}
          styles={styles as ComplexTextEditorStyles}
          ariaLabel={editorAriaLabel}
          ariaLabelledBy={editorAriaLabelledBy}
          fieldAria={fieldAria}
          editorId={editorId}
        />
      </Suspense>
    )
  }

  // Focus moving between the editor's own buttons and text has not left it.
  const leaveEditor = (event: React.FocusEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget)) boundOnBlur?.()
  }

  const requiredMark = required && (
    <span className={cssStyles.requiredIndicator} aria-hidden="true">
      *
    </span>
  )

  // Render label if provided and not in accordion mode
  const labelElement = label && !accordion && (
    <label
      id={labelId}
      htmlFor={editorId}
      className={cssStyles.label}
      {...(styles?.theme && { 'data-theme': styles.theme })}
      {...(isSacredTheme && { 'data-sacred': 'true' })}
      {...(labelStyle && { style: labelStyle })}
    >
      {label}
      {requiredMark}
    </label>
  )

  // Render helper text if provided.
  // The error takes the helper's place, and is announced when it appears.
  const helperTextElement = shownError ? (
    <div
      id={errorId}
      role="alert"
      className={cssStyles.helperText}
      {...(styles?.theme && { 'data-theme': styles.theme })}
      data-helper-type="error"
    >
      {shownError}
    </div>
  ) : helperText ? (
    <div
      className={cssStyles.helperText}
      {...(styles?.theme && { 'data-theme': styles.theme })}
      data-helper-type={helperTextType}
      {...(helperTextStyle && { style: helperTextStyle })}
    >
      {helperText}
    </div>
  ) : null

  // Tier-1 root data flags. `data-filled` reflects any editor content.
  const hasValue = value.length > 0

  if (accordion) {
    const summaryText = accordionSummary || label || 'Text Editor'

    const handleAccordionChange = (
      _event: React.SyntheticEvent,
      expanded: boolean
    ) => {
      setAccordionExpanded(expanded)
    }

    return (
      <div
        className={cssStyles.container}
        data-theme={containerTheme}
        data-accordion="true"
        {...(styles?.disabled && { 'data-disabled': 'true' })}
        style={containerDynamicStyle}
        data-component="ComplexTextEditor"
        {...fieldIdentity(name, dataFieldName)}
        data-filled={hasValue ? 'true' : undefined}
        {...(shownError && { 'data-error': 'true' })}
        onBlur={leaveEditor}
      >
        <Accordion
          summary={
            required ? (
              <span className={cssStyles.requiredSummary}>
                <span className={cssStyles.requiredSummaryText}>
                  {summaryText}
                </span>
                {requiredMark}
              </span>
            ) : (
              summaryText
            )
          }
          details={createEditorContent()}
          expanded={accordionExpanded}
          onChange={handleAccordionChange}
          styles={{ theme: styles?.theme || 'light' }}
        />
        {shownError && helperTextElement}
      </div>
    )
  }

  return (
    <div
      data-component="ComplexTextEditor"
      {...fieldIdentity(name, dataFieldName)}
      data-filled={hasValue ? 'true' : undefined}
      {...(shownError && { 'data-error': 'true' })}
      onBlur={leaveEditor}
    >
      {labelElement}
      <div
        className={cssStyles.container}
        data-theme={containerTheme}
        {...(styles?.disabled && { 'data-disabled': 'true' })}
        style={containerDynamicStyle}
      >
        {createEditorContent()}
        {helperTextElement}
      </div>
    </div>
  )
}

function determineStartMode(
  editorType?: 'simple' | 'markdown' | 'rich' | 'complex',
  initialMode?: EditorMode,
  defaultMode?: 'simple' | 'rich' | 'markdown'
): EditorMode {
  if (initialMode) return initialMode
  if (defaultMode) return defaultMode
  switch (editorType) {
    case 'markdown':
      return 'markdown'
    case 'rich':
      return 'rich'
    case 'simple':
    case 'complex':
    default:
      return 'simple'
  }
}

export default ComplexTextEditor

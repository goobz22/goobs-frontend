'use client'

import React, { useState, useCallback, useMemo, useId } from 'react'
import TextField from '../../Field/Text'
import DateField from '../../Field/Date/DateField'
import TimeField from '../../Field/Time/TimeField'
import SearchableDropdown from '../../Field/Dropdown/SearchableSimple'
import MultiSelectChip from '../../Field/Dropdown/MultiSelect'
import InternalIncrement from '../../Field/Number/InternalIncrement'
import PhoneNumberField from '../../Field/PhoneNumber'
import ComplexTextEditor from '../../ComplexTextEditor'
import Button from '../../Button'
import type { ColumnDef, CompositeFieldConfig } from '../types'
import { resolveOptionId } from '../../Field/Dropdown/optionId'
import { columnCellIdentity } from '../../Field/Shell/identity'

// Unified field definition for rendering
interface RenderableField {
  field: string
  label: string
  type: string
  required?: boolean | undefined
  placeholder?: string | undefined
  helperText?: string | undefined
  options?: Array<{ value: string; _id?: string }> | undefined
  min?: number | undefined
  max?: number | undefined
  step?: number | undefined
  minRows?: number | undefined
  validation?: ((value: unknown) => string | undefined) | undefined
}

// Helper to check if column type is a composite field array
function isCompositeFieldArray(
  type: ColumnDef['type']
): type is CompositeFieldConfig[] {
  return Array.isArray(type)
}

interface AddCardProps {
  columns: ColumnDef[]
  creationRowData: Record<string, unknown>
  creationRowErrors: Record<string, string>
  onCreationFieldChange: (field: string, value: unknown) => void
  onSave: () => void | Promise<void>
  onCancel: () => void
  styles?: {
    theme?: 'light' | 'dark' | 'sacred'
    backgroundColor?: string
    borderColor?: string
    borderRadius?: string
  }
}

function AddCard({
  columns,
  creationRowData,
  creationRowErrors,
  onCreationFieldChange,
  onSave,
  onCancel,
  styles,
}: AddCardProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  // Stable id base for per-field label→control association. Each field's
  // visible <label> carries `${labelIdBase}-${field}` and its wrapper is a
  // labelled `role="group"` via aria-labelledby, so the goobs field control it
  // names has a programmatic accessible name (WCAG 1.3.1 / 3.3.2 / 4.1.2). A
  // single useId() base + per-field suffix keeps this hook-rules-safe inside the
  // renderableFields.map() below.
  const labelIdBase = useId()

  const theme = styles?.theme || 'sacred'

  // Create custom theme colors for properties not in DataGridTheme
  const getThemeColors = (themeName: 'light' | 'dark' | 'sacred') => {
    switch (themeName) {
      case 'dark':
        return {
          background: 'var(--goobs-dark-surface)',
          text: 'var(--goobs-light-border)',
          secondaryText: 'var(--goobs-dark-text-muted)',
          primary: 'var(--goobs-info)',
          // dark-danger-text: #f87171 is 5.29:1 on #1E293B; the bare #ef4444
          // (used on the near-black sacred card) is only 3.89:1 here.
          danger: 'var(--goobs-dark-danger-text)',
        }
      case 'sacred':
        return {
          background: 'var(--goobs-black-a90)',
          text: 'var(--goobs-dark-warn-text)',
          secondaryText: '#D97706',
          primary: 'var(--goobs-gold)',
          danger: 'var(--goobs-danger)',
        }
      default: // light
        return {
          background: 'var(--goobs-light-surface)',
          text: 'var(--goobs-light-text-secondary)',
          secondaryText: '#6B7280',
          primary: 'var(--goobs-info)',
          // light-danger-text: #b91c1c is 6.47:1 on #FFFFFF; #ef4444 is 3.76:1.
          danger: 'var(--goobs-light-danger-text)',
        }
    }
  }

  const themeConfig = getThemeColors(theme)

  // Extract all renderable fields from columns
  // This handles both creationField columns AND composite field columns
  const renderableFields = useMemo((): RenderableField[] => {
    const fields: RenderableField[] = []

    columns.forEach(col => {
      // Check if column has creationField (traditional approach)
      if (col.creationField) {
        fields.push({
          field: col.field,
          label: col.headerName,
          type: col.creationField.type || 'text',
          required: col.creationField.required,
          placeholder: col.creationField.placeholder,
          helperText: col.creationField.helperText,
          options: col.creationField.options,
          min: col.creationField.min,
          max: col.creationField.max,
          step: col.creationField.step,
          minRows: (col.creationField as { minRows?: number }).minRows,
          validation: col.creationField.validation,
        })
      }
      // Check if column has composite fields (type is an array)
      else if (isCompositeFieldArray(col.type)) {
        col.type.forEach(compositeField => {
          fields.push({
            field: compositeField.field,
            label: compositeField.label,
            type: compositeField.type || 'text',
            required: compositeField.required,
            placeholder: compositeField.placeholder,
            helperText: compositeField.helperText,
            options: compositeField.options,
            min: compositeField.min,
            max: compositeField.max,
            step: compositeField.step,
            minRows: compositeField.minRows,
            validation: compositeField.validation,
          })
        })
      }
    })

    return fields
  }, [columns])

  // Handle field change - just pass through to parent
  const handleFieldChange = useCallback(
    (field: string, value: unknown) => {
      onCreationFieldChange(field, value)
    },
    [onCreationFieldChange]
  )

  // Handle save
  const handleSave = useCallback(async () => {
    setIsSubmitting(true)
    try {
      await onSave()
    } catch (error) {
      console.error('Error saving card:', error)
    } finally {
      setIsSubmitting(false)
    }
  }, [onSave])

  // Render field input based on type
  const renderField = (fieldDef: RenderableField) => {
    const value = creationRowData[fieldDef.field]
    const error = creationRowErrors[fieldDef.field]

    const fieldStyles = {
      theme: theme,
      width: '100%',
      error: !!error,
    }

    // Handle searchable dropdown
    if (fieldDef.type === 'searchableDropdown' && fieldDef.options) {
      return (
        <SearchableDropdown
          label=""
          defaultValue={value ? String(value) : ''}
          onChange={selected =>
            handleFieldChange(fieldDef.field, selected?.value || '')
          }
          options={fieldDef.options.map(opt => ({
            value: String(opt.value),
            ...(opt._id && { _id: opt._id }),
          }))}
          placeholder={
            fieldDef.placeholder || fieldDef.helperText || 'Select...'
          }
          // Name the combobox trigger itself (the visible <label> names the
          // wrapping role="group", not the control) — WCAG 1.3.1 / 4.1.2.
          ariaLabel={fieldDef.label}
          styles={fieldStyles}
        />
      )
    }

    // Handle multiselect
    if (fieldDef.type === 'multiselect' && fieldDef.options) {
      return (
        <MultiSelectChip
          label=""
          defaultSelected={Array.isArray(value) ? value : []}
          onChange={selectedIds =>
            handleFieldChange(fieldDef.field, selectedIds)
          }
          options={fieldDef.options.map(opt => ({
            value: String(opt.value),
            _id: resolveOptionId(opt),
          }))}
          helperText={
            fieldDef.placeholder || fieldDef.helperText || 'Select...'
          }
          ariaLabel={fieldDef.label}
          styles={{
            ...fieldStyles,
            width: '100%',
          }}
        />
      )
    }

    // Handle date field
    if (fieldDef.type === 'date') {
      return (
        <DateField
          value={value ? new Date(String(value)) : null}
          onChange={date => {
            const dateValue = date ? date.toISOString().split('T')[0] : ''
            handleFieldChange(fieldDef.field, dateValue)
          }}
          {...(fieldDef.helperText && { helperText: fieldDef.helperText })}
          ariaLabel={fieldDef.label}
          styles={fieldStyles}
        />
      )
    }

    // Handle monthYear field
    if (fieldDef.type === 'monthYear') {
      return (
        <DateField
          value={value ? new Date(String(value)) : null}
          onChange={date => {
            const dateValue = date ? date.toISOString().split('T')[0] : ''
            handleFieldChange(fieldDef.field, dateValue)
          }}
          variant="month-year"
          {...(fieldDef.helperText && { helperText: fieldDef.helperText })}
          ariaLabel={fieldDef.label}
          styles={fieldStyles}
        />
      )
    }

    // Handle time field
    if (fieldDef.type === 'time') {
      const timeValue = (() => {
        if (!value) return null
        const timeStr = String(value)
        const [hours, minutes] = timeStr.split(':').map(Number)
        if (isNaN(hours!) || isNaN(minutes!)) return null
        const date = new Date()
        date.setHours(hours!, minutes!, 0, 0)
        return date
      })()
      return (
        <TimeField
          // label="" suppresses TimeField's built-in "Time" label (the field
          // name already shows in the sibling <label> naming the role="group"),
          // so ariaLabel becomes the input's accessible name instead of being
          // ignored in favour of a visible label (WCAG 1.3.1 / 4.1.2).
          label=""
          value={timeValue}
          onChange={(newTime: Date | null) => {
            if (!newTime) {
              handleFieldChange(fieldDef.field, '')
              return
            }
            const hours = String(newTime.getHours()).padStart(2, '0')
            const minutes = String(newTime.getMinutes()).padStart(2, '0')
            handleFieldChange(fieldDef.field, `${hours}:${minutes}`)
          }}
          {...(fieldDef.helperText && { helperText: fieldDef.helperText })}
          ariaLabel={fieldDef.label}
          styles={fieldStyles}
        />
      )
    }

    // Handle internal increment (number field)
    if (fieldDef.type === 'internalIncrement') {
      return (
        <InternalIncrement
          value={String(Number(value) || 0)}
          onChange={newValue => {
            const numericValue =
              typeof newValue === 'number'
                ? newValue
                : parseInt(String(newValue), 10) || 0
            handleFieldChange(fieldDef.field, numericValue)
          }}
          {...(fieldDef.min !== undefined && { min: fieldDef.min })}
          {...(fieldDef.max !== undefined && { max: fieldDef.max })}
          ariaLabel={fieldDef.label}
          styles={fieldStyles}
        />
      )
    }

    // Handle regular dropdown
    if (fieldDef.type === 'dropdown' && fieldDef.options) {
      return (
        <SearchableDropdown
          label=""
          defaultValue={value ? String(value) : ''}
          onChange={selected =>
            handleFieldChange(fieldDef.field, selected?.value || '')
          }
          options={fieldDef.options.map(opt => ({
            value: String(opt.value),
            ...(opt._id && { _id: opt._id }),
          }))}
          placeholder={
            fieldDef.placeholder || fieldDef.helperText || 'Select...'
          }
          // Name the combobox trigger itself (the visible <label> names the
          // wrapping role="group", not the control) — WCAG 1.3.1 / 4.1.2.
          ariaLabel={fieldDef.label}
          styles={fieldStyles}
        />
      )
    }

    // Handle phone number field
    if (fieldDef.type === 'phoneNumber') {
      return (
        <PhoneNumberField
          value={String(value || '')}
          onChange={phoneValue => {
            handleFieldChange(fieldDef.field, phoneValue)
          }}
          // The field's visible <label> names the wrapping role="group" but not
          // the input itself; give the input its own programmatic name (WCAG
          // 1.3.1 / 4.1.2). PhoneNumberField forwards ariaLabel to the <input>.
          ariaLabel={fieldDef.label}
          styles={fieldStyles}
        />
      )
    }

    // Handle simple editor
    if (fieldDef.type === 'simpleeditor') {
      return (
        <ComplexTextEditor
          value={String(value || '')}
          onChange={(textValue: string) => {
            handleFieldChange(fieldDef.field, textValue)
          }}
          editorType="simple"
          minRows={fieldDef.minRows || 4}
          styles={{
            theme: fieldStyles.theme,
            width: '100%',
          }}
        />
      )
    }

    // Default text input
    return (
      <TextField
        value={String(value || '')}
        onChange={textValue => {
          handleFieldChange(fieldDef.field, textValue)
        }}
        placeholder={
          fieldDef.placeholder ||
          fieldDef.helperText ||
          `Enter ${fieldDef.label}`
        }
        // Name the input itself (the visible <label> names the wrapping
        // role="group", not the control) — WCAG 1.3.1 / 4.1.2. TextField
        // forwards ariaLabel to the <input>.
        ariaLabel={fieldDef.label}
        styles={fieldStyles}
      />
    )
  }

  const cardStyles = {
    card: {
      backgroundColor: themeConfig.background,
      borderRadius: '0.5rem',
      padding: '1rem',
      marginBottom: '0.75rem',
      border: `2px dashed ${themeConfig.primary}`,
    },
    header: {
      fontSize: '1rem',
      fontWeight: 600,
      marginBottom: '1rem',
      color: themeConfig.text,
    },
    fieldContainer: {
      marginBottom: '1rem',
    },
    label: {
      fontSize: '0.875rem',
      fontWeight: 500,
      color: themeConfig.secondaryText,
      marginBottom: '0.25rem',
      display: 'flex',
      alignItems: 'center',
      gap: '0.25rem',
    },
    required: {
      color: themeConfig.danger,
      fontSize: '0.875rem',
    },
    error: {
      fontSize: '0.75rem',
      color: themeConfig.danger,
      marginTop: '0.25rem',
    },
    buttonContainer: {
      display: 'flex',
      gap: '0.75rem',
      marginTop: '1.5rem',
      justifyContent: 'space-between',
    },
  }

  return (
    <div
      style={cardStyles.card}
      // Mobile equivalent of the desktop CreationRow's `data-creation-row`.
      // Tests can wait for `[data-creation-card="true"]` and then submit
      // via `[data-action="save-creation"]` regardless of viewport.
      data-creation-card="true"
      role="form"
      aria-label="Add new item"
    >
      <div style={cardStyles.header}>Add New Item</div>

      {renderableFields.map(fieldDef => {
        // Ties the visible <label> to the goobs field control it names: the
        // wrapper is a labelled group (aria-labelledby → the label's id), which
        // gives the control an accessible name across every field type without
        // per-component wiring. The label is a valid aria-labelledby target once
        // it carries this id (the form-label-not-associated escape hatch).
        const labelId = `${labelIdBase}-${fieldDef.field}`
        return (
          <div
            key={fieldDef.field}
            style={cardStyles.fieldContainer}
            // Per-field wrapper carries the field key so tests can
            // target a specific input as
            // `[data-creation-card] [data-field-name="email"] input`.
            {...columnCellIdentity(fieldDef.field)}
            role="group"
            aria-labelledby={labelId}
          >
            <label id={labelId} style={cardStyles.label}>
              {fieldDef.label}
              {fieldDef.required && <span style={cardStyles.required}>*</span>}
            </label>
            {renderField(fieldDef)}
            {creationRowErrors[fieldDef.field] && (
              <div style={cardStyles.error} role="alert">
                {creationRowErrors[fieldDef.field]}
              </div>
            )}
          </div>
        )
      })}

      <div style={cardStyles.buttonContainer}>
        <Button
          text={isSubmitting ? 'Saving...' : 'Save'}
          onClick={handleSave}
          disabled={isSubmitting}
          action="save-creation"
          styles={{
            theme: theme,
            width: '48%',
            height: '44px',
          }}
        />
        <Button
          text="Cancel"
          onClick={onCancel}
          disabled={isSubmitting}
          action="cancel-creation"
          styles={{
            theme: theme,
            width: '48%',
            height: '44px',
            ...(theme === 'sacred' && {
              backgroundColor: 'var(--goobs-gold-a20)',
              borderColor: 'var(--goobs-gold)',
            }),
          }}
        />
      </div>
    </div>
  )
}

export default AddCard

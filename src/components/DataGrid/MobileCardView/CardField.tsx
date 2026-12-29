'use client'

import React, { useCallback, useId, useRef, useEffect } from 'react'
import MultiSelectChip from '../../Field/Dropdown/MultiSelect'
import type { ColumnDef } from '../types'
import { resolveOptionId } from '../../Field/Dropdown/optionId'
import {
  DATE_INPUT_MAX,
  formatDateForInput,
  readStoredDate,
  useDateInputText,
} from '../../Field/Date/dateInput'
import cssStyles from '../DataGrid.module.css'

interface CardFieldProps {
  column: ColumnDef
  value: unknown
  row?: any // Add row prop to pass full row data for renderCell
  rowId: string
  isEditing: boolean
  editingValue: string
  onCellSave?:
    ((rowId: string, field: string, value: string) => void) | undefined
  onCellCancel: () => void
  onEditingValueChange: (value: string) => void
  styles?:
    | {
        theme?: 'light' | 'dark' | 'sacred'
        backgroundColor?: string
        borderColor?: string
        borderRadius?: string
      }
    | undefined
}

/** The card's own date input: a half-typed year stays in it, unreported. */
function CardDateInput({
  id,
  inputRef,
  value,
  onChange,
  onKeyDown,
}: {
  id: string
  inputRef: React.RefObject<HTMLInputElement>
  value: Date | null
  onChange: (date: Date | null) => void
  onKeyDown: (event: React.KeyboardEvent) => void
}) {
  const { text, change, leave, keyDown } = useDateInputText(value, onChange)
  return (
    <input
      id={id}
      ref={inputRef}
      type="date"
      max={DATE_INPUT_MAX}
      value={text}
      onChange={e => change(e.target.value, e.nativeEvent)}
      onBlur={leave}
      onKeyDown={event => {
        keyDown(event)
        if (!event.defaultPrevented) onKeyDown(event)
      }}
      className={cssStyles.fieldInput}
    />
  )
}

function CardField({
  column,
  value,
  row,
  rowId,
  isEditing,
  editingValue,
  onCellSave,
  onCellCancel,
  onEditingValueChange,
  styles,
}: CardFieldProps) {
  const inputRef = useRef<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >(null)
  // Stable id linking the visible <label> to the native edit control so the
  // input has a programmatic accessible name (WCAG 1.3.1 / 4.1.2).
  const inputId = useId()

  const theme = styles?.theme || 'sacred'

  // Focus input when entering edit mode
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      if ('select' in inputRef.current) {
        inputRef.current.select()
      }
    }
  }, [isEditing])

  // Format value for display
  const formatValue = useCallback(
    (val: unknown): string | React.ReactNode => {
      // If column has a renderCell function and we have full row data, use it
      if (column.renderCell && row) {
        const result = column.renderCell({
          row: row,
          value: val,
        } as any)
        return result || '—'
      }

      if (val == null || val === '') return '—'

      // Handle dropdown fields - show label instead of value
      if (column.type === 'dropdown' && column.dropdownOptions) {
        const option = column.dropdownOptions.find(
          opt => String(opt.value) === String(val)
        )
        if (option) {
          // Use value for display
          return String(option.value)
        }
      }

      // Handle array values for multiselect fields
      if (Array.isArray(val)) {
        if (val.length === 0) return '—'
        return val.map(v => `{{${v}}}`).join(', ')
      }

      if (column.type === 'currency') {
        const num = typeof val === 'number' ? val : parseFloat(String(val))
        if (!isNaN(num)) {
          return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
          }).format(num)
        }
      }

      if (typeof val === 'boolean') {
        return val ? 'Yes' : 'No'
      }

      return String(val)
    },
    [column, row]
  )

  // Handle save - need to handle multiselect differently
  const handleSave = useCallback(() => {
    if (column.creationField?.type === 'multiselect') {
      // For multiselect, parse the editingValue as JSON array
      try {
        const arrayValue = JSON.parse(editingValue)
        onCellSave?.(rowId, column.field, arrayValue as any)
      } catch {
        // If parsing fails, treat as empty array
        onCellSave?.(rowId, column.field, [] as any)
      }
    } else {
      onCellSave?.(rowId, column.field, editingValue)
    }
  }, [
    rowId,
    column.field,
    editingValue,
    onCellSave,
    column.creationField?.type,
  ])

  // Handle key events
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        handleSave()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        onCellCancel()
      }
    },
    [handleSave, onCellCancel]
  )

  // Render input based on column type
  const renderInput = () => {
    // Handle multiselect for inline editing
    if (
      column.creationField?.type === 'multiselect' &&
      column.creationField.options
    ) {
      let currentValues: string[] = []
      try {
        currentValues = Array.isArray(value) ? value : JSON.parse(editingValue)
      } catch {
        currentValues = Array.isArray(value) ? value : []
      }

      return (
        <MultiSelectChip
          label=""
          defaultSelected={currentValues}
          onChange={selectedIds => {
            // Convert array to JSON string for editingValue compatibility
            onEditingValueChange(JSON.stringify(selectedIds))
          }}
          options={column.creationField.options.map(opt => ({
            value: String(opt.value),
            _id: resolveOptionId(opt),
          }))}
          helperText="Select variables..."
          // The visible <label htmlFor={inputId}> associates with the native
          // inputs below, not this goobs combobox, so name it directly with the
          // column header (WCAG 1.3.1 / 4.1.2).
          ariaLabel={column.headerName}
          styles={{
            theme: theme,
            width: '100%',
          }}
        />
      )
    }

    if (column.type === 'dropdown' && column.dropdownOptions) {
      return (
        <select
          id={inputId}
          ref={inputRef as React.RefObject<HTMLSelectElement>}
          value={editingValue}
          onChange={e => onEditingValueChange(e.target.value)}
          onKeyDown={handleKeyDown}
          className={cssStyles.fieldInput}
        >
          <option value="">Select...</option>
          {column.dropdownOptions.map(option => (
            <option key={option.value} value={option.value}>
              {option.value}
            </option>
          ))}
        </select>
      )
    }

    // Handle date field
    if (column.type === 'date') {
      return (
        <CardDateInput
          id={inputId}
          inputRef={inputRef as React.RefObject<HTMLInputElement>}
          // A card reads midnight UTC as the day it names, as it always has.
          value={readStoredDate(
            editingValue.replace(/T00:00(:00(\.0+)?)?Z$/, '')
          )}
          onChange={date => onEditingValueChange(formatDateForInput(date))}
          onKeyDown={handleKeyDown}
        />
      )
    }

    const inputType = column.type === 'currency' ? 'number' : 'text'

    return (
      <input
        id={inputId}
        ref={inputRef as React.RefObject<HTMLInputElement>}
        type={inputType}
        value={editingValue}
        onChange={e => onEditingValueChange(e.target.value)}
        onKeyDown={handleKeyDown}
        className={cssStyles.fieldInput}
      />
    )
  }

  return (
    // role="gridcell": each field is a cell of its owning card row so the
    // mobile card grid has a valid grid → row → gridcell ownership chain
    // (WCAG 1.3.1). Without it every role="row" card owned zero cells
    // (axe aria-required-children). The intervening `.fields` wrapper is a
    // roleless generic container, so the card (role="row") still owns these
    // gridcells.
    <div className={cssStyles.field} data-field={column.field} role="gridcell">
      <label className={cssStyles.fieldLabel} htmlFor={inputId}>
        {column.headerName}
      </label>
      {isEditing ? (
        <div className={cssStyles.fieldEditContainer}>
          {renderInput()}
          <button
            type="button"
            aria-label={`Save ${column.headerName}`}
            data-action="save"
            className={`${cssStyles.fieldBtn} ${cssStyles.fieldBtnSave}`}
            onClick={e => {
              e.stopPropagation()
              handleSave()
            }}
          >
            <span aria-hidden="true">✓</span>
          </button>
          <button
            type="button"
            aria-label={`Cancel editing ${column.headerName}`}
            data-action="cancel"
            className={`${cssStyles.fieldBtn} ${cssStyles.fieldBtnCancel}`}
            onClick={e => {
              e.stopPropagation()
              onCellCancel()
            }}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      ) : (
        <div className={cssStyles.fieldValue} data-field-value="true">
          {column.renderCell && row ? formatValue(row) : formatValue(value)}
        </div>
      )}
    </div>
  )
}

export default CardField

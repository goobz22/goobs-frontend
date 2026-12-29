'use client'

import React, { useCallback, useRef, useState, useEffect } from 'react'
import type { ColumnDef } from '../types'
import {
  DEFAULT_MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  clampColumnWidth,
  getColumnWidth,
  resolveColumnResizeBounds,
} from './columnResizeBounds'

interface UseColumnResizeProps {
  columns: ColumnDef[]
  onColumnResize?: (columnField: string, newWidth: number) => void
}

/**
 * Overlay the user's resized widths on the LIVE columns.
 *
 * The grid used to copy `columns` into state and replace that copy only when
 * field / width / headerName changed. `renderCell` is a new function whenever
 * the caller closes over a newer list, so that copy kept the first render's
 * function for the life of the grid (W-769). Widths live in state. Everything
 * else, including `renderCell`, comes from the prop on every render.
 */
export function applyResizedWidths<T extends ColumnDef>(
  columns: readonly T[],
  resizedWidths: Readonly<Record<string, number>>
): T[] {
  return columns.map(col => {
    const width = resizedWidths[col.field]
    if (width == null) return col
    return { ...col, width, computedWidth: width }
  })
}

export function useColumnResize({
  columns,
  onColumnResize,
}: UseColumnResizeProps) {
  const [isResizing, setIsResizing] = useState(false)
  const [resizingColumn, setResizingColumn] = useState<string | null>(null)
  const [startX, setStartX] = useState(0)
  const [startWidth, setStartWidth] = useState(0)
  const [resizedWidths, setResizedWidths] = useState<Record<string, number>>({})
  const updatedColumns = applyResizedWidths(columns, resizedWidths)
  const resizingElementRef = useRef<HTMLElement | null>(null)
  /**
   * The drag under way: the width it reached (null before the first move), and
   * what a cancelled one puts back, which for a column nobody resized is no
   * width at all: the browser sized it.
   */
  const dragRef = useRef<{
    width: number | null
    resized: number | undefined
    inline: { width: string; minWidth: string; maxWidth: string }
  }>({
    width: null,
    resized: undefined,
    inline: { width: '', minWidth: '', maxWidth: '' },
  })
  /** The pointer that started the drag; a second finger must not steer it. */
  const activePointerRef = useRef<number | null>(null)
  /**
   * Bounds of the column being dragged, resolved once at pointerdown so the
   * pointermove handler can clamp without depending on (and re-subscribing to)
   * the columns array on every frame.
   */
  const resizeBoundsRef = useRef<{ min: number; max: number }>({
    min: MIN_COLUMN_WIDTH,
    max: DEFAULT_MAX_COLUMN_WIDTH,
  })

  const handlePointerDown = useCallback(
    (e: React.PointerEvent, columnField: string) => {
      e.stopPropagation()
      // The main button only: a context menu can swallow another one's release.
      // One drag at a time: a second finger on another handle changes nothing.
      if (e.button !== 0 || activePointerRef.current !== null) return

      const column = updatedColumns.find(col => col.field === columnField)
      if (!column) return

      // Find the column header element for direct DOM manipulation
      const headerElement = (e.target as HTMLElement).closest('th')
      resizingElementRef.current = headerElement

      const { width, minWidth, maxWidth } = headerElement?.style ?? {
        width: '',
        minWidth: '',
        maxWidth: '',
      }
      dragRef.current = {
        width: null,
        resized: resizedWidths[columnField],
        inline: { width, minWidth, maxWidth },
      }
      activePointerRef.current = e.pointerId
      setIsResizing(true)
      setResizingColumn(columnField)
      setStartX(e.clientX)
      setStartWidth(getColumnWidth(column))
      resizeBoundsRef.current = resolveColumnResizeBounds(column)
    },
    [updatedColumns, resizedWidths]
  )

  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!isResizing || !resizingColumn) return
      if (e.pointerId !== activePointerRef.current) return

      const deltaX = e.clientX - startX
      // Clamp to the bounds resolved at pointerdown — the same range the resize
      // separator publishes as aria-valuemin/aria-valuemax. Inlining a floor
      // here (it used to be a bare `Math.max(50, …)`) is what lets the
      // announced range drift away from the enforced one. The bounds are read
      // from a ref rather than from `updatedColumns` so this callback's
      // identity stays stable for the whole drag — depending on the columns
      // would re-register the document listeners on every pointermove.
      const bounds = resizeBoundsRef.current
      const newWidth = Math.min(
        Math.max(startWidth + deltaX, bounds.min),
        bounds.max
      )

      dragRef.current.width = newWidth

      // Update DOM directly for immediate visual feedback
      if (resizingElementRef.current) {
        resizingElementRef.current.style.width = `${newWidth}px`
        resizingElementRef.current.style.minWidth = `${newWidth}px`
        resizingElementRef.current.style.maxWidth = `${newWidth}px`
      }

      // Also update the state for consistency (but this might be batched)
      setResizedWidths(prev =>
        prev[resizingColumn] === newWidth
          ? prev
          : { ...prev, [resizingColumn]: newWidth }
      )
    },
    [isResizing, resizingColumn, startX, startWidth]
  )

  // Ends the drag, for `pointerup` and for `pointercancel`: a drag the system
  // took over (a gesture, a call) puts the width back and reports nothing.
  const handlePointerUp = useCallback(
    (e: PointerEvent) => {
      if (!isResizing || !resizingColumn) return
      if (e.pointerId !== activePointerRef.current) return

      const { width, resized, inline } = dragRef.current
      if (e.type === 'pointercancel') {
        if (resizingElementRef.current)
          Object.assign(resizingElementRef.current.style, inline)
        setResizedWidths(({ [resizingColumn]: _dragged, ...others }) =>
          resized === undefined
            ? others
            : { ...others, [resizingColumn]: resized }
        )
      } else if (width !== null) {
        onColumnResize?.(resizingColumn, width)
      }

      // Reset resize state
      setIsResizing(false)
      setResizingColumn(null)
      setStartX(0)
      setStartWidth(0)
      resizingElementRef.current = null
      activePointerRef.current = null
    },
    [isResizing, resizingColumn, onColumnResize]
  )

  // Set up document pointer event listeners
  useEffect(() => {
    if (isResizing) {
      document.addEventListener('pointermove', handlePointerMove)
      document.addEventListener('pointerup', handlePointerUp)
      document.addEventListener('pointercancel', handlePointerUp)
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    }

    return () => {
      document.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerup', handlePointerUp)
      document.removeEventListener('pointercancel', handlePointerUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [isResizing, handlePointerMove, handlePointerUp])

  const getResizeHandleProps = useCallback(
    (columnField: string) => ({
      // Pointer events cover mouse, pen and touch alike; a mouse-only drag left
      // the handle dead under a finger. `touch-action: none` is in the CSS.
      onPointerDown: (e: React.PointerEvent) =>
        handlePointerDown(e, columnField),
      // Keeps the press from selecting text or dragging the header cell.
      onMouseDown: (e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
      },
      style: {
        position: 'absolute' as const,
        right: '-4px',
        top: '0',
        width: '8px',
        height: '100%',
        cursor: 'col-resize',
        backgroundColor: 'transparent',
        zIndex: 10,
        borderRight: '2px solid transparent',
        transition: isResizing ? 'none' : 'all 0.2s ease', // Disable transition during resize
      },
    }),
    [handlePointerDown, isResizing]
  )

  /**
   * Keyboard-operable resize (WCAG 2.1.1). The drag handle was pointer-only;
   * this adjusts a column's width by `delta` px — clamped through the SAME
   * `clampColumnWidth` bounds the mouse path uses and the separator publishes
   * as `aria-valuemin`/`aria-valuemax` — and notifies the parent via
   * `onColumnResize`, so the resize `role="separator"` handle can be driven
   * with Arrow/Home/End/Enter. The new width flows to the header through
   * `computedWidth` (rendered as the `--dg-col-width` CSS variable), matching
   * the mouse path.
   */
  const resizeColumnBy = useCallback(
    (columnField: string, delta: number) => {
      const column = updatedColumns.find(col => col.field === columnField)
      if (!column) return
      const newWidth = clampColumnWidth(column, getColumnWidth(column) + delta)
      setResizedWidths(prev =>
        prev[columnField] === newWidth
          ? prev
          : { ...prev, [columnField]: newWidth }
      )
      onColumnResize?.(columnField, newWidth)
    },
    [updatedColumns, onColumnResize]
  )

  return {
    updatedColumns,
    isResizing,
    resizingColumn,
    getResizeHandleProps,
    resizeColumnBy,
  }
}

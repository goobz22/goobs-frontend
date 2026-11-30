'use client'

import React, { useState, useEffect, useRef, useId } from 'react'
import ReactDOM from 'react-dom'
import cssStyles from './SearchableHistory.module.css'
import ArrowDropDownIcon from '../../../Icons/ArrowDropDown'
import SearchIcon from '../../../Icons/Search'
import HistoryIcon from '../../../Icons/History'
import {
  useEscape,
  useArrowKeyNav,
  getRequiredProps,
  type FieldStyleOverrides,
} from '../../Shell'
import { menuGeometry, type MenuGeometry } from '../menuGeometry'
import { fieldIdentity } from '../../Shell/identity'

export type NavigationItem = {
  id: string
  label: string
  route?: string
  category?: string
  description?: string
  icon?: React.ReactNode
  type?: 'navigation' | 'data' | 'action'
  metadata?: Record<string, any>
}

export type SearchableHistoryProps = {
  label?: string
  items: NavigationItem[]
  onSelect?: (item: NavigationItem) => void
  placeholder?: string
  helperText?: string
  styles?: FieldStyleOverrides
  maxHistoryItems?: number
  /**
   * Opt-in, caller-namespaced persistence key. Only item IDs are stored; omit
   * this prop to keep history in memory for the current component lifetime.
   */
  storageKey?: string
  /** Stable test selector — emitted as `data-field` on the container. */
  dataField?: string
  /** Stable test selector — emitted as `data-field-name` on the container. */
  dataFieldName?: string
  /**
   * Entity field key. Emitted as `data-field-name` (unless `dataFieldName`
   * is set explicitly). NOTE: this is a navigation/search widget — selecting
   * an item fires `onSelect` to navigate, it does NOT hold a persisted form
   * value. There is therefore intentionally NO Tier-1 `useFieldBinding` value
   * wiring here; `name` only supplies the stable test anchor.
   */
  name?: string
}

const SearchableHistory: React.FC<SearchableHistoryProps> = ({
  label,
  items = [],
  onSelect,
  placeholder = 'Search navigation...',
  helperText,
  styles,
  maxHistoryItems = 10,
  storageKey,
  dataField,
  dataFieldName,
  name,
}) => {
  // Stable, SSR-safe ids for label↔input + listbox ARIA wiring.
  const reactId = useId()
  const inputId = `searchable-history-${reactId}`
  const listboxId = `${inputId}-listbox`
  const helperId = `${inputId}-helper`
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedItem, setSelectedItem] = useState<NavigationItem | null>(null)
  // Persistence is explicit and stores opaque IDs only. Navigation routes,
  // labels and metadata may contain tenant/user context and never cross into
  // browser storage through this component.
  const [historyIds, setHistoryIds] = useState<string[]>(() => {
    if (typeof window === 'undefined' || !storageKey) return []
    try {
      const parsed: unknown = JSON.parse(
        localStorage.getItem(storageKey) ?? '[]'
      )
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : []
    } catch {
      return []
    }
  })
  const history = historyIds.flatMap(id => {
    const item = items.find(candidate => candidate.id === id)
    return item ? [item] : []
  })
  const [activeTab, setActiveTab] = useState<'overview' | 'history'>('overview')
  // Roving highlight for the listbox: index into the FLAT visible-option list
  // (`visibleItems` below), or -1 when nothing is highlighted. Drives
  // aria-activedescendant + the option's data-active highlight so keyboard
  // users can navigate the combobox+listbox with the Arrow keys (WCAG 2.1.1).
  const [activeIndex, setActiveIndex] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const searchBoxRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [dropdownPosition, setDropdownPosition] = useState<MenuGeometry>({
    top: 0,
    left: 0,
    width: 0,
    maxHeight: 300,
  })

  // Anchor the portalled menu to the search box — recomputed on open and on
  // scroll/resize (rather than closing on any scroll) so it stays interactable
  // for keyboard users, assistive tech, and automated tests that scroll an
  // option into view.
  const computeMenuPosition = React.useCallback(() => {
    const anchor = searchBoxRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    setDropdownPosition(
      menuGeometry(
        rect,
        {
          width: window.innerWidth,
          height: window.innerHeight,
        },
        300
      )
    )
  }, [])

  // The active theme drives the [data-theme] attribute on the container +
  // portalled menu; CSS switches all colors off of it. Defaults to sacred —
  // matching the deleted getFormFieldTheme default.
  const theme = styles?.theme ?? 'sacred'

  // Error state — was the deleted getSharedFormFieldStyles isError branch.
  // When set, the container + portalled menu redden their label / footer /
  // borders via the [data-error] CSS overrides.
  const isError = styles?.helperTextType === 'error'

  // Caller-supplied layout overrides (width / margins) are the only inline
  // styles left on the container — everything else moved to CSS.
  const containerStyleOverrides: React.CSSProperties = {}
  if (styles?.width) containerStyleOverrides.width = styles.width
  if (styles?.marginTop) containerStyleOverrides.marginTop = styles.marginTop
  if (styles?.marginBottom) {
    containerStyleOverrides.marginBottom = styles.marginBottom
  }
  if (styles?.marginLeft) containerStyleOverrides.marginLeft = styles.marginLeft
  if (styles?.marginRight) {
    containerStyleOverrides.marginRight = styles.marginRight
  }

  // Save the ID-only history when the caller explicitly opted into storage.
  useEffect(() => {
    if (typeof window === 'undefined' || !storageKey) return
    try {
      if (historyIds.length > 0)
        localStorage.setItem(storageKey, JSON.stringify(historyIds))
      else localStorage.removeItem(storageKey)
    } catch {
      // Storage can be unavailable (privacy mode, quota, policy). History is
      // an enhancement and must never break navigation.
    }
  }, [historyIds, storageKey])

  // Close dropdown when clicking outside or scrolling
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node
      // Check if click is outside both the container AND the dropdown portal
      const clickedOutsideContainer =
        containerRef.current && !containerRef.current.contains(target)
      const clickedOutsideDropdown =
        dropdownRef.current && !dropdownRef.current.contains(target)

      if (clickedOutsideContainer && clickedOutsideDropdown) {
        setIsOpen(false)
      }
    }

    const handleReposition = (event: Event) => {
      // Scrolling inside the menu itself just moves the list — leave it open.
      if (
        event.type === 'scroll' &&
        dropdownRef.current &&
        dropdownRef.current.contains(event.target as Node)
      ) {
        return
      }
      const rect = searchBoxRef.current?.getBoundingClientRect()
      // Close only once the anchor has scrolled fully out of the viewport.
      if (rect && (rect.bottom < 0 || rect.top > window.innerHeight)) {
        setIsOpen(false)
        return
      }
      computeMenuPosition()
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      // Capture phase catches scroll on any scrollable ancestor.
      window.addEventListener('scroll', handleReposition, true)
      window.addEventListener('resize', handleReposition)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('scroll', handleReposition, true)
      window.removeEventListener('resize', handleReposition)
    }
  }, [isOpen, computeMenuPosition])

  // Position the menu when it opens.
  useEffect(() => {
    if (isOpen) computeMenuPosition()
  }, [isOpen, computeMenuPosition])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value)
    if (!isOpen) {
      setIsOpen(true)
    }
    // A new filter changes the visible-option list — drop the stale highlight.
    setActiveIndex(-1)
    // Stay on current tab when typing
  }

  const handleInputFocus = () => {
    setIsOpen(true)
    setActiveTab('overview')
    setActiveIndex(-1)
  }

  const handleItemSelect = (item: NavigationItem) => {
    setSelectedItem(item)
    setSearchTerm(item.label)
    setIsOpen(false)
    setActiveIndex(-1)

    // Add to history
    setHistoryIds(previous => {
      const filtered = previous.filter(id => id !== item.id)
      return [item.id, ...filtered].slice(0, maxHistoryItems)
    })

    onSelect?.(item)
  }

  const clearHistory = () => {
    setHistoryIds([])
    setActiveIndex(-1)
    if (storageKey) {
      try {
        localStorage.removeItem(storageKey)
      } catch {
        // See persistence effect: storage is optional.
      }
    }
  }

  // Filter items based on search term
  const filteredItems = items.filter(item => {
    if (!searchTerm) return true
    const term = searchTerm.toLowerCase()
    return (
      item.label.toLowerCase().includes(term) ||
      item.category?.toLowerCase().includes(term) ||
      item.description?.toLowerCase().includes(term)
    )
  })

  // Flat, render-order list of the options CURRENTLY visible in the open tab —
  // the sequence the Arrow keys walk. It MUST match the JSX below exactly: the
  // overview groups filteredItems by the fixed category order, the history tab
  // lists `history`. `indexOfId` maps an option back to its flat index so
  // renderItem can highlight the active one without re-deriving position.
  const visibleItems: NavigationItem[] =
    activeTab === 'overview'
      ? ['Workspace', 'Space', 'View'].flatMap(category =>
          filteredItems.filter(item => item.category === category)
        )
      : history
  const indexOfId = new Map(visibleItems.map((item, i) => [item.id, i]))
  const optionDomId = (index: number) => `${inputId}-option-${index}`
  const activeOptionId =
    activeIndex >= 0 && visibleItems[activeIndex]
      ? optionDomId(activeIndex)
      : undefined

  // WAI-ARIA combobox 1.2 keyboard model: the handler is attached to the search
  // input (below) so options are navigable without moving DOM focus off the
  // input. ArrowUp/Down + Home/End rove the highlight; Enter selects the active
  // option. Shared with the four Dropdown listboxes via Field/Shell.
  const handleListKeyDown = useArrowKeyNav({
    count: visibleItems.length,
    activeIndex,
    onActiveIndexChange: setActiveIndex,
    onActivate: index => {
      const item = visibleItems[index]
      if (item) handleItemSelect(item)
    },
  })

  const renderItem = (item: NavigationItem) => {
    const flatIndex = indexOfId.get(item.id) ?? -1
    const isSelected = selectedItem?.id === item.id
    const isActive = flatIndex === activeIndex
    const itemClassNames = [cssStyles.item, isSelected && cssStyles.selected]
      .filter(Boolean)
      .join(' ')

    return (
      <div
        key={item.id}
        id={optionDomId(flatIndex)}
        // Real listbox-option semantics: the row is now a role="option" with
        // aria-selected, and data-active mirrors the Arrow-key highlight (also
        // set on hover so pointer + keyboard share one highlighted row).
        role="option"
        aria-selected={isSelected}
        {...(isActive && { 'data-active': 'true' })}
        className={itemClassNames}
        onClick={() => handleItemSelect(item)}
        onMouseEnter={() => setActiveIndex(flatIndex)}
      >
        <div className={cssStyles.itemLabel}>{item.label}</div>
        {item.description && (
          <div className={cssStyles.itemDescription}>{item.description}</div>
        )}
      </div>
    )
  }

  // Escape closes the dropdown when focus is anywhere in this
  // component's subtree (search input or the portalled menu).
  useEscape(isOpen, () => {
    setIsOpen(false)
    inputRef.current?.focus()
  })

  return (
    <div
      className={cssStyles.container}
      data-theme={theme}
      style={
        Object.keys(containerStyleOverrides).length > 0
          ? containerStyleOverrides
          : undefined
      }
      ref={containerRef}
      data-component="SearchableHistory"
      data-field={dataField}
      {...fieldIdentity(name, dataFieldName)}
      data-state={isOpen ? 'open' : undefined}
      {...(isError && { 'data-error': 'true' })}
    >
      {label && (
        <label htmlFor={inputId} className={cssStyles.label}>
          {label}
          {styles?.required && (
            <span className={cssStyles.requiredIndicator}>
              {styles?.requiredIndicatorText || ' *'}
            </span>
          )}
        </label>
      )}

      <div className={cssStyles.searchAnchor}>
        <div
          ref={searchBoxRef}
          className={cssStyles.searchBox}
          {...(isOpen && { 'data-state': 'open' })}
        >
          <SearchIcon
            styles={{ theme, size: 18 }}
            style={{ marginTop: '5px' }}
          />
          <input
            ref={inputRef}
            id={inputId}
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            aria-label={!label ? placeholder : undefined}
            aria-describedby={helperText ? helperId : undefined}
            // Error state (styles.helperTextType === 'error') is otherwise
            // conveyed only by the reddened border/label (colour-alone, WCAG
            // 1.4.1). aria-invalid exposes it programmatically so screen readers
            // announce the combobox as invalid (WCAG 3.3.1 / 4.1.2).
            aria-invalid={isError || undefined}
            data-action={isOpen ? 'close' : 'open'}
            data-subject={dataField}
            type="text"
            value={searchTerm}
            onChange={handleInputChange}
            onFocus={handleInputFocus}
            // Arrow keys navigate the listbox options (WCAG 2.1.1). When closed,
            // ArrowUp/Down opens the menu first (combobox 1.2); once open, the
            // shared roving handler owns Up/Down/Home/End + Enter-to-select.
            onKeyDown={event => {
              if (
                !isOpen &&
                (event.key === 'ArrowDown' || event.key === 'ArrowUp')
              ) {
                event.preventDefault()
                setIsOpen(true)
                setActiveTab('overview')
                setActiveIndex(-1)
                return
              }
              if (isOpen) handleListKeyDown(event)
            }}
            placeholder={placeholder}
            className={cssStyles.input}
            disabled={styles?.disabled}
            {...getRequiredProps(styles?.required)}
          />
          <button
            onClick={e => {
              e.preventDefault()
              e.stopPropagation()
              setIsOpen(!isOpen)
              if (!isOpen) {
                inputRef.current?.focus()
              }
            }}
            className={cssStyles.toggleButton}
            type="button"
            data-action={isOpen ? 'close' : 'open'}
            // This arrow is a secondary disclosure trigger for the same listbox
            // the combobox input owns. Its open/closed state was conveyed only by
            // the icon rotation (visual-only, WCAG 1.4.1 / 4.1.2) — aria-expanded
            // exposes it programmatically, aria-controls links it to the listbox
            // (both unconditional, matching the sibling combobox input above), and
            // aria-label gives the icon-only button an accessible name.
            aria-expanded={isOpen}
            aria-controls={listboxId}
            aria-label="Toggle options"
            disabled={styles?.disabled}
          >
            {/* Rotation lives on this wrapper (not an inline style on the icon)
                so the transition is a CSS rule the reduced-motion media query can
                neutralise (WCAG 2.3.3); the rotated end-state is kept as a static
                open/closed indicator. */}
            <span
              className={cssStyles.toggleArrow}
              {...(isOpen && { 'data-open': 'true' })}
            >
              <ArrowDropDownIcon styles={{ theme }} />
            </span>
          </button>
        </div>
        {isOpen &&
          typeof document !== 'undefined' &&
          ReactDOM.createPortal(
            <div
              ref={dropdownRef}
              id={listboxId}
              role="listbox"
              aria-labelledby={inputId}
              data-popover="searchable-history"
              data-subject={dataField}
              className={cssStyles.dropdown}
              data-theme={theme}
              {...(isError && { 'data-error': 'true' })}
              style={{
                // Runtime position from getBoundingClientRect — cannot be
                // expressed statically, stays inline per the CSS-module recipe.
                top:
                  dropdownPosition.top === undefined
                    ? undefined
                    : `${dropdownPosition.top}px`,
                bottom:
                  dropdownPosition.bottom === undefined
                    ? undefined
                    : `${dropdownPosition.bottom}px`,
                left: `${dropdownPosition.left}px`,
                width: `${dropdownPosition.width}px`,
                maxHeight: `${dropdownPosition.maxHeight}px`,
              }}
            >
              {/* Tabs for Overview, Search and History */}
              <div className={cssStyles.tabs}>
                <button
                  className={
                    activeTab === 'overview'
                      ? `${cssStyles.tab} ${cssStyles.active}`
                      : cssStyles.tab
                  }
                  onClick={e => {
                    e.stopPropagation()
                    e.preventDefault()
                    setActiveTab('overview')
                    setActiveIndex(-1)
                  }}
                  type="button"
                  data-action="select-tab"
                >
                  Overview
                </button>
                <button
                  className={
                    activeTab === 'history'
                      ? `${cssStyles.tab} ${cssStyles.tabHistory} ${cssStyles.active}`
                      : `${cssStyles.tab} ${cssStyles.tabHistory}`
                  }
                  onClick={e => {
                    e.stopPropagation()
                    e.preventDefault()
                    setActiveTab('history')
                    setActiveIndex(-1)
                  }}
                  type="button"
                  data-action="select-tab"
                >
                  <HistoryIcon styles={{ theme, size: 14 }} />
                  History
                </button>
              </div>

              {/* Content Area */}
              <div className={cssStyles.content}>
                {activeTab === 'overview' ? (
                  // Overview tab - show filtered items organized by category
                  <>
                    {['Workspace', 'Space', 'View'].map(category => {
                      const categoryItems = filteredItems.filter(
                        item => item.category === category
                      )
                      if (categoryItems.length === 0) return null

                      return (
                        <div key={category}>
                          <div className={cssStyles.categoryHeader}>
                            {category}s
                          </div>
                          {categoryItems.map(item => renderItem(item))}
                        </div>
                      )
                    })}
                    {filteredItems.length === 0 && (
                      <div className={cssStyles.emptyState}>
                        {searchTerm
                          ? `No results for "${searchTerm}"`
                          : 'No navigation items available'}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {history.length > 0 ? (
                      <>
                        {history.map(item => renderItem(item))}
                        <div className={cssStyles.historyFooter}>
                          <button
                            onClick={clearHistory}
                            className={cssStyles.clearButton}
                            type="button"
                            data-action="clear"
                          >
                            Clear History
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className={cssStyles.emptyState}>
                        No recent searches
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>,
            document.body
          )}
      </div>

      {helperText && (
        <div
          id={helperId}
          className={cssStyles.footerText}
          // In the error state the helper text IS the validation message, so
          // announce it live (WCAG 4.1.3). Plain helper text stays silent.
          role={isError ? 'alert' : undefined}
          aria-live={isError ? 'polite' : undefined}
        >
          {helperText}
        </div>
      )}
    </div>
  )
}

export default SearchableHistory

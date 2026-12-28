// src/components/ComplexTextEditor/RichEditor/index.tsx

'use client'
import React, { useState, useEffect, useRef, useCallback } from 'react'
import Toolbar from '../Toolbars/Editor'
import Typography from '../../Typography'
import Accordion from '../../Accordion'
import {
  buildEditorAreaOverrideStyle,
  buildToolbarOverrideStyle,
  buildTransitionOverride,
  type ComplexTextEditorStyles,
  type EditorFieldAria,
} from '../theme'
import cssStyles from '../ComplexTextEditor.module.css'
import { sanitizeHtml } from '../utils/conversion'
import { sanitizeUrl } from '../utils/markdown'
import { replaceKeepingCaret, sameMarkup } from './caret'
import { useLatestRef } from '../../../utils/useLatestRef'
import { toggleInlineCode } from './inlineCode'

/** Put back the page's paragraph separator saved in `saved`, once. */
function restoreSeparator(saved: { current: string | null }): void {
  const before = saved.current
  saved.current = null
  if (before) document.execCommand('defaultParagraphSeparator', false, before)
}

export interface RichTextEditorProps {
  value: string
  onChange: (html: string) => void

  minRows?: number
  styles?: ComplexTextEditorStyles
  /** Accessible name for the editable surface (used when no visible label is linked). */
  ariaLabel?: string | undefined
  /** Id of the visible label element to associate with the editable surface. */
  ariaLabelledBy?: string | undefined
  /** Required / error state of the field, put on the editing surface itself. */
  fieldAria?: EditorFieldAria | undefined
  /** Stable id for this editing surface — the visible `<label htmlFor>` targets it so clicking the label associates with the editor. */
  editorId?: string | undefined
}

function RichTextEditor({
  value,
  onChange,
  minRows = 5,
  styles: editorStyles,
  ariaLabel,
  ariaLabelledBy,
  fieldAria,
  editorId,
}: RichTextEditorProps) {
  const accordion = editorStyles?.accordionMode || false
  const accordionSummary = editorStyles?.accordionSummary || 'Rich Text Editor'
  const defaultExpanded = editorStyles?.accordionDefaultExpanded || false
  const theme = editorStyles?.theme || 'light'

  const [expanded, setExpanded] = useState(defaultExpanded)

  const editorRef = useRef<HTMLDivElement>(null)
  // The surface's first HTML, rendered once. React must never rewrite the
  // surface after that: a re-render with a new `__html` (every echo of the
  // value) reset `innerHTML` and dropped the caret at the start, so each
  // character typed after the first landed there (code review round 21 of
  // goobs-frontend#87). Later values reach it through the effect below, which
  // keeps the caret. Sanitized at the sink below, like every rendered value.
  const [initialValue] = useState(value)
  // A surface that mounts after the first render (accordion mode toggled
  // wraps it anew) starts from that first value, and the effect below does
  // not run again for a value that did not change: it showed the first text,
  // and the next keystroke wrote it back over the user's (code review round
  // 22 of goobs-frontend#87). Each surface is brought to the current value as
  // it attaches; a value that changes in the same render reaches it through
  // the effect.
  const latestValue = useLatestRef(value)
  // The last selection inside this surface, for a toolbar command (execCmd).
  const lastRange = useRef<Range | null>(null)
  // How often the content was replaced with the caret elsewhere. A saved
  // range is live, so it moved to the start of the new content while the
  // toolbar's menus still described the old block, and picking what they
  // showed was taken for no change (code review round 29 of
  // goobs-frontend#87). Both are forgotten.
  const [targetLost, setTargetLost] = useState(0)
  const rewrite = useCallback((surface: HTMLElement, html: string) => {
    if (replaceKeepingCaret(surface, html)) return
    lastRange.current = null
    setTargetLost(lost => lost + 1)
  }, [])
  const attachSurface = useCallback(
    (node: HTMLDivElement | null) => {
      editorRef.current = node
      if (!node) return
      const safe = sanitizeHtml(latestValue.current)
      if (!sameMarkup(node.innerHTML, safe)) rewrite(node, safe)
    },
    [latestValue, rewrite]
  )
  useEffect(() => {
    // The value is HTML by design (contentEditable output), so it must be
    // rendered as HTML — but it is sanitized at this seam so a loaded/pasted
    // value can never execute injected script (script/on*/dangerous-URL
    // stripped; formatting preserved). Mirrors the sanitized dSIH below.
    const safe = sanitizeHtml(value)
    if (editorRef.current && !sameMarkup(editorRef.current.innerHTML, safe)) {
      rewrite(editorRef.current, safe)
    }
  }, [value, rewrite])
  const handleInput = () => {
    if (!editorRef.current) return
    const safe = sanitizeHtml(editorRef.current.innerHTML)
    // The sanitized form replaces the browser's output when they differ;
    // the caret stays where it was (it fell to the start of the editor).
    // Compared as parsed markup: the sanitizer serializes some of it unlike
    // the browser, and a raw comparison rewrote the editor on every keystroke.
    if (!sameMarkup(editorRef.current.innerHTML, safe))
      rewrite(editorRef.current, safe)
    onChange(safe)
  }
  // Remember the last selection inside this surface. A toolbar control takes
  // the page's selection (a menu's search box), and so may another editor; a
  // command focused this one, and the browser put the caret at its start, so
  // the command applied to the first block instead of the one the user left
  // the caret in (code review round 24 of goobs-frontend#87). A command
  // restores it. An editor never selected has no such block: the browser's
  // default (its start) stands.
  useEffect(() => {
    const remember = () => {
      const surface = editorRef.current
      const selection = window.getSelection()
      if (!surface || !selection || selection.rangeCount === 0) return
      const range = selection.getRangeAt(0)
      if (surface.contains(range.commonAncestorContainer))
        lastRange.current = range.cloneRange()
    }
    document.addEventListener('selectionchange', remember)
    return () => document.removeEventListener('selectionchange', remember)
  }, [])
  // Enter makes a <p> while this editor has focus, not the browser's
  // default <div>, which the Text Type menu shows as none of its types (code
  // review round 25 of goobs-frontend#87). The setting is the page's, so the
  // one in place before is put back on blur.
  const separatorBefore = useRef<string | null>(null)
  const handleSurfaceFocus = () => {
    if (separatorBefore.current === null)
      separatorBefore.current = document.queryCommandValue(
        'defaultParagraphSeparator'
      )
    document.execCommand('defaultParagraphSeparator', false, 'p')
  }
  const handleSurfaceBlur = () => restoreSeparator(separatorBefore)
  // An editor removed while it has focus gets no blur: the setting stuck
  // for every other editable area on the page (code review round 26 of
  // goobs-frontend#87). Unmounting puts it back too.
  useEffect(() => () => restoreSeparator(separatorBefore), [])
  /**
   * Focus the surface with the user's selection in it: the live one, or the
   * last one remembered there. Returns the surface, or null when it is gone.
   */
  const selectInSurface = (): HTMLDivElement | null => {
    const surface = editorRef.current
    if (!surface) return null
    const selection = window.getSelection()
    const live =
      selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null
    const inside = live ? surface.contains(live.commonAncestorContainer) : false
    surface.focus()
    const saved = lastRange.current
    // A range from a surface that is gone (remounted) is not restored.
    if (
      !inside &&
      saved &&
      surface.contains(saved.startContainer) &&
      surface.contains(saved.endContainer)
    ) {
      selection?.removeAllRanges()
      selection?.addRange(saved)
    }
    return surface
  }
  const execCmd = (cmd: string, val: string | undefined = undefined) => {
    if (!selectInSurface()) return
    document.execCommand(cmd, false, val)
    handleInput()
  }
  const handleBoldClick = () => execCmd('bold')
  const handleItalicClick = () => execCmd('italic')
  const handleUnderlineClick = () => execCmd('underline')
  const handleStrikethroughClick = () => execCmd('strikeThrough')
  // Inline code, toggled (inlineCode.ts): it made the block a <pre>.
  const handleCodeClick = () => {
    const surface = selectInSurface()
    const selection = window.getSelection()
    if (!surface || !selection || selection.rangeCount === 0) return
    const range = selection.getRangeAt(0)
    if (!surface.contains(range.commonAncestorContainer)) return
    toggleInlineCode(surface, range)
    handleInput()
  }
  const handleLinkClick = () => {
    const url = prompt('Enter URL')
    if (!url) return
    const safe = sanitizeUrl(url, 'href')
    if (safe !== '#') execCmd('createLink', safe)
  }
  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault()
    const html = event.clipboardData.getData('text/html')
    if (html) document.execCommand('insertHTML', false, sanitizeHtml(html))
    else
      document.execCommand(
        'insertText',
        false,
        event.clipboardData.getData('text/plain')
      )
    handleInput()
  }
  const handleUndo = () => execCmd('undo')
  const handleRedo = () => execCmd('redo')
  const handleAlign = (align: string) =>
    execCmd(`justify${align.charAt(0).toUpperCase() + align.slice(1)}`)
  // The menu's "paragraph" is a <p> (formatBlock with "<paragraph>", not an
  // element, changed nothing: code review round 22 of goobs-frontend#87).
  const handleTextType = (type: string) =>
    execCmd('formatBlock', type === 'paragraph' ? '<p>' : `<${type}>`)
  const handleBulletedList = () => execCmd('insertUnorderedList')
  const handleNumberedList = () => execCmd('insertOrderedList')

  const handleAccordionChange = () => {
    setExpanded(!expanded)
  }

  // Measured min-height (minRows * 20px) stays in JS as a CSS custom prop.
  const surfaceStyle = {
    ['--ct-rich-min-height']: `${minRows * 20}px`,
  } as React.CSSProperties

  // Caller overrides re-wired as CSS custom properties (was the old
  // getComplexTextEditorTheme editorArea / toolbar / transition branches).
  const editorAreaOverrideStyle = buildEditorAreaOverrideStyle(editorStyles)
  const toolbarOverrideStyle = buildToolbarOverrideStyle(editorStyles)
  const transitionOverride = buildTransitionOverride(editorStyles)
  const containerOverrideStyle: React.CSSProperties | undefined =
    transitionOverride
      ? ({ ['--ct-transition']: transitionOverride } as React.CSSProperties)
      : undefined

  const editorContent = (
    <div
      className={cssStyles.editorArea}
      data-theme={theme}
      {...(editorAreaOverrideStyle && { style: editorAreaOverrideStyle })}
      {...(editorStyles?.helperTextType === 'error' && {
        'data-state': 'error',
      })}
    >
      <Toolbar
        {...(toolbarOverrideStyle && { wrapperStyle: toolbarOverrideStyle })}
        handleBoldClick={handleBoldClick}
        handleItalicClick={handleItalicClick}
        handleUnderlineClick={handleUnderlineClick}
        handleStrikethroughClick={handleStrikethroughClick}
        handleCodeClick={handleCodeClick}
        handleLinkClick={handleLinkClick}
        handleUndo={handleUndo}
        handleRedo={handleRedo}
        handleAlign={handleAlign}
        handleTextType={handleTextType}
        editorRef={editorRef}
        targetLost={targetLost}
        handleBulletedList={handleBulletedList}
        handleNumberedList={handleNumberedList}
        markdownMode={false}
        setMarkdown={() => {}}
        toolbarType="richtext"
        styles={editorStyles as ComplexTextEditorStyles}
      />
      <div className={cssStyles.richSurfaceWrap}>
        {/* role=textbox + aria-multiline expose the contenteditable as a
            multi-line text field, and the threaded label gives it an
            accessible name (WCAG 1.3.1 / 4.1.2). */}
        <div
          ref={attachSurface}
          contentEditable
          role="textbox"
          aria-multiline="true"
          {...(editorId && { id: editorId })}
          {...fieldAria}
          {...(ariaLabelledBy
            ? { 'aria-labelledby': ariaLabelledBy }
            : ariaLabel
              ? { 'aria-label': ariaLabel }
              : {})}
          onInput={handleInput}
          onPaste={handlePaste}
          onFocus={handleSurfaceFocus}
          onBlur={handleSurfaceBlur}
          className={cssStyles.richSurface}
          style={surfaceStyle}
          // value is rendered as HTML (rich-text by design) but sanitized here
          // so injected script can never execute from a loaded editor value.
          // Only the first value: later ones go through the effect above.
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(initialValue) }}
        />
      </div>
    </div>
  )

  // Label is now handled by parent component

  return (
    <div
      className={cssStyles.container}
      data-theme={theme}
      {...(containerOverrideStyle && { style: containerOverrideStyle })}
    >
      {accordion ? (
        <Accordion
          expanded={expanded}
          onChange={handleAccordionChange}
          styles={{ theme: editorStyles?.theme || 'light' }}
          summary={
            <Typography
              styles={{
                theme: 'sacred',
                variant: 'cinzelh4',
              }}
            >
              {accordionSummary}
            </Typography>
          }
          details={editorContent}
        />
      ) : (
        <>{editorContent}</>
      )}
    </div>
  )
}

export default RichTextEditor

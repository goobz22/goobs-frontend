'use client'

/**
 * =============================================================================
 * SignatureField — a canvas signature pad bound to a form string field
 * =============================================================================
 *
 * Captures a hand-drawn signature and stores it as a PNG **data-URL string** on
 * the form engine (or via the controlled `value`/`onChange` pair outside a form).
 * Self-contained: native canvas + pointer events, no third-party dependency.
 *
 *   <Form schema={S} initialValues={d} onSubmit={save}>
 *     <SignatureField name="signatureImage" label="Signature" required />
 *   </Form>
 *
 * Like every goobs field it auto-binds inside a `<Form>` when given a `name` and
 * no explicit `value` (see useFieldBinding); outside a form it is a controlled
 * component driven by `value` (a data-URL or '') + `onChange`. The stored value
 * is `''` when empty so a `z.string().min(1)` / required schema rejects an
 * un-signed field. An incoming non-empty `value` (edit mode) is painted onto the
 * canvas so the existing signature shows and can be cleared/redrawn.
 *
 * The canvas is always background, then the stored image, then any ink not
 * yet captured into it. Nothing clears the canvas mid-stroke (a colour change,
 * resize or new value waits for the stroke to end), an image still decoding
 * lands under the ink rather than over it, and a capture waits for it, so the
 * emitted value always holds everything the user sees.
 *
 * A stroke belongs to one pointer (a palm or second finger is ignored until
 * it ends), a tap draws a dot (so a capture never holds less than the pad
 * shows), and the stored image keeps its proportions on a pad of another
 * shape, with any ink waiting for it scaled the same way. A capture never
 * moves or shrinks the signature: when every new stroke lies on the stored
 * image, the capture is that image with the ink drawn onto it, in its own
 * pixels and shape, at no less than the pad's resolution (no letterbox bars
 * baked in, the stored pixels never resampled, new ink never downsampled, and
 * the next repaint puts it back exactly there); ink that
 * reaches beyond it, a dot on its edge included, makes the whole pad the new
 * signature. A field disabled
 * mid-stroke, or while a capture waits, captures nothing: the uncaptured ink
 * is dropped.
 */

import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useLatestRef } from '../../../utils/useLatestRef'
import cssStyles from './SignatureField.module.css'
import FieldShell, { type FieldStyleOverrides } from '../Shell'
import { useFieldBinding } from '../Shell/useFieldBinding'
import { fieldIdentity } from '../Shell/identity'

type Point = { x: number; y: number }
type Box = { width: number; height: number }
type InkColor = CanvasRenderingContext2D['strokeStyle']
/**
 * A stroke not yet captured: its points, the colour it was drawn in, and the
 * pad size it was drawn on (so a replay after a resize can scale it).
 */
type Stroke = { color: InkColor; points: Point[]; box: Box }

/**
 * The largest uniform scale of `from` that fits inside `to`, centred: a
 * stored signature keeps its proportions on a pad of another shape.
 */
function containFit(
  from: Box,
  to: Box
): { scale: number; x: number; y: number } {
  if (from.width <= 0 || from.height <= 0) return { scale: 1, x: 0, y: 0 }
  const scale = Math.min(to.width / from.width, to.height / from.height)
  return {
    scale,
    x: (to.width - from.width * scale) / 2,
    y: (to.height - from.height * scale) / 2,
  }
}

const PEN_WIDTH = 2.2
/**
 * Where the stored image sits on the pad (CSS pixels), and its own pixel size
 * when known.
 */
type Region = {
  left: number
  top: number
  right: number
  bottom: number
  natural?: Box
}

/** A round dot the width of the pen: what a tap, or a stroke's start, leaves. */
function drawDot(ctx: CanvasRenderingContext2D, point: Point, color: InkColor) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(point.x, point.y, ctx.lineWidth / 2, 0, Math.PI * 2)
  ctx.fill()
}

/**
 * Draw the ink the stored image does not contain yet onto a context whose
 * coordinates are the pad's (CSS pixels). Strokes drawn on a pad of another
 * size are scaled with the signature under them. Each keeps its own colour;
 * the context's pen colour is restored after.
 */
function replayInk(
  ctx: CanvasRenderingContext2D,
  strokes: readonly Stroke[],
  box: Box
) {
  const penStyle = ctx.strokeStyle
  for (const { color, points, box: drawnOn } of strokes) {
    const fit = containFit(drawnOn, box)
    const placed = points.map(point => ({
      x: fit.x + point.x * fit.scale,
      y: fit.y + point.y * fit.scale,
    }))
    const [first, ...rest] = placed
    if (!first) continue
    drawDot(ctx, first, color)
    if (rest.length > 0) {
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.moveTo(first.x, first.y)
      for (const point of rest) ctx.lineTo(point.x, point.y)
      ctx.stroke()
    }
  }
  ctx.strokeStyle = penStyle
}

const BASE_UNREADABLE_MESSAGE =
  'The saved signature could not be shown. Clear it and sign again.'

export interface SignatureFieldProps {
  /**
   * The signature as a PNG data-URL, or '' when empty.
   *
   * A new value (a refetch, a reset to '') that arrives while the user's ink
   * is not captured yet (a stroke being drawn, or one waiting for the stored
   * image to decode) does not erase that ink: the value becomes what the ink
   * is drawn over, and the ink is captured with it (onChange fires). A reset
   * meant to discard what the user is drawing must wait for the stroke to end.
   */
  value?: string
  /** Called with the new data-URL on each stroke end, or '' on clear. */
  onChange?: (value: string) => void
  /** Called (touched) when the surface loses focus / a stroke ends. */
  onBlur?: () => void
  label?: React.ReactNode
  helperText?: string
  /** Error message rendered below the surface; sets aria-invalid. */
  error?: string | boolean
  required?: boolean
  disabled?: boolean
  placeholder?: string
  /** Drawing-stroke color. Default '#111111'. */
  penColor?: string
  /**
   * Canvas background, and the exported PNG's background. Default '#ffffff'.
   * The background is part of the captured image, so a change re-colours an
   * empty pad and every stroke after a clear, while a signature already on
   * the pad keeps the background it was captured on: the pad always shows
   * exactly the stored value, and never rewrites a signature on its own.
   */
  backgroundColor?: string
  /** Text shown on the clear button. Default 'Clear'. */
  clearText?: string
  /** Stable test selector — emitted as `data-field` on the wrapper. */
  dataField?: string
  /** Stable test selector — emitted as `data-field-name` on the wrapper. */
  dataFieldName?: string
  /** Form-engine binding key (also `data-field-name` when dataFieldName unset). */
  name?: string
  styles?: FieldStyleOverrides & {
    /** Pixel height of the drawing surface (default 180). */
    height?: number | string
  }
}

const SignatureField: React.FC<SignatureFieldProps> = ({
  value: valueProp,
  onChange: onChangeProp,
  onBlur: onBlurProp,
  label,
  helperText,
  error,
  required: requiredProp,
  disabled: disabledProp,
  placeholder = 'Sign here',
  penColor = '#111111',
  backgroundColor = '#ffffff',
  clearText = 'Clear',
  dataField,
  dataFieldName,
  name,
  styles,
}) => {
  // Form binding: inside a <Form> with a name and no explicit value, the engine
  // drives value/onChange; otherwise this is a controlled pass-through.
  const {
    value,
    onChange: rebindOnChange,
    onBlur: bindingOnBlur,
  } = useFieldBinding<string>({
    name,
    value: valueProp,
    onChange: onChangeProp,
    onBlur: onBlurProp,
  })
  const onChange = rebindOnChange ?? onChangeProp
  const onBlur = bindingOnBlur ?? onBlurProp

  const disabled = disabledProp ?? styles?.disabled ?? false
  const required = requiredProp ?? styles?.required ?? false

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  // The pointer drawing the current stroke: other pointers are ignored.
  const activePointerRef = useRef<number | null>(null)
  // The pad size the canvas was last set up at, in CSS pixels.
  const boxRef = useRef<Box>({ width: 1, height: 1 })
  // Where the stored image (lastEmittedRef) sits on the pad: the whole pad,
  // or its letterboxed placement on a pad of another shape.
  const baseRegionRef = useRef<Region>({ left: 0, top: 0, right: 1, bottom: 1 })
  // The stored image at its own pixel size (the decoded image, or the canvas
  // a capture just produced), so a capture adds the new ink to the image
  // itself instead of resampling the pad's lower-resolution copy of it.
  const baseImageRef = useRef<CanvasImageSource | null>(null)
  // The background under a stored image with transparent areas, as the pad
  // shows it.
  const backgroundRef = useLatestRef(backgroundColor)
  // Read by handlers that run after a re-render (a stroke end, an image that
  // finishes decoding): a disabled field never captures.
  const disabledRef = useLatestRef(disabled)
  // A canvas re-prepare (colour change, resize) requested mid-stroke.
  const prepareAfterStrokeRef = useRef(false)
  // An external value that arrived mid-stroke. It is applied when the stroke
  // ends, under the stroke (see endStroke), never by clearing the canvas
  // while the user is drawing.
  const valueAfterStrokeRef = useRef<string | null>(null)
  // The last data-URL THIS component emitted (or the external value it was
  // given), so the value→canvas sync effect can tell an external/initial value
  // (repaint) from our own echo (skip). It is also the image the canvas is
  // built on: background, then this image, then the ink in strokesRef.
  const lastEmittedRef = useRef<string>('')
  // Ink on the canvas that lastEmittedRef does not contain yet: the stroke in
  // progress, and strokes that ended while the base image was still decoding.
  // Every rebuild replays it over the base, so a repaint never loses ink and
  // an image that finishes decoding never covers a stroke. Each stroke keeps
  // the colour it was drawn in, so a replay never re-colours it.
  const strokesRef = useRef<Stroke[]>([])
  // The base image is still decoding: a capture now would leave it out.
  const paintingRef = useRef(false)
  // A stroke ended while the base was decoding or being replaced: capture
  // once the base has landed under the ink.
  const captureWhenPaintedRef = useRef(false)
  // The latest handlers, for a capture that completes when an image decodes.
  const emitRef = useLatestRef({ onChange, onBlur })
  // The value PROP the canvas was last synced to (null = not yet), so the
  // value→canvas sync effect acts on a real value change only — never on a
  // pen/background colour change, which re-runs it with the same value. This
  // is the effect-side twin of `syncedValue` below (render cannot read refs;
  // effects must not set state), and both move only when the value prop moves.
  const syncedPropRef = useRef<string | null>(null)
  // Bumped by every canvas (re)setup. A paint captures it, and an image that
  // finishes loading after a later setup cleared the canvas is stale: dropped.
  const canvasGenerationRef = useRef(0)
  const [hasInk, setHasInk] = useState<boolean>(Boolean(value))
  // A stroke is being drawn: the pad holds ink whatever the value says (a
  // reset that lands mid-stroke is applied when the stroke ends).
  const [drawing, setDrawing] = useState(false)
  const signedNow = hasInk || drawing
  // The stored value could not be decoded (see paintBase). Cleared by a
  // clear or a new value. Shown as a note under the pad, never as an error:
  // the field is still signed and valid. While it is set the pad takes no
  // ink: a stroke would replace a signature the user cannot see, so a stray
  // tap would save a dot over it. The note says to clear it first.
  const [baseUnreadable, setBaseUnreadable] = useState(false)
  const noticeId = useId()
  // External value changes (initial edit value, programmatic reset) decide the
  // signed/empty state during render, React's "adjust state when a prop
  // changes" pattern: setting it from the canvas effect below would start a
  // second, cascading render. Our own echoes (a stroke's data-URL or a clear's
  // '') already match the state set by the event handler, so they are no-ops.
  const [syncedValue, setSyncedValue] = useState<string>(value ?? '')
  if ((value ?? '') !== syncedValue) {
    setSyncedValue(value ?? '')
    setHasInk(Boolean(value))
    setBaseUnreadable(false)
  }
  // Screen-reader announcement channel. The signature surface is a pointer-only
  // <canvas> whose success/clear feedback is otherwise conveyed only by pixels
  // appearing — invisible to AT. This polite live region announces each state
  // transition so a non-sighted user learns their stroke or clear took effect
  // (WCAG 4.1.3 Status Messages). Empty on mount so nothing is announced until
  // the user acts.
  const [announcement, setAnnouncement] = useState<string>('')

  // Size the canvas backing store to its CSS box × devicePixelRatio so strokes
  // stay crisp, and scale the context so we can draw in CSS pixels. Repaints the
  // current value after a resize (the backing store is cleared by a size change).
  const setupCanvas = useCallback(() => {
    canvasGenerationRef.current += 1
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
    const rect = canvas.getBoundingClientRect()
    const cssWidth = rect.width || canvas.clientWidth || 1
    const cssHeight = rect.height || canvas.clientHeight || 1
    canvas.width = Math.round(cssWidth * dpr)
    canvas.height = Math.round(cssHeight * dpr)
    boxRef.current = { width: cssWidth, height: cssHeight }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = backgroundColor
    ctx.fillRect(0, 0, cssWidth, cssHeight)
    ctx.lineWidth = PEN_WIDTH
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = penColor
  }, [backgroundColor, penColor])

  // Capture the canvas as the field's value, and announce it.
  const capture = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    captureWhenPaintedRef.current = false
    const box = boxRef.current
    const base = baseRegionRef.current
    // Under a pixel of letterbox is no letterbox (fractional pad sizes).
    const fillsPad =
      base.left <= 1 &&
      base.top <= 1 &&
      base.right >= box.width - 1 &&
      base.bottom >= box.height - 1
    // Ink is each point plus the pen's reach (half its width, the same at
    // every pad size): a point on the stored image whose ink crosses its edge
    // would be cut by a crop, so it counts as ink beyond the image.
    const reach = PEN_WIDTH / 2
    let inkBeyondBase = false
    for (const stroke of strokesRef.current) {
      const fit = containFit(stroke.box, box)
      for (const point of stroke.points) {
        const x = fit.x + point.x * fit.scale
        const y = fit.y + point.y * fit.scale
        if (
          x - reach < base.left ||
          x + reach > base.right ||
          y - reach < base.top ||
          y + reach > base.bottom
        )
          inkBeyondBase = true
      }
    }
    let dataUrl = ''
    const natural = base.natural
    const baseImage = baseImageRef.current
    if (!fillsPad && !inkBeyondBase && natural && baseImage) {
      // Every new stroke's ink lies on the stored image: the capture is that
      // image with the ink drawn onto it, in the image's own pixels. Its
      // placement and shape never change, so the letterbox bars are never
      // baked in and a repaint puts it back where it was; its pixels are the
      // image's own, never the pad's resampled (lower-resolution) copy, so an
      // edit never blurs it. The size is the smallest whole multiple of the
      // image's that holds every device pixel of its region, so new ink is
      // never downsampled into a small stored image either.
      const scale = canvas.width / box.width
      const regionWidth = base.right - base.left
      const regionHeight = base.bottom - base.top
      // The epsilon keeps float noise (4.0000000001) from adding a step.
      const multiple = Math.max(
        1,
        Math.ceil((regionWidth * scale) / natural.width - 1e-9),
        Math.ceil((regionHeight * scale) / natural.height - 1e-9)
      )
      const crop = document.createElement('canvas')
      crop.width = natural.width * multiple
      crop.height = natural.height * multiple
      const cropCtx = crop.getContext('2d')
      if (cropCtx) {
        cropCtx.fillStyle = backgroundRef.current
        cropCtx.fillRect(0, 0, crop.width, crop.height)
        cropCtx.drawImage(baseImage, 0, 0, crop.width, crop.height)
        // The pad's coordinates (CSS px) onto the image's pixels.
        const toCrop = crop.width / regionWidth
        cropCtx.setTransform(
          toCrop,
          0,
          0,
          toCrop,
          -base.left * toCrop,
          -base.top * toCrop
        )
        cropCtx.lineWidth = PEN_WIDTH
        cropCtx.lineCap = 'round'
        cropCtx.lineJoin = 'round'
        replayInk(cropCtx, strokesRef.current, box)
        dataUrl = crop.toDataURL('image/png')
        // The new stored image, at its own size, for the next capture.
        baseImageRef.current = crop
        baseRegionRef.current = {
          ...base,
          natural: { width: crop.width, height: crop.height },
        }
      }
    }
    if (!dataUrl) {
      // A fresh pad, a stored image that fills it, or ink beyond the stored
      // image: the whole pad is the new signature.
      dataUrl = canvas.toDataURL('image/png')
      const snapshot = document.createElement('canvas')
      snapshot.width = canvas.width
      snapshot.height = canvas.height
      snapshot.getContext('2d')?.drawImage(canvas, 0, 0)
      baseImageRef.current = snapshot
      baseRegionRef.current = {
        left: 0,
        top: 0,
        right: box.width,
        bottom: box.height,
        natural: { width: canvas.width, height: canvas.height },
      }
    }
    lastEmittedRef.current = dataUrl
    strokesRef.current = []
    setHasInk(true)
    setBaseUnreadable(false)
    setAnnouncement('Signature captured.')
    emitRef.current.onChange?.(dataUrl)
    emitRef.current.onBlur?.()
  }, [emitRef, backgroundRef])

  // Rebuild the canvas: background, the base image (lastEmittedRef), then the
  // ink the base does not contain yet. The image decodes asynchronously; if
  // the canvas is rebuilt again before it loads, it is stale and dropped. A
  // capture that waited for the base runs once the base has landed.
  const paintBase = useCallback(
    function paintBase() {
      setupCanvas()
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const box = boxRef.current
      // Until an image lands (or with none), the base covers the whole pad.
      baseImageRef.current = null
      baseRegionRef.current = {
        left: 0,
        top: 0,
        right: box.width,
        bottom: box.height,
      }
      const land = () => {
        replayInk(ctx, strokesRef.current, box)
        // A stroke in progress continues from its last point on a fresh path:
        // the replay left the path as the last dot's circle, which the next
        // move would outline and bend the line from.
        const live = drawingRef.current ? strokesRef.current.at(-1) : undefined
        const lastPoint = live?.points.at(-1)
        if (live && lastPoint) {
          const fit = containFit(live.box, box)
          ctx.beginPath()
          ctx.moveTo(
            fit.x + lastPoint.x * fit.scale,
            fit.y + lastPoint.y * fit.scale
          )
        }
        paintingRef.current = false
        // Mid-stroke, the waiting capture is left to endStroke: capturing now
        // would emit a half-drawn stroke (and a blur) while the user draws.
        if (captureWhenPaintedRef.current && !drawingRef.current) {
          // A field locked while the capture waited keeps its value: the ink
          // is dropped and the stored image repainted without it.
          if (disabledRef.current) {
            strokesRef.current = []
            captureWhenPaintedRef.current = false
            paintBase()
            return
          }
          capture()
        }
      }
      const base = lastEmittedRef.current
      if (!base) {
        land()
        return
      }
      paintingRef.current = true
      const generation = canvasGenerationRef.current
      const img = new Image()
      img.onload = () => {
        if (generation !== canvasGenerationRef.current) return
        // Never stretched: a signature captured on a pad of another shape (or
        // before a resize) keeps its proportions, centred. An image of unknown
        // size fills the pad.
        const natural = { width: img.naturalWidth, height: img.naturalHeight }
        const fit = containFit(natural.width > 0 ? natural : box, box)
        const width = natural.width > 0 ? natural.width * fit.scale : box.width
        const height =
          natural.height > 0 ? natural.height * fit.scale : box.height
        ctx.drawImage(img, fit.x, fit.y, width, height)
        baseRegionRef.current = {
          left: fit.x,
          top: fit.y,
          right: fit.x + width,
          bottom: fit.y + height,
          ...(natural.width > 0 && natural.height > 0 ? { natural } : {}),
        }
        baseImageRef.current =
          natural.width > 0 && natural.height > 0 ? img : null
        land()
      }
      // A base that cannot be decoded (corrupt, truncated, or refused by the
      // page's img-src policy) cannot be shown. The stored value is KEPT, never
      // erased on the pad's own initiative: a strict img-src would otherwise
      // wipe every stored signature the moment it is edited. The field says it
      // cannot show it (it still counts as signed), and the pad takes no ink
      // until the user clears it (handlePointerDown), so only that explicit
      // choice replaces it.
      img.onerror = () => {
        if (generation !== canvasGenerationRef.current) return
        lastEmittedRef.current = ''
        baseImageRef.current = null
        // A newer value is waiting for the stroke in progress to end: the base
        // that failed is already replaced, so its failure changes nothing.
        // endStroke paints the newer value under the ink and captures both,
        // as when nothing fails (post-commit review of 1cb64fc5: dropping
        // the stroke here dropped that value too).
        if (valueAfterStrokeRef.current !== null) {
          land()
          return
        }
        // Ink drawn while the base was decoding (a waiting capture, or a
        // stroke still being drawn) would replace the stored signature with
        // that ink alone: it is dropped, and the pad repainted without it
        // (code review round 18 of goobs-frontend#87). Only Clear replaces a
        // signature the pad cannot show.
        strokesRef.current = []
        captureWhenPaintedRef.current = false
        prepareAfterStrokeRef.current = false
        if (drawingRef.current) {
          drawingRef.current = false
          activePointerRef.current = null
          setDrawing(false)
        }
        setupCanvas()
        setBaseUnreadable(true)
        setAnnouncement(BASE_UNREADABLE_MESSAGE)
        land()
      }
      img.src = base
    },
    [setupCanvas, capture, disabledRef]
  )

  // Prepare the canvas on mount, again whenever the pen/background colour
  // changes (setupCanvas is rebuilt from both), and on every resize. Each
  // re-prepare clears the backing store, so the current signature is
  // repainted. The initial/external value is painted by the effect below.
  // While a stroke is in progress the re-prepare waits: clearing the canvas
  // mid-stroke would erase the ink being drawn. endStroke runs it once the
  // stroke is captured, so the new colours apply and the ink is repainted.
  const prepareCanvas = useCallback(() => {
    if (drawingRef.current) {
      prepareAfterStrokeRef.current = true
      return
    }
    paintBase()
  }, [paintBase])
  useEffect(() => {
    prepareCanvas()
    const canvas = canvasRef.current
    if (!canvas || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(prepareCanvas)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [prepareCanvas])

  // External value changes (initial edit value, programmatic reset) repaint
  // the canvas. A re-run with an unchanged value (a colour change rebuilt
  // setupCanvas) is skipped: the setup effect above already repainted what
  // the user sees. Our own echoes (value === lastEmitted) are skipped too. An
  // empty value clears the surface. The matching hasInk update happens during
  // render above, on the same value-prop change. A value that arrives while
  // the user is drawing waits for the stroke to end (endStroke).
  useEffect(() => {
    const current = value ?? ''
    if (syncedPropRef.current === current) return
    syncedPropRef.current = current
    if (current === lastEmittedRef.current) {
      valueAfterStrokeRef.current = null
      return
    }
    if (drawingRef.current) {
      valueAfterStrokeRef.current = current
      return
    }
    lastEmittedRef.current = current
    // Ink still waiting for its capture (it ended while the last image was
    // decoding) is the user's, like a stroke being drawn: it survives the new
    // value, is painted over it, and is captured with it once it lands.
    if (!captureWhenPaintedRef.current) strokesRef.current = []
    paintBase()
  }, [value, paintBase])

  const pointFromEvent = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): Point | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (
        !drawingRef.current ||
        disabled ||
        e.pointerId !== activePointerRef.current
      )
        return
      const ctx = canvasRef.current?.getContext('2d')
      const point = pointFromEvent(e)
      if (!ctx || !point) return
      strokesRef.current.at(-1)?.points.push(point)
      ctx.lineTo(point.x, point.y)
      ctx.stroke()
    },
    [disabled]
  )

  // Pointer up, leave or cancel of the pointer drawing the stroke. Another
  // pointer's events never end it.
  const endStroke = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current || e.pointerId !== activePointerRef.current)
        return
      drawingRef.current = false
      activePointerRef.current = null
      setDrawing(false)
      if (disabledRef.current) {
        // The field was locked mid-stroke (a form submitting): its value must
        // not change, so the uncaptured ink is dropped, never captured, and
        // the stored value (or one that arrived meanwhile) is repainted.
        const replacement = valueAfterStrokeRef.current
        valueAfterStrokeRef.current = null
        if (replacement !== null) lastEmittedRef.current = replacement
        strokesRef.current = []
        captureWhenPaintedRef.current = false
        prepareAfterStrokeRef.current = false
        paintBase()
        return
      }
      setHasInk(true)
      const replacement = valueAfterStrokeRef.current
      if (replacement !== null) {
        // A value that arrived mid-stroke replaces what was there. The user's
        // uncaptured ink survives (the stroke being drawn, and any earlier
        // stroke still waiting for its capture): it is drawn over the new
        // value and captured with it.
        valueAfterStrokeRef.current = null
        prepareAfterStrokeRef.current = false
        lastEmittedRef.current = replacement
        captureWhenPaintedRef.current = true
        paintBase()
        return
      }
      if (paintingRef.current) {
        // The base image is still decoding under this ink, so a capture now
        // would leave it out: capture once it has landed (paintBase replays
        // the ink over it).
        captureWhenPaintedRef.current = true
        if (prepareAfterStrokeRef.current) {
          prepareAfterStrokeRef.current = false
          paintBase()
        }
        return
      }
      capture()
      if (prepareAfterStrokeRef.current) {
        prepareAfterStrokeRef.current = false
        paintBase()
      }
    },
    [capture, paintBase, disabledRef]
  )

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      // A stored signature the pad cannot show is replaced only by Clear.
      if (disabled || baseUnreadable) return
      if (drawingRef.current) {
        // A second pointer (a palm, another finger) while one is drawing is
        // ignored: it would split the stroke or end it early.
        if (e.pointerId !== activePointerRef.current) return
        // The same pointer pressing again means its stroke end was lost
        // (released outside the window, capture lost): finish that stroke
        // first, so it is captured and the pad never stays stuck.
        endStroke(e)
      }
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      const point = pointFromEvent(e)
      if (!canvas || !ctx || !point) return
      try {
        canvas.setPointerCapture(e.pointerId)
      } catch {
        // Pointer capture is a progressive enhancement — it keeps the stroke
        // tracking the pointer if it leaves the canvas. It throws when there is
        // no active native pointer for this id (e.g. synthetic pointer events
        // dispatched by a Storybook play function / test); the stroke still
        // works without capture, so this is safe to ignore.
      }
      drawingRef.current = true
      activePointerRef.current = e.pointerId
      setDrawing(true)
      strokesRef.current.push({
        color: ctx.strokeStyle,
        points: [point],
        box: boxRef.current,
      })
      // The dot makes a tap visible ink, so its capture holds what the pad
      // shows (and a dotted i is drawn).
      drawDot(ctx, point, ctx.strokeStyle)
      ctx.beginPath()
      ctx.moveTo(point.x, point.y)
    },
    [disabled, baseUnreadable, endStroke]
  )

  const handleClear = useCallback(() => {
    if (disabled) return
    lastEmittedRef.current = ''
    strokesRef.current = []
    captureWhenPaintedRef.current = false
    valueAfterStrokeRef.current = null
    // A stroke in progress is cleared with everything else.
    drawingRef.current = false
    activePointerRef.current = null
    prepareAfterStrokeRef.current = false
    setDrawing(false)
    // Background only; an image still decoding is dropped.
    paintBase()
    setHasInk(false)
    setBaseUnreadable(false)
    setAnnouncement('Signature cleared.')
    onChange?.('')
    onBlur?.()
  }, [disabled, paintBase, onChange, onBlur])

  const surfaceStyle: React.CSSProperties | undefined = styles?.height
    ? ({
        ['--signature-height' as string]:
          typeof styles.height === 'number'
            ? `${styles.height}px`
            : styles.height,
      } as React.CSSProperties)
    : undefined

  // Accessible name for the pointer-only canvas. `htmlFor` on FieldShell's
  // <label> does not name a non-labelable <canvas>, so the canvas carries its
  // own name — and that name must expose the CURRENT state (signed vs empty)
  // and whether the field is required, since neither the aria-hidden required
  // glyph nor aria-required (unsupported on role="img") reaches AT here. This
  // makes signed/empty perceivable to a screen reader on focus (WCAG 1.1.1,
  // 1.3.1, 4.1.2).
  const baseLabel = typeof label === 'string' && label ? label : 'Signature pad'
  const canvasAriaLabel = `${baseLabel}${required ? ', required' : ''}, ${
    signedNow ? 'signature present' : 'no signature, draw to sign'
  }`

  return (
    <FieldShell
      label={label}
      helperText={helperText}
      error={error}
      describedById={baseUnreadable ? noticeId : undefined}
      disabled={disabled}
      required={required}
      dataField={dataField}
      dataFieldName={dataFieldName}
      name={name}
      filled={signedNow}
      styles={styles}
    >
      {({ inputId, inputAriaProps }) => {
        // FieldShell's inputAriaProps bag includes `aria-required` when the
        // field is required. aria-required is a WIDGET property, NOT a global
        // attribute, so it is INVALID on this canvas's role="img" (axe-core
        // aria-allowed-attr flags it — a WCAG 4.1.2 automated failure) and is
        // ignored by AT. Strip only aria-required here; required-ness is instead
        // conveyed through the accessible name (canvasAriaLabel). aria-invalid,
        // aria-describedby, and aria-disabled are all valid on any role, so they
        // are preserved.
        const canvasAriaProps = { ...inputAriaProps }
        delete canvasAriaProps['aria-required']
        return (
          <div>
            <div
              className={cssStyles.surface}
              data-disabled={disabled || undefined}
              data-signed={signedNow || undefined}
              style={surfaceStyle}
            >
              <canvas
                ref={canvasRef}
                id={inputId}
                className={cssStyles.canvas}
                role="img"
                aria-label={canvasAriaLabel}
                // Reachable by keyboard/AT so a non-pointer user can perceive the
                // field's name, state, and error (aria-describedby) — the freehand
                // drawing itself is an inherent pointer/handwriting gesture (no
                // keyboard-draw is required), but the field must not be skippable.
                // Not focusable while disabled.
                tabIndex={disabled ? -1 : 0}
                {...fieldIdentity(name, dataFieldName)}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endStroke}
                onPointerLeave={endStroke}
                onPointerCancel={endStroke}
                onLostPointerCapture={endStroke}
                {...canvasAriaProps}
              />
              {!signedNow && (
                // Purely visual affordance — the same "draw to sign" instruction
                // is in the canvas's accessible name, so hide the duplicate from AT.
                <div className={cssStyles.placeholder} aria-hidden="true">
                  {placeholder}
                </div>
              )}
            </div>
            <div className={cssStyles.toolbar}>
              <button
                type="button"
                className={cssStyles.clearButton}
                onClick={handleClear}
                disabled={disabled || !signedNow}
                data-action="clear"
                // The visible text ("Clear") names the button, but on its own it
                // is ambiguous in a screen-reader element/rotor list where buttons
                // are read out of their visual context (WCAG 2.4.6 Headings and
                // Labels) — several fields could each expose a bare "Clear". Fold
                // the field identity into the accessible name so it reads e.g.
                // "Clear, Signature". Built from `clearText` first so the visible
                // label text is always a substring of the accessible name (WCAG
                // 2.5.3 Label in Name) even when a consumer customizes `clearText`.
                aria-label={`${clearText}, ${baseLabel}`}
              >
                {clearText}
              </button>
            </div>
            {baseUnreadable && (
              // Visible and described from the canvas; announced once, by the
              // status region below.
              <p
                id={noticeId}
                className={cssStyles.notice}
                data-signature-notice="unreadable"
              >
                {BASE_UNREADABLE_MESSAGE}
              </p>
            )}
            {/* Polite live region: announces signed/cleared to screen readers
              (visual users see the ink/placeholder change directly). */}
            <div
              role="status"
              aria-live="polite"
              className={cssStyles.srOnly}
              data-signature-status=""
            >
              {announcement}
            </div>
          </div>
        )
      }}
    </FieldShell>
  )
}

SignatureField.displayName = 'SignatureField'

export default SignatureField

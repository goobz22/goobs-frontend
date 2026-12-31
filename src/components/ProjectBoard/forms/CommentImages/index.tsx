'use client'

import { useRef, type ElementType } from 'react'
import { safeNavigationUrl } from '../../../../utils/security'
import type { CommentImage } from '../../types'
import type { CommentImageDraft } from './useCommentImages'
import cssStyles from './CommentImages.module.css'

/** The image types a phone turns its own photos into when a page asks for these. */
const DEFAULT_ACCEPT = 'image/jpeg,image/png,image/gif,image/webp'

/**
 * A plain image, as Content draws one. Next's own goes through its optimizer,
 * which asks for the picture without the reader's session, and a host serves a
 * comment's image only to people who may read the comment.
 */
const ImageEl: ElementType = 'img'

/**
 * The images of a comment as small pictures. Each opens in a new tab; with
 * `onRemove` each can be taken off again. An address that is not http(s) or
 * relative is not drawn.
 */
export function CommentImageList({
  images,
  label,
  onRemove,
}: {
  images: readonly CommentImage[]
  /** The list's accessible name, such as "Images from Sam Lee". */
  label: string
  onRemove?: (image: CommentImage) => void
}) {
  const shown = images.flatMap((image, index) => {
    const src = safeNavigationUrl(image.src)
    return src
      ? [{ image, src, name: image.alt?.trim() || `Image ${index + 1}` }]
      : []
  })
  if (shown.length === 0) return null
  return (
    <ul className={cssStyles.list} aria-label={label}>
      {shown.map(({ image, src, name }) => (
        <li key={image._id} className={cssStyles.item}>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className={cssStyles.link}
          >
            <ImageEl
              src={src}
              alt={name}
              loading="lazy"
              className={cssStyles.image}
            />
          </a>
          {onRemove && (
            <button
              type="button"
              data-action="remove"
              aria-label={`Remove ${name}`}
              className={cssStyles.button}
              onClick={() => onRemove(image)}
            >
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

/** The picker under a comment composer: what is picked so far, a button for more, and why one was refused. */
export function CommentImagePicker({
  draft,
  max,
  accept = DEFAULT_ACCEPT,
  disabled = false,
  onPick,
  onRemove,
}: {
  draft: CommentImageDraft
  max: number
  accept?: string | undefined
  disabled?: boolean
  onPick: (files: File[]) => void
  onRemove: (image: CommentImage) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const uploading = draft.uploading > 0
  return (
    <div className={cssStyles.picker}>
      <CommentImageList
        images={draft.images}
        label="Images on this comment"
        onRemove={onRemove}
      />
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple
        hidden
        aria-label="Images for this comment"
        onChange={event => {
          onPick([...(event.target.files ?? [])])
          // The same file can be picked again after a refusal.
          event.target.value = ''
        }}
      />
      <button
        type="button"
        data-action="attach"
        className={cssStyles.button}
        disabled={disabled || draft.images.length + draft.uploading >= max}
        onClick={() => input.current?.click()}
      >
        Add images
      </button>
      <span role="status" className={cssStyles.status}>
        {uploading
          ? draft.uploading === 1
            ? 'Adding an image…'
            : `Adding ${draft.uploading} images…`
          : ''}
      </span>
      {draft.error && (
        <p role="alert" className={cssStyles.error}>
          {draft.error}
        </p>
      )}
    </div>
  )
}

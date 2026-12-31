'use client'

import { useRef, useState } from 'react'
import { refusalMessage } from '../../../../utils/refusalMessage'
import { safeNavigationUrl } from '../../../../utils/security'
import type { CommentImage, CommentImageUpload } from '../../types'

/** A picked file's place in the comment. It has no image while its upload is on its way. */
type Slot = { key: number; image: CommentImage | null }

type Draft = {
  slots: readonly Slot[]
  /** One line for each refusal since the last pick. */
  errors: readonly string[]
}

const EMPTY: Draft = { slots: [], errors: [] }

/** What one composer shows of its draft. */
export type CommentImageDraft = {
  images: readonly CommentImage[]
  uploading: number
  errors: readonly string[]
}

/** How many images one comment takes when the host names no number. */
export const DEFAULT_MAX_COMMENT_IMAGES = 10

/** What to say in a comment that is images and no words. */
export const imagesOnlyText = (count: number): string =>
  count === 1 ? 'Added an image' : `Added ${count} images`

/**
 * The images picked for comments that are not sent yet, one draft for each
 * composer (`draftKey`: a task and its section, or the new task form).
 *
 * An upload takes a while, and the user can open another tab, section or task
 * meanwhile, so the drafts live above the composers. Each picked file holds a
 * place from the moment it is picked: the images keep the order they were
 * picked in, and an upload whose place is gone (its draft was dropped) changes
 * nothing, whatever has been picked there since.
 */
export function useCommentImages(upload: CommentImageUpload | undefined) {
  const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>({})
  const lastSlot = useRef(0)
  const max = upload?.max ?? DEFAULT_MAX_COMMENT_IMAGES

  const draftFor = (draftKey: string): CommentImageDraft => {
    const { slots, errors } = drafts[draftKey] ?? EMPTY
    const images = slots.flatMap(slot => (slot.image ? [slot.image] : []))
    return { images, uploading: slots.length - images.length, errors }
  }

  const change = (draftKey: string, next: (draft: Draft) => Draft) => {
    setDrafts(all => ({ ...all, [draftKey]: next(all[draftKey] ?? EMPTY) }))
  }

  /** Ends one upload. Nothing happens when its place is gone. */
  const settle = (
    draftKey: string,
    slotKey: number,
    end: { image: CommentImage } | { error: string }
  ) => {
    setDrafts(all => {
      const draft = all[draftKey]
      if (!draft?.slots.some(slot => slot.key === slotKey)) return all
      const others = draft.slots.filter(slot => slot.key !== slotKey)
      if ('error' in end) {
        const errors = [...draft.errors, end.error]
        return { ...all, [draftKey]: { slots: others, errors } }
      }
      // The host gave back an image that is here already: once is enough.
      const slots = others.some(slot => slot.image?._id === end.image._id)
        ? others
        : draft.slots.map(slot =>
            slot.key === slotKey ? { ...slot, image: end.image } : slot
          )
      return { ...all, [draftKey]: { ...draft, slots } }
    })
  }

  const add = async (
    draftKey: string,
    files: readonly File[],
    taskId: string
  ): Promise<void> => {
    if (!upload || files.length === 0) return
    const held = drafts[draftKey]?.slots.length ?? 0
    const picked = files
      .slice(0, Math.max(0, max - held))
      .map(file => ({ file, key: ++lastSlot.current }))
    change(draftKey, draft => ({
      slots: [
        ...draft.slots,
        ...picked.map(({ key }) => ({ key, image: null })),
      ],
      errors:
        picked.length < files.length
          ? [`A comment takes up to ${max} images.`]
          : [],
    }))
    await Promise.all(
      picked.map(async ({ file, key }) => {
        try {
          const image = await upload.onUpload(file, taskId)
          settle(
            draftKey,
            key,
            // One that can't be drawn could be neither seen nor taken off.
            safeNavigationUrl(image.src)
              ? { image }
              : { error: `${file.name}: This image can't be shown.` }
          )
        } catch (error) {
          settle(draftKey, key, {
            error: `${file.name}: ${refusalMessage(error, 'This image could not be added. Try again.')}`,
          })
        }
      })
    )
  }

  const without = (slots: readonly Slot[], gone: readonly CommentImage[]) => {
    const ids = new Set(gone.map(image => image._id))
    return slots.filter(slot => !slot.image || !ids.has(slot.image._id))
  }

  const remove = (draftKey: string, image: CommentImage) =>
    change(draftKey, draft => ({
      ...draft,
      slots: without(draft.slots, [image]),
    }))

  /** The comment with these images is saved. */
  const sent = (draftKey: string, images: readonly CommentImage[]) =>
    change(draftKey, draft => ({
      slots: without(draft.slots, images),
      errors: [],
    }))

  /** Puts the images of a refused comment back into a draft that was dropped meanwhile. */
  const restore = (draftKey: string, images: readonly CommentImage[]) => {
    const slots = images.map(image => ({ key: ++lastSlot.current, image }))
    change(draftKey, draft => ({
      ...draft,
      slots: [...without(draft.slots, images), ...slots],
    }))
  }

  /** Drops drafts, with everything on its way to them. */
  const forget = (draftKeys: readonly string[]) => {
    setDrafts(all =>
      draftKeys.some(key => key in all)
        ? Object.fromEntries(
            Object.entries(all).filter(([key]) => !draftKeys.includes(key))
          )
        : all
    )
  }

  return { draftFor, add, remove, sent, restore, forget, max }
}

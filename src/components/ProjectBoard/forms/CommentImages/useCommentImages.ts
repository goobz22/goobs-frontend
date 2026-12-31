'use client'

import { useCallback, useState } from 'react'
import { refusalMessage } from '../../../../utils/refusalMessage'
import type { CommentImage, CommentImageUpload } from '../../types'

/** What one composer holds: the images already stored, how many are on their way, and the last refusal. */
export type CommentImageDraft = {
  images: readonly CommentImage[]
  uploading: number
  error: string | null
}

const EMPTY: CommentImageDraft = { images: [], uploading: 0, error: null }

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
 * meanwhile, so the drafts live above the composers and an image always joins
 * the draft it was picked for. `forget` drops a draft with everything on its
 * way to it.
 */
export function useCommentImages(upload: CommentImageUpload | undefined) {
  const [drafts, setDrafts] = useState<
    Readonly<Record<string, CommentImageDraft>>
  >({})

  const draftFor = (draftKey: string): CommentImageDraft =>
    drafts[draftKey] ?? EMPTY

  /** Changes a draft that is still there. A forgotten one stays forgotten. */
  const change = useCallback(
    (
      draftKey: string,
      next: (draft: CommentImageDraft) => CommentImageDraft
    ) => {
      setDrafts(all => {
        const draft = all[draftKey]
        return draft ? { ...all, [draftKey]: next(draft) } : all
      })
    },
    []
  )

  const max = upload?.max ?? DEFAULT_MAX_COMMENT_IMAGES

  const add = async (
    draftKey: string,
    files: readonly File[],
    taskId: string
  ): Promise<void> => {
    if (!upload || files.length === 0) return
    const held = draftFor(draftKey)
    const room = Math.max(0, max - held.images.length - held.uploading)
    const picked = files.slice(0, room)
    setDrafts(all => {
      const draft = all[draftKey] ?? EMPTY
      return {
        ...all,
        [draftKey]: {
          ...draft,
          uploading: draft.uploading + picked.length,
          error:
            picked.length < files.length
              ? `A comment takes up to ${max} images.`
              : null,
        },
      }
    })
    await Promise.all(
      picked.map(async file => {
        try {
          const image = await upload.onUpload(file, taskId)
          change(draftKey, draft => ({
            ...draft,
            images: [...draft.images, image],
            uploading: draft.uploading - 1,
          }))
        } catch (error) {
          change(draftKey, draft => ({
            ...draft,
            uploading: draft.uploading - 1,
            error: `${file.name}: ${refusalMessage(error, 'This image could not be added. Try again.')}`,
          }))
        }
      })
    )
  }

  /** Takes images off a draft: the one the user removed, or the ones just sent. */
  const take = (draftKey: string, images: readonly CommentImage[]) => {
    const gone = new Set(images.map(image => image._id))
    change(draftKey, draft => ({
      ...draft,
      error: null,
      images: draft.images.filter(image => !gone.has(image._id)),
    }))
  }

  /** Puts the images of a refused comment back into a draft that was dropped meanwhile. */
  const restore = (draftKey: string, images: readonly CommentImage[]) => {
    if (images.length === 0) return
    setDrafts(all => {
      const draft = all[draftKey] ?? EMPTY
      const held = new Set(draft.images.map(image => image._id))
      return {
        ...all,
        [draftKey]: {
          ...draft,
          images: [
            ...draft.images,
            ...images.filter(image => !held.has(image._id)),
          ],
        },
      }
    })
  }

  const forget = (draftKeys: readonly string[]) => {
    setDrafts(all =>
      draftKeys.some(key => key in all)
        ? Object.fromEntries(
            Object.entries(all).filter(([key]) => !draftKeys.includes(key))
          )
        : all
    )
  }

  return { draftFor, add, take, restore, forget, max }
}

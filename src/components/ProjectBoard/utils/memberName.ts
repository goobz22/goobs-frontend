import type { RawEmployee } from '../types'

/** `text` with its spacing normalized: trimmed, each run of space one space. */
export const sameSpacing = (text: string): string =>
  text.trim().replace(/\s+/g, ' ')

/**
 * A member's shown name; either part may be missing (both are optional).
 * Spacing is normalized, so a host label built as `${first} ${last}` ("Sam "
 * for a member with no last name) still names its member (code review round
 * 27 of goobs-frontend#87).
 */
export const memberName = (member: RawEmployee): string =>
  sameSpacing([member.firstName, member.lastName].filter(Boolean).join(' '))

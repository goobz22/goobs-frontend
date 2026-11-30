/**
 * The sentence to show for a refused write.
 *
 * A host may reject with an Error whose message is empty, or with something
 * that is not an Error at all. Every caller renders its alert only when the
 * text is non-empty, so passing such a message through would leave a refused
 * save unannounced: the control re-enables and nothing says why. Anything
 * without readable text therefore falls back to the caller's sentence.
 *
 * The message is read from anything that carries one, not only an
 * `instanceof Error`: a GraphQL error object or an Error from another realm
 * (an iframe) keeps its own words. A message that is not a string (some
 * wrappers set it to undefined or an object) is no text: this runs inside
 * catch blocks, so it must never throw.
 *
 * Every error-to-text conversion in src goes through here, so the rule cannot
 * fork (scripts/lint-refusal-message.ts).
 *
 * @param raised - Whatever the write rejected or threw with.
 * @param fallback - The sentence to show when `raised` has no readable text.
 * @returns The refusal's own message, or `fallback`.
 */
export function refusalMessage(raised: unknown, fallback: string): string {
  if (typeof raised === 'string') return raised.trim() ? raised : fallback
  if (typeof raised === 'object' && raised !== null && 'message' in raised) {
    const { message } = raised
    if (typeof message === 'string' && message.trim()) return message
  }
  return fallback
}

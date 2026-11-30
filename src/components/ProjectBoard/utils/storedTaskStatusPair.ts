/**
 * Stored IDs take precedence. Legacy labels resolve only within one parent.
 * An empty stored id is no id: hosts send '' for "not set" (a customer-created
 * task starts with statusId ''), so it falls back to the label like a missing
 * one. So does a stored status id the catalog does not have (a deleted
 * status): the editor could not show it.
 *
 * A stored sub-status id counts only under its own parent: a stale pair (the
 * id belongs to another status) is never shown or written back beside this
 * parent. It falls back to the label, like a missing id.
 *
 * A label no stored id backs and that names no row, or several, resolves to
 * '': nothing identifies it. The form writes a status only when the user
 * chose one, so an unresolved status is never cleared by an unrelated save.
 */
export function storedTaskStatusPair(args: {
  statusId?: string
  substatusId?: string
  status: string
  subStatus: string
  statuses: readonly { _id: string; status: string }[]
  subStatuses: readonly { _id: string; statusId: string; subStatus: string }[]
}): {
  statusId: string
  substatusId: string
} {
  const parents = args.statuses.filter(row => row.status === args.status)
  const storedParent = args.statusId
    ? args.statuses.find(row => row._id === args.statusId)
    : undefined
  const statusId =
    storedParent?._id ?? (parents.length === 1 ? parents[0]!._id : '')
  const storedChild = args.substatusId
    ? args.subStatuses.find(
        row => row._id === args.substatusId && row.statusId === statusId
      )
    : undefined
  const children = args.subStatuses.filter(
    row => row.statusId === statusId && row.subStatus === args.subStatus
  )
  const substatusId =
    storedChild?._id ?? (children.length === 1 ? children[0]!._id : '')
  return { statusId, substatusId }
}

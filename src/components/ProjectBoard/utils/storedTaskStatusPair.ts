/**
 * Stored IDs take precedence. Legacy labels resolve only within one parent.
 * An empty stored id is no id: hosts send '' for "not set" (a customer-created
 * task starts with statusId ''), so it falls back to the label like a missing
 * one.
 *
 * `statusUnresolved` / `substatusUnresolved` say the host NAMED a status (or
 * sub-status) that no stored id or unique label identifies, for example two
 * parents share the label. The task has one, but this form cannot say which:
 * a write must leave that field out rather than send '' and clear it.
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
  statusUnresolved: boolean
  substatusUnresolved: boolean
} {
  const parents = args.statuses.filter(row => row.status === args.status)
  const statusId =
    args.statusId || (parents.length === 1 ? parents[0]!._id : '')
  const children = args.subStatuses.filter(
    row => row.statusId === statusId && row.subStatus === args.subStatus
  )
  const substatusId =
    args.substatusId || (children.length === 1 ? children[0]!._id : '')
  return {
    statusId,
    substatusId,
    statusUnresolved: !statusId && Boolean(args.status),
    substatusUnresolved: !substatusId && Boolean(args.subStatus),
  }
}

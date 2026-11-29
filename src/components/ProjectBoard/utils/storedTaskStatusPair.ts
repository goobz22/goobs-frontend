/**
 * Stored IDs take precedence. Legacy labels resolve only within one parent.
 * An empty stored id is no id: hosts send '' for "not set" (a customer-created
 * task starts with statusId ''), so it falls back to the label like a missing
 * one.
 */
export function storedTaskStatusPair(args: {
  statusId?: string
  substatusId?: string
  status: string
  subStatus: string
  statuses: readonly { _id: string; status: string }[]
  subStatuses: readonly { _id: string; statusId: string; subStatus: string }[]
}): { statusId: string; substatusId: string } {
  const parents = args.statuses.filter(row => row.status === args.status)
  const statusId =
    args.statusId || (parents.length === 1 ? parents[0]!._id : '')
  const children = args.subStatuses.filter(
    row => row.statusId === statusId && row.subStatus === args.subStatus
  )
  return {
    statusId,
    substatusId:
      args.substatusId || (children.length === 1 ? children[0]!._id : ''),
  }
}

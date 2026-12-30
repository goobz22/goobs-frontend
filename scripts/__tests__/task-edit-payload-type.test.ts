/**
 * The task detail view's `onEdit` payload is a typed PARTIAL update.
 *
 * Every task write is partial (round 12 of goobs-frontend#87): a sidebar Save
 * sends the fields the user changed, a knowledge-base link `{ articleIds }`,
 * the resolution save its four fields. The payload was typed `any`, so a host
 * that built a full update from it (`updateTask({ title: data.title, ... })`)
 * compiled, and blanked every field a write left out (code review round 20).
 * Typed, every key is optional and only the keys the form sends exist: a host
 * cannot treat `data.title` as always there, and must keep what is left out.
 *
 * The assertions are TYPE-level: `bun run typecheck` (tsconfig.scripts.json)
 * fails if the payload is `any` again, gains or loses a key, or a key stops
 * being optional. The runtime test only records that this file compiled.
 *
 * Run: bun run typecheck && bun test ./scripts/__tests__/task-edit-payload-type.test.ts
 */
import { expect, test } from 'bun:test'
import type { InlineShowTaskProps } from '../../src/components/ProjectBoard/forms/ShowTask/inline'
import type { ProjectBoardProps } from '../../src/components/ProjectBoard/types'

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false

type DetailEdit = Parameters<InlineShowTaskProps['onEdit']>[0]
type BoardEdit = Parameters<ProjectBoardProps['onEdit']>[0]

type SentKeys =
  | 'title'
  | 'description'
  | 'replacesText'
  | 'statusId'
  | 'substatusId'
  | 'schedulingQueueId'
  | 'regionId'
  | 'teamMember'
  | 'teamMemberId'
  | 'nextActionDate'
  | 'topicIds'
  | 'articleIds'
  | 'resolutionReason'
  | 'resolutionPrevention'
  | 'resolutionRecurring'
  | 'resolutionWriteup'

// `any` has keyof string | number | symbol: not equal, so this fails to compile.
const detailKeysExact: Equal<keyof DetailEdit, SentKeys> = true
// Every key optional: a host cannot rely on any one being present.
const detailAllOptional: Equal<DetailEdit, Partial<DetailEdit>> = true
// The board forwards the same payload with the task's `_id`, its one
// guaranteed key.
const boardKeysExact: Equal<keyof BoardEdit, SentKeys | '_id'> = true
const boardIdRequired: Equal<BoardEdit['_id'], string> = true

test('the task edit payload is a typed partial update (held by bun run typecheck)', () => {
  expect([
    detailKeysExact,
    detailAllOptional,
    boardKeysExact,
    boardIdRequired,
  ]).toEqual([true, true, true, true])
})

'use client'

import React, {
  useState,
  useMemo,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  Fragment,
  type ElementType,
} from 'react'
import type {
  ProjectBoardStyles,
  Comment,
  CaseUpdate,
  RawSeverityLevel,
  RawQueue,
  RawRegion,
  RawStatus,
  RawSubStatus,
  RawTopic,
  RawArticle,
  RawEmployee,
  RawProduct,
  RawService,
  TaskMeeting,
  NewMeetingData,
  CommentImage,
  CommentImageUpload,
  TaskTab,
} from '../../types'
import { CommentImageList, CommentImagePicker } from '../CommentImages'
import {
  imagesOnlyText,
  useCommentImages,
} from '../CommentImages/useCommentImages'
import {
  canUseMeetingCapability,
  type MeetingCapabilityPermissions,
} from '../../utils/meetingCapability'
import Dropdown, { type DropdownOption } from '../../../Field/Dropdown/Regular'
import MultiSelectChip from '../../../Field/Dropdown/MultiSelect'
import SearchBar from '../../../Field/Search'
import TextField from '../../../Field/Text'
import DateField from '../../../Field/Date/DateField'
import TimeField from '../../../Field/Time/TimeField'
import { storedTaskStatusPair } from '../../utils/storedTaskStatusPair'
import { sameIds, useEditableField } from './useEditableField'
import {
  useLatestReporter,
  useWriteBoundary,
  useWriteLock,
} from './useWriteBoundary'
import { refusalMessage } from '../../../../utils/refusalMessage'
import { useLatestRef } from '../../../../utils/useLatestRef'
import { memberName, sameSpacing } from '../../utils/memberName'
import cssStyles from './ShowTask.module.css'

/**
 * Local class-composition helper. This repo has no clsx/classnames — compose
 * conditional classes with a filter+join exactly like Card/Button do.
 */
const cx = (...names: Array<string | false | null | undefined>): string =>
  names.filter(Boolean).join(' ')

// Keyboard parity for role="button" cards that wrap block content (headings,
// grids) and so can't be native <button>s: Enter/Space fire the same handler
// as the click (WCAG 2.1.1).
const activateOnKey = (handler: () => void) => (event: React.KeyboardEvent) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    handler()
  }
}

/**
 * What `onEdit` receives: a PARTIAL update of the task. Every key is
 * optional, and a write sends only its own: the fields the user changed (plus
 * this form's earlier writes the host has not shown yet), `{ articleIds }` for
 * a knowledge-base link, the four `resolution*` fields for a resolution save.
 * A host keeps the stored value of every key a write leaves out. Typed (it was
 * `any`), so a host that rebuilds a full update from it, reading a key the
 * form never sends, does not compile (code review round 20 of
 * goobs-frontend#87). Pinned by scripts/__tests__/task-edit-payload-type.test.ts.
 */
export type InlineShowTaskEdit = {
  /** Trimmed, and never empty: a blank title is refused in the form. */
  title?: string
  /** Trimmed, and never empty: a blank description is refused in the form. */
  description?: string
  statusId?: string
  /** Omitted when only the parent changed. An empty string is an explicit clear. */
  substatusId?: string
  schedulingQueueId?: string
  regionId?: string
  /**
   * The assigned member's name ('' = unassigned); sent with `teamMemberId`
   * when the member list names that id, else left out.
   */
  teamMember?: string
  /** The assigned member's id ('' = unassigned); sent with each member change. */
  teamMemberId?: string
  nextActionDate?: string
  topicIds?: string[]
  articleIds?: string[]
  resolutionReason?: string
  resolutionPrevention?: string
  resolutionRecurring?: string
  resolutionWriteup?: string
}

type TaskStatusSelection = { statusId: string; substatusId: string | undefined }

export interface InlineShowTaskProps {
  taskId: string
  taskTitle: string
  createdBy: string
  description: string
  comments: Comment[]
  caseUpdates: CaseUpdate[]
  customerAssigned: string
  severity: string
  schedulingQueue: string
  region: string
  status: string
  subStatus: string
  /** Persisted identity; labels remain presentation data. */
  statusId?: string
  substatusId?: string
  /**
   * Persisted queue id. Pass it, and the three ids below: two catalog rows
   * can share a name, and a label cannot say which one the task has. Without
   * an id the editor shows the label, and a save writes the field only when
   * each label names exactly one catalog row or the user changed it (a guess
   * is never saved). An empty id or id list is treated as not set.
   */
  schedulingQueueId?: string
  /** Persisted region id; see `schedulingQueueId`. */
  regionId?: string
  /**
   * Persisted assigned member id; see `schedulingQueueId`. Two members can
   * share a name (code review round 23 of goobs-frontend#87: picking the
   * second of two "Sam Lee"s was no change, and nothing was written).
   */
  teamMemberId?: string
  /** Persisted topic ids; see `schedulingQueueId`. */
  topicIds?: string[]
  /** Persisted knowledge-base article ids; see `schedulingQueueId`. */
  articleIds?: string[]
  /**
   * The saved resolution (the same keys Save Resolution sends to `onEdit`).
   * The Resolution tab shows it and edits from it; without it the tab starts
   * empty and shows only what this form saved.
   */
  resolutionReason?: string | undefined
  /** The saved "Anything we can do to prevent this?" answer; see `resolutionReason`. */
  resolutionPrevention?: string | undefined
  /** The saved "Is this a recurring issue?" answer; see `resolutionReason`. */
  resolutionRecurring?: string | undefined
  /** The saved resolution write-up; see `resolutionReason`. */
  resolutionWriteup?: string | undefined
  topics: string[]
  knowledgebaseArticles: string[]
  teamMemberAssigned: string
  nextActionDate: string
  currentUserName: string
  productOrService: 'product' | 'service'
  productServiceName: string
  productId: string
  serviceId: string
  /** Task-record permission. Independent note/meeting capabilities stay handler-gated. */
  taskAccess: 'read' | 'write'
  /**
   * Writes a change to the task. Every payload is a PARTIAL update: it holds
   * only the keys this write is about, and the host must keep the stored
   * value of every key it leaves out (never blank it). One pair is the
   * exception: a `statusId` that comes without a `substatusId` is a new status
   * whose sub-status nobody chose, so the stored sub-status belongs to the old
   * one and the host picks the new status's own (or clears it). An empty
   * `substatusId` is the user's choice of none. A sidebar Save sends
   * the fields the user changed, plus each one holding this form's own write
   * the host has not shown yet (`title`, `description`,
   * `statusId`/`substatusId`,
   * `schedulingQueueId`, `regionId`, `teamMemberId` with `teamMember` (the
   * name, left out when the list cannot name the id), `nextActionDate`,
   * `topicIds`, `articleIds`); a knowledge-base link sends `{ articleIds }`;
   * the resolution save sends the four `resolution*` fields. A Save with
   * nothing changed makes no call at all. Resolve when the
   * write is saved; reject (or throw) to refuse it, and the form keeps the
   * draft and shows the error.
   */
  onEdit: (updatedData: InlineShowTaskEdit) => Promise<void> | void
  /**
   * OPTIONAL since 2026-09-03. A withheld handler renders NO Delete control —
   * never a disabled one — the same contract `onUpdateCustomerNotes?` and the
   * four meeting handlers already had.
   *
   * It had to become optional for the customer ticket view: deleting a ticket is
   * a staff action, and the only ways to express "no delete" against a REQUIRED
   * handler were to pass a no-op (a button that lies) or to fork the component.
   */
  onDelete?: () => void
  /**
   * Change severity in either direction with a trimmed justification (20–2000 characters).
   * Shared by staff and customers. Omit to keep severity read-only. Rejections retain
   * the draft and display the error; the host owns persistence and authorization.
   */
  onSetSeverity?: (args: {
    taskId: string
    severityId: string
    reason: string
  }) => Promise<void> | void
  /** Customer compatibility alias for onSetSeverity, including downward changes. */
  onRaiseSeverity?: InlineShowTaskProps['onSetSeverity']
  /** Placeholder for the shared severity justification field. */
  raiseSeverityReasonPlaceholder?: string
  /**
   * CUSTOMER viewer only. The statuses / sub-statuses the COMPANY has marked customer-usable, and the
   * handler that moves the ticket to one of them. Withheld or empty = the status stays read-only.
   */
  customerAllowedStatuses?: RawStatus[]
  /** The sub-statuses (each under an allowed status) the company lets a customer pick. */
  customerAllowedSubStatuses?: RawSubStatus[]
  /** Moves the ticket to an allowed status; rejects with the refusal sentence, shown by the control. */
  onCustomerSetStatus?: (args: {
    taskId: string
    statusId: string
    substatusId?: string
  }) => Promise<void> | void
  /**
   * Resolve only once the reply is saved; reject to keep the draft for retry.
   * `images` holds what `commentImages` stored for this comment, or nothing.
   */
  onComment: (
    text: string,
    taskId: string,
    images: CommentImage[]
  ) => Promise<void> | void
  /** Takes images for comments. Absent = the composer offers none. */
  commentImages?: CommentImageUpload
  /** The host's own tabs, shown before Resolution, or last for a customer. */
  extraTabs?: readonly TaskTab[]
  /** `images` are the comment's own, without the ones taken off in this edit. */
  onEditComment: (
    commentId: string,
    newText: string,
    images: CommentImage[]
  ) => Promise<void> | void
  onBack: () => void
  // Company notes (for administration -> company context)
  associatedCompanyId?: string
  associatedCompanyName?: string
  companyInternalNotes?: string
  onUpdateCompanyNotes?: (
    companyId: string,
    notes: string
  ) => Promise<void> | void
  // Customer notes (for company -> customer context)
  associatedCustomerId?: string
  associatedCustomerName?: string
  customerInternalNotes?: string
  onUpdateCustomerNotes?: (
    customerId: string,
    notes: string
  ) => Promise<void> | void
  severityOptions: RawSeverityLevel[]
  schedulingQueueOptions: RawQueue[]
  regionOptions: RawRegion[]
  statusOptions: RawStatus[]
  subStatusOptions: RawSubStatus[]
  topicOptions: RawTopic[]
  knowledgebaseArticleOptions: RawArticle[]
  teamMemberOptions: RawEmployee[]
  /** Raw products - only required for company variant (admin only has services) */
  rawProducts?: RawProduct[]
  rawServices: RawService[]
  /** Company employees (for resolving comment authors in company context) */
  employees?: Array<{ _id: string; firstName: string; lastName: string }>
  /** Administrator users (for resolving comment authors in admin context) */
  administrators?: Array<{ _id: string; firstName: string; lastName: string }>
  styles: ProjectBoardStyles
  // Meeting scheduling props. All four handlers are OPTIONAL: a withheld
  // handler renders NO control for that capability (never a disabled one), the
  // same contract `onUpdateCustomerNotes?` already had. See
  // `canUseMeetingCapability` — the single home for the decision.
  meetings: TaskMeeting[]
  onScheduleMeeting?: (meetingData: NewMeetingData) => Promise<void> | void
  onCancelMeeting?: (meetingId: string, reason: string) => Promise<void> | void
  onConfirmMeeting?: (meetingId: string) => Promise<void> | void
  onRescheduleMeeting?: (
    meetingId: string,
    newStartTime: string,
    newEndTime: string
  ) => Promise<void> | void
  /** Per-capability grants; an unnamed capability falls back to the handler check. */
  meetingPermissions?: MeetingCapabilityPermissions
  currentDate: Date
  /**
   * The single audience discriminator. Customer mode removes staff-private
   * fields and actions; employee mode renders the back-office experience.
   */
  variant: 'employee' | 'customer'
  // Case history audit logging callback
  onCaseUpdate?: (
    taskId: string,
    caseUpdate: {
      updateType: CaseUpdate['updateType']
      description: string
      fieldChanged?: string
      oldValue?: string
      newValue?: string
    }
  ) => Promise<void> | void
  /**
   * Base heading level for the form's real `<h1>`–`<h6>` section headings
   * (card titles render one level below), so the board participates in the
   * host page's outline instead of a hardcoded level (WCAG 1.3.1 / 2.4.6).
   * Defaults to `2` (sections `h2`, cards `h3`), preserving the prior markup.
   */
  headingLevel?: number
}

type TabType =
  | 'details'
  | 'comments'
  | 'caseUpdates'
  | 'resolution'
  | 'scheduling'
  | 'knowledgeBase'
  | HostTabKey

/** The key of a tab the host added (`extraTabs`), so none can take a built-in tab's place. */
type HostTabKey = `host-${string}`

/**
 * Hydration probe for useSyncExternalStore: the store never changes, so
 * subscribe registers nothing, the client snapshot is always true and the
 * server snapshot always false. React renders `false` on the server and
 * through the hydrating pass, then `true` on the client — a hydration-safe
 * "am I on the client yet" that does not set state from an effect. Declared at
 * module scope so the three callbacks are stable across renders.
 */
const subscribeToNothing = (): (() => void) => () => {}
const getHydratedSnapshot = (): boolean => true
const getServerSnapshot = (): boolean => false

/**
 * Compatibility export: both directions and viewer roles use this minimum.
 * The host independently enforces the justification contract.
 */
export const MIN_SEVERITY_UPLIFT_REASON_LENGTH = 20

/**
 * Shared severity editor. Option-array refreshes do not reset the draft;
 * key by taskId at the callsite so a draft cannot cross tickets.
 */
function SeverityChange({
  taskId,
  currentSeverity,
  severityOptions,
  onSet,
  reasonPlaceholder,
  theme,
}: {
  taskId: string
  currentSeverity: string
  severityOptions: RawSeverityLevel[]
  onSet: NonNullable<InlineShowTaskProps['onSetSeverity']>
  reasonPlaceholder: string
  theme: 'light' | 'dark' | 'sacred'
}) {
  const [open, setOpen] = useState(false)
  const [targetId, setTargetId] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // State disables controls; the ref also blocks clicks before React commits.
  const inFlight = useRef(false)
  const currentId = severityOptions.find(
    level => level.description === currentSeverity
  )?._id
  const options: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...[...severityOptions]
        .sort((a, b) => a.severityLevel - b.severityLevel)
        .map(level => ({
          value: level.description || `Level ${level.severityLevel}`,
          _id: level._id,
        })),
    ],
    [severityOptions]
  )
  const clearDraft = () => {
    setOpen(false)
    setTargetId('')
    setReason('')
    setError('')
  }
  const submit = async () => {
    if (inFlight.current) return
    if (!targetId || !severityOptions.some(level => level._id === targetId)) {
      setError('Choose a severity from the available options.')
      return
    }
    if (targetId === currentId) {
      clearDraft()
      return
    }
    const justification = reason.trim()
    if (
      justification.length < MIN_SEVERITY_UPLIFT_REASON_LENGTH ||
      justification.length > 2000
    ) {
      setError('Explain the severity change in 20–2000 characters.')
      return
    }
    inFlight.current = true
    setError('')
    setBusy(true)
    try {
      await onSet({ taskId, severityId: targetId, reason: justification })
      clearDraft()
    } catch (raised) {
      setError(
        refusalMessage(raised, 'The severity could not be changed. Try again.')
      )
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  if (!open) {
    return (
      <div className={cssStyles.editFieldWrap}>
        <button
          type="button"
          data-action="edit"
          className={cssStyles.button}
          onClick={() => {
            setTargetId(currentId ?? '')
            setOpen(true)
          }}
        >
          Change severity
        </button>
      </div>
    )
  }
  return (
    <div className={cssStyles.editFieldWrap}>
      <Dropdown
        label="Severity"
        options={options}
        value={targetId}
        onChange={setTargetId}
        styles={{ theme, required: true, disabled: busy }}
      />
      <TextField
        label="Justification"
        value={reason}
        onChange={setReason}
        multiline
        minRows={3}
        required
        error={error || undefined}
        placeholder={reasonPlaceholder}
        helperText="Explain the business impact in 20–2000 characters."
        styles={{ theme, disabled: busy }}
      />
      <div className={cssStyles.actionButtons}>
        <button
          type="button"
          data-action="save"
          className={cx(
            cssStyles.button,
            cssStyles.primaryButton,
            busy && cssStyles.buttonDisabled
          )}
          disabled={busy}
          onClick={() => void submit()}
        >
          {busy ? 'Saving severity…' : 'Save severity'}
        </button>
        <button
          type="button"
          data-action="cancel"
          className={cssStyles.button}
          disabled={busy}
          onClick={clearDraft}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

/**
 * CUSTOMER viewer: move the ticket to a status the company has marked customer-usable (for example
 * to close it or reopen it). The host supplies ONLY the allowed statuses and sub-statuses; the control
 * cannot offer anything else, and the server refuses anything else independently.
 */
function CustomerStatusPicker({
  taskId,
  currentStatus,
  currentSubStatus,
  statuses,
  subStatuses,
  onSet,
  theme,
}: {
  taskId: string
  currentStatus: string
  currentSubStatus: string
  statuses: RawStatus[]
  subStatuses: RawSubStatus[]
  onSet: (args: {
    taskId: string
    statusId: string
    substatusId?: string
  }) => Promise<void> | void
  theme: 'light' | 'dark' | 'sacred'
}) {
  const [statusId, setStatusId] = useState('')
  const [subStatusId, setSubStatusId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Synchronous: two clicks before a re-render still write once.
  const inFlight = useRef(false)
  const allowedSubStatuses = subStatuses.filter(
    sub => sub.statusId === statusId
  )
  if (statuses.length === 0) return null
  const statusDropdown: DropdownOption[] = [
    { value: '', _id: '' },
    ...statuses.map(status => ({ value: status.status, _id: status._id })),
  ]
  const subStatusDropdown: DropdownOption[] = [
    { value: '', _id: '' },
    ...allowedSubStatuses.map(sub => ({ value: sub.subStatus, _id: sub._id })),
  ]
  const apply = async () => {
    if (inFlight.current) return
    if (!statusId) {
      setError('Choose a status.')
      return
    }
    inFlight.current = true
    setError('')
    setBusy(true)
    try {
      await onSet({
        taskId,
        statusId,
        ...(subStatusId ? { substatusId: subStatusId } : {}),
      })
      setStatusId('')
      setSubStatusId('')
    } catch (raised) {
      setError(
        refusalMessage(raised, 'The status could not be changed. Try again.')
      )
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return (
    <div className={cssStyles.editFieldWrap}>
      <Dropdown
        label={`Change status (now: ${currentSubStatus ? `${currentStatus} — ${currentSubStatus}` : currentStatus})`}
        options={statusDropdown}
        value={statusId}
        onChange={value => {
          setStatusId(value)
          setSubStatusId('')
        }}
        styles={{ theme }}
      />
      {allowedSubStatuses.length > 0 && (
        <Dropdown
          label="Sub status"
          options={subStatusDropdown}
          value={subStatusId}
          onChange={value => setSubStatusId(value)}
          styles={{ theme }}
        />
      )}
      {error && (
        <div role="alert" className={cssStyles.fieldValue}>
          {error}
        </div>
      )}
      <button
        type="button"
        data-action="apply"
        className={cx(
          cssStyles.button,
          cssStyles.primaryButton,
          busy && cssStyles.buttonDisabled
        )}
        disabled={busy || !statusId}
        onClick={() => void apply()}
      >
        {busy ? 'Updating…' : 'Update status'}
      </button>
    </div>
  )
}

/** The four resolution answers, edited and saved together. */
type ResolutionValues = {
  reason: string
  prevention: string
  recurring: string
  writeup: string
}
const sameResolution = (a: ResolutionValues, b: ResolutionValues) =>
  a.reason === b.reason &&
  a.prevention === b.prevention &&
  a.recurring === b.recurring &&
  a.writeup === b.writeup

const AMBIGUOUS_ARTICLE_LINKS =
  "This task's knowledge-base articles are named by a title that matches more than one article, so its links cannot be changed here."
/** A long text cut to one line of case history. */
const summary = (text: string) =>
  text.substring(0, 100) + (text.length > 100 ? '...' : '')

/**
 * The host labels a write of a label-built list drops: those that name no
 * catalog row (a deleted or renamed one), which the list leaves out. None when
 * the write does not send the list, or the list is this form's own write or
 * the host's stored ids. History records each one as removed, for the sidebar
 * Save and the Knowledgebase tab's link alike.
 */
const droppedLabels = (
  sends: boolean,
  own: boolean,
  storedIds: readonly string[] | undefined,
  labels: readonly string[],
  names: readonly string[]
): string[] =>
  sends && !own && !storedIds?.length
    ? labels.filter(label => !names.includes(label))
    : []

/** The Substatus choice shown after a new status until the user makes one. */
const HOST_CHOICE = '__host_choice__'
const DEFAULT_SUBSTATUS = 'Default for this status'
// The create form requires both, so an edit cannot blank them.
const BLANK_TITLE = 'A task needs a title.'
const BLANK_DESCRIPTION = 'A task needs a description.'

// The sidebar Save's refusals for a list built from a label that names
// several catalog rows (see listNamedAmbiguously).
const AMBIGUOUS_TOPICS =
  "This task's topics are named by a label that matches more than one topic, so they cannot be changed here."
const AMBIGUOUS_ARTICLES =
  "This task's knowledge-base articles are named by a title that matches more than one article, so they cannot be changed here."

// The resolution dropdowns: each option saves its code (`_id`, what the
// Dropdown emits and `onEdit` sends) and is shown by its name (`value`).
const RESOLUTION_REASONS: DropdownOption[] = [
  { value: 'Technical Issue', _id: 'technical' },
  { value: 'Billing Question', _id: 'billing' },
  { value: 'Feature Request', _id: 'feature' },
  { value: 'Account Access', _id: 'access' },
  { value: 'Training/How-To', _id: 'training' },
  { value: 'Bug Report', _id: 'bug' },
  { value: 'Configuration Change', _id: 'config' },
  { value: 'Integration Issue', _id: 'integration' },
  { value: 'Performance Problem', _id: 'performance' },
  { value: 'Security Concern', _id: 'security' },
  { value: 'Other', _id: 'other' },
]
const RESOLUTION_PREVENTIONS: DropdownOption[] = [
  { value: 'Better Documentation', _id: 'docs' },
  { value: 'Improved Training', _id: 'training' },
  { value: 'Product Enhancement', _id: 'product' },
  { value: 'Process Improvement', _id: 'process' },
  { value: 'Communication Update', _id: 'communication' },
  { value: 'Automation Opportunity', _id: 'automation' },
  { value: 'UI/UX Improvement', _id: 'uiux' },
  { value: 'Not Preventable', _id: 'not-preventable' },
  { value: 'Already Addressed', _id: 'addressed' },
  { value: 'Under Investigation', _id: 'investigating' },
]
const RESOLUTION_RECURRING: DropdownOption[] = [
  { value: 'No - First Time', _id: 'first-time' },
  { value: 'Yes - Second Occurrence', _id: 'second' },
  { value: 'Yes - Recurring (3+ times)', _id: 'recurring' },
  { value: 'Yes - Chronic Issue', _id: 'chronic' },
  { value: 'Related to Previous Case', _id: 'related' },
  { value: 'Unknown', _id: 'unknown' },
]
/**
 * A comment post or edit refused after the user left its task: the task
 * switch reset the draft, and the refusal has no editor to show in. Kept per
 * task and restored when the user comes back (code review round 23 of
 * goobs-frontend#87: back on the task there was no comment, no message and
 * no draft).
 */
type CommentSection = 'external' | 'internal'
const NO_COMMENT_DRAFTS: Readonly<Record<CommentSection, string>> = {
  external: '',
  internal: '',
}
type LateCommentRefusal = {
  post?: {
    text: string
    section: CommentSection
    message: string
    images: CommentImage[]
  }
  edit?: {
    commentId: string
    text: string
    message: string
    images: CommentImage[]
  }
}

/** What an internal note's text starts with. The reader never sees it. */
const INTERNAL_MARKER = '[INTERNAL]'
const isInternalText = (text: string) => text.startsWith(INTERNAL_MARKER)
const withoutInternalMarker = (text: string) =>
  text.replace(/^\[INTERNAL\]\s*/, '')

/**
 * A dropdown's options with the stored id offered under the host's name when
 * the catalog no longer has it (a deleted queue or region), or with the held
 * label (labelHeld): the editor shows what the sidebar shows instead of an
 * empty selection, and an untouched Save keeps it (code review round 16 of
 * goobs-frontend#87). The stored id stays
 * the field's value either way, so a catalog that loads late is never taken
 * for someone else's change.
 */
const withStoredChoice = (
  options: DropdownOption[],
  storedId: string,
  hostLabel: string
): DropdownOption[] =>
  storedId && !options.some(option => option._id === storedId)
    ? [...options, { value: hostLabel || 'Unknown', _id: storedId }]
    : options

/**
 * What a label-only host's label holds in the editor: the id of the one row
 * with that label. A label that names several rows, or none (a member since
 * removed), holds the label itself, which withStoredChoice offers under the
 * host's name: the editor shows what the sidebar shows, and a pick of any
 * row, or of none, is a change. It held the first row with the label, so
 * picking that row was dropped, and an unmatched label held "none", so
 * clearing it was dropped (code review round 30 of goobs-frontend#87). The
 * held label is never written: only a value that differs from it is.
 */
const HELD_LABEL = 'held-label:'
/** What the editor holds for a host label no catalog row resolves ('' for none). */
const heldLabelOf = (label: string) => (label ? `${HELD_LABEL}${label}` : '')
/** Whether a field holds a host label rather than a catalog id. */
const isHeldLabel = (id: string) => id.startsWith(HELD_LABEL)
const labelHeld = (ids: readonly string[], label: string) =>
  ids.length === 1 ? ids[0]! : heldLabelOf(label)

/**
 * Whether the host's value `host` shows the written id `written`: it is that
 * id, or it holds a label (labelHeld) that is the written row's name. A
 * label-only host names a pick between same-named rows by that same label
 * before and after the write, so the label is all it can show: the write
 * counts as shown, and a later Save never re-sends it over a change made
 * elsewhere that the label cannot show either (code review round 32 of
 * goobs-frontend#87).
 */
const showsByLabel =
  (nameOf: (id: string) => string | undefined) =>
  (host: string, written: string) =>
    host === written ||
    (isHeldLabel(host) && nameOf(written) === host.slice(HELD_LABEL.length))

/**
 * A saved resolution answer by its option's name. A value that is no option's
 * code (a host that stored its own text, or a name) is shown as it is.
 */
const resolutionName = (options: DropdownOption[], saved: string) =>
  String(options.find(option => option._id === saved)?.value ?? saved)

export const InlineShowTask: React.FC<InlineShowTaskProps> = ({
  taskId,
  taskTitle,
  createdBy,
  description,
  comments,
  caseUpdates,
  customerAssigned,
  severity,
  schedulingQueue,
  region,
  status,
  subStatus,
  statusId: storedStatusId,
  substatusId: storedSubstatusId,
  schedulingQueueId: storedQueueId,
  regionId: storedRegionId,
  teamMemberId: storedTeamMemberId,
  topicIds: storedTopicIds,
  articleIds: storedArticleIds,
  resolutionReason: storedResolutionReason,
  resolutionPrevention: storedResolutionPrevention,
  resolutionRecurring: storedResolutionRecurring,
  resolutionWriteup: storedResolutionWriteup,
  topics,
  knowledgebaseArticles,
  teamMemberAssigned,
  nextActionDate,
  currentUserName,
  productOrService,
  productServiceName,
  productId,
  serviceId,
  taskAccess,
  onEdit,
  onDelete,
  onSetSeverity,
  onRaiseSeverity,
  raiseSeverityReasonPlaceholder = 'Describe the business impact so your company can respond appropriately',
  customerAllowedStatuses = [],
  customerAllowedSubStatuses = [],
  onCustomerSetStatus,
  onComment,
  commentImages,
  extraTabs = [],
  onEditComment,
  onBack,
  // Company notes props
  associatedCompanyId,
  associatedCompanyName,
  companyInternalNotes,
  onUpdateCompanyNotes,
  // Customer notes props
  associatedCustomerId,
  associatedCustomerName,
  customerInternalNotes,
  onUpdateCustomerNotes,
  severityOptions,
  schedulingQueueOptions,
  regionOptions,
  statusOptions,
  subStatusOptions,
  topicOptions,
  knowledgebaseArticleOptions,
  teamMemberOptions,
  rawProducts = [],
  rawServices,
  employees,
  administrators,
  styles,
  // Meeting scheduling props
  meetings,
  onScheduleMeeting,
  onCancelMeeting,
  onConfirmMeeting,
  onRescheduleMeeting,
  meetingPermissions,
  currentDate,
  // Case history audit logging
  onCaseUpdate,
  variant,
  headingLevel = 2,
}) => {
  // Real heading elements at the caller-controlled level: knowledgebase
  // section headings at `headingLevel` (default `h2`), card titles one below
  // (`h3`), replacing hardcoded `<h2>`/`<h3>` that could skip levels.
  const SectionHeading = `h${Math.min(6, headingLevel)}` as ElementType
  const CardHeading = `h${Math.min(6, headingLevel + 1)}` as ElementType

  /**
   * The four meeting affordances, resolved ONCE through the single home so the
   * ten render sites below cannot drift apart. `false` means the control is not
   * rendered at all — never rendered-disabled, which would still advertise a
   * capability this deployment does not have.
   */
  const canScheduleMeeting = canUseMeetingCapability(
    'schedule',
    onScheduleMeeting,
    meetingPermissions,
    taskAccess
  )
  const canConfirmMeeting = canUseMeetingCapability(
    'confirm',
    onConfirmMeeting,
    meetingPermissions,
    taskAccess
  )
  const canRescheduleMeeting = canUseMeetingCapability(
    'reschedule',
    onRescheduleMeeting,
    meetingPermissions,
    taskAccess
  )
  const canCancelMeeting = canUseMeetingCapability(
    'cancel',
    onCancelMeeting,
    meetingPermissions,
    taskAccess
  )
  const [pickedTab, setActiveTab] = useState<TabType>('details')
  // Roving-tabindex refs + order for the WAI-ARIA tablist keyboard pattern
  // (order matches the rendered tab strip).
  const hostTabs = new Map<TabType, TaskTab>(
    extraTabs.map(tab => [`host-${tab.id}`, tab])
  )
  const tabOrder: TabType[] =
    variant === 'customer'
      ? [
          'details',
          'comments',
          'scheduling',
          'knowledgeBase',
          ...hostTabs.keys(),
        ]
      : [
          'details',
          'comments',
          'scheduling',
          'knowledgeBase',
          ...hostTabs.keys(),
          'resolution',
          'caseUpdates',
        ]
  // A host can take its tab away, or have none for the next task. The user
  // stays on Details then, also when the tab comes back.
  const activeTab = tabOrder.includes(pickedTab) ? pickedTab : 'details'
  if (activeTab !== pickedTab) setActiveTab(activeTab)
  // A host's id can hold a space, which an element id in aria-controls can't.
  const tabDomId = (tab: TabType) =>
    hostTabs.has(tab) ? `host-${tabOrder.indexOf(tab)}` : tab
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let next: number | null = null
    if (event.key === 'ArrowRight') next = (index + 1) % tabOrder.length
    else if (event.key === 'ArrowLeft')
      next = (index - 1 + tabOrder.length) % tabOrder.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabOrder.length - 1
    if (next === null) return
    event.preventDefault()
    const target = tabOrder[next]
    if (!target) return
    setActiveTab(target)
    requestAnimationFrame(() => tabRefs.current[next]?.focus())
  }
  const [isEditMode, setIsEditMode] = useState(false)
  // Task writes (edit Save, KB link, resolution Save) are keyed to the task
  // (a host may switch tasks while a write is in flight) and share one lock:
  // a write from any of them blocks the others. Each is partial, but they
  // overlap (a KB link and an edit Save both write `articleIds`) and each
  // builds its payload from the stored values another may be about to
  // change, so one at a time keeps every write starting from settled values.
  // Each surface keeps its own refusal, so closing one editor never hides
  // another's.
  const taskLock = useWriteLock()
  const editWrite = useWriteBoundary(
    'Unable to save task changes. Please retry.',
    taskId,
    taskLock
  )
  const kbWrite = useWriteBoundary(
    'Unable to save the article link. Please retry.',
    taskId,
    taskLock
  )
  const resolutionWrite = useWriteBoundary(
    'Unable to save the resolution. Please retry.',
    taskId,
    taskLock
  )

  /**
   * The company's side of the ticket — status workflow, sub-status, assigned
   * severity, assignee, scheduling queue, region — renders as VALUES for a
   * customer, never as editors, and the internal-notes block is not rendered at
   * all. Derived once here so the several field rows below cannot disagree about
   * who is looking, and so a field row added later inherits the decision by
   * reading this flag rather than re-deciding it.
   *
   * This is a RENDERING decision. The server refuses the same writes on its own
   * authority; a hidden control and an unpermitted write are two independent
   * statements of one rule, and neither substitutes for the other.
   */
  const viewerIsCustomer = variant === 'customer'
  const canWriteTask = taskAccess === 'write'
  const canEditCompanyFields = !viewerIsCustomer && canWriteTask
  const setSeverity = canWriteTask
    ? (onSetSeverity ?? (viewerIsCustomer ? onRaiseSeverity : undefined))
    : undefined
  const [isMobile, setIsMobile] = useState(false)
  // One draft per section: text typed as an internal note never sits in the
  // public composer, where one Send posted it to the customer (code review
  // round 30 of goobs-frontend#87; the base branch shared one draft too).
  const [commentDrafts, setCommentDrafts] =
    useState<Readonly<Record<CommentSection, string>>>(NO_COMMENT_DRAFTS)
  const setCommentDraft = (section: CommentSection, text: string) =>
    setCommentDrafts(drafts => ({ ...drafts, [section]: text }))
  const imageDrafts = useCommentImages(commentImages)
  const imageDraftKey = (section: CommentSection, forTask = taskId) =>
    `${section}:${forTask}`
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [editingCommentText, setEditingCommentText] = useState('')
  const [editingCommentImages, setEditingCommentImages] = useState<
    CommentImage[]
  >([])
  const [commentError, setCommentError] = useState<string | null>(null)
  const beginCommentReport = useLatestReporter(setCommentError)
  const [editCommentError, setEditCommentError] = useState<string | null>(null)
  // Per-task locks: a comment still posting on one task never blocks (or
  // shows as pending on) another, and two clicks before a re-render still
  // post once.
  const commentLock = useWriteLock()
  const editCommentLock = useWriteLock()
  const commentRevision = useRef({ external: 0, internal: 0 })
  const editCommentRevision = useRef(0)
  const editCommentSession = useRef(0)
  const commentTask = useRef(taskId)
  // Each visit to a task (the host switching tasks starts a new one): a
  // refusal that lands after the user left and came back finds its draft
  // reset by the switch.
  const taskVisit = useRef(0)
  // Each view the scheduling tab shows, a visit: a meeting write that lands
  // after the user moved on must not reset or leave what
  // they have open now (code review round 29 of goobs-frontend#87: a form
  // cancelled and reopened while a write was pending was cleared and closed,
  // and an accepted booking threw away another booking's reschedule).
  const [schedulingVisit, setSchedulingVisit] = useState(0)
  const shownSchedulingVisit = useLatestRef(schedulingVisit)
  /** Whether the scheduling view open now is still the one open at this call. */
  const watchSchedulingView = () => () =>
    shownSchedulingVisit.current === schedulingVisit
  useLayoutEffect(() => {
    commentTask.current = taskId
    taskVisit.current++
    commentRevision.current.external++
    commentRevision.current.internal++
    editCommentRevision.current++
  }, [taskId])
  const [lateCommentRefusals, setLateCommentRefusals] = useState<
    Readonly<Record<string, LateCommentRefusal>>
  >({})
  const keepLateCommentRefusal = useCallback(
    (forTask: string, refusal: LateCommentRefusal) =>
      setLateCommentRefusals(kept => ({
        ...kept,
        [forTask]: { ...kept[forTask], ...refusal },
      })),
    []
  )
  const commentDraftsRef = useLatestRef(commentDrafts)
  const shownImageDrafts = useLatestRef({
    external: imageDrafts.draftFor(imageDraftKey('external')),
    internal: imageDrafts.draftFor(imageDraftKey('internal')),
  })
  const editingCommentIdRef = useLatestRef(editingCommentId)
  // Internal state for viewing revision history (handled locally, no prop needed)
  const [viewingRevisionHistoryId, setViewingRevisionHistoryId] = useState<
    string | null
  >(null)

  // Meeting scheduling state
  const [schedulingView, setSchedulingView] = useState<
    'list' | 'form' | 'details' | 'reschedule'
  >('list')
  const goToSchedulingView = (view: typeof schedulingView) => {
    meetingWrite.setError(null)
    setSchedulingVisit(visit => visit + 1)
    setSchedulingView(view)
  }
  const [selectedMeeting, setSelectedMeeting] = useState<TaskMeeting | null>(
    null
  )
  const [meetingTitle, setMeetingTitle] = useState('')
  const [meetingAttendeeName, setMeetingAttendeeName] = useState('')
  const [meetingAttendeeEmail, setMeetingAttendeeEmail] = useState('')
  const [meetingDate, setMeetingDate] = useState<Date | null>(null)
  const [meetingTime, setMeetingTime] = useState<Date | null>(null)
  const [meetingDuration, setMeetingDuration] = useState('30')
  const [meetingType, setMeetingType] = useState<
    'video' | 'phone' | 'in-person'
  >('video')
  const [meetingLocation, setMeetingLocation] = useState('')
  const [meetingNotes, setMeetingNotes] = useState('')
  // Meeting writes (schedule, confirm, reschedule, cancel) share one
  // boundary of their own, keyed to the task: single-flight among meeting
  // writes, refusals and history failures shown in the scheduling tab of the
  // task that made them. It is separate from the task writes' lock: a meeting
  // write never blocks an edit Save, and reports to its own banner.
  const meetingWrite = useWriteBoundary(
    'The meeting could not be updated. Please retry.',
    taskId
  )
  const [cancelReason, setCancelReason] = useState('')
  // Reschedule state
  const [rescheduleDate, setRescheduleDate] = useState<Date | null>(null)
  const [rescheduleTime, setRescheduleTime] = useState<Date | null>(null)
  const [rescheduleDuration, setRescheduleDuration] = useState('30')

  // Helper function to resolve author name from ID
  // Checks administrators first, then employees, falls back to the original value
  const resolveAuthorName = (createdBy: string): string => {
    // If it looks like an ID (24 char hex string), try to resolve it
    if (/^[a-f0-9]{24}$/i.test(createdBy)) {
      // Check administrators first
      const admin = administrators?.find(a => a._id === createdBy)
      if (admin) {
        return `${admin.firstName} ${admin.lastName}`.trim()
      }
      // Then check employees
      const employee = employees?.find(e => e._id === createdBy)
      if (employee) {
        return `${employee.firstName} ${employee.lastName}`.trim()
      }
    }
    // Return as-is if not an ID or not found
    return createdBy
  }

  // Every editable task field keeps its stored value, the value this form last
  // wrote successfully, and the user's draft apart (useEditableField). An
  // untouched field follows the record; a draft survives a catalog refresh;
  // a successful write stands in for the lagging props until they refresh.
  // Status and sub-status are ONE field so a parent/child pair cannot split.
  const storedPair = storedTaskStatusPair({
    ...(storedStatusId !== undefined && { statusId: storedStatusId }),
    ...(storedSubstatusId !== undefined && { substatusId: storedSubstatusId }),
    status,
    subStatus,
    statuses: statusOptions,
    subStatuses: subStatusOptions,
  })
  // Each catalog-resolved field names the host inputs it is resolved from,
  // so a catalog that loads late is never taken for a new host value
  // (useEditableField's `source`).
  // Each catalog row's name, by id.
  const statusLabel = (id: string) =>
    statusOptions.find(s => s._id === id)?.status
  const subStatusLabel = (id: string) =>
    subStatusOptions.find(s => s._id === id)?.subStatus
  const queueLabel = (id: string) =>
    schedulingQueueOptions.find(q => q._id === id)?.queueName
  const regionLabel = (id: string) =>
    regionOptions.find(r => r._id === id)?.regionName
  const teamMemberLabel = (id: string) => {
    const member = teamMemberOptions.find(m => m._id === id)
    return member ? memberName(member) : undefined
  }
  // A side the catalog cannot resolve (a deleted status, a stale child, a
  // label that names no row or several) holds the host's label, offered
  // under that name: the editor shows what the sidebar shows, and clearing
  // it is a change (code review round 33 of goobs-frontend#87: it held
  // "none", so clearing it was dropped). A host shows a write by its labels
  // only, as for the queue (round 32).
  const showsStatusId = showsByLabel(statusLabel)
  const showsSubStatusId = showsByLabel(subStatusLabel)
  const statusField = useEditableField<TaskStatusSelection>(
    {
      statusId: storedPair.statusId || heldLabelOf(status),
      substatusId: storedPair.substatusId || heldLabelOf(subStatus),
    },
    taskId,
    (a, b) => a.statusId === b.statusId && a.substatusId === b.substatusId,
    JSON.stringify([storedStatusId, storedSubstatusId, status, subStatus]),
    (host, written) =>
      showsStatusId(host.statusId, written.statusId) &&
      (written.substatusId === undefined ||
        showsSubStatusId(host.substatusId ?? '', written.substatusId))
  )
  // Stored ids first; labels only for a host that does not pass them.
  const queueField = useEditableField(
    storedQueueId ||
      labelHeld(
        schedulingQueueOptions
          .filter(q => q.queueName === schedulingQueue)
          .map(q => q._id),
        schedulingQueue
      ),
    taskId,
    Object.is,
    JSON.stringify([storedQueueId, schedulingQueue]),
    showsByLabel(queueLabel)
  )
  const regionField = useEditableField(
    storedRegionId ||
      labelHeld(
        regionOptions.filter(r => r.regionName === region).map(r => r._id),
        region
      ),
    taskId,
    Object.is,
    JSON.stringify([storedRegionId, region]),
    showsByLabel(regionLabel)
  )
  // The member's id, never the name: two members can share one.
  const teamMemberField = useEditableField(
    storedTeamMemberId ||
      labelHeld(
        teamMemberOptions
          .filter(m => memberName(m) === sameSpacing(teamMemberAssigned))
          .map(m => m._id),
        sameSpacing(teamMemberAssigned)
      ),
    taskId,
    Object.is,
    JSON.stringify([storedTeamMemberId, teamMemberAssigned]),
    showsByLabel(teamMemberLabel)
  )
  const nextActionDateField = useEditableField(nextActionDate, taskId)
  // An empty id list is not set, like an empty id: Task documents the labels
  // as usable instead of the id lists, so [] must not erase them.
  const topicsField = useEditableField(
    storedTopicIds?.length
      ? storedTopicIds
      : topicOptions.filter(t => topics.includes(t.topic)).map(t => t._id),
    taskId,
    sameIds,
    JSON.stringify([storedTopicIds, topics])
  )
  const articlesField = useEditableField(
    storedArticleIds?.length
      ? storedArticleIds
      : knowledgebaseArticleOptions
          .filter(a => knowledgebaseArticles.includes(a.articleTitle))
          .map(a => a._id),
    taskId,
    sameIds,
    JSON.stringify([storedArticleIds, knowledgebaseArticles])
  )
  // The board forwards a record's fields as they are, so either can be missing.
  const titleField = useEditableField(taskTitle ?? '', taskId)
  const descriptionField = useEditableField(description ?? '', taskId)
  // Trimmed, as the create form saves them. Only spaces added is no change.
  const editedText = (field: typeof titleField) => {
    if (!field.dirty) return undefined
    const text = field.value.trim()
    return text === field.stored.trim() ? undefined : text
  }
  const editFields = [
    titleField,
    descriptionField,
    statusField,
    queueField,
    regionField,
    teamMemberField,
    nextActionDateField,
    topicsField,
    articlesField,
  ]
  const memberNameForWrite = (id: string): { teamMember?: string } => {
    if (!id) return { teamMember: '' }
    const name = teamMemberLabel(id)
    return name === undefined ? {} : { teamMember: name }
  }
  // What the read-only sidebar and details show: this form's own successful
  // write until the host's props catch up (ownWrite), else the host's labels.
  // Edit opens on the stored values, so what is shown is what is edited.
  // A cleared own write ('') shows as cleared; an id the catalog cannot name
  // falls back to the host's label.
  const shownLabel = (
    ownWrite: boolean,
    id: string,
    label: (id: string) => string | undefined,
    hostLabel: string
  ) => (ownWrite ? (id ? (label(id) ?? hostLabel) : '') : hostLabel)
  const shownStatus = shownLabel(
    statusField.ownWrite,
    statusField.stored.statusId,
    statusLabel,
    status
  )
  const shownSubStatus = shownLabel(
    statusField.ownWrite,
    statusField.stored.substatusId ?? '',
    subStatusLabel,
    subStatus
  )
  const shownQueue = shownLabel(
    queueField.ownWrite,
    queueField.stored,
    queueLabel,
    schedulingQueue
  )
  const shownRegion = shownLabel(
    regionField.ownWrite,
    regionField.stored,
    regionLabel,
    region
  )
  const shownTeamMember = shownLabel(
    teamMemberField.ownWrite,
    teamMemberField.stored,
    teamMemberLabel,
    teamMemberAssigned
  )
  const shownTopics = topicsField.ownWrite
    ? topicOptions
        .filter(t => topicsField.stored.includes(t._id))
        .map(t => t.topic)
    : topics
  const shownArticles = articlesField.ownWrite
    ? knowledgebaseArticleOptions
        .filter(a => articlesField.stored.includes(a._id))
        .map(a => a.articleTitle)
    : knowledgebaseArticles
  // A list built from a label that names several catalog rows holds every
  // such row, and nothing says which one the task has: a change to that list
  // would save the rows it does not have, so it cannot be changed here. (A
  // label that names no row is left out of the list: the editor shows the list
  // a change writes, and the case history records the label's removal.)
  const listNamedAmbiguously = (
    labels: readonly string[],
    names: readonly string[]
  ) => labels.some(label => names.filter(name => name === label).length > 1)
  const topicsAmbiguous =
    !storedTopicIds?.length &&
    !topicsField.ownWrite &&
    listNamedAmbiguously(
      topics,
      topicOptions.map(t => t.topic)
    )
  const articlesAmbiguous =
    !storedArticleIds?.length &&
    !articlesField.ownWrite &&
    listNamedAmbiguously(
      knowledgebaseArticles,
      knowledgebaseArticleOptions.map(a => a.articleTitle)
    )
  type TaskFieldValues = {
    title: string
    description: string
    status: TaskStatusSelection
    queueId: string
    regionId: string
    teamMemberId: string
    nextActionDate: string
    topicIds: string[]
    articleIds: string[]
  }
  // The task fields of a write: each one the user changed, plus each one that
  // holds this form's own write the host has not shown yet (a host that fills
  // a left-out key from its own copy, which lags, would undo that write).
  // Every other field is left out, and the host keeps it: a value the props
  // have not refreshed is never written back over a change made elsewhere,
  // and a guess from labels is never written at all.
  const fieldsForWrite = (
    values: TaskFieldValues,
    changed: Partial<Record<keyof TaskFieldValues, boolean>>
  ) => {
    const writable = (
      key: keyof TaskFieldValues,
      field: { ownWrite: boolean }
    ) => changed[key] === true || field.ownWrite
    return {
      ...(writable('title', titleField) ? { title: values.title } : {}),
      ...(writable('description', descriptionField)
        ? { description: values.description }
        : {}),
      // A status still waiting for the host's own sub-status is sent only by
      // the Save that changes it: sent again, it would make the host pick anew
      // over a sub-status chosen since.
      ...(writable('status', statusField) &&
      (changed.status === true || values.status.substatusId !== undefined)
        ? {
            statusId: values.status.statusId,
            ...(values.status.substatusId === undefined
              ? {}
              : { substatusId: values.status.substatusId }),
          }
        : {}),
      ...(writable('queueId', queueField)
        ? { schedulingQueueId: values.queueId }
        : {}),
      ...(writable('regionId', regionField)
        ? { regionId: values.regionId }
        : {}),
      ...(writable('teamMemberId', teamMemberField)
        ? {
            // The name with the id, for a host that stores names; left out
            // when the list cannot name the id (the host's name is then
            // another member's: code review round 24 of goobs-frontend#87).
            ...memberNameForWrite(values.teamMemberId),
            teamMemberId: values.teamMemberId,
          }
        : {}),
      ...(writable('nextActionDate', nextActionDateField)
        ? { nextActionDate: values.nextActionDate }
        : {}),
      ...(writable('topicIds', topicsField)
        ? { topicIds: values.topicIds }
        : {}),
      ...(writable('articleIds', articlesField)
        ? { articleIds: values.articleIds }
        : {}),
    }
  }
  // A draft that left the sub-status to the host says nothing more once the
  // host shows that status with a sub-status of its own (a colleague's, or its
  // default): saving it would make the host pick again over that one.
  const statusSettled =
    statusField.value.substatusId === undefined &&
    statusField.stored.substatusId !== undefined &&
    statusField.value.statusId === statusField.stored.statusId
  const editedStatus = statusSettled ? statusField.stored : statusField.value
  const editedStatusId = editedStatus.statusId
  // Under a new parent no child is chosen yet: the host picks one. That is its
  // own choice in the list, apart from the blank one, so "none" can be picked.
  const offersHostChoice =
    editedStatusId !== statusField.stored.statusId ||
    statusField.stored.substatusId === undefined
  const editedSubStatusId = editedStatus.substatusId ?? HOST_CHOICE
  const editedQueueId = queueField.value
  const editedRegionId = regionField.value
  const editedTeamMemberId = teamMemberField.value
  const editedTopicIds = topicsField.value
  const editedArticleIds = articlesField.value

  // Knowledge Base tab state
  const [kbSearchTerm, setKbSearchTerm] = useState('')
  const [selectedArticleForView, setSelectedArticleForView] =
    useState<RawArticle | null>(null)

  // Comments tab section state
  const [commentSection, setCommentSection] =
    useState<CommentSection>('external')
  const shownCommentSection = useLatestRef(commentSection)

  // Company notes (administration -> company context) and customer notes
  // (company -> customer context) live on THOSE records, so each is keyed by
  // its own record id and has its own write boundary, shared in shape with
  // the task's: awaited, single-flight, a refusal kept with the draft.
  const [isEditingCompanyNotes, setIsEditingCompanyNotes] = useState(false)
  const companyNotesField = useEditableField(
    companyInternalNotes || '',
    associatedCompanyId ?? ''
  )
  const companyNotesWrite = useWriteBoundary(
    'Unable to save the company notes. Please retry.',
    associatedCompanyId ?? ''
  )
  const [isEditingCustomerNotes, setIsEditingCustomerNotes] = useState(false)
  const customerNotesField = useEditableField(
    customerInternalNotes || '',
    associatedCustomerId ?? ''
  )
  const customerNotesWrite = useWriteBoundary(
    'Unable to save the customer notes. Please retry.',
    associatedCustomerId ?? ''
  )

  // Resolution tab state
  const [isEditingResolution, setIsEditingResolution] = useState(false)
  // The resolution is a record field like the others: shown from the host's
  // saved values (or this form's own write), edited as a draft that Cancel
  // drops, and never carried to another task.
  const resolutionField = useEditableField<ResolutionValues>(
    {
      reason: storedResolutionReason ?? '',
      prevention: storedResolutionPrevention ?? '',
      recurring: storedResolutionRecurring ?? '',
      writeup: storedResolutionWriteup ?? '',
    },
    taskId,
    sameResolution
  )
  const savedResolution = resolutionField.stored
  // A resolution is saved when any of its four answers is (the view showed
  // only a write-up or reason, so one with only a prevention or recurring
  // answer looked unsaved: code review round 23 of goobs-frontend#87).
  const hasSavedResolution = Object.values(savedResolution).some(Boolean)
  const resolutionDraft = resolutionField.value
  const setResolutionDraft = (patch: Partial<ResolutionValues>) =>
    resolutionField.set({ ...resolutionField.value, ...patch })

  // Sidebar collapsed state
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)

  // Per-task UI state follows the task. A host may keep this form mounted and
  // switch records (a router moving between tickets): the editors the last
  // task had open, its drafts (a comment, a meeting form, a cancel reason, a
  // reschedule) and its selections and searches never carry over. Record
  // values have record-keyed homes (useEditableField, useWriteBoundary); view
  // preferences (the tab, the comment section, the sidebar) are kept.
  // Adjusted during render, so the last task's state is never painted.
  const [uiTaskId, setUiTaskId] = useState(taskId)
  // The company and customer the shown task's notes belong to, as last
  // rendered: their messages are keyed by them, not by the task.
  const notesRecords = {
    company: associatedCompanyId ?? '',
    customer: associatedCustomerId ?? '',
  }
  const [uiNotesRecords, setUiNotesRecords] = useState(notesRecords)
  if (uiTaskId !== taskId) {
    setUiTaskId(taskId)
    // The left task's editors and drafts are reset below, so the messages the
    // user already saw about them go too (a "Please retry" with nothing left
    // to retry). A refusal that lands after this, unseen, is kept for the
    // return (useWriteBoundary.forget). The notes editors close too: their
    // messages, keyed by the company or customer the left task showed, go
    // with them (code review round 21 of goobs-frontend#87: they showed on
    // the next task of the same company).
    for (const write of [editWrite, kbWrite, resolutionWrite, meetingWrite])
      write.forget(uiTaskId)
    companyNotesWrite.forget(uiNotesRecords.company)
    customerNotesWrite.forget(uiNotesRecords.customer)
    setIsEditMode(false)
    setIsEditingCompanyNotes(false)
    setIsEditingCustomerNotes(false)
    setIsEditingResolution(false)
    // A comment refused after the user left this task comes back with its
    // text and message (in its own section: an internal note never returns
    // as a public reply); otherwise the drafts start empty.
    const late = lateCommentRefusals[taskId]
    imageDrafts.forget([
      imageDraftKey('external', uiTaskId),
      imageDraftKey('internal', uiTaskId),
    ])
    if (late?.post)
      imageDrafts.restore(imageDraftKey(late.post.section), late.post.images)
    setCommentDrafts(
      late?.post
        ? { ...NO_COMMENT_DRAFTS, [late.post.section]: late.post.text }
        : NO_COMMENT_DRAFTS
    )
    setCommentError(late?.post?.message ?? null)
    if (late?.post) setCommentSection(late.post.section)
    setEditingCommentId(late?.edit?.commentId ?? null)
    setEditingCommentText(late?.edit?.text ?? '')
    setEditingCommentImages(late?.edit?.images ?? [])
    setEditCommentError(late?.edit?.message ?? null)
    if (late)
      setLateCommentRefusals(kept => {
        const next = { ...kept }
        delete next[taskId]
        return next
      })
    setViewingRevisionHistoryId(null)
    setSchedulingView('list')
    setSelectedMeeting(null)
    setMeetingTitle('')
    setMeetingAttendeeName('')
    setMeetingAttendeeEmail('')
    setMeetingDate(null)
    setMeetingTime(null)
    setMeetingDuration('30')
    setMeetingType('video')
    setMeetingLocation('')
    setMeetingNotes('')
    setCancelReason('')
    setRescheduleDate(null)
    setRescheduleTime(null)
    setRescheduleDuration('30')
    setKbSearchTerm('')
    setSelectedArticleForView(null)
  }
  if (
    uiNotesRecords.company !== notesRecords.company ||
    uiNotesRecords.customer !== notesRecords.customer
  ) {
    setUiNotesRecords(notesRecords)
  }

  useEffect(() => {
    if (typeof window === 'undefined') return

    const mediaQuery = window.matchMedia('(max-width: 960px)')
    const handleChange = () => setIsMobile(mediaQuery.matches)

    handleChange()
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange)
      return () => mediaQuery.removeEventListener('change', handleChange)
    }

    mediaQuery.addListener(handleChange)
    return () => mediaQuery.removeListener(handleChange)
  }, [])

  // The sidebar cannot stay collapsed at mobile widths (it becomes the only
  // route to the field rows). Adjusting during render rather than from an
  // effect (react-hooks/set-state-in-effect) means the collapsed sidebar is
  // never painted at a mobile width for one frame. This converges: the
  // re-render sees isSidebarCollapsed === false and the branch is skipped.
  if (isMobile && isSidebarCollapsed) {
    setIsSidebarCollapsed(false)
  }

  // A history failure follows a write that already succeeded: it is shown as
  // exactly that, by the surface that made the write (its `report`).
  const reportHistoryFailure =
    (report: (message: string) => void) => (error: unknown) =>
      report(
        `Changes saved, but the case history could not be updated: ${refusalMessage(
          error,
          'no reason was given'
        )}`
      )

  // Helper function to log case updates for audit trail. `report` is where a
  // failure to record the entry is shown: the write's own surface.
  const logCaseUpdate = (
    report: (message: string) => void,
    updateType: CaseUpdate['updateType'],
    description: string,
    fieldChanged?: string,
    oldValue?: string,
    newValue?: string
  ) => {
    if (canWriteTask && onCaseUpdate) {
      // Build the case update object, only including defined optional properties
      const caseUpdateData: {
        updateType: CaseUpdate['updateType']
        description: string
        fieldChanged?: string
        oldValue?: string
        newValue?: string
      } = {
        updateType,
        description,
      }
      if (fieldChanged !== undefined) {
        caseUpdateData.fieldChanged = fieldChanged
      }
      if (oldValue !== undefined) {
        caseUpdateData.oldValue = oldValue
      }
      if (newValue !== undefined) {
        caseUpdateData.newValue = newValue
      }
      // The audit entry follows a write that already succeeded: a failure to
      // record it (thrown or rejected) is reported as exactly that, never as a
      // failed save, and never left as an unhandled rejection.
      try {
        void Promise.resolve(onCaseUpdate(taskId, caseUpdateData)).catch(
          reportHistoryFailure(report)
        )
      } catch (error) {
        reportHistoryFailure(report)(error)
      }
    }
  }

  // The "keep edited values in sync with current props" effects that used to
  // live here are expressed at the field sites above through useEditableField,
  // adjusted during render instead of after paint.

  // --- Hydration-safe date/time formatting ---------------------------------
  // The server cannot know the viewer's locale or time zone, so formatting a
  // date with the ambient locale/zone during render produces different text on
  // the server vs the client (breaking hydration) and shows the wrong
  // wall-clock time. We render a deterministic fixed-locale + UTC value on the
  // server and the first client render, then switch to the viewer's own locale
  // + zone right after mount. Gate: scripts/a11y-lints/locale-format-in-render.ts.
  // `isHydrated` is false for the SSR pass and the hydrating render, true
  // afterwards, so locale/zone are DERIVED rather than pushed into state from
  // a mount effect (react-hooks/set-state-in-effect). The rendered text is
  // identical in both phases to what the old two-state version produced.
  const isHydrated = React.useSyncExternalStore(
    subscribeToNothing,
    getHydratedSnapshot,
    getServerSnapshot
  )
  const dateLocale: string =
    isHydrated && typeof navigator !== 'undefined' && navigator.language
      ? navigator.language
      : 'en-US'
  const dateZone: string | undefined = isHydrated ? undefined : 'UTC'
  const formatLocalDateTime = (
    value: string | number | Date,
    options?: Intl.DateTimeFormatOptions
  ): string =>
    new Date(value).toLocaleString(dateLocale, {
      ...options,
      timeZone: dateZone,
    })
  const formatLocalDate = (
    value: string | number | Date,
    options?: Intl.DateTimeFormatOptions
  ): string =>
    new Date(value).toLocaleDateString(dateLocale, {
      ...options,
      timeZone: dateZone,
    })
  const formatLocalTime = (
    value: string | number | Date,
    options?: Intl.DateTimeFormatOptions
  ): string =>
    new Date(value).toLocaleTimeString(dateLocale, {
      ...options,
      timeZone: dateZone,
    })

  const isSacred = styles?.theme === 'sacred'
  const isDark = styles?.theme === 'dark'
  // Theme value for the [data-theme] attribute on the styled root (sacred is
  // the hardcoded default class; light / dark are attribute overrides).
  const theme = styles?.theme || 'sacred'
  // Booleans surfaced as data-* attribute strings.
  const mobileAttr = isMobile ? 'true' : undefined

  // Determine product/service info dynamically based on IDs
  const productServiceInfo = useMemo(() => {
    if (productId) {
      const product = rawProducts.find(p => p._id === productId)
      return {
        type: 'product' as const,
        label: 'Product',
        name: product?.productName || productServiceName || 'Unknown Product',
      }
    } else if (serviceId) {
      const service = rawServices.find(s => s._id === serviceId)
      return {
        type: 'service' as const,
        label: 'Service',
        name: service?.serviceName || productServiceName || 'Unknown Service',
      }
    }
    // Fallback to productOrService if IDs are not provided
    return {
      type: productOrService,
      label: productOrService === 'product' ? 'Product' : 'Service',
      name: productServiceName || 'Not set',
    }
  }, [
    productId,
    serviceId,
    productOrService,
    productServiceName,
    rawProducts,
    rawServices,
  ])

  // Dropdown options for edit mode

  const queueDropdownOptions: DropdownOption[] = useMemo(
    () =>
      withStoredChoice(
        [
          { value: '', _id: '' },
          ...schedulingQueueOptions.map(queue => ({
            value: queue.queueName,
            _id: queue._id,
          })),
        ],
        queueField.stored,
        schedulingQueue
      ),
    [schedulingQueueOptions, queueField.stored, schedulingQueue]
  )

  const regionDropdownOptions: DropdownOption[] = useMemo(
    () =>
      withStoredChoice(
        [
          { value: '', _id: '' },
          ...regionOptions.map(region => ({
            value: region.regionName,
            _id: region._id,
          })),
        ],
        regionField.stored,
        region
      ),
    [regionOptions, regionField.stored, region]
  )

  const statusDropdownOptions: DropdownOption[] = useMemo(
    () =>
      withStoredChoice(
        [
          { value: '', _id: '' },
          ...statusOptions.map(status => ({
            value: status.status,
            _id: status._id,
          })),
        ],
        statusField.stored.statusId,
        status
      ),
    [statusOptions, statusField.stored.statusId, status]
  )

  const filteredSubStatusOptions = useMemo(() => {
    if (!editedStatusId) return []
    return subStatusOptions.filter(sub => sub.statusId === editedStatusId)
  }, [subStatusOptions, editedStatusId])

  // The stored child is offered under its stored parent only: a new parent
  // starts with no child.
  const storedChildShown =
    editedStatusId === statusField.stored.statusId
      ? (statusField.stored.substatusId ?? '')
      : ''
  const subStatusDropdownOptions: DropdownOption[] = useMemo(
    () =>
      withStoredChoice(
        [
          ...(offersHostChoice
            ? [{ value: DEFAULT_SUBSTATUS, _id: HOST_CHOICE }]
            : []),
          { value: '', _id: '' },
          ...filteredSubStatusOptions.map(subStatus => ({
            value: subStatus.subStatus,
            _id: subStatus._id,
          })),
        ],
        storedChildShown,
        subStatus
      ),
    [filteredSubStatusOptions, storedChildShown, subStatus, offersHostChoice]
  )

  // A stored member the list no longer has (a deactivated employee) is
  // offered under the host's name, as the queue and region are: the editor
  // showed none while the sidebar named them (code review round 24 of
  // goobs-frontend#87).
  const teamMemberDropdownOptions: DropdownOption[] = useMemo(
    () =>
      withStoredChoice(
        [
          { value: '', _id: '' },
          ...teamMemberOptions.map(member => ({
            value: memberName(member),
            _id: member._id,
          })),
        ],
        teamMemberField.stored,
        teamMemberAssigned
      ),
    [teamMemberOptions, teamMemberField.stored, teamMemberAssigned]
  )

  // One history entry per article linked or unlinked, the same from the
  // Knowledgebase tab and from a sidebar Save.
  const logArticleLink = (
    report: (message: string) => void,
    linked: boolean,
    title: string
  ) =>
    logCaseUpdate(
      report,
      linked ? 'knowledgebase_attached' : 'knowledgebase_removed',
      (linked
        ? 'Attached knowledge base article: '
        : 'Removed knowledge base article: ') + title,
      'knowledgebaseArticles',
      linked ? undefined : title,
      linked ? title : undefined
    )

  const handleEditClick = () => {
    // A pending write (a KB link, a resolution save) must settle first, or
    // the editor would open on values that write is about to change.
    if (!canWriteTask || editWrite.isPending()) return
    editWrite.setError(null)
    editFields.forEach(field => field.reset())
    setIsEditMode(true)
    // A customer's only editors, the title and description, are in this tab.
    if (viewerIsCustomer) setActiveTab('details')
  }

  const handleSaveEdit = async () => {
    if (!canWriteTask) return
    // The exact values this Save sends. On success these, and nothing typed
    // later, become the stored values (the editors are read-only meanwhile).
    const newTitle = editedText(titleField)
    const newDescription = editedText(descriptionField)
    if (newTitle === '' || newDescription === '') {
      editWrite.setError(newTitle === '' ? BLANK_TITLE : BLANK_DESCRIPTION)
      setActiveTab('details')
      return
    }
    const sent: TaskFieldValues = {
      title: newTitle ?? titleField.stored,
      description: newDescription ?? descriptionField.stored,
      status: editedStatus,
      queueId: queueField.value,
      regionId: regionField.value,
      teamMemberId: teamMemberField.value,
      nextActionDate: nextActionDateField.value,
      topicIds: topicsField.value,
      articleIds: articlesField.value,
    }
    // The fields the user changed. Only these become this form's own writes:
    // an untouched field keeps following the host (and one left out of the
    // write as a guess must not be shown as saved either).
    const changed = {
      title: newTitle !== undefined,
      description: newDescription !== undefined,
      status: statusField.dirty && !statusSettled,
      queueId: queueField.dirty,
      regionId: regionField.dirty,
      teamMemberId: teamMemberField.dirty,
      nextActionDate: nextActionDateField.dirty,
      topicIds: topicsField.dirty,
      articleIds: articlesField.dirty,
    }
    // Nothing changed: there is nothing to write, so no write is made and
    // the editor just closes. An
    // empty payload would still reach the host as a write ({ _id } on the
    // board), which a host that fills left-out keys would apply.
    if (!Object.values(changed).some(Boolean)) {
      editWrite.setError(null)
      setIsEditMode(false)
      return
    }
    // A changed list that holds rows guessed from a shared name is refused,
    // and the draft is kept (see listNamedAmbiguously).
    if (changed.topicIds && topicsAmbiguous) {
      editWrite.setError(AMBIGUOUS_TOPICS)
      return
    }
    if (changed.articleIds && articlesAmbiguous) {
      editWrite.setError(AMBIGUOUS_ARTICLES)
      return
    }
    // History compares what was sent with what was stored BEFORE this write
    // (the committed value, else the props), never with lagging props or a
    // host refresh that lands mid-write, so a change made elsewhere is not
    // logged as this user's and an optimistic host does not hide theirs.
    const was = {
      title: titleField.stored,
      description: descriptionField.stored,
      status: statusField.stored,
      queueId: queueField.stored,
      regionId: regionField.stored,
      teamMemberId: teamMemberField.stored,
      topicIds: topicsField.stored,
      articleIds: articlesField.stored,
    }
    // Whether each previous value is this form's own write: then it is exact
    // (a value it cleared is "None"), while the host's label may lag.
    const wasOwn = {
      status: statusField.ownWrite,
      queueId: queueField.ownWrite,
      regionId: regionField.ownWrite,
      teamMemberId: teamMemberField.ownWrite,
      topicIds: topicsField.ownWrite,
    }
    // The host's values as this write starts: a newer host value wins over
    // what this write sent (useEditableField's commit).
    const since = {
      title: titleField.writeStart,
      description: descriptionField.writeStart,
      status: statusField.writeStart,
      queueId: queueField.writeStart,
      regionId: regionField.writeStart,
      teamMemberId: teamMemberField.writeStart,
      nextActionDate: nextActionDateField.writeStart,
      topicIds: topicsField.writeStart,
      articleIds: articlesField.writeStart,
    }
    const payload = fieldsForWrite(sent, changed)
    // A label from the host that names no catalog row is left out of its list
    // (the editor shows the list a change writes), so a write that sends the
    // list drops it: history records each such removal.
    const droppedTopics = droppedLabels(
      'topicIds' in payload,
      topicsField.ownWrite,
      storedTopicIds,
      topics,
      topicOptions.map(t => t.topic)
    )
    const droppedArticles = droppedLabels(
      'articleIds' in payload,
      articlesField.ownWrite,
      storedArticleIds,
      knowledgebaseArticles,
      knowledgebaseArticleOptions.map(a => a.articleTitle)
    )
    await editWrite.run(
      () => onEdit(payload),
      context => {
        if (context.current) setIsEditMode(false)
        if (changed.title) titleField.commit(sent.title, { since: since.title })
        if (changed.description)
          descriptionField.commit(sent.description, {
            since: since.description,
          })
        if (changed.status)
          statusField.commit(sent.status, { since: since.status })
        if (changed.queueId)
          queueField.commit(sent.queueId, { since: since.queueId })
        if (changed.regionId)
          regionField.commit(sent.regionId, { since: since.regionId })
        if (changed.teamMemberId)
          teamMemberField.commit(sent.teamMemberId, {
            since: since.teamMemberId,
          })
        if (changed.nextActionDate)
          nextActionDateField.commit(sent.nextActionDate, {
            since: since.nextActionDate,
          })
        if (changed.topicIds)
          topicsField.commit(sent.topicIds, { since: since.topicIds })
        if (changed.articleIds)
          articlesField.commit(sent.articleIds, { since: since.articleIds })

        // History names a cleared field "None", and an id the catalog
        // cannot name "Unknown"; the previous value falls back to the host's
        // label when its id could not be identified.
        const nowLabel = (
          id: string,
          label: (id: string) => string | undefined
        ) => (id ? label(id) || 'Unknown' : 'None')
        // A previous value from this form's own write is named like a new one;
        // one from the host falls back to its label when its id is unknown.
        const wasLabel = (
          id: string,
          label: (id: string) => string | undefined,
          hostLabel: string,
          own: boolean
        ) =>
          own
            ? nowLabel(id, label)
            : id
              ? (label(id) ?? hostLabel)
              : hostLabel || 'None'

        if (changed.title)
          logCaseUpdate(
            context.report,
            'field_update',
            `Changed title from "${was.title}" to "${sent.title}"`,
            'title',
            was.title,
            sent.title
          )

        if (changed.description)
          logCaseUpdate(
            context.report,
            'field_update',
            'Updated the description',
            'description',
            summary(was.description) || 'None',
            summary(sent.description)
          )

        if (sent.status.statusId !== was.status.statusId) {
          const oldStatus = wasLabel(
            was.status.statusId,
            statusLabel,
            status,
            wasOwn.status
          )
          const newStatus = nowLabel(sent.status.statusId, statusLabel)
          logCaseUpdate(
            context.report,
            'status_change',
            `Changed status from "${oldStatus}" to "${newStatus}"`,
            'status',
            oldStatus,
            newStatus
          )
        }

        // Under the same status, "none" in place of the host's default is a
        // change; under a new one both only say that no sub-status was picked.
        if (
          sent.status.statusId === was.status.statusId
            ? sent.status.substatusId !== was.status.substatusId
            : (sent.status.substatusId ?? '') !== (was.status.substatusId ?? '')
        ) {
          const oldSubStatus =
            was.status.substatusId === undefined
              ? DEFAULT_SUBSTATUS
              : wasLabel(
                  was.status.substatusId,
                  subStatusLabel,
                  subStatus,
                  wasOwn.status
                )
          const newSubStatus =
            sent.status.substatusId === undefined
              ? DEFAULT_SUBSTATUS
              : nowLabel(sent.status.substatusId, subStatusLabel)
          logCaseUpdate(
            context.report,
            'substatus_change',
            `Changed sub-status from "${oldSubStatus}" to "${newSubStatus}"`,
            'subStatus',
            oldSubStatus,
            newSubStatus
          )
        }

        if (sent.queueId !== was.queueId) {
          const oldQueue = wasLabel(
            was.queueId,
            queueLabel,
            schedulingQueue,
            wasOwn.queueId
          )
          const newQueue = nowLabel(sent.queueId, queueLabel)
          logCaseUpdate(
            context.report,
            'queue_change',
            `Changed scheduling queue from "${oldQueue}" to "${newQueue}"`,
            'schedulingQueue',
            oldQueue,
            newQueue
          )
        }

        if (sent.regionId !== was.regionId) {
          const oldRegion = wasLabel(
            was.regionId,
            regionLabel,
            region,
            wasOwn.regionId
          )
          const newRegion = nowLabel(sent.regionId, regionLabel)
          logCaseUpdate(
            context.report,
            'region_change',
            `Changed region from "${oldRegion}" to "${newRegion}"`,
            'region',
            oldRegion,
            newRegion
          )
        }

        if (sent.teamMemberId !== was.teamMemberId) {
          const memberLabel = (id: string, hostLabel: string, own: boolean) =>
            id
              ? (teamMemberLabel(id) ??
                (own ? 'Unknown' : hostLabel || 'Unknown'))
              : own || !hostLabel
                ? 'Unassigned'
                : hostLabel
          const oldMember = memberLabel(
            was.teamMemberId,
            teamMemberAssigned,
            wasOwn.teamMemberId
          )
          const newMember = memberLabel(sent.teamMemberId, '', true)
          logCaseUpdate(
            context.report,
            'assignment',
            `Changed assignment from "${oldMember}" to "${newMember}"`,
            'teamMember',
            oldMember,
            newMember
          )
        }

        if (!sameIds(sent.topicIds, was.topicIds) || droppedTopics.length > 0) {
          const topicLabel = (id: string) =>
            topicOptions.find(t => t._id === id)?.topic
          // Like nowLabel and wasLabel, for a list: each id by its catalog
          // name or "Unknown", "None" when empty; a previous value from the
          // host keeps the host's labels unless the catalog names every id
          // and no label of the host's is being dropped.
          const nowTopics = (ids: readonly string[]) =>
            ids.map(id => topicLabel(id) || 'Unknown').join(', ') || 'None'
          const oldTopics =
            wasOwn.topicIds ||
            (droppedTopics.length === 0 &&
              was.topicIds.length > 0 &&
              was.topicIds.every(id => topicLabel(id) !== undefined))
              ? nowTopics(was.topicIds)
              : topics.join(', ') || 'None'
          const newTopics = nowTopics(sent.topicIds)
          logCaseUpdate(
            context.report,
            'topic_change',
            `Changed topics from "${oldTopics}" to "${newTopics}"`,
            'topics',
            oldTopics,
            newTopics
          )
        }

        // Articles, as the Knowledgebase tab records them: one entry per
        // article unlinked or linked. (The next-action date has no editor
        // here, so a Save never changes it.)
        if (
          !sameIds(sent.articleIds, was.articleIds) ||
          droppedArticles.length > 0
        ) {
          const articleTitle = (id: string) =>
            knowledgebaseArticleOptions.find(a => a._id === id)?.articleTitle ||
            'Unknown'
          for (const title of droppedArticles)
            logArticleLink(context.report, false, title)
          for (const id of was.articleIds)
            if (!sent.articleIds.includes(id))
              logArticleLink(context.report, false, articleTitle(id))
          for (const id of sent.articleIds)
            if (!was.articleIds.includes(id))
              logArticleLink(context.report, true, articleTitle(id))
        }
      }
    )
  }

  const handleCancelEdit = () => {
    if (editWrite.isPending()) return
    editWrite.setError(null)
    // Drop every draft: each field shows its stored value again.
    editFields.forEach(field => field.reset())
    setIsEditMode(false)
  }

  const renderSidebar = () => (
    <div
      className={cssStyles.sidebar}
      data-collapsed={isSidebarCollapsed ? 'true' : undefined}
      data-mobile={mobileAttr}
    >
      {/* Collapse/Expand Button — the »/« glyph is meaningless to a screen
          reader, so name the control explicitly and expose its state via
          aria-expanded (WCAG 4.1.2). */}
      <button
        type="button"
        data-action="toggle"
        onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        className={cssStyles.collapseButton}
        aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!isSidebarCollapsed}
        title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        <span aria-hidden="true">{isSidebarCollapsed ? '»' : '«'}</span>
      </button>

      {/* Collapsed State - Show icon only */}
      {isSidebarCollapsed ? (
        <div className={cssStyles.collapsedIcons}>
          <div title="Ticket Summary" className={cssStyles.collapsedIcon}>
            <span aria-hidden="true">📋</span>
          </div>
        </div>
      ) : (
        <>
          <div
            className={cx(
              cssStyles.sectionTitle,
              cssStyles.sectionTitleSidebar
            )}
          >
            Ticket Summary
          </div>

          <div className={cssStyles.fieldRow}>
            <div className={cssStyles.fieldLabel}>Ticket #</div>
            {/* The record's id is internal. Slicing it painted `companyT` / `administ`
                (portal QA PQ-07/39). There is no public ticket number on the task,
                so the row says so instead of inventing one from the id. */}
            <div className={cssStyles.fieldValue}>No number</div>
          </div>

          {/* Product or Service - Dynamically determined */}
          <div className={cssStyles.fieldRow}>
            <div className={cssStyles.fieldLabel}>
              {productServiceInfo.label}
            </div>
            <div className={cssStyles.fieldValue}>
              {productServiceInfo.name}
            </div>
          </div>

          {/* Queue - Editable in edit mode */}
          {isEditMode && canEditCompanyFields ? (
            <div className={cssStyles.editFieldWrap}>
              <Dropdown
                label="Queue"
                options={queueDropdownOptions}
                value={editedQueueId}
                onChange={value => queueField.set(value)}
                styles={{
                  theme: styles?.theme || 'light',
                  disabled: editWrite.pending,
                }}
              />
            </div>
          ) : (
            <div className={cssStyles.fieldRow}>
              <div className={cssStyles.fieldLabel}>Queue</div>
              <div className={cssStyles.fieldValue}>
                {shownQueue || 'Not set'}
              </div>
            </div>
          )}

          {/* Region - Editable in edit mode */}
          {isEditMode && canEditCompanyFields ? (
            <div className={cssStyles.editFieldWrap}>
              <Dropdown
                label="Region"
                options={regionDropdownOptions}
                value={editedRegionId}
                onChange={value => regionField.set(value)}
                styles={{
                  theme: styles?.theme || 'light',
                  disabled: editWrite.pending,
                }}
              />
            </div>
          ) : (
            <div className={cssStyles.fieldRow}>
              <div className={cssStyles.fieldLabel}>Region</div>
              <div className={cssStyles.fieldValue}>
                {shownRegion || 'Not set'}
              </div>
            </div>
          )}

          {/* Status - Editable in edit mode */}
          {isEditMode && canEditCompanyFields ? (
            <div className={cssStyles.editFieldWrap}>
              <Dropdown
                label="Status"
                options={statusDropdownOptions}
                value={editedStatusId}
                onChange={value => {
                  // A new parent leaves the child to the host until a choice is
                  // made; one that has no children clears it.
                  // The stored parent picked again brings back its stored
                  // child, so a status picked away and back is no change
                  // (code review round 20 of goobs-frontend#87: it kept an
                  // empty child, which Save wrote over the stored one). The
                  // Dropdown reports no pick of the option already selected.
                  const storedChild =
                    value === statusField.stored.statusId
                      ? statusField.stored.substatusId
                      : subStatusOptions.some(sub => sub.statusId === value)
                        ? undefined
                        : ''
                  statusField.set({
                    statusId: value,
                    substatusId: storedChild,
                  })
                }}
                styles={{
                  theme: styles?.theme || 'light',
                  disabled: editWrite.pending,
                }}
              />
            </div>
          ) : (
            <div className={cssStyles.fieldRow}>
              <div className={cssStyles.fieldLabel}>Status</div>
              <div className={cssStyles.fieldValue}>
                {shownStatus || 'Not set'}
              </div>
            </div>
          )}

          {/* Substatus - Editable in edit mode */}
          {isEditMode && canEditCompanyFields
            ? (filteredSubStatusOptions.length > 0 ||
                storedChildShown !== '') && (
                <div className={cssStyles.editFieldWrap}>
                  <Dropdown
                    label="Substatus"
                    options={subStatusDropdownOptions}
                    value={editedSubStatusId}
                    onChange={value =>
                      statusField.set({
                        statusId: editedStatusId,
                        substatusId: value === HOST_CHOICE ? undefined : value,
                      })
                    }
                    styles={{
                      theme: styles?.theme || 'light',
                      // Under a parent that is only a label, a child change
                      // would write no parent: pick a parent first.
                      disabled:
                        !editedStatusId ||
                        isHeldLabel(editedStatusId) ||
                        editWrite.pending,
                    }}
                  />
                </div>
              )
            : shownSubStatus && (
                <div className={cssStyles.fieldRow}>
                  <div className={cssStyles.fieldLabel}>Substatus</div>
                  <div className={cssStyles.fieldValue}>{shownSubStatus}</div>
                </div>
              )}

          {/* Severity changes always use the dedicated, justified callback. */}
          <div className={cssStyles.fieldRow}>
            <div className={cssStyles.fieldLabel}>Severity</div>
            <div className={cssStyles.fieldValue}>{severity}</div>
          </div>
          {setSeverity && (
            <SeverityChange
              key={taskId}
              taskId={taskId}
              currentSeverity={severity}
              severityOptions={severityOptions}
              onSet={setSeverity}
              reasonPlaceholder={raiseSeverityReasonPlaceholder}
              theme={styles?.theme || 'light'}
            />
          )}
          {viewerIsCustomer && canWriteTask && onCustomerSetStatus && (
            <CustomerStatusPicker
              key={taskId}
              taskId={taskId}
              currentStatus={status}
              currentSubStatus={subStatus}
              statuses={customerAllowedStatuses}
              subStatuses={customerAllowedSubStatuses}
              onSet={onCustomerSetStatus}
              theme={styles?.theme || 'light'}
            />
          )}

          {/* Assigned To - Editable in edit mode */}
          {isEditMode && canEditCompanyFields ? (
            <div className={cssStyles.editFieldWrap}>
              <Dropdown
                label="Assigned To"
                options={teamMemberDropdownOptions}
                value={editedTeamMemberId}
                onChange={value => teamMemberField.set(value)}
                styles={{
                  theme: styles?.theme || 'light',
                  disabled: editWrite.pending,
                }}
              />
            </div>
          ) : (
            shownTeamMember && (
              <div className={cssStyles.fieldRow}>
                <div className={cssStyles.fieldLabel}>Assigned To</div>
                <div className={cssStyles.fieldValue}>{shownTeamMember}</div>
              </div>
            )
          )}

          {/* Topics are staff-managed workflow metadata. */}
          {isEditMode && canEditCompanyFields ? (
            <div className={cssStyles.editFieldWrap}>
              <MultiSelectChip
                label="Topics"
                value={editedTopicIds}
                onChange={(selectedIds: string[]) =>
                  topicsField.set(selectedIds)
                }
                options={topicOptions.map(t => ({
                  value: t.topic,
                  _id: t._id,
                }))}
                styles={{
                  theme: styles?.theme || 'light',
                  disabled: editWrite.pending,
                }}
              />
            </div>
          ) : (
            shownTopics.length > 0 && (
              <div className={cssStyles.fieldRow}>
                <div className={cssStyles.fieldLabel}>Topics</div>
                <div className={cssStyles.fieldValue}>
                  {shownTopics.join(', ')}
                </div>
              </div>
            )
          )}

          {/* KB links are staff-managed workflow metadata. */}
          {isEditMode && canEditCompanyFields ? (
            <div className={cssStyles.editFieldWrap}>
              <MultiSelectChip
                label="KB Articles"
                value={editedArticleIds}
                onChange={(selectedIds: string[]) =>
                  articlesField.set(selectedIds)
                }
                options={knowledgebaseArticleOptions.map(a => ({
                  value: a.articleTitle,
                  _id: a._id,
                }))}
                styles={{
                  theme: styles?.theme || 'light',
                  disabled: editWrite.pending,
                }}
              />
            </div>
          ) : (
            shownArticles.length > 0 && (
              <div className={cssStyles.fieldRow}>
                <div className={cssStyles.fieldLabel}>KB Articles</div>
                <div className={cssStyles.fieldValue}>
                  {shownArticles.join(', ')}
                </div>
              </div>
            )
          )}

          {nextActionDate && (
            <div className={cssStyles.fieldRow}>
              <div className={cssStyles.fieldLabel}>Next Action</div>
              <div className={cssStyles.fieldValue}>{nextActionDate}</div>
            </div>
          )}

          <div className={cssStyles.actionButtons} data-mobile={mobileAttr}>
            {canWriteTask &&
              (isEditMode ? (
                <>
                  <button
                    className={cx(
                      cssStyles.button,
                      cssStyles.flexButton,
                      cssStyles.saveButton
                    )}
                    data-action="save"
                    onClick={handleSaveEdit}
                    disabled={editWrite.pending}
                    aria-busy={editWrite.pending}
                  >
                    Save
                  </button>
                  <button
                    className={cx(
                      cssStyles.button,
                      cssStyles.flexButton,
                      cssStyles.ghostButton
                    )}
                    data-action="cancel"
                    onClick={handleCancelEdit}
                    disabled={editWrite.pending}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    className={cx(
                      cssStyles.button,
                      cssStyles.flexButton,
                      cssStyles.editButton
                    )}
                    data-action="edit"
                    onClick={handleEditClick}
                    disabled={editWrite.pending}
                  >
                    Edit
                  </button>
                  {onDelete && (
                    <button
                      className={cx(cssStyles.button, cssStyles.deleteButton)}
                      data-action="delete"
                      onClick={onDelete}
                    >
                      Delete
                    </button>
                  )}
                </>
              ))}
          </div>

          <div
            className={cx(
              cssStyles.actionButtons,
              cssStyles.actionButtonsSpacedTop
            )}
            data-mobile={mobileAttr}
          >
            <button
              className={cx(
                cssStyles.button,
                cssStyles.fullWidthButton,
                cssStyles.ghostButton
              )}
              data-action="back"
              onClick={onBack}
            >
              Back to Board
            </button>
          </div>
        </>
      )}
    </div>
  )

  const renderDetailsTab = () => {
    // Saves company notes (updates the company record, NOT task comments).
    // The editor closes and history is logged only once the write succeeds.
    const handleSaveCompanyNotes = async () => {
      if (!onUpdateCompanyNotes || !associatedCompanyId) return
      // Nothing changed: no write and no history entry, the editor closes
      // (code review round 17 of goobs-frontend#87).
      if (!companyNotesField.dirty) {
        companyNotesWrite.setError(null)
        companyNotesField.reset()
        setIsEditingCompanyNotes(false)
        return
      }
      const companyId = associatedCompanyId
      const previous = companyNotesField.stored
      const next = companyNotesField.value
      const since = companyNotesField.writeStart
      await companyNotesWrite.run(
        () => onUpdateCompanyNotes(companyId, next),
        context => {
          companyNotesField.commit(next, { since })
          if (context.current) setIsEditingCompanyNotes(false)
          logCaseUpdate(
            context.report,
            'customer_notes_update',
            `Updated company internal notes`,
            'companyInternalNotes',
            previous || '(empty)',
            summary(next)
          )
        }
      )
    }

    // Saves customer notes (updates the customer record, NOT task comments).
    const handleSaveCustomerNotes = async () => {
      if (!onUpdateCustomerNotes || !associatedCustomerId) return
      // Nothing changed: no write and no history entry, the editor closes.
      if (!customerNotesField.dirty) {
        customerNotesWrite.setError(null)
        customerNotesField.reset()
        setIsEditingCustomerNotes(false)
        return
      }
      const customerId = associatedCustomerId
      const previous = customerNotesField.stored
      const next = customerNotesField.value
      const since = customerNotesField.writeStart
      await customerNotesWrite.run(
        () => onUpdateCustomerNotes(customerId, next),
        context => {
          customerNotesField.commit(next, { since })
          if (context.current) setIsEditingCustomerNotes(false)
          logCaseUpdate(
            context.report,
            'customer_notes_update',
            `Updated customer internal notes`,
            'customerInternalNotes',
            previous || '(empty)',
            summary(next)
          )
        }
      )
    }

    return (
      <>
        <div className={cssStyles.twoColumnGrid}>
          {/* Left Column - User Info */}
          <div className={cssStyles.card}>
            <div
              className={cx(
                cssStyles.sectionTitle,
                cssStyles.sectionTitleTopReset
              )}
            >
              User
            </div>

            <div className={cssStyles.fieldRow}>
              <div className={cssStyles.fieldLabel}>Requestor</div>
              <div className={cssStyles.fieldValue}>{createdBy}</div>
            </div>

            <div className={cssStyles.fieldRow}>
              <div className={cssStyles.fieldLabel}>Customer</div>
              <div className={cssStyles.fieldValue}>
                {customerAssigned.trim() || 'No customer'}
              </div>
            </div>
          </div>

          {/* Right Column - Details */}
          <div className={cssStyles.card}>
            <div
              className={cx(
                cssStyles.sectionTitle,
                cssStyles.sectionTitleTopReset
              )}
            >
              Details
            </div>

            {/* A customer with write access edits their own words too: these
                are the only fields the Edit button opens for one. */}
            {isEditMode && canWriteTask ? (
              <>
                <div className={cssStyles.editFieldWrap}>
                  <TextField
                    label="Title"
                    value={titleField.value}
                    onChange={value => {
                      // With the title filled in, a blank description is
                      // the next thing Save would refuse.
                      if (editWrite.error === BLANK_TITLE && value.trim())
                        editWrite.setError(
                          editedText(descriptionField) === ''
                            ? BLANK_DESCRIPTION
                            : null
                        )
                      titleField.set(value)
                    }}
                    error={
                      editWrite.error === BLANK_TITLE ? BLANK_TITLE : undefined
                    }
                    styles={{
                      theme: styles?.theme || 'light',
                      required: true,
                      disabled: editWrite.pending,
                    }}
                  />
                </div>
                <div className={cssStyles.editFieldWrap}>
                  <TextField
                    label="Description"
                    multiline
                    minRows={6}
                    value={descriptionField.value}
                    onChange={value => {
                      if (editWrite.error === BLANK_DESCRIPTION && value.trim())
                        editWrite.setError(null)
                      descriptionField.set(value)
                    }}
                    error={
                      editWrite.error === BLANK_DESCRIPTION
                        ? BLANK_DESCRIPTION
                        : undefined
                    }
                    styles={{
                      theme: styles?.theme || 'light',
                      required: true,
                      disabled: editWrite.pending,
                    }}
                  />
                </div>
              </>
            ) : (
              <>
                <div className={cssStyles.fieldRow}>
                  <div className={cssStyles.fieldLabel}>Title</div>
                  <div className={cssStyles.fieldValue}>
                    {titleField.stored}
                  </div>
                </div>

                <div className={cssStyles.fieldRow}>
                  <div className={cssStyles.fieldLabel}>Description</div>
                  <div
                    className={`${cssStyles.fieldValue} ${cssStyles.multilineValue}`}
                  >
                    {descriptionField.stored}
                  </div>
                </div>
              </>
            )}

            {shownTopics.length > 0 && (
              <div className={cssStyles.fieldRow}>
                <div className={cssStyles.fieldLabel}>Topics</div>
                <div className={cssStyles.fieldValue}>
                  {shownTopics.join(', ')}
                </div>
              </div>
            )}

            {shownArticles.length > 0 && (
              <div className={cssStyles.fieldRow}>
                <div className={cssStyles.fieldLabel}>KB Articles</div>
                <div className={cssStyles.fieldValue}>
                  {shownArticles.join(', ')}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Staff-private company record; never render it to a customer audience. */}
        {associatedCompanyId && !viewerIsCustomer && (
          <div
            data-notes="company"
            className={cx(cssStyles.card, cssStyles.cardSpacedTop)}
          >
            <div className={cssStyles.notesHeaderRow}>
              <div
                className={cx(
                  cssStyles.sectionTitle,
                  cssStyles.notesHeaderTitle
                )}
              >
                Internal Company Notes
                {associatedCompanyName && (
                  <span className={cssStyles.notesHeaderSuffix}>
                    ({associatedCompanyName})
                  </span>
                )}
              </div>
              {!isEditingCompanyNotes && onUpdateCompanyNotes && (
                <button
                  data-action="edit"
                  onClick={() => {
                    if (companyNotesWrite.isPending()) return
                    companyNotesField.reset()
                    companyNotesWrite.setError(null)
                    setIsEditingCompanyNotes(true)
                  }}
                  disabled={companyNotesWrite.pending}
                  className={cx(
                    cssStyles.notesEditButton,
                    companyNotesWrite.pending && cssStyles.buttonDisabled
                  )}
                >
                  {companyNotesField.stored ? 'Edit Note' : '+ Add Note'}
                </button>
              )}
            </div>

            <p className={cssStyles.notesHelpText}>
              These notes are attached to the company record and will appear on
              all tasks for this company. For task-specific internal comments,
              use the Comments tab.
            </p>

            {companyNotesWrite.error && (
              <div role="alert" className={cssStyles.errorBanner}>
                {companyNotesWrite.error}
              </div>
            )}

            {/* Edit Company Notes Form */}
            {isEditingCompanyNotes ? (
              <div className={cssStyles.notesEditForm}>
                <textarea
                  value={companyNotesField.value}
                  onChange={e => companyNotesField.set(e.target.value)}
                  readOnly={companyNotesWrite.pending}
                  placeholder="Add internal notes about this company..."
                  aria-label="Internal company notes"
                  className={cssStyles.notesTextarea}
                />
                <div className={cssStyles.notesFormActions}>
                  <button
                    data-action="save"
                    onClick={handleSaveCompanyNotes}
                    disabled={companyNotesWrite.pending}
                    aria-busy={companyNotesWrite.pending}
                    className={cssStyles.notesSaveButton}
                  >
                    Save Note
                  </button>
                  <button
                    data-action="cancel"
                    onClick={() => {
                      companyNotesField.reset()
                      companyNotesWrite.setError(null)
                      setIsEditingCompanyNotes(false)
                    }}
                    disabled={companyNotesWrite.pending}
                    className={cssStyles.smallCancelButton}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : companyNotesField.stored ? (
              /* Display Company Notes - from company record */
              <div className={cssStyles.notesDisplay}>
                <div className={cssStyles.notesDisplayHeader}>
                  <span aria-hidden="true">🏢</span>
                  <span>Company Notes</span>
                </div>
                <div className={cssStyles.notesDisplayBody}>
                  {companyNotesField.stored}
                </div>
              </div>
            ) : (
              /* Empty State */
              <div className={cssStyles.emptyPlaceholder}>
                No internal company notes yet. Click &quot;+ Add Note&quot; to
                add one.
              </div>
            )}
          </div>
        )}

        {/* Internal Customer Notes Section — shown when associatedCustomerId is
            provided AND the viewer is staff.

            These notes are the COMPANY's private record ABOUT the customer
            ("attached to the customer record and will appear on all tasks for
            this customer"), so on a customer's own ticket view they are not the
            customer's to read or write — the section is not rendered at all. The
            customer's channel is the Comments tab, which is attributed to them
            and visible to both sides. The server refuses the write independently;
            this is the rendering half of the same rule. */}
        {associatedCustomerId && !viewerIsCustomer && (
          <div
            data-notes="customer"
            className={cx(cssStyles.card, cssStyles.cardSpacedTop)}
          >
            <div className={cssStyles.notesHeaderRow}>
              <div
                className={cx(
                  cssStyles.sectionTitle,
                  cssStyles.notesHeaderTitle
                )}
              >
                Internal Customer Notes
                {associatedCustomerName && (
                  <span className={cssStyles.notesHeaderSuffix}>
                    ({associatedCustomerName})
                  </span>
                )}
              </div>
              {!isEditingCustomerNotes && onUpdateCustomerNotes && (
                <button
                  data-action="edit"
                  onClick={() => {
                    if (customerNotesWrite.isPending()) return
                    customerNotesField.reset()
                    customerNotesWrite.setError(null)
                    setIsEditingCustomerNotes(true)
                  }}
                  disabled={customerNotesWrite.pending}
                  className={cx(
                    cssStyles.notesEditButton,
                    customerNotesWrite.pending && cssStyles.buttonDisabled
                  )}
                >
                  {customerNotesField.stored ? 'Edit Note' : '+ Add Note'}
                </button>
              )}
            </div>

            <p className={cssStyles.notesHelpText}>
              These notes are attached to the customer record and will appear on
              all tasks for this customer. For task-specific internal comments,
              use the Comments tab.
            </p>

            {customerNotesWrite.error && (
              <div role="alert" className={cssStyles.errorBanner}>
                {customerNotesWrite.error}
              </div>
            )}

            {/* Edit Customer Notes Form */}
            {isEditingCustomerNotes ? (
              <div className={cssStyles.notesEditForm}>
                <textarea
                  value={customerNotesField.value}
                  onChange={e => customerNotesField.set(e.target.value)}
                  readOnly={customerNotesWrite.pending}
                  placeholder="Add internal notes about this customer..."
                  aria-label="Internal customer notes"
                  className={cssStyles.notesTextarea}
                ></textarea>
                <div className={cssStyles.notesFormActions}>
                  <button
                    data-action="save"
                    onClick={handleSaveCustomerNotes}
                    disabled={customerNotesWrite.pending}
                    aria-busy={customerNotesWrite.pending}
                    className={cssStyles.notesSaveButton}
                  >
                    Save Note
                  </button>
                  <button
                    data-action="cancel"
                    onClick={() => {
                      customerNotesField.reset()
                      customerNotesWrite.setError(null)
                      setIsEditingCustomerNotes(false)
                    }}
                    disabled={customerNotesWrite.pending}
                    className={cssStyles.smallCancelButton}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : customerNotesField.stored ? (
              /* Display Customer Notes - from customer record */
              <div className={cssStyles.notesDisplay}>
                <div className={cssStyles.notesDisplayHeader}>
                  <span aria-hidden="true">📋</span>
                  <span>Customer Notes</span>
                </div>
                <div className={cssStyles.notesDisplayBody}>
                  {customerNotesField.stored}
                </div>
              </div>
            ) : (
              /* Empty State */
              <div className={cssStyles.emptyPlaceholder}>
                No internal customer notes yet. Click &quot;+ Add Note&quot; to
                add one.
              </div>
            )}
          </div>
        )}
      </>
    )
  }

  const renderCommentsTab = () => {
    const handleEditCommentClick = (comment: Comment) => {
      editCommentSession.current++
      editCommentRevision.current++
      setEditCommentError(null)
      setEditingCommentId(comment._id)
      setEditingCommentText(withoutInternalMarker(comment.text))
      setEditingCommentImages(comment.images ?? [])
    }

    const handleSaveCommentEdit = async (comment: Comment) => {
      const commentId = comment._id
      const images = editingCommentImages
      const typed = editingCommentText.trim()
      if (!typed || !onEditComment) return
      // "Added 2 images" is this form's own sentence: it follows the count.
      const text =
        images.length > 0 &&
        typed === imagesOnlyText(comment.images?.length ?? 0)
          ? imagesOnlyText(images.length)
          : typed
      // An edit never changes who can read a comment, so the marker is not the
      // user's to delete: the box leaves it out and Save puts it back.
      const marker = isInternalText(comment.text) ? `${INTERNAL_MARKER} ` : ''
      const forTask = taskId
      if (!editCommentLock.acquire(forTask)) return
      const revision = editCommentRevision.current
      const session = editCommentSession.current
      const visit = taskVisit.current
      setEditCommentError(null)
      try {
        await onEditComment(commentId, `${marker}${text}`, images)
        if (editCommentRevision.current === revision) {
          setEditingCommentId(null)
          setEditingCommentText('')
        }
      } catch (error) {
        const message = refusalMessage(error, 'Reply could not be saved')
        if (commentTask.current !== forTask) {
          // The user left the task: kept for their return.
          keepLateCommentRefusal(forTask, {
            edit: { commentId, text: typed, message, images },
          })
        } else if (
          taskVisit.current !== visit &&
          editingCommentIdRef.current === null
        ) {
          // Left and came back: the switch closed the editor. Reopen it with
          // the refused text and the message.
          setEditingCommentId(commentId)
          setEditingCommentText(typed)
          setEditingCommentImages(images)
          setEditCommentError(message)
        } else if (editCommentSession.current === session) {
          setEditCommentError(message)
        } else {
          // Its editor is gone (cancelled, or another comment's is open): a
          // refusal dropped here left the user believing the edit saved
          // (code review round 24 of goobs-frontend#87). It shows with the
          // comments.
          setCommentError(`Your edit to a reply was not saved: ${message}`)
        }
      } finally {
        editCommentLock.release(forTask)
      }
    }

    const handleCancelCommentEdit = () => {
      // A late completion must not close an editor reopened after Cancel.
      editCommentSession.current++
      editCommentRevision.current++
      setEditCommentError(null)
      setEditingCommentId(null)
      setEditingCommentText('')
    }

    // Filter comments based on section
    const publicComments = comments.filter(c => !isInternalText(c.text))
    const internalNotes = viewerIsCustomer
      ? []
      : comments.filter(c => isInternalText(c.text))
    const currentComments =
      viewerIsCustomer || commentSection === 'external'
        ? publicComments
        : internalNotes

    const handleAddComment = async () => {
      const section = commentSection
      const imageKey = imageDraftKey(section)
      const picked = imageDrafts.draftFor(imageKey)
      if (picked.uploading > 0) return
      const images = [...picked.images]
      const typed = commentDrafts[section].trim()
      const text =
        typed || (images.length > 0 ? imagesOnlyText(images.length) : '')
      if (!canWriteTask || !text) return
      const forTask = taskId
      if (!commentLock.acquire(forTask)) return
      const revision = commentRevision.current[section]
      const visit = taskVisit.current
      setCommentError(null)
      const latestReport = beginCommentReport()
      const report = (message: string) => {
        if (commentTask.current === taskId) latestReport(message)
      }
      try {
        if (section === 'internal') {
          // Prefix with [INTERNAL] for internal notes
          await onComment(`${INTERNAL_MARKER} ${text}`, taskId, images)
          logCaseUpdate(
            report,
            'internal_comment',
            `Added internal comment`,
            'internalComment',
            undefined,
            text.substring(0, 100) + (text.length > 100 ? '...' : '')
          )
        } else {
          await onComment(text, taskId, images)
          logCaseUpdate(
            report,
            'comment',
            `Added external comment`,
            'comment',
            undefined,
            text.substring(0, 100) + (text.length > 100 ? '...' : '')
          )
        }
        if (commentRevision.current[section] === revision)
          setCommentDraft(section, '')
        imageDrafts.sent(imageKey, images)
      } catch (error) {
        const message = refusalMessage(error, 'Reply could not be saved')
        if (commentTask.current !== forTask) {
          // The user left the task: kept for their return.
          keepLateCommentRefusal(forTask, {
            post: { text: typed, section, message, images },
          })
        } else {
          // Left and came back: the switch reset the draft. Bring it back,
          // in its section, unless the user has started another there.
          const started = shownImageDrafts.current[section]
          const restore =
            taskVisit.current !== visit &&
            !commentDraftsRef.current[section] &&
            started.images.length + started.uploading === 0
          if (restore) {
            setCommentDraft(section, typed)
            imageDrafts.restore(imageKey, images)
            setCommentSection(section)
          }
          // The draft stays in its own section; shown under the other one, the
          // message names the section it was for.
          setCommentError(
            restore || shownCommentSection.current === section
              ? message
              : `${section === 'internal' ? 'Your internal note' : 'Your comment'} was not saved: ${message}`
          )
        }
      } finally {
        commentLock.release(forTask)
      }
    }

    const imageDraft = imageDrafts.draftFor(imageDraftKey(commentSection))

    // Runtime accent color for the section description left border + add button.
    const isInternal = !viewerIsCustomer && commentSection === 'internal'
    // External accent: sacred gold else blue. Internal accent: sacred / amber.
    const sectionAccent = isInternal
      ? isSacred
        ? '#FF9800'
        : 'var(--goobs-warn)'
      : isSacred
        ? 'var(--goobs-gold)'
        : 'var(--goobs-info)'

    // Add-comment textarea border (internal gets amber accent).
    const commentInputBorderVars = isInternal
      ? ({
          ['--st-input-border']: isSacred
            ? 'rgba(255, 152, 0, 0.3)'
            : 'var(--goobs-warn)',
        } as React.CSSProperties)
      : undefined

    // Submit button colors (internal amber, external blue/gold).
    const submitVars = (
      isInternal
        ? {
            ['--st-submit-bg']: isSacred
              ? 'rgba(255, 152, 0, 0.2)'
              : isDark
                ? '#78350f'
                : 'var(--goobs-warn)',
            ['--st-submit-color']: isSacred
              ? '#FF9800'
              : 'var(--goobs-light-surface)',
          }
        : {
            ['--st-submit-bg']: isSacred
              ? 'var(--goobs-gold-a20)'
              : isDark
                ? 'var(--goobs-light-text-secondary)'
                : 'var(--goobs-info)',
            ['--st-submit-color']: isSacred
              ? 'var(--goobs-gold)'
              : 'var(--goobs-light-surface)',
          }
    ) as React.CSSProperties

    return (
      <div className={cssStyles.card}>
        {/* Section Toggle — two mutually-exclusive views; aria-pressed exposes
            which is active to AT (WCAG 4.1.2). */}
        <div className={cssStyles.commentToggleRow}>
          <button
            type="button"
            className={cssStyles.sectionToggle}
            data-active={commentSection === 'external' ? 'true' : undefined}
            aria-pressed={commentSection === 'external'}
            data-action="select"
            onClick={() => setCommentSection('external')}
          >
            External Comments ({publicComments.length})
          </button>
          {!viewerIsCustomer && (
            <button
              type="button"
              className={cssStyles.sectionToggle}
              data-active={commentSection === 'internal' ? 'true' : undefined}
              aria-pressed={commentSection === 'internal'}
              data-action="select"
              onClick={() => setCommentSection('internal')}
            >
              Internal Comments ({internalNotes.length})
            </button>
          )}
        </div>

        {/* Section Description */}
        <p
          className={cssStyles.sectionDescription}
          style={{ ['--st-accent']: sectionAccent } as React.CSSProperties}
        >
          {commentSection === 'external'
            ? 'External comments are visible to the customer and can be used for customer communication.'
            : 'Internal notes are only visible to employees and are used for internal case discussions.'}
        </p>

        {/* Add Comment */}
        {canWriteTask && (
          <div className={cssStyles.commentInputWrap}>
            <textarea
              value={commentDrafts[commentSection]}
              onChange={e => {
                commentRevision.current[commentSection]++
                setCommentDraft(commentSection, e.target.value)
              }}
              placeholder={
                isInternal
                  ? 'Add an internal note (only visible to employees)...'
                  : 'Add a comment...'
              }
              aria-label={
                isInternal
                  ? 'Add an internal note (only visible to employees)'
                  : 'Add a comment for the customer'
              }
              className={cssStyles.commentTextarea}
              style={commentInputBorderVars}
            />
            {commentImages && (
              <CommentImagePicker
                draft={imageDraft}
                max={imageDrafts.max}
                accept={commentImages.accept}
                disabled={commentLock.pending.includes(taskId)}
                onPick={files => {
                  void imageDrafts.add(
                    imageDraftKey(commentSection),
                    files,
                    taskId
                  )
                }}
                onRemove={image =>
                  imageDrafts.remove(imageDraftKey(commentSection), image)
                }
              />
            )}
            <button
              type="button"
              className={cx(cssStyles.button, cssStyles.commentSubmitButton)}
              style={submitVars}
              data-action="add"
              onClick={handleAddComment}
              disabled={
                commentLock.pending.includes(taskId) || imageDraft.uploading > 0
              }
            >
              {isInternal ? 'Add Internal Note' : 'Send Comment'}
            </button>
            {commentError && <p role="alert">{commentError}</p>}
          </div>
        )}

        {/* Comments List */}
        <div className={cssStyles.commentsList}>
          {currentComments.length === 0 ? (
            <p className={cssStyles.centeredMuted}>
              {!isInternal
                ? 'No external comments yet. Be the first to communicate with the customer!'
                : 'No internal notes yet. Add notes for your team!'}
            </p>
          ) : (
            currentComments.map(comment => {
              // For internal notes, strip the [INTERNAL] prefix for display
              const displayText =
                commentSection === 'internal'
                  ? withoutInternalMarker(comment.text)
                  : comment.text

              // Runtime border + left accent for the comment card.
              const commentCardVars = (
                commentSection === 'internal'
                  ? {
                      ['--st-comment-border']: isSacred
                        ? 'rgba(255, 152, 0, 0.2)'
                        : 'rgba(245, 158, 11, 0.3)',
                      ['--st-comment-accent']: isSacred
                        ? '#FF9800'
                        : 'var(--goobs-warn)',
                    }
                  : {}
              ) as React.CSSProperties

              // WHO rewrote this comment, shown inline (OWNER_QUEUE 2.206, W-1276): a staff moderation edit of a customer's
              // comment must not read as the customer's own words. The explicit `lastEditedBy` wins; otherwise the last
              // non-original revision's editor.
              const lastEditorId =
                comment.lastEditedBy ||
                [...(comment.editHistory ?? [])]
                  .reverse()
                  .find(entry => !entry.isOriginal)?.editedBy

              return (
                <div
                  key={comment._id}
                  className={cssStyles.commentCard}
                  data-internal={
                    commentSection === 'internal' ? 'true' : undefined
                  }
                  style={commentCardVars}
                >
                  <div className={cssStyles.commentCardHeader}>
                    <div className={cssStyles.commentAuthorRow}>
                      <div className={cssStyles.commentAuthorName}>
                        {resolveAuthorName(comment.createdBy)}
                      </div>
                      <div className={cssStyles.commentTimestamp}>
                        {formatLocalDateTime(comment.createdAt)}
                      </div>
                      {lastEditorId && (
                        <span className={cssStyles.commentEditedBy}>
                          {`edited by ${resolveAuthorName(lastEditorId)}`}
                        </span>
                      )}
                      {commentSection === 'internal' && (
                        <span className={cssStyles.internalBadge}>
                          INTERNAL
                        </span>
                      )}
                    </div>
                    <div className={cssStyles.commentActions}>
                      {!viewerIsCustomer &&
                        comment.editHistory &&
                        comment.editHistory.length > 1 && (
                          <button
                            data-action="toggle"
                            onClick={() =>
                              setViewingRevisionHistoryId(
                                viewingRevisionHistoryId === comment._id
                                  ? null
                                  : comment._id
                              )
                            }
                            className={cssStyles.historyToggleButton}
                          >
                            {viewingRevisionHistoryId === comment._id
                              ? 'Hide History'
                              : 'View History'}
                          </button>
                        )}
                      {canWriteTask &&
                        comment.createdBy === currentUserName &&
                        editingCommentId !== comment._id && (
                          <button
                            data-action="edit"
                            onClick={() => handleEditCommentClick(comment)}
                            className={cssStyles.commentEditButton}
                          >
                            Edit
                          </button>
                        )}
                    </div>
                  </div>
                  {canWriteTask && editingCommentId === comment._id ? (
                    <div>
                      <textarea
                        value={editingCommentText}
                        onChange={e => {
                          editCommentRevision.current++
                          setEditingCommentText(e.target.value)
                        }}
                        aria-label="Edit comment"
                        className={cssStyles.commentEditTextarea}
                      />
                      <CommentImageList
                        images={editingCommentImages}
                        label="Images on this comment"
                        onRemove={removed => {
                          editCommentRevision.current++
                          setEditingCommentImages(images =>
                            images.filter(image => image._id !== removed._id)
                          )
                        }}
                      />
                      <div className={cssStyles.inlineButtonRow}>
                        <button
                          data-action="save"
                          onClick={() => handleSaveCommentEdit(comment)}
                          disabled={editCommentLock.pending.includes(taskId)}
                          className={cx(
                            cssStyles.button,
                            cssStyles.tinyButton,
                            cssStyles.saveButton
                          )}
                        >
                          Save
                        </button>
                        <button
                          data-action="cancel"
                          onClick={handleCancelCommentEdit}
                          className={cx(
                            cssStyles.button,
                            cssStyles.tinyButton,
                            cssStyles.ghostButton
                          )}
                        >
                          Cancel
                        </button>
                      </div>
                      {editCommentError && (
                        <p role="alert">{editCommentError}</p>
                      )}
                    </div>
                  ) : (
                    <div className={cssStyles.commentBody}>{displayText}</div>
                  )}
                  {comment.images &&
                    !(canWriteTask && editingCommentId === comment._id) && (
                      <CommentImageList
                        images={comment.images}
                        label={`Images from ${resolveAuthorName(comment.createdBy)}`}
                      />
                    )}
                  {/* Inline revision history display */}
                  {!viewerIsCustomer &&
                    viewingRevisionHistoryId === comment._id &&
                    comment.editHistory &&
                    comment.editHistory.length > 1 && (
                      <div className={cssStyles.revisionHistory}>
                        <div className={cssStyles.revisionHistoryTitle}>
                          Edit History ({comment.editHistory.length} revisions)
                        </div>
                        {comment.editHistory
                          .slice()
                          .reverse()
                          .map((revision, idx) => {
                            // Runtime bg + left accent: original revisions are
                            // highlighted, others are transparent/border.
                            const revisionVars = {
                              ['--st-revision-bg']: revision.isOriginal
                                ? isSacred
                                  ? 'var(--goobs-gold-a10)'
                                  : 'var(--goobs-blue-a10)'
                                : 'transparent',
                              ['--st-revision-accent']: revision.isOriginal
                                ? isSacred
                                  ? 'var(--goobs-gold)'
                                  : 'var(--goobs-info)'
                                : undefined,
                            } as React.CSSProperties
                            return (
                              <div
                                key={revision._id}
                                className={cssStyles.revisionItem}
                                style={{
                                  ...revisionVars,
                                  marginBottom:
                                    idx < comment.editHistory.length - 1
                                      ? '0.5rem'
                                      : 0,
                                }}
                              >
                                <div className={cssStyles.revisionMeta}>
                                  {revision.isOriginal
                                    ? 'Original'
                                    : `Edited by ${revision.editedBy || 'Unknown'}`}
                                  {revision.editedAt && (
                                    <span
                                      className={cssStyles.revisionMetaTime}
                                    >
                                      {formatLocalDateTime(revision.editedAt)}
                                    </span>
                                  )}
                                </div>
                                <div className={cssStyles.revisionText}>
                                  {revision.text}
                                </div>
                              </div>
                            )
                          })}
                      </div>
                    )}
                </div>
              )
            })
          )}
        </div>
      </div>
    )
  }

  const renderCaseUpdatesTab = () => {
    const updateTypeColors: Record<string, string> = {
      created: isSacred
        ? 'var(--goobs-dark-success-text)'
        : isDark
          ? '#10B981'
          : '#10B981',
      status_change: isSacred
        ? 'var(--goobs-dark-info-text)'
        : isDark
          ? 'var(--goobs-info)'
          : 'var(--goobs-info)',
      assignment: isSacred ? '#a78bfa' : isDark ? '#8B5CF6' : '#8B5CF6',
      comment: isSacred
        ? 'var(--goobs-gold)'
        : isDark
          ? 'var(--goobs-warn)'
          : 'var(--goobs-warn)',
      field_update: isSacred ? '#fb923c' : isDark ? '#F97316' : '#F97316',
    }

    return (
      <div className={cssStyles.card}>
        <div
          className={cx(cssStyles.sectionTitle, cssStyles.sectionTitleTopReset)}
        >
          Case Updates ({caseUpdates.length})
        </div>

        {/* Activity Timeline */}
        <div className={cssStyles.commentsList}>
          {caseUpdates.length === 0 ? (
            <p
              className={cx(
                cssStyles.centeredMuted,
                cssStyles.centeredMutedSpacedTop
              )}
            >
              No case updates yet. All task changes will appear here.
            </p>
          ) : (
            caseUpdates.map(update => (
              <div
                key={update._id}
                className={cssStyles.caseUpdateCard}
                style={
                  {
                    ['--st-update-accent']:
                      updateTypeColors[update.updateType] || undefined,
                  } as React.CSSProperties
                }
              >
                <div className={cssStyles.caseUpdateHeader}>
                  <div className={cssStyles.caseUpdateAuthor}>
                    {update.updatedBy}
                  </div>
                  <div className={cssStyles.caseUpdateTimestamp}>
                    {formatLocalDateTime(update.updatedAt)}
                  </div>
                </div>
                <div className={cssStyles.caseUpdateBody}>
                  {update.description}
                </div>
                {update.fieldChanged && (
                  <div className={cssStyles.caseUpdateField}>
                    {update.fieldChanged}: {update.oldValue} → {update.newValue}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    )
  }

  // Filter meetings for this task
  const taskMeetings = meetings.filter(m => m.taskId === taskId)

  // Meeting form reset helper
  const resetMeetingForm = () => {
    setMeetingTitle(`Meeting: ${titleField.stored}`)
    setMeetingAttendeeName('')
    setMeetingAttendeeEmail('')
    setMeetingDate(null)
    setMeetingTime(null)
    setMeetingDuration('30')
    setMeetingType('video')
    setMeetingLocation('')
    setMeetingNotes('')
    meetingWrite.setError(null)
  }

  // Meeting form submission handler
  const handleScheduleMeeting = async () => {
    // Capability gate, not just a null check: a denying meetingPermissions map
    // must stop the action too, not only hide the button.
    if (!canScheduleMeeting || !onScheduleMeeting || meetingWrite.isPending())
      return

    // Validation
    if (!meetingTitle.trim()) {
      meetingWrite.setError('Please enter a meeting title')
      return
    }
    if (!meetingAttendeeName.trim()) {
      meetingWrite.setError('Please enter attendee name')
      return
    }
    if (!meetingAttendeeEmail.trim()) {
      meetingWrite.setError('Please enter attendee email')
      return
    }
    if (!meetingDate || !meetingTime) {
      meetingWrite.setError('Please select a date and time')
      return
    }

    // Combine date and time into a single DateTime
    const startDateTime = new Date(meetingDate)
    startDateTime.setHours(
      meetingTime.getHours(),
      meetingTime.getMinutes(),
      0,
      0
    )
    const endDateTime = new Date(
      startDateTime.getTime() + parseInt(meetingDuration) * 60000
    )
    const scheduled: NewMeetingData = {
      eventTypeName: meetingTitle,
      attendeeName: meetingAttendeeName,
      attendeeEmail: meetingAttendeeEmail,
      startTime: startDateTime.toISOString(),
      endTime: endDateTime.toISOString(),
      status: 'pending',
      location:
        meetingType === 'video'
          ? 'Video Call'
          : meetingType === 'phone'
            ? 'Phone Call'
            : meetingLocation,
      notes: meetingNotes,
      meetingType,
      taskId,
    }

    const viewStillOpen = watchSchedulingView()
    await meetingWrite.run(
      () => onScheduleMeeting(scheduled),
      context => {
        // Navigate first (it clears the message), then log, so a history
        // failure it reports is not wiped.
        if (context.current && viewStillOpen()) {
          resetMeetingForm()
          goToSchedulingView('list')
        }
        // Log case update for meeting scheduled
        logCaseUpdate(
          context.report,
          'meeting_scheduled',
          `Scheduled ${meetingType} meeting with ${meetingAttendeeName} for ${formatLocalDateTime(startDateTime)}`,
          'meeting',
          undefined,
          `${meetingTitle} - ${formatLocalDateTime(startDateTime)}`
        )
      },
      'Failed to schedule meeting'
    )
  }

  // Meeting cancel handler
  const handleCancelMeetingAction = async (meetingId: string) => {
    if (!canCancelMeeting || !onCancelMeeting || meetingWrite.isPending())
      return
    const meeting = meetings.find(m => m._id === meetingId)
    const viewStillOpen = watchSchedulingView()
    await meetingWrite.run(
      () => onCancelMeeting(meetingId, cancelReason),
      context => {
        if (context.current && viewStillOpen()) {
          setCancelReason('')
          setSelectedMeeting(null)
          goToSchedulingView('list')
        }
        // Log case update for meeting cancelled
        logCaseUpdate(
          context.report,
          'meeting_cancelled',
          `Cancelled meeting: ${meeting?.eventTypeName || 'Unknown'}`,
          'meeting',
          meeting?.eventTypeName,
          `Cancelled - Reason: ${cancelReason || 'No reason provided'}`
        )
      },
      'Failed to cancel the meeting'
    )
  }

  // Meeting confirm handler
  const handleConfirmMeetingAction = async (meetingId: string) => {
    if (!canConfirmMeeting || !onConfirmMeeting || meetingWrite.isPending())
      return
    const meeting = meetings.find(m => m._id === meetingId)
    const viewStillOpen = watchSchedulingView()
    await meetingWrite.run(
      () => onConfirmMeeting(meetingId),
      context => {
        if (context.current && viewStillOpen()) {
          setSelectedMeeting(null)
          goToSchedulingView('list')
        }
        // Log case update for meeting confirmed
        logCaseUpdate(
          context.report,
          'meeting_confirmed',
          `Confirmed meeting: ${meeting?.eventTypeName || 'Unknown'}`,
          'meeting',
          undefined,
          `Confirmed - ${formatLocalDateTime(meeting?.startTime || '')}`
        )
      },
      'Failed to confirm the meeting'
    )
  }

  // Meeting reschedule handler
  const handleRescheduleMeetingAction = async () => {
    if (
      !canRescheduleMeeting ||
      !onRescheduleMeeting ||
      !selectedMeeting ||
      meetingWrite.isPending()
    )
      return

    if (!rescheduleDate || !rescheduleTime) {
      meetingWrite.setError('Please select a new date and time')
      return
    }

    const meeting = selectedMeeting
    const originalStart = new Date(meeting.startTime)
    // Combine date and time into a single DateTime
    const newStartDateTime = new Date(rescheduleDate)
    newStartDateTime.setHours(
      rescheduleTime.getHours(),
      rescheduleTime.getMinutes(),
      0,
      0
    )
    const newEndDateTime = new Date(
      newStartDateTime.getTime() + parseInt(rescheduleDuration) * 60000
    )

    const viewStillOpen = watchSchedulingView()
    await meetingWrite.run(
      () =>
        onRescheduleMeeting(
          meeting._id,
          newStartDateTime.toISOString(),
          newEndDateTime.toISOString()
        ),
      context => {
        if (context.current && viewStillOpen()) {
          setRescheduleDate(null)
          setRescheduleTime(null)
          setRescheduleDuration('30')
          setSelectedMeeting(null)
          goToSchedulingView('list')
        }
        // Log case update for meeting rescheduled
        logCaseUpdate(
          context.report,
          'meeting_rescheduled',
          `Rescheduled meeting: ${meeting.eventTypeName}`,
          'meeting',
          formatLocalDateTime(originalStart),
          formatLocalDateTime(newStartDateTime)
        )
      },
      'Failed to reschedule meeting'
    )
  }

  // Initialize reschedule form with current meeting values
  const initializeRescheduleForm = (meeting: TaskMeeting) => {
    const start = new Date(meeting.startTime)
    const end = new Date(meeting.endTime)
    const durationMins = Math.round((end.getTime() - start.getTime()) / 60000)

    // Set date (just the date part)
    const dateOnly = new Date(start)
    dateOnly.setHours(0, 0, 0, 0)
    setRescheduleDate(dateOnly)

    // Set time
    const timeOnly = new Date()
    timeOnly.setHours(start.getHours(), start.getMinutes(), 0, 0)
    setRescheduleTime(timeOnly)

    setRescheduleDuration(String(durationMins))
    meetingWrite.setError(null)
  }

  // Format meeting time for display
  const formatMeetingTime = (start: string, end: string): string => {
    const startTime = new Date(start)
    const endTime = new Date(end)
    return `${formatLocalDate(startTime)} · ${formatLocalTime(startTime, { hour: '2-digit', minute: '2-digit' })} - ${formatLocalTime(endTime, { hour: '2-digit', minute: '2-digit' })}`
  }

  // Get relative time from now
  const getRelativeTime = (dateString: string): string => {
    const now = currentDate
    const date = new Date(dateString)
    const diffMs = date.getTime() - now.getTime()
    if (diffMs < 0) return 'Past'
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
    const diffHours = Math.floor(
      (diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)
    )
    if (diffDays === 0) {
      if (diffHours === 0) return 'Less than an hour'
      return `${diffHours} hours`
    } else if (diffDays === 1) {
      return 'Tomorrow'
    }
    return `${diffDays} days`
  }

  // Get status color for meeting
  const getMeetingStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed':
        return { bg: 'rgba(76, 175, 80, 0.2)', color: '#4CAF50' }
      case 'pending':
        return { bg: 'rgba(33, 150, 243, 0.2)', color: '#2196F3' }
      case 'cancelled':
        return { bg: 'rgba(244, 67, 54, 0.2)', color: '#F44336' }
      case 'rescheduled':
        return { bg: 'rgba(255, 152, 0, 0.2)', color: '#FF9800' }
      case 'completed':
        return { bg: 'rgba(158, 158, 158, 0.2)', color: '#9E9E9E' }
      default:
        return { bg: 'rgba(158, 158, 158, 0.2)', color: '#9E9E9E' }
    }
  }

  // Helper: build the runtime status-color CSS variables for a meeting badge.
  const statusColorVars = (statusColors: {
    bg: string
    color: string
  }): React.CSSProperties =>
    ({
      ['--st-status-bg']: statusColors.bg,
      ['--st-status-color']: statusColors.color,
    }) as React.CSSProperties

  const renderSchedulingTab = () => {
    // Render meeting form view
    if (schedulingView === 'form') {
      return (
        <div className={cssStyles.card}>
          <div
            className={cx(
              cssStyles.sectionTitle,
              cssStyles.cardSectionTitleFlex
            )}
          >
            <span>Schedule New Meeting</span>
            <button
              data-action="cancel"
              onClick={() => {
                resetMeetingForm()
                goToSchedulingView('list')
              }}
              className={cx(cssStyles.button, cssStyles.tinyButtonPad)}
            >
              Cancel
            </button>
          </div>

          {meetingWrite.error && (
            <div className={cssStyles.errorBanner} role="alert">
              {meetingWrite.error}
            </div>
          )}

          {/* Meeting Title */}
          <div className={cssStyles.fieldBlock}>
            <label htmlFor="meeting-title" className={cssStyles.meetingLabel}>
              Meeting Title <span aria-hidden="true">*</span>
            </label>
            <input
              id="meeting-title"
              type="text"
              aria-required="true"
              value={meetingTitle}
              disabled={meetingWrite.pending}
              onChange={e => setMeetingTitle(e.target.value)}
              placeholder="e.g., Project Discussion, Sprint Planning"
              className={cssStyles.meetingInput}
            />
          </div>

          {/* Meeting Type — the radios share name="meetingType"; expose them as
              a named radiogroup so AT announces the group purpose. */}
          <div className={cssStyles.fieldBlock}>
            <span id="meeting-type-label" className={cssStyles.meetingLabel}>
              Meeting Type <span aria-hidden="true">*</span>
            </span>
            <div
              className={cssStyles.radioGroup}
              role="radiogroup"
              aria-labelledby="meeting-type-label"
            >
              {(['video', 'phone', 'in-person'] as const).map(type => (
                <label
                  key={type}
                  className={cssStyles.meetingRadioLabel}
                  data-selected={meetingType === type ? 'true' : undefined}
                >
                  <input
                    type="radio"
                    name="meetingType"
                    value={type}
                    checked={meetingType === type}
                    disabled={meetingWrite.pending}
                    onChange={() => setMeetingType(type)}
                    style={{
                      accentColor: isSacred
                        ? 'var(--goobs-gold)'
                        : 'var(--goobs-info)',
                    }}
                  />
                  {type === 'video'
                    ? 'Video Call'
                    : type === 'phone'
                      ? 'Phone Call'
                      : 'In-Person'}
                </label>
              ))}
            </div>
          </div>

          {/* Location (for in-person) */}
          {meetingType === 'in-person' && (
            <div className={cssStyles.fieldBlock}>
              <label
                htmlFor="meeting-location"
                className={cssStyles.meetingLabel}
              >
                Location <span aria-hidden="true">*</span>
              </label>
              <input
                id="meeting-location"
                type="text"
                aria-required="true"
                value={meetingLocation}
                disabled={meetingWrite.pending}
                onChange={e => setMeetingLocation(e.target.value)}
                placeholder="e.g., Conference Room A"
                className={cssStyles.meetingInput}
              />
            </div>
          )}

          {/* Attendee Info */}
          <div className={cssStyles.twoColForm}>
            <div>
              <label
                htmlFor="meeting-attendee-name"
                className={cssStyles.meetingLabel}
              >
                Attendee Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="meeting-attendee-name"
                type="text"
                aria-required="true"
                value={meetingAttendeeName}
                disabled={meetingWrite.pending}
                onChange={e => setMeetingAttendeeName(e.target.value)}
                placeholder="Full name"
                className={cssStyles.meetingInput}
              />
            </div>
            <div>
              <label
                htmlFor="meeting-attendee-email"
                className={cssStyles.meetingLabel}
              >
                Attendee Email <span aria-hidden="true">*</span>
              </label>
              <input
                id="meeting-attendee-email"
                type="email"
                autoComplete="email"
                aria-required="true"
                value={meetingAttendeeEmail}
                disabled={meetingWrite.pending}
                onChange={e => setMeetingAttendeeEmail(e.target.value)}
                placeholder="email@example.com"
                className={cssStyles.meetingInput}
              />
            </div>
          </div>

          {/* Date & Time */}
          <div
            className={cx(cssStyles.threeColForm, cssStyles.threeColFormSpaced)}
          >
            <DateField
              label="Date *"
              value={meetingDate}
              onChange={date => setMeetingDate(date)}
              styles={{
                theme: 'sacred',
                marginBottom: '0',
                disabled: meetingWrite.pending,
              }}
            />
            <TimeField
              label="Start Time *"
              value={meetingTime}
              onChange={time => setMeetingTime(time)}
              styles={{ theme: 'sacred', disabled: meetingWrite.pending }}
            />
            <Dropdown
              label="Duration"
              value={meetingDuration}
              onChange={value => setMeetingDuration(value)}
              options={[
                { value: '15', _id: '15' },
                { value: '30', _id: '30' },
                { value: '45', _id: '45' },
                { value: '60', _id: '60' },
                { value: '90', _id: '90' },
                { value: '120', _id: '120' },
              ]}
              styles={{
                theme: 'sacred',
                marginBottom: '0',
                disabled: meetingWrite.pending,
              }}
            />
          </div>

          {/* Notes */}
          <div className={cssStyles.fieldBlock}>
            <label htmlFor="meeting-notes" className={cssStyles.meetingLabel}>
              Notes
            </label>
            <textarea
              id="meeting-notes"
              value={meetingNotes}
              disabled={meetingWrite.pending}
              onChange={e => setMeetingNotes(e.target.value)}
              placeholder="Any additional information..."
              rows={3}
              className={cx(cssStyles.meetingInput, cssStyles.meetingTextarea)}
            />
          </div>

          {/* Submit Button */}
          <div className={cssStyles.formActionsRight}>
            <button
              data-action="cancel"
              onClick={() => {
                resetMeetingForm()
                goToSchedulingView('list')
              }}
              disabled={meetingWrite.pending}
              className={cx(
                cssStyles.button,
                meetingWrite.pending && cssStyles.buttonDisabled
              )}
            >
              Cancel
            </button>
            {/* HIDDEN, not disabled, when the capability is unavailable: a
                greyed-out "Schedule Meeting" still advertises a capability this
                deployment does not have. Only `meetingWrite.pending` — a
                transient in-flight state — disables it. */}
            {canScheduleMeeting && (
              <button
                data-action="create"
                onClick={handleScheduleMeeting}
                disabled={meetingWrite.pending}
                className={cx(
                  cssStyles.button,
                  cssStyles.primaryButton,
                  meetingWrite.pending && cssStyles.buttonDisabled
                )}
              >
                {meetingWrite.pending ? 'Scheduling...' : 'Schedule Meeting'}
              </button>
            )}
          </div>
        </div>
      )
    }

    // Render meeting details view
    if (schedulingView === 'details' && selectedMeeting) {
      const statusColors = getMeetingStatusColor(selectedMeeting.status)
      const startTime = new Date(selectedMeeting.startTime)
      const endTime = new Date(selectedMeeting.endTime)
      const isUpcoming = startTime > currentDate
      const isPending = selectedMeeting.status === 'pending'
      const isActive =
        selectedMeeting.status !== 'cancelled' &&
        selectedMeeting.status !== 'completed'

      return (
        <div className={cssStyles.card}>
          <div
            className={cx(
              cssStyles.sectionTitle,
              cssStyles.cardSectionTitleFlex
            )}
          >
            <span>Meeting Details</span>
            <button
              data-action="back"
              onClick={() => {
                setSelectedMeeting(null)
                goToSchedulingView('list')
              }}
              className={cx(cssStyles.button, cssStyles.tinyButtonPad)}
            >
              Back to List
            </button>
          </div>

          {meetingWrite.error && (
            <div className={cssStyles.errorBanner} role="alert">
              {meetingWrite.error}
            </div>
          )}

          {/* Status Badge */}
          <div className={cssStyles.statusBadgeWrap}>
            <span
              className={cssStyles.statusBadge}
              style={statusColorVars(statusColors)}
            >
              {selectedMeeting.status.charAt(0).toUpperCase() +
                selectedMeeting.status.slice(1)}
            </span>
          </div>

          {/* Meeting Title */}
          <div className={cssStyles.meetingTitleWrap}>
            <div className={cssStyles.meetingTitleLarge}>
              {selectedMeeting.eventTypeName}
            </div>
          </div>

          {/* Meeting Info Grid */}
          <div className={cssStyles.meetingInfoGrid}>
            <div>
              <div className={cssStyles.meetingInfoLabel}>Date</div>
              <div className={cssStyles.meetingInfoValue}>
                {formatLocalDate(startTime, {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </div>
            </div>
            <div>
              <div className={cssStyles.meetingInfoLabel}>Time</div>
              <div className={cssStyles.meetingInfoValue}>
                {formatLocalTime(startTime, {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                -{' '}
                {formatLocalTime(endTime, {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
            <div>
              <div className={cssStyles.meetingInfoLabel}>Attendee</div>
              <div className={cssStyles.meetingInfoValue}>
                {selectedMeeting.attendeeName}
              </div>
              <div className={cssStyles.meetingInfoSub}>
                {selectedMeeting.attendeeEmail}
              </div>
            </div>
            <div>
              <div className={cssStyles.meetingInfoLabel}>Location</div>
              <div className={cssStyles.meetingInfoValue}>
                {selectedMeeting.location || 'Not specified'}
              </div>
            </div>
          </div>

          {/* Notes */}
          {selectedMeeting.notes && (
            <div className={cssStyles.meetingNotesBox}>
              <div className={cssStyles.meetingInfoLabel}>Notes</div>
              <div className={cssStyles.meetingNotesBody}>
                {selectedMeeting.notes}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className={cssStyles.detailActions}>
            {isPending && canConfirmMeeting && (
              <button
                data-action="confirm"
                disabled={meetingWrite.pending}
                onClick={() => handleConfirmMeetingAction(selectedMeeting._id)}
                className={cx(cssStyles.button, cssStyles.confirmButton)}
              >
                Confirm Meeting
              </button>
            )}
            {isActive && isUpcoming && canRescheduleMeeting && (
              <button
                data-action="reschedule"
                onClick={() => {
                  initializeRescheduleForm(selectedMeeting)
                  goToSchedulingView('reschedule')
                }}
                className={cx(cssStyles.button, cssStyles.amberButton)}
              >
                Reschedule
              </button>
            )}
            {isActive && isUpcoming && canCancelMeeting && (
              <button
                data-action="cancel-meeting"
                disabled={meetingWrite.pending}
                onClick={() => handleCancelMeetingAction(selectedMeeting._id)}
                className={cx(cssStyles.button, cssStyles.dangerButton)}
              >
                Cancel Meeting
              </button>
            )}
          </div>
        </div>
      )
    }

    // Render reschedule view
    if (schedulingView === 'reschedule' && selectedMeeting) {
      const originalStart = new Date(selectedMeeting.startTime)

      return (
        <div className={cssStyles.card}>
          <div
            className={cx(
              cssStyles.sectionTitle,
              cssStyles.cardSectionTitleFlex
            )}
          >
            <span>Reschedule Meeting</span>
            <button
              data-action="cancel"
              onClick={() => {
                setRescheduleDate(null)
                setRescheduleTime(null)
                setRescheduleDuration('30')
                meetingWrite.setError(null)
                goToSchedulingView('details')
              }}
              className={cx(cssStyles.button, cssStyles.tinyButtonPad)}
            >
              Cancel
            </button>
          </div>

          {meetingWrite.error && (
            <div className={cssStyles.errorBanner} role="alert">
              {meetingWrite.error}
            </div>
          )}

          {/* Current Meeting Info */}
          <div className={cssStyles.currentScheduleBox}>
            <div className={cssStyles.meetingInfoLabel}>Current Schedule</div>
            <div className={cssStyles.currentScheduleTitle}>
              {selectedMeeting.eventTypeName}
            </div>
            <div className={cssStyles.currentScheduleSub}>
              {formatLocalDate(originalStart, {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
              {' at '}
              {formatLocalTime(originalStart, {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
          </div>

          {/* New Date & Time */}
          <div className={cssStyles.rescheduleSection}>
            <div
              className={cx(
                cssStyles.meetingLabel,
                cssStyles.meetingLabelBlock
              )}
            >
              Select New Date & Time
            </div>
            <div className={cssStyles.threeColForm}>
              <DateField
                label="New Date *"
                value={rescheduleDate}
                onChange={date => setRescheduleDate(date)}
                styles={{
                  theme: 'sacred',
                  marginBottom: '0',
                  disabled: meetingWrite.pending,
                }}
              />
              <TimeField
                label="New Time *"
                value={rescheduleTime}
                onChange={time => setRescheduleTime(time)}
                styles={{ theme: 'sacred', disabled: meetingWrite.pending }}
              />
              <Dropdown
                label="Duration"
                value={rescheduleDuration}
                onChange={value => setRescheduleDuration(value)}
                options={[
                  { value: '15', _id: '15' },
                  { value: '30', _id: '30' },
                  { value: '45', _id: '45' },
                  { value: '60', _id: '60' },
                  { value: '90', _id: '90' },
                  { value: '120', _id: '120' },
                ]}
                styles={{
                  theme: 'sacred',
                  marginBottom: '0',
                  disabled: meetingWrite.pending,
                }}
              />
            </div>
          </div>

          {/* Preview New Time */}
          {rescheduleDate && rescheduleTime && (
            <div className={cssStyles.previewBox}>
              <div className={cssStyles.previewLabel}>New Schedule Preview</div>
              <div className={cssStyles.previewValue}>
                {(() => {
                  const previewDateTime = new Date(rescheduleDate)
                  previewDateTime.setHours(
                    rescheduleTime.getHours(),
                    rescheduleTime.getMinutes(),
                    0,
                    0
                  )
                  const endTime = new Date(
                    previewDateTime.getTime() +
                      parseInt(rescheduleDuration) * 60000
                  )
                  return (
                    <>
                      {formatLocalDate(previewDateTime, {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                      {' at '}
                      {formatLocalTime(previewDateTime, {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {' - '}
                      {formatLocalTime(endTime, {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </>
                  )
                })()}
              </div>
            </div>
          )}

          {/* Submit Button */}
          <div className={cssStyles.formActionsRight}>
            <button
              data-action="cancel"
              onClick={() => {
                setRescheduleDate(null)
                setRescheduleTime(null)
                setRescheduleDuration('30')
                meetingWrite.setError(null)
                goToSchedulingView('details')
              }}
              disabled={meetingWrite.pending}
              className={cx(
                cssStyles.button,
                meetingWrite.pending && cssStyles.buttonDisabled
              )}
            >
              Cancel
            </button>
            {/* The reschedule view is only reachable from a control that is
                itself gated, but the submit is gated too: the view survives a
                state change and a submit that cannot fire must not be drawn. */}
            {canRescheduleMeeting && (
              <button
                data-action="confirm"
                onClick={handleRescheduleMeetingAction}
                disabled={
                  meetingWrite.pending || !rescheduleDate || !rescheduleTime
                }
                className={cx(
                  cssStyles.button,
                  cssStyles.amberButton,
                  (meetingWrite.pending ||
                    !rescheduleDate ||
                    !rescheduleTime) &&
                    cssStyles.buttonDisabled
                )}
              >
                {meetingWrite.pending
                  ? 'Rescheduling...'
                  : 'Confirm Reschedule'}
              </button>
            )}
          </div>
        </div>
      )
    }

    // Render meeting list view (default)
    const bookingRequests = taskMeetings.filter(
      m => m.status === 'pending' && new Date(m.startTime) > currentDate
    )
    const scheduledMeetings = taskMeetings.filter(
      m => m.status !== 'pending' || new Date(m.startTime) <= currentDate
    )

    return (
      <div className={cssStyles.card}>
        <div
          className={cx(cssStyles.sectionTitle, cssStyles.cardSectionTitleFlex)}
        >
          <span>Meetings ({taskMeetings.length})</span>
        </div>

        {meetingWrite.error && (
          <div className={cssStyles.errorBanner} role="alert">
            {meetingWrite.error}
          </div>
        )}

        {/* Booking Requests section — shown at top for employee variant when there are pending meetings */}
        {variant === 'employee' && bookingRequests.length > 0 && (
          <div className={cssStyles.bookingSection}>
            <div className={cssStyles.bookingSectionTitle}>
              Booking Requests ({bookingRequests.length})
            </div>
            {bookingRequests.map(meeting => (
              <div key={meeting._id} className={cssStyles.bookingCard}>
                <div className={cssStyles.bookingCardRow}>
                  <div className={cssStyles.bookingCardMain}>
                    <div className={cssStyles.bookingCardTitle}>
                      {meeting.eventTypeName}
                    </div>
                    <div className={cssStyles.bookingCardAttendee}>
                      {meeting.attendeeName}
                      {meeting.attendeeEmail && (
                        <span className={cssStyles.bookingCardAttendeeEmail}>
                          · {meeting.attendeeEmail}
                        </span>
                      )}
                    </div>
                    <div className={cssStyles.bookingCardTime}>
                      {formatMeetingTime(meeting.startTime, meeting.endTime)}
                    </div>
                  </div>
                  <div className={cssStyles.bookingCardActions}>
                    {/* Accept */}
                    {canConfirmMeeting && (
                      <button
                        data-action="confirm"
                        disabled={meetingWrite.pending}
                        onClick={() => handleConfirmMeetingAction(meeting._id)}
                        className={cx(
                          cssStyles.button,
                          cssStyles.bookingActionButton,
                          cssStyles.acceptButton
                        )}
                      >
                        Accept
                      </button>
                    )}
                    {/* Propose new time */}
                    {canRescheduleMeeting && (
                      <button
                        data-action="reschedule"
                        onClick={() => {
                          setSelectedMeeting(meeting)
                          goToSchedulingView('reschedule')
                        }}
                        className={cx(
                          cssStyles.button,
                          cssStyles.bookingActionButton,
                          cssStyles.proposeButton
                        )}
                      >
                        New Time
                      </button>
                    )}
                    {/* Decline */}
                    {canCancelMeeting && (
                      <button
                        data-action="cancel-meeting"
                        disabled={meetingWrite.pending}
                        onClick={() => handleCancelMeetingAction(meeting._id)}
                        className={cx(
                          cssStyles.button,
                          cssStyles.bookingActionButton,
                          cssStyles.declineButton
                        )}
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {taskMeetings.length === 0 ? (
          <div className={cssStyles.emptyMeetings}>
            <p className={cssStyles.emptyMeetingsText}>
              No meetings scheduled for this task yet.
            </p>
            {canScheduleMeeting && (
              <button
                data-action="add"
                onClick={() => {
                  setMeetingTitle(`Meeting: ${titleField.stored}`)
                  goToSchedulingView('form')
                }}
                className={cx(
                  cssStyles.button,
                  cssStyles.scheduleMeetingButton
                )}
              >
                Schedule Meeting
              </button>
            )}
          </div>
        ) : (
          <div className={cssStyles.meetingListColumn}>
            {scheduledMeetings.map(meeting => {
              const statusColors = getMeetingStatusColor(meeting.status)
              const openMeeting = () => {
                setSelectedMeeting(meeting)
                goToSchedulingView('details')
              }
              return (
                <div
                  key={meeting._id}
                  role="button"
                  tabIndex={0}
                  aria-label={`View meeting details: ${meeting.eventTypeName}`}
                  onClick={openMeeting}
                  onKeyDown={activateOnKey(openMeeting)}
                  className={cssStyles.meetingListCard}
                >
                  <div className={cssStyles.meetingListHeader}>
                    <div className={cssStyles.meetingListTitle}>
                      {meeting.eventTypeName}
                    </div>
                    <span
                      className={cssStyles.statusPill}
                      style={statusColorVars(statusColors)}
                    >
                      {meeting.status.charAt(0).toUpperCase() +
                        meeting.status.slice(1)}
                    </span>
                  </div>
                  <div className={cssStyles.meetingListMeta}>
                    <span>
                      {formatMeetingTime(meeting.startTime, meeting.endTime)}
                    </span>
                    <span>·</span>
                    <span>{meeting.attendeeName}</span>
                  </div>
                  <div className={cssStyles.meetingListRelative}>
                    {getRelativeTime(meeting.startTime)} from now
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  // Filter articles based on search term for Knowledge Base tab
  const filteredKbArticles = useMemo(() => {
    if (!kbSearchTerm) return knowledgebaseArticleOptions
    const term = kbSearchTerm.toLowerCase()
    return knowledgebaseArticleOptions.filter(article => {
      const titleMatch = article.articleTitle?.toLowerCase().includes(term)
      const purposeMatch = article.purpose?.toLowerCase().includes(term)
      const symptomsMatch = article.symptoms?.toLowerCase().includes(term)
      const resolutionMatch = article.resolution?.toLowerCase().includes(term)
      return titleMatch || purposeMatch || symptomsMatch || resolutionMatch
    })
  }, [knowledgebaseArticleOptions, kbSearchTerm])

  // Get linked articles (articles that are linked to this task): the stored
  // list, so a link this form just wrote shows before the host refreshes.
  const linkedArticleIds = articlesField.stored
  const linkedArticles = useMemo(() => {
    return knowledgebaseArticleOptions.filter(a =>
      linkedArticleIds.includes(a._id)
    )
  }, [knowledgebaseArticleOptions, linkedArticleIds])

  // The KB link's refusal belongs to the article it was about: leaving or
  // switching the article ends it.
  const viewArticle = (next: RawArticle | null) => {
    kbWrite.setError(null)
    setSelectedArticleForView(next)
  }

  const renderKnowledgeBaseTab = () => {
    // If viewing a specific article
    if (selectedArticleForView) {
      // Linked-ness is the STORED article list (including a link this form
      // just wrote that the host has not refreshed yet), never a draft.
      const isLinkedToCase = articlesField.stored.includes(
        selectedArticleForView._id
      )

      const handleToggleLinkCase = async () => {
        if (!canEditCompanyFields) return
        const articleId = selectedArticleForView._id
        const toggle = (ids: readonly string[]) =>
          isLinkedToCase
            ? ids.filter(id => id !== articleId)
            : ids.includes(articleId)
              ? [...ids]
              : [...ids, articleId]
        const newArticleIds = toggle(articlesField.stored)
        const since = articlesField.writeStart
        // The article list this link writes is built from the stored list. If
        // a title in it names several articles, the list is a guess: writing
        // it would add links the user never touched, so it is refused.
        if (articlesAmbiguous) {
          kbWrite.setError(AMBIGUOUS_ARTICLE_LINKS)
          return
        }
        // A title that names no article (deleted or renamed) is not in the
        // list, so the link drops it, as the sidebar Save does: history
        // records the removal (code review round 18 of goobs-frontend#87: the
        // link refused every change instead).
        const droppedTitles = droppedLabels(
          true,
          articlesField.ownWrite,
          storedArticleIds,
          knowledgebaseArticles,
          knowledgebaseArticleOptions.map(a => a.articleTitle)
        )
        // A link writes the article list and nothing else: no other field
        // (stored or an unsaved edit-mode draft) rides along, so props the
        // host has not refreshed are never written back over a change made
        // elsewhere. A host keeps every key the payload leaves out.
        await kbWrite.run(
          () => onEdit({ articleIds: newArticleIds }),
          context => {
            // An article selection the user has open in the editor keeps
            // their choice and gains the same link (or loses the same
            // unlinked article), so their next Save neither drops it nor
            // undoes this link.
            articlesField.commit(newArticleIds, { since, rebaseDraft: toggle })
            for (const title of droppedTitles)
              logArticleLink(context.report, false, title)
            logArticleLink(
              context.report,
              !isLinkedToCase,
              selectedArticleForView.articleTitle
            )
          }
        )
      }

      return (
        <div className={cssStyles.card}>
          <div className={cssStyles.kbArticleHeader}>
            <button
              type="button"
              data-action="back"
              onClick={() => viewArticle(null)}
              className={cssStyles.kbBackButton}
            >
              <span aria-hidden="true">←</span> Back to Articles
            </button>
            {kbWrite.error && (
              <div role="alert" className={cssStyles.errorBanner}>
                {kbWrite.error}
              </div>
            )}
            {canEditCompanyFields && (
              <button
                type="button"
                data-action="toggle"
                onClick={handleToggleLinkCase}
                disabled={kbWrite.pending}
                className={cssStyles.kbLinkButton}
                data-linked={isLinkedToCase ? 'true' : undefined}
              >
                {isLinkedToCase ? (
                  <>
                    <span aria-hidden="true">✕ </span>Unlink from Case
                  </>
                ) : (
                  <>
                    <span aria-hidden="true">✓ </span>Link to Case
                  </>
                )}
              </button>
            )}
          </div>

          <SectionHeading className={cssStyles.kbArticleTitle}>
            {selectedArticleForView.articleTitle}
          </SectionHeading>

          {selectedArticleForView.categoryName && (
            <div className={cssStyles.kbCategoryChip}>
              {selectedArticleForView.categoryName}
            </div>
          )}

          {selectedArticleForView.purpose && (
            <div className={cssStyles.kbSection}>
              <div className={cssStyles.sectionTitle}>Purpose</div>
              <p className={cssStyles.kbSectionText}>
                {selectedArticleForView.purpose}
              </p>
            </div>
          )}

          {selectedArticleForView.symptoms && (
            <div className={cssStyles.kbSection}>
              <div className={cssStyles.sectionTitle}>Symptoms</div>
              <p className={cssStyles.kbSectionText}>
                {selectedArticleForView.symptoms}
              </p>
            </div>
          )}

          {selectedArticleForView.cause && (
            <div className={cssStyles.kbSection}>
              <div className={cssStyles.sectionTitle}>Cause</div>
              <p className={cssStyles.kbSectionText}>
                {selectedArticleForView.cause}
              </p>
            </div>
          )}

          {selectedArticleForView.resolution && (
            <div className={cssStyles.kbSection}>
              <div className={cssStyles.sectionTitle}>Resolution</div>
              <p className={cssStyles.kbSectionText}>
                {selectedArticleForView.resolution}
              </p>
            </div>
          )}

          {selectedArticleForView.workaround && (
            <div className={cssStyles.kbSection}>
              <div className={cssStyles.sectionTitle}>Workaround</div>
              <p className={cssStyles.kbSectionText}>
                {selectedArticleForView.workaround}
              </p>
            </div>
          )}

          {/* Other Linked Cases Section - Placeholder */}
          {!viewerIsCustomer &&
            selectedArticleForView.linkedTasks &&
            selectedArticleForView.linkedTasks.length > 0 && (
              <div className={cssStyles.kbLinkedCases}>
                <div className={cssStyles.sectionTitle}>
                  Other Cases Using This Article (
                  {selectedArticleForView.linkedTasks.length})
                </div>
                <div className={cssStyles.kbLinkedTagRow}>
                  {selectedArticleForView.linkedTasks.map(
                    (linkedTask: { _id: string; title: string }) => (
                      <span
                        key={linkedTask._id}
                        className={cssStyles.kbLinkedTag}
                      >
                        {linkedTask.title}
                      </span>
                    )
                  )}
                </div>
              </div>
            )}
        </div>
      )
    }

    return (
      <div>
        {/* Linked Articles Section */}
        {linkedArticles.length > 0 && (
          <div className={cx(cssStyles.card, cssStyles.cardSpacedBottom)}>
            <div className={cssStyles.sectionTitle}>
              Linked Articles ({linkedArticles.length})
            </div>
            <div className={cssStyles.kbGrid}>
              {linkedArticles.map(article => (
                <div
                  key={article._id}
                  role="button"
                  tabIndex={0}
                  aria-label={`View article: ${article.articleTitle} (linked)`}
                  onClick={() => viewArticle(article)}
                  onKeyDown={activateOnKey(() => viewArticle(article))}
                  className={cssStyles.kbLinkedArticleCard}
                >
                  <div className={cssStyles.kbCardHeader}>
                    <CardHeading className={cssStyles.kbCardTitle}>
                      {article.articleTitle}
                    </CardHeading>
                    <span className={cssStyles.kbCardCheck} aria-hidden="true">
                      ✓
                    </span>
                  </div>
                  {article.categoryName && (
                    <div className={cssStyles.kbCardCategory}>
                      {article.categoryName}
                    </div>
                  )}
                  {article.purpose && (
                    <p className={cssStyles.kbCardPurpose}>{article.purpose}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search & Browse Section */}
        <div className={cssStyles.card}>
          <div className={cssStyles.sectionTitle}>Search Knowledge Base</div>
          <p className={cssStyles.kbSearchHelp}>
            Find relevant articles for this ticket.
          </p>

          {/* Search Bar */}
          <div className={cssStyles.kbSearchWrap}>
            <SearchBar
              label="Search Articles"
              placeholder="Search by title, symptoms, resolution..."
              value={kbSearchTerm}
              onChange={value => setKbSearchTerm(value)}
              styles={{
                theme: styles?.theme || 'light',
              }}
            />
          </div>

          {/* Results */}
          <div className={cssStyles.sectionTitle}>
            {kbSearchTerm
              ? `Search Results (${filteredKbArticles.length})`
              : `All Articles (${knowledgebaseArticleOptions.length})`}
          </div>
          <div className={cssStyles.kbGrid}>
            {filteredKbArticles.length === 0 ? (
              <p className={cssStyles.kbEmptyResults}>
                {kbSearchTerm
                  ? 'No articles match your search.'
                  : 'No knowledge base articles available.'}
              </p>
            ) : (
              filteredKbArticles.map(article => {
                // By id, like the Linked section and the Link button: a
                // title can name two articles, and this form's own link
                // shows before the host's labels refresh.
                const isLinked = linkedArticleIds.includes(article._id)
                return (
                  <div
                    key={article._id}
                    role="button"
                    tabIndex={0}
                    aria-label={`View article: ${article.articleTitle}${
                      isLinked ? ' (linked)' : ''
                    }`}
                    onClick={() => viewArticle(article)}
                    onKeyDown={activateOnKey(() => viewArticle(article))}
                    className={cssStyles.kbArticleCard}
                    data-linked={isLinked ? 'true' : undefined}
                  >
                    <div className={cssStyles.kbCardHeader}>
                      <CardHeading
                        className={cx(
                          cssStyles.kbCardTitle,
                          cssStyles.kbCardTitleFlex
                        )}
                      >
                        {article.articleTitle}
                      </CardHeading>
                      {isLinked && (
                        <span
                          className={cx(
                            cssStyles.kbCardCheck,
                            cssStyles.kbCardCheckSpaced
                          )}
                          aria-hidden="true"
                        >
                          ✓
                        </span>
                      )}
                    </div>
                    {article.categoryName && (
                      <div className={cssStyles.kbCardCategory}>
                        {article.categoryName}
                      </div>
                    )}
                    {article.purpose && (
                      <p className={cssStyles.kbCardPurpose}>
                        {article.purpose}
                      </p>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    )
  }

  const renderTabContent = () => {
    switch (activeTab) {
      case 'details':
        return renderDetailsTab()
      case 'comments':
        return renderCommentsTab()
      case 'caseUpdates':
        return renderCaseUpdatesTab()
      case 'scheduling':
        return renderSchedulingTab()
      case 'resolution':
        return (
          <div className={cssStyles.card}>
            <div className={cssStyles.resolutionHeaderRow}>
              <div
                className={cx(
                  cssStyles.sectionTitle,
                  cssStyles.notesHeaderTitle
                )}
              >
                Resolution Information
              </div>
              {resolutionWrite.error && (
                <div role="alert" className={cssStyles.errorBanner}>
                  {resolutionWrite.error}
                </div>
              )}
              {!isEditingResolution && canEditCompanyFields && (
                <button
                  data-action="edit"
                  onClick={() => {
                    // A pending write settles first, as for the sidebar's
                    // Edit: landing later, it closed this editor (code
                    // review round 29 of goobs-frontend#87).
                    if (resolutionWrite.isPending()) return
                    // The editor opens on the saved resolution, with no
                    // message left from the last save (like every editor).
                    resolutionWrite.setError(null)
                    resolutionField.reset()
                    setIsEditingResolution(true)
                  }}
                  disabled={resolutionWrite.pending}
                  className={cx(
                    cssStyles.notesEditButton,
                    resolutionWrite.pending && cssStyles.buttonDisabled
                  )}
                >
                  {hasSavedResolution ? 'Edit Resolution' : '+ Add Resolution'}
                </button>
              )}
            </div>

            {isEditingResolution && canEditCompanyFields ? (
              <>
                {/* Reason for case being opened */}
                <div className={cssStyles.kbSection}>
                  <Dropdown
                    label="Reason for Case Being Opened"
                    value={resolutionDraft.reason}
                    onChange={value => setResolutionDraft({ reason: value })}
                    options={RESOLUTION_REASONS}
                    styles={{
                      theme: 'sacred',
                      disabled: resolutionWrite.pending,
                    }}
                  />
                </div>

                {/* Anything we can do to prevent this */}
                <div className={cssStyles.kbSection}>
                  <Dropdown
                    label="Anything We Can Do to Prevent This?"
                    value={resolutionDraft.prevention}
                    onChange={value =>
                      setResolutionDraft({ prevention: value })
                    }
                    options={RESOLUTION_PREVENTIONS}
                    styles={{
                      theme: 'sacred',
                      disabled: resolutionWrite.pending,
                    }}
                  />
                </div>

                {/* Is this a recurring issue with this customer */}
                <div className={cssStyles.kbSection}>
                  <Dropdown
                    label="Is This a Recurring Issue With This Customer?"
                    value={resolutionDraft.recurring}
                    onChange={value => setResolutionDraft({ recurring: value })}
                    options={RESOLUTION_RECURRING}
                    styles={{
                      theme: 'sacred',
                      disabled: resolutionWrite.pending,
                    }}
                  />
                </div>

                {/* Resolution Writeup */}
                <div className={cssStyles.kbSection}>
                  <label
                    htmlFor="resolution-writeup"
                    className={cssStyles.resolutionLabel}
                  >
                    Resolution Writeup
                  </label>
                  <textarea
                    id="resolution-writeup"
                    value={resolutionDraft.writeup}
                    onChange={e =>
                      setResolutionDraft({ writeup: e.target.value })
                    }
                    readOnly={resolutionWrite.pending}
                    placeholder="Describe how this case was resolved, what steps were taken, and any follow-up actions needed..."
                    className={cssStyles.resolutionTextarea}
                  />
                </div>

                {/* Save/Cancel Buttons */}
                <div className={cssStyles.formActionsRight}>
                  <button
                    data-action="cancel"
                    onClick={() => {
                      resolutionWrite.setError(null)
                      resolutionField.reset()
                      setIsEditingResolution(false)
                    }}
                    disabled={resolutionWrite.pending}
                    className={cssStyles.smallCancelButton}
                  >
                    Cancel
                  </button>
                  <button
                    data-action="save"
                    disabled={resolutionWrite.pending}
                    onClick={async () => {
                      if (!canEditCompanyFields) return
                      // Nothing changed: no write and no history entry, the
                      // editor closes (code review round 17 of
                      // goobs-frontend#87).
                      if (!resolutionField.dirty) {
                        resolutionWrite.setError(null)
                        resolutionField.reset()
                        setIsEditingResolution(false)
                        return
                      }
                      // Exactly what this Save sends becomes the saved
                      // resolution (the editor is read-only meanwhile).
                      const sent = resolutionField.value
                      const since = resolutionField.writeStart
                      await resolutionWrite.run(
                        () =>
                          onEdit({
                            resolutionReason: sent.reason,
                            resolutionPrevention: sent.prevention,
                            resolutionRecurring: sent.recurring,
                            resolutionWriteup: sent.writeup,
                          }),
                        context => {
                          resolutionField.commit(sent, { since })
                          // The write succeeded: close the editor first, so
                          // a history failure cannot invite a duplicate save.
                          if (context.current) setIsEditingResolution(false)
                          const reason = resolutionName(
                            RESOLUTION_REASONS,
                            sent.reason
                          )
                          logCaseUpdate(
                            context.report,
                            'resolution_update',
                            `Updated resolution: ${reason || 'No reason specified'}`,
                            'resolution',
                            undefined,
                            `Reason: ${reason}, Prevention: ${resolutionName(RESOLUTION_PREVENTIONS, sent.prevention)}, Recurring: ${resolutionName(RESOLUTION_RECURRING, sent.recurring)}`
                          )
                        }
                      )
                    }}
                    className={cssStyles.resolutionSaveButton}
                  >
                    Save Resolution
                  </button>
                </div>
              </>
            ) : hasSavedResolution ? (
              /* Display saved resolution */
              <>
                {savedResolution.reason && (
                  <div className={cssStyles.resolutionFieldBlock}>
                    <div className={cssStyles.resolutionFieldLabel}>
                      Reason for Case
                    </div>
                    <div className={cssStyles.resolutionFieldValue}>
                      {resolutionName(
                        RESOLUTION_REASONS,
                        savedResolution.reason
                      )}
                    </div>
                  </div>
                )}

                {savedResolution.prevention && (
                  <div className={cssStyles.resolutionFieldBlock}>
                    <div className={cssStyles.resolutionFieldLabel}>
                      Prevention
                    </div>
                    <div className={cssStyles.resolutionFieldValue}>
                      {resolutionName(
                        RESOLUTION_PREVENTIONS,
                        savedResolution.prevention
                      )}
                    </div>
                  </div>
                )}

                {savedResolution.recurring && (
                  <div className={cssStyles.resolutionFieldBlock}>
                    <div className={cssStyles.resolutionFieldLabel}>
                      Recurring Issue
                    </div>
                    <div className={cssStyles.resolutionFieldValue}>
                      {resolutionName(
                        RESOLUTION_RECURRING,
                        savedResolution.recurring
                      )}
                    </div>
                  </div>
                )}

                {savedResolution.writeup && (
                  <div className={cssStyles.resolutionFieldBlock}>
                    <div
                      className={cx(
                        cssStyles.resolutionFieldLabel,
                        cssStyles.resolutionDetailsLabel
                      )}
                    >
                      Resolution Details
                    </div>
                    <div className={cssStyles.resolutionDetailsBox}>
                      {savedResolution.writeup}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Empty state */
              <div className={cssStyles.resolutionEmpty}>
                <div
                  className={cssStyles.resolutionEmptyIcon}
                  aria-hidden="true"
                >
                  📋
                </div>
                <div className={cssStyles.resolutionEmptyTitle}>
                  No resolution information yet
                </div>
                <div className={cssStyles.resolutionEmptySub}>
                  Click &quot;+ Add Resolution&quot; to document how this case
                  was resolved
                </div>
              </div>
            )}
          </div>
        )
      case 'knowledgeBase':
        return renderKnowledgeBaseTab()
      default:
        // Keyed, so what one task's tab holds never shows on the next task's.
        return (
          <Fragment key={`${taskId}:${activeTab}`}>
            {hostTabs.get(activeTab)?.content}
          </Fragment>
        )
    }
  }

  return (
    <div className={cssStyles.root} data-theme={theme} data-mobile={mobileAttr}>
      {renderSidebar()}

      <div className={cssStyles.mainContent}>
        {/* The sidebar Save reports here: always mounted, so its refusal is
            announced and visible even while the sidebar is collapsed. The KB
            link and the resolution report inside their own views, so a
            message never shows over another tab without its context. */}
        {editWrite.error && (
          <div role="alert" className={cssStyles.errorBanner}>
            {editWrite.error}
          </div>
        )}
        {/* Tabs — real WAI-ARIA tablist: native <button role="tab">s with
            aria-selected, roving tabindex, and arrow/Home/End keyboard nav.
            (They were onClick <div>s: unfocusable, unoperable by keyboard —
            WCAG 2.1.1 / 4.1.2.) data-active/data-mobile preserved for CSS. */}
        <div
          className={cssStyles.tabsContainer}
          data-mobile={mobileAttr}
          role="tablist"
          aria-label="Task sections"
        >
          {tabOrder.map((tabKey, index) => {
            const tabLabel =
              hostTabs.get(tabKey)?.label ??
              (tabKey === 'details'
                ? 'Details'
                : tabKey === 'comments'
                  ? 'Comments'
                  : tabKey === 'scheduling'
                    ? 'Scheduling'
                    : tabKey === 'knowledgeBase'
                      ? `Knowledgebase${
                          shownArticles.length > 0
                            ? ` (${shownArticles.length})`
                            : ''
                        }`
                      : tabKey === 'resolution'
                        ? 'Resolution'
                        : 'Case History')
            const isActive = activeTab === tabKey
            return (
              <button
                key={tabKey}
                type="button"
                role="tab"
                id={`show-task-tab-${tabDomId(tabKey)}`}
                aria-selected={isActive}
                aria-controls={`show-task-panel-${tabDomId(tabKey)}`}
                tabIndex={isActive ? 0 : -1}
                ref={el => {
                  tabRefs.current[index] = el
                }}
                className={cssStyles.tab}
                data-active={isActive ? 'true' : undefined}
                data-mobile={mobileAttr}
                onClick={() => setActiveTab(tabKey)}
                onKeyDown={event => handleTabKeyDown(event, index)}
              >
                {tabLabel}
              </button>
            )
          })}
        </div>

        {/* Content Area — the active tab's panel. */}
        <div
          className={cssStyles.contentArea}
          data-mobile={mobileAttr}
          role="tabpanel"
          id={`show-task-panel-${tabDomId(activeTab)}`}
          aria-labelledby={`show-task-tab-${tabDomId(activeTab)}`}
        >
          {renderTabContent()}
        </div>
      </div>
    </div>
  )
}

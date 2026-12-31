import type { MeetingCapabilityPermissions } from '../utils/meetingCapability'
import type { ReactNode } from 'react'
import type { InlineShowTaskEdit } from '../forms/ShowTask/inline'

export type {
  MeetingCapability,
  MeetingAccessGrant,
  MeetingCapabilityPermissions,
} from '../utils/meetingCapability'
// `MEETING_CAPABILITIES` is deliberately NOT re-exported here (removed
// 2026-09-07): src/index.ts keeps it internal on purpose, and its only consumer
// — scripts/__tests__/meeting-capability.test.ts — imports it straight from
// `../utils/meetingCapability`, so this hop had no callers.
export { canUseMeetingCapability } from '../utils/meetingCapability'

/**
 * Caller-supplied styling options for the ProjectBoard component.
 * Transcribed locally from the (now-retired) theme/projectboard.ts so the
 * component no longer depends on the JS theme module — visual styling lives in
 * ProjectBoard.module.css, and this type only describes the public `styles`
 * prop surface (theme selection + caller overrides + layout).
 */
export interface ProjectBoardStyles {
  // Theme selection
  theme?: 'light' | 'dark' | 'sacred'

  // Container styling
  backgroundColor?: string
  borderColor?: string
  borderRadius?: string
  borderWidth?: string
  boxShadow?: string
  backdropFilter?: string
  backgroundImage?: string
  containerAnimation?: string

  // Glyph styling
  glyphColor?: string
  glyphFontSize?: string
  glyphZIndex?: number
  glyphAnimation?: string

  // Toolbar container styling
  toolbarBackground?: string
  toolbarPadding?: string
  toolbarMargin?: string
  toolbarBorderRadius?: string

  // Layout and spacing
  padding?: string
  margin?: string
  marginTop?: string
  marginBottom?: string
  marginLeft?: string
  marginRight?: string

  // Transitions
  transitionDuration?: string
  transitionEasing?: string

  // States
  disabled?: boolean
  outline?: boolean

  // Dimensions
  width?: string
  maxWidth?: string
  minWidth?: string
  height?: string
  maxHeight?: string
  minHeight?: string
}

/** An image on a comment. The host stores it and serves it at `src`. */
export type CommentImage = {
  /** Unique within its comment. */
  _id: string
  /** An http(s) or relative address. Any other is not drawn. */
  src: string
  /** What the image shows. Without it the image is named by its place ("Image 2"). */
  alt?: string
}

/**
 * How a host takes images for comments. Pass it and the composers offer "Add
 * images"; leave it out and there is no control.
 */
export type CommentImageUpload = {
  /**
   * Stores one picked image and resolves with it. Checking its type and size,
   * and any virus scan, is the host's. Reject to refuse it: the message shows
   * beside the file's name. The new task form has no task yet and passes ''.
   */
  onUpload: (file: File, taskId: string) => Promise<CommentImage>
  /** How many images one comment takes. Default 10. */
  max?: number
  /** The file picker's `accept`. Default JPEG, PNG, GIF and WebP. */
  accept?: string
}

/** A tab the host adds to the task details, between the built-in ones. */
export type TaskTab = {
  /** Unique among the host's own tabs. */
  id: string
  label: string
  /**
   * Drawn while the tab is open, and anew for each task. Something half typed
   * in it is gone once the user opens another tab, unless the host keeps it.
   */
  content: ReactNode
}

/** A minimal typed comment for any type of task. */
export type Comment = {
  _id: string
  text: string
  /** Images on this comment, shown under its text. */
  images?: CommentImage[]
  createdAt: Date
  createdBy: string
  /**
   * Who last rewrote this comment (a display name or an id the board can resolve). When present the comment header shows
   * "edited by <editor>" inline, so a staff moderation edit of a customer's comment is never read as the customer's own
   * words. When absent the header falls back to the last non-original `editHistory` entry's `editedBy`.
   */
  lastEditedBy?: string
  editHistory: CommentEditHistory[]
}

/** A history record for comment edits or case updates. */
export type CommentEditHistory = {
  _id: string
  editedBy?: string
  editedAt?: Date
  text: string
  isOriginal: boolean
}

/** A case update entry for tracking all task changes and activities. */
export type CaseUpdate = {
  _id: string
  updatedBy: string
  updatedAt: Date
  updateType:
    | 'status_change'
    | 'substatus_change'
    | 'assignment'
    | 'comment'
    | 'internal_comment'
    | 'field_update'
    | 'created'
    | 'customer_notes_update'
    | 'meeting_scheduled'
    | 'meeting_cancelled'
    | 'meeting_rescheduled'
    | 'meeting_confirmed'
    | 'knowledgebase_attached'
    | 'knowledgebase_removed'
    | 'resolution_update'
    | 'topic_change'
    | 'region_change'
    | 'severity_change'
    | 'queue_change'
  description: string
  fieldChanged?: string
  oldValue?: string
  newValue?: string
}

/**
 * A generic "Task" type for your boards.
 * It can store severityId, statusId, substatusId, schedulingQueueId, topicIds, etc.
 *
 * Now extended with fields that `ShowTask` uses directly (e.g. createdBy, comments array, etc.).
 */
export type Task = {
  _id: string
  /** The parent company ID or other domain-specific reference. */
  companyId: string
  title: string
  description: string
  /** If severity is linked to a separate record, store it here. */
  severityId: string
  /** The main status. */
  statusId: string
  /** The sub-status. */
  substatusId: string
  /** The scheduling queue ID. */
  schedulingQueueId: string
  /** Topics array, each referencing a topic ID. */
  topicIds: string[]
  /** Comments array, referencing comment IDs. */
  commentIds: string[]
  /** Employee IDs assigned to the task. */
  employeeIds: string[]
  /** Knowledgebase article IDs. */
  articleIds: string[]
  /** The "customer" ID if you have one. */
  customerId: string
  /** Timestamps. */
  createdAt: Date
  closedAt: Date
  updatedAt: Date
  createdBy: string
  editHistory: CommentEditHistory[]
  /** Case updates tracking all task changes and activities */
  caseUpdates: CaseUpdate[]
  /**
   * If you want to store the actual comments (rather than just commentIds),
   * so ShowTask can display them directly.
   */
  comments: Comment[]
  /** If you store the "customer assigned" label as text (e.g. "Bobbie Sue"). */
  customerAssigned: string
  /** Severity label text (e.g. "Critical"). */
  severity: string
  /** Scheduling Queue text (e.g. "Technologies Unlimited"). */
  schedulingQueue: string
  /** Region ID. */
  regionId: string
  /** Region text (e.g. "North America"). */
  region: string
  /** The saved resolution's reason (what Save Resolution sends to onEdit). */
  resolutionReason?: string | undefined
  /** The saved resolution's prevention answer. */
  resolutionPrevention?: string | undefined
  /** The saved resolution's recurring-issue answer. */
  resolutionRecurring?: string | undefined
  /** The saved resolution write-up. */
  resolutionWriteup?: string | undefined
  /** High-level status text (e.g. "Open"). */
  status: string
  /** Sub-status text (e.g. "In Progress"). */
  subStatus: string
  /**
   * If you want to store the actual topic strings (e.g. ["Technical Support"]).
   * This can be used in addition to or instead of topicIds.
   */
  topicLabels: string[]
  /**
   * If you want to store knowledgebase articles as raw text (e.g. ["How to Troubleshoot Stuff"]).
   * This can be used in addition to or instead of articleIds.
   */
  kbArticles: string[]
  /** A string representing the assigned team member (e.g. "Matthew Goluba"). */
  teamMember: string
  /**
   * The assigned team member's id. Two members can share a name: without
   * it the editor takes the first member with that name.
   */
  teamMemberId?: string | undefined
  /** If you store the next action date/time as a string (e.g. "09/15/2023 - 8:30AM CST"). */
  nextActionDate: string
  /** Whether this task is for a product or service. */
  productOrService: 'product' | 'service'
  /** The name of the product or service. */
  productServiceName: string
  /** The product ID if this task is for a product. */
  productId: string
  /** The service ID if this task is for a service. */
  serviceId: string
  /** Company internal notes (staff-only, tied to company record - for admin -> company context). Only used in administrator variant. */
  companyInternalNotes?: string
  /** Customer internal notes (staff-only, tied to customer record - for company -> customer context). Only used in company variant. */
  customerInternalNotes?: string
}

/** Each "column" references an array of Task objects. */
export type ColumnData = {
  _id: string
  title: string
  description: string
  tasks: Task[]
}

/** Board types: which property we use to group tasks into columns. */
export type BoardType = 'severityLevel' | 'status' | 'subStatus' | 'topic'

/** Raw typed data for "severity levels." */
export type RawSeverityLevel = {
  _id: string
  severityLevel: number
  description?: string
}

/** Raw typed data for "statuses." */
export type RawStatus = {
  _id: string
  status: string
  description?: string
}

/** Raw typed data for "substatuses." */
export type RawSubStatus = {
  _id: string
  subStatus: string
  description?: string
  statusId: string
}

/** Raw typed data for "topics." */
export type RawTopic = {
  _id: string
  topic: string
  description?: string
}

/** Raw typed data for "queues." */
export type RawQueue = {
  _id: string
  queueName: string
}

/** Raw typed data for "regions." */
export type RawRegion = {
  _id: string
  regionName: string
}

/** Raw typed data for "articles." */
export type RawArticle = {
  _id: string
  articleTitle: string
  /** Dynamic field values from the article template (key = fieldId, value = content) */
  fieldValues?: Record<string, string>
  /** Optional fields for enhanced search and display */
  purpose?: string
  symptoms?: string
  cause?: string
  impact?: string
  resolution?: string
  workaround?: string
  categoryName?: string
  /** Linked tasks/cases that reference this article */
  linkedTasks?: { _id: string; title: string }[]
}

/** Raw typed data for "customers." */
export type RawCustomer = {
  _id: string
  firstName?: string
  lastName?: string
  email?: string
}

/** Raw typed data for "employees." */
export type RawEmployee = {
  _id: string
  firstName?: string
  lastName?: string
}

export type RawCompany = {
  _id: string
  companyName: string
}

export type RawProduct = {
  _id: string
  productName: string
}

export type RawService = {
  _id: string
  serviceName: string
}

/** The 3 variants we support in Add/Manage: 'administrator' | 'company' | 'customer'. */
export type BoardVariant = 'administrator' | 'company' | 'customer'

export type CurrentUser = {
  _id: string
  firstName: string
  lastName: string
}

/**
 * Props for ProjectBoard.
 * (columns[] can lack a `tasks` field initially; we will merge tasks ourselves.)
 */
interface ProjectBoardBaseProps {
  boardType: BoardType
  columns: {
    _id: string
    title: string
    description: string
  }[]
  tasks: Task[]
  rawStatuses: RawStatus[]
  rawSubStatuses: RawSubStatus[]
  rawTopics: RawTopic[]
  rawQueues: RawQueue[]
  rawArticles: RawArticle[]
  rawEmployees: RawEmployee[]
  /** Customer roster — company/customer task forms reference customers (absent ⇒ no customer dropdown). */
  rawCustomers?: RawCustomer[]
  /** Product roster — the product/service task selection (services always come via rawServices). */
  rawProducts?: RawProduct[]
  rawServices: RawService[]
  rawRegions: RawRegion[]
  rawSeverityLevels: RawSeverityLevel[]
  /**
   * Writes a change to the task the detail view shows: `{ _id, ...payload }`,
   * where the payload is the detail view's PARTIAL update
   * (`InlineShowTaskEdit`: every key optional but `_id`). Keep the stored
   * value of every key a payload leaves out, with one exception: a `statusId`
   * without a `substatusId` is a new status whose sub-status nobody chose, so
   * the host picks the new status's own or clears the old one, and never keeps
   * it. Without write access the board
   * refuses instead of calling it.
   */
  onEdit: (args: { _id: string } & InlineShowTaskEdit) => Promise<void> | void
  /**
   * OPTIONAL since 2026-09-03, matching `InlineShowTask.onDelete?`. A withheld
   * handler renders NO Delete control — never a disabled or no-op one — the same
   * contract `onUpdateCustomerNotes?` already had on this component.
   */
  onDelete?: (args: { _id: string }) => void
  onEditComment: (
    commentId: string,
    newText: string,
    taskId: string,
    /** The comment's own images, without the ones taken off in this edit. */
    images: CommentImage[]
  ) => Promise<void> | void
  onAdd: (newTask: Omit<Task, '_id'>) => void
  currentUser: CurrentUser
  customerId: string
  companyId: string
  /** Whether to prefer the dropdown version of AddTask forms instead of using the 'provided' version. */
  preferDropdown: boolean
  /**
   * If ShowTask calls onComment with both commentText and _id,
   * define the signature here. You can also do (text: string) => void if that's your design.
   */
  onComment: (
    commentText: string,
    _id: string,
    images: CommentImage[]
  ) => Promise<void> | void
  /**
   * Takes images for comments, in the task details and on the first note of the
   * staff's new task form. Absent = no control.
   */
  commentImages?: CommentImageUpload
  /** The host's own tabs in the details of the task with this id. */
  renderTaskTabs?: (taskId: string) => readonly TaskTab[]
  /**
   * Change severity in either direction with a trimmed justification (20–2000 characters).
   * Staff and customers share this control. Omit to keep severity read-only.
   * The host owns persistence and authorization; reject to retain the draft.
   */
  onSetSeverity?: (args: {
    taskId: string
    severityId: string
    reason: string
  }) => Promise<void> | void
  /** Comprehensive styling options including theme, custom colors, and layout properties. */
  styles: ProjectBoardStyles
  /**
   * Base heading level for the board's real `<h1>`–`<h6>` headings. Column
   * titles render one level below this, task-card titles two below, and the
   * inline Add/Show-task views render their section headings at this level
   * (card titles one below), so the board participates in the host page's
   * document outline instead of a fixed hardcoded level that could skip a level
   * (WCAG 1.3.1 / 2.4.6). Defaults to `2` (columns `h3`, tasks `h4`, form
   * sections `h2`), preserving the prior markup.
   */
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6
  /** Permissions control - determines read/write access */
  permissions: {
    access: 'no-access' | 'read' | 'write'
  }
  /** Meeting scheduling props */
  meetings: TaskMeeting[]
  /**
   * Schedule a new meeting against the task. OPTIONAL: omit it and the board
   * renders no scheduling control at all, the same way omitting
   * `onUpdateCompanyNotes` renders no notes editor. A host that must not offer
   * the capability withholds the handler rather than passing a stub, because a
   * stub draws a live button that reports success the product never delivers.
   */
  onScheduleMeeting?: (meetingData: NewMeetingData) => Promise<void> | void
  /** Cancel/decline a meeting. Omit to render no cancel control (see `onScheduleMeeting`). */
  onCancelMeeting?: (meetingId: string, reason: string) => Promise<void> | void
  /** Confirm/accept a proposed meeting. Omit to render no confirm control (see `onScheduleMeeting`). */
  onConfirmMeeting?: (meetingId: string) => Promise<void> | void
  /** Move a meeting to a new time. Omit to render no reschedule control (see `onScheduleMeeting`). */
  onRescheduleMeeting?: (
    meetingId: string,
    newStartTime: string,
    newEndTime: string
  ) => Promise<void> | void
  /**
   * Per-capability grants for the four meeting affordances, for hosts whose
   * RBAC answers them independently — a seat may confirm a booking it may not
   * schedule, or reschedule one it may not cancel. The coarse board-wide
   * `permissions` above cannot express that, and a host forced to give one
   * answer for four questions gives the permissive one.
   *
   * PARTIAL: a named capability must grant `write`. An unnamed capability
   * falls back to the board's task permission, so a read-only board does not
   * acquire meeting writes merely because a stale caller passed handlers. A
   * host with independent scheduling RBAC should name each grant explicitly.
   */
  meetingPermissions?: MeetingCapabilityPermissions
  currentDate: Date
  /** Callback for updating company internal notes (travels with the company, not task-specific - for admin -> company context) */
  onUpdateCompanyNotes?: (
    companyId: string,
    notes: string
  ) => Promise<void> | void
  /** Callback for updating customer internal notes (travels with the customer, not task-specific - for company -> customer context) */
  onUpdateCustomerNotes?: (
    customerId: string,
    notes: string
  ) => Promise<void> | void
  /** Callback for logging case history updates (audit trail) */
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
  /** Company employees (for resolving comment authors) */
  employees?: Array<{ _id: string; firstName: string; lastName: string }>
  /** Administrator users (for resolving comment authors in admin context) */
  administrators?: Array<{ _id: string; firstName: string; lastName: string }>
}

// The board serves three distinct users, discriminated on `variant`. The COMPANY roster
// (`rawCompanies`) is the clearest variant-specific case: only the administrator manages tasks
// across client companies, so `rawCompanies` is REQUIRED on the administrator variant and ABSENT
// from company/customer — a company/customer board can no longer be handed an empty company list.
// (rawCustomers?/rawProducts? stay shared-optional on the base for now — their exact per-variant
// need is less clear-cut and is a follow-up tightening.)

// administrator manages tasks across client COMPANIES (the only variant with a company roster).
export interface AdministratorBoardProps extends ProjectBoardBaseProps {
  variant: 'administrator'
  rawCompanies: RawCompany[]
}

// company board — its customers/products come from the shared-optional base props.
export interface CompanyBoardProps extends ProjectBoardBaseProps {
  variant: 'company'
}

// customer board — no company roster.
export interface CustomerBoardProps extends ProjectBoardBaseProps {
  variant: 'customer'
  /**
   * The company requires a Product on every request a customer files. The customer request form
   * customer request form marks the Product picker required and refuses to submit
   * without one. Ignored when the company has no products to choose from.
   */
  requireProduct?: boolean
  /** The company requires a Service on every request a customer files. See `requireProduct`. */
  requireService?: boolean
  /** Customer compatibility alias for onSetSeverity, including downward changes. */
  onRaiseSeverity?: (args: {
    taskId: string
    severityId: string
    reason: string
  }) => Promise<void> | void
  /** The statuses the company lets a customer move a ticket to, and the handler for doing so. */
  customerAllowedStatuses?: RawStatus[]
  /** The sub-statuses (each under an allowed status) the company lets a customer pick. */
  customerAllowedSubStatuses?: RawSubStatus[]
  /** Moves a ticket to a status the company allowed; rejects with the refusal sentence. */
  onCustomerSetStatus?: (args: {
    taskId: string
    statusId: string
    substatusId?: string
  }) => Promise<void> | void
}

export type ProjectBoardProps =
  AdministratorBoardProps | CompanyBoardProps | CustomerBoardProps

/** View state for inline interface - tracks which view is currently displayed */
export type ViewState = 'board' | 'addTask' | 'showTask'

/**
 * Meeting type for scheduling meetings related to tasks
 */
export interface TaskMeeting {
  _id: string
  eventTypeName: string
  attendeeName: string
  attendeeEmail: string
  startTime: string
  endTime: string
  status: 'confirmed' | 'cancelled' | 'rescheduled' | 'completed' | 'pending'
  location: string
  notes?: string
  meetingType: 'video' | 'phone' | 'in-person'
  taskId: string
}

/**
 * Data for creating a new meeting
 */
export interface NewMeetingData {
  eventTypeName: string
  eventTypeId?: string
  attendeeName: string
  attendeeEmail: string
  startTime: string
  endTime: string
  status: 'confirmed' | 'cancelled' | 'rescheduled' | 'completed' | 'pending'
  location: string
  notes?: string
  meetingType: 'video' | 'phone' | 'in-person'
  taskId: string
}

/** Animation origin for expand-from-origin transitions */
export type AnimationOrigin = {
  x: number
  y: number
  width: number
  height: number
}

/** Form type for AddTask variants */
export type AddTaskFormType =
  | 'administratorCompanyDropdown'
  | 'administratorCompanyProvided'
  | 'companyCustomerDropdown'
  | 'companyCustomerProvided'
  | 'customer'
  | 'noUser'

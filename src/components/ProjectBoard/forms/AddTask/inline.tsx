'use client'

import React, {
  useState,
  useMemo,
  useRef,
  useEffect,
  type ElementType,
  lazy,
  Suspense,
} from 'react'
import type {
  ProjectBoardStyles,
  Task,
  RawTopic,
  RawSeverityLevel,
  RawStatus,
  RawSubStatus,
  RawCompany,
  RawCustomer,
  RawProduct,
  RawService,
  RawRegion,
  RawArticle,
  RawEmployee,
  CommentImageUpload,
} from '../../types'
import { CommentImagePicker } from '../CommentImages'
import {
  imagesOnlyText,
  useCommentImages,
} from '../CommentImages/useCommentImages'
import { memberName } from '../../utils/memberName'
import Dropdown, { type DropdownOption } from '../../../Field/Dropdown/Regular'
import MultiSelectChip, {
  type SelectOption,
} from '../../../Field/Dropdown/MultiSelect'
import TextField from '../../../Field/Text'
import ComplexTextEditor from '../../../ComplexTextEditor'

import SearchBar from '../../../Field/Search'
import cssStyles from './AddTask.module.css'

const RichHtmlPreview = lazy(
  () => import('../../../ComplexTextEditor/RichHtmlPreview')
)

type AddTaskTabType = 'details' | 'knowledgeBase'

// Local class composer — filter falsy, join with spaces. Matches the
// goobs house pattern (Card / Button) instead of pulling in a class lib.
const cx = (...names: Array<string | false | undefined>): string =>
  names.filter(Boolean).join(' ')

/** The new task has no id yet: its image draft goes by this. */
const NEW_TASK = 'new-task'

// Keyboard parity for role="button" cards that contain block content (a
// heading etc.) and so can't be a native <button>: Enter/Space activate the
// same handler the onClick fires (WCAG 2.1.1).
const activateOnKey = (handler: () => void) => (event: React.KeyboardEvent) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    handler()
  }
}

export interface InlineAddTaskProps {
  onAdd: (newTask: Omit<Task, '_id'>) => void
  onCancel: () => void
  topics: RawTopic[]
  severityLevels: RawSeverityLevel[]
  statuses: RawStatus[]
  subStatuses: RawSubStatus[]
  createdUserId: string
  companyId: string
  customerId: string
  /** Company roster — only the administrator-company-dropdown form supplies it. */
  rawCompanies?: RawCompany[]
  /** Customer roster — only the company-customer-dropdown form supplies it. */
  rawCustomers?: RawCustomer[]
  /** Product roster — only the company variant supplies it (admin has services only). */
  rawProducts?: RawProduct[]
  rawServices: RawService[]
  rawRegions: RawRegion[]
  knowledgebaseArticles?: RawArticle[]
  /** People the task can be assigned to. Staff form only; none = no "Assigned To" picker. */
  teamMemberOptions?: RawEmployee[]
  /**
   * Staff form only: a first internal note for the task, with images. What is
   * written or picked comes in `onAdd`'s `comments`, marked `[INTERNAL]`.
   * Absent = no note and no control.
   */
  commentImages?: CommentImageUpload
  styles: ProjectBoardStyles
  /**
   * Base heading level for the form's real `<h1>`–`<h6>` section headings
   * (card titles render one level below). Lets the board sit in the host
   * page's outline instead of a hardcoded level (WCAG 1.3.1 / 2.4.6).
   * Defaults to `2` (sections `h2`, cards `h3`), preserving the prior markup.
   */
  headingLevel?: number
  /**
   * WHO is filling the form in. Mirrors `InlineShowTask.viewerRole`. `'staff'` (the default) is
   * the full triage form and renders exactly as before. `'customer'` is the CUSTOMER's request
   * form: the company owns triage, so it offers only what a customer owns —
   *   · Title and Description (both always required),
   *   · Severity (always required — the customer states how serious it is; the company may
   *     re-triage it, and the customer can only ever RAISE it afterwards),
   *   · Product and/or Service, each required only when the company says so
   *     (`requireProduct` / `requireService`),
   * and it does NOT render Status, Sub-status, Region, Topics, the company/customer pickers or the
   * knowledgebase-linking tab. The staff-only ids are submitted empty; the server stamps the
   * company's own defaults for them.
   */
  viewerRole?: 'staff' | 'customer'
  /** Customer form only: the company requires a Product on every customer request. */
  requireProduct?: boolean
  /** Customer form only: the company requires a Service on every customer request. */
  requireService?: boolean
}

export const InlineAddTask: React.FC<InlineAddTaskProps> = ({
  onAdd,
  onCancel,
  topics,
  severityLevels,
  statuses,
  subStatuses,
  createdUserId,
  companyId,
  customerId,
  rawCompanies = [],
  rawCustomers = [],
  rawProducts = [],
  rawServices,
  rawRegions,
  knowledgebaseArticles = [],
  teamMemberOptions = [],
  commentImages,
  styles,
  headingLevel = 2,
  viewerRole = 'staff',
  requireProduct = false,
  requireService = false,
}) => {
  const isCustomer = viewerRole === 'customer'
  // Real heading elements at the caller-controlled level: view/section
  // headings at `headingLevel` (default `h2`), knowledgebase card titles one
  // below (`h3`), replacing hardcoded `<h2>`/`<h3>` that could skip levels.
  const SectionHeading = `h${Math.min(6, headingLevel)}` as ElementType
  const CardHeading = `h${Math.min(6, headingLevel + 1)}` as ElementType
  const [activeTab, setActiveTab] = useState<AddTaskTabType>('details')
  // Roving-tabindex refs + order for the WAI-ARIA tablist keyboard pattern.
  const tabOrder: AddTaskTabType[] = isCustomer
    ? ['details']
    : ['details', 'knowledgeBase']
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

  // CONDITIONAL scrollable-region-focusable remediation for the "New Task"
  // sidebar (WCAG 2.1.1; axe scrollable-region-focusable). The sidebar is a
  // fixed-width `overflow-y:auto` column holding ONLY non-interactive content —
  // the intro paragraph and the static required-fields list — with no focusable
  // control of its own. Inside the `height:100vh` flex-row root, a short viewport
  // (or 200% zoom) makes that content exceed the sidebar height, so it becomes a
  // scroll container a keyboard-only user cannot reach: without a tab stop there
  // is no way to arrow-scroll the clipped requirements text. Mirrors the library
  // reference fix (CodeCopy `<pre>` / Panel.Body): MEASURE overflow client-side
  // (unknowable at SSR) and opt the sidebar into the tab order ONLY when it
  // actually overflows, so the common non-overflowing case stays out of the tab
  // order and is not announced as an empty group. Re-measures on resize via a
  // ResizeObserver.
  const sidebarRef = useRef<HTMLDivElement | null>(null)
  const [isSidebarScrollable, setIsSidebarScrollable] = useState(false)
  useEffect(() => {
    const node = sidebarRef.current
    if (!node) return undefined
    const measureOverflow = () => {
      setIsSidebarScrollable(node.scrollHeight > node.clientHeight)
    }
    measureOverflow()
    const resizeObserver = new ResizeObserver(measureOverflow)
    resizeObserver.observe(node)
    return () => resizeObserver.disconnect()
  }, [])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [selectedSeverityId, setSelectedSeverityId] = useState('')
  const [selectedStatusId, setSelectedStatusId] = useState('')
  const [selectedSubStatusId, setSelectedSubStatusId] = useState('')
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState(companyId)
  const [selectedCustomerId, setSelectedCustomerId] = useState(customerId)
  const hasProducts = rawProducts.length > 0
  const hasServices = rawServices.length > 0
  const [productOrService, setProductOrService] = useState<
    'product' | 'service'
  >(hasProducts ? 'product' : 'service')
  const [productServiceId, setProductServiceId] = useState('')
  // CUSTOMER form only: product and service are independent pickers (the company can require
  // either, both, or neither), unlike the staff form's single Type toggle.
  const [customerProductId, setCustomerProductId] = useState('')
  const [customerServiceId, setCustomerServiceId] = useState('')
  const [selectedRegionId, setSelectedRegionId] = useState('')
  const [selectedArticleIds, setSelectedArticleIds] = useState<string[]>([])
  const [articleSearchTerm, setArticleSearchTerm] = useState('')
  const [viewingArticle, setViewingArticle] = useState<RawArticle | null>(null)
  const [teamMemberId, setTeamMemberId] = useState('')
  const imageDrafts = useCommentImages(isCustomer ? undefined : commentImages)
  const imageDraft = imageDrafts.draftFor(NEW_TASK)
  const [firstNote, setFirstNote] = useState('')
  // After a refused submit the summary and each field's own message follow
  // the form: a field leaves both the moment it is filled.
  const [refusedSubmits, setRefusedSubmits] = useState(0)
  const rootRef = useRef<HTMLDivElement | null>(null)
  // A refused submit takes the person to the first field that needs them.
  useEffect(() => {
    if (refusedSubmits === 0) return
    rootRef.current
      ?.querySelector<HTMLElement>(
        ':is(input, textarea, button, [contenteditable])[aria-invalid="true"]'
      )
      ?.focus()
  }, [refusedSubmits])

  // Theme drives the `data-theme` attribute on the styled root; sacred is the
  // hardcoded CSS default, light/dark are attribute-selector overrides. The
  // per-theme color values now live in AddTask.module.css as CSS custom
  // properties (--at-bg / --at-border / --at-text / etc.).
  const theme = styles?.theme || 'light'

  // Filter substatus options based on selected status
  const filteredSubStatuses = useMemo(() => {
    if (!selectedStatusId) return []
    return subStatuses.filter(sub => sub.statusId === selectedStatusId)
  }, [subStatuses, selectedStatusId])

  // Convert raw data to dropdown options
  const severityOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...severityLevels.map(level => ({
        value: level.description || `Level ${level.severityLevel}`,
        _id: level._id,
      })),
    ],
    [severityLevels]
  )

  const statusOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...statuses.map(status => ({
        value: status.status,
        _id: status._id,
      })),
    ],
    [statuses]
  )

  const subStatusOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...filteredSubStatuses.map(subStatus => ({
        value: subStatus.subStatus,
        _id: subStatus._id,
      })),
    ],
    [filteredSubStatuses]
  )

  const companyOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...rawCompanies.map(company => ({
        value: company.companyName,
        _id: company._id,
      })),
    ],
    [rawCompanies]
  )

  const customerOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...rawCustomers.map(customer => ({
        value: `${customer.firstName || ''} ${customer.lastName || ''}`.trim(),
        _id: customer._id,
      })),
    ],
    [rawCustomers]
  )

  const topicSelectOptions: SelectOption[] = useMemo(
    () =>
      topics.map(topic => ({
        value: topic.topic,
        _id: topic._id,
      })),
    [topics]
  )

  const productOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...rawProducts.map(product => ({
        value: product.productName,
        _id: product._id,
      })),
    ],
    [rawProducts]
  )

  const serviceOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...rawServices.map(service => ({
        value: service.serviceName,
        _id: service._id,
      })),
    ],
    [rawServices]
  )

  const regionOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...rawRegions.map(region => ({
        value: region.regionName,
        _id: region._id,
      })),
    ],
    [rawRegions]
  )

  // Filter articles based on search term
  const filteredArticles = useMemo(() => {
    if (!articleSearchTerm) return knowledgebaseArticles
    const term = articleSearchTerm.toLowerCase()
    return knowledgebaseArticles.filter(article => {
      const titleMatch = article.articleTitle?.toLowerCase().includes(term)
      const purposeMatch = article.purpose?.toLowerCase().includes(term)
      const symptomsMatch = article.symptoms?.toLowerCase().includes(term)
      const resolutionMatch = article.resolution?.toLowerCase().includes(term)
      return titleMatch || purposeMatch || symptomsMatch || resolutionMatch
    })
  }, [knowledgebaseArticles, articleSearchTerm])

  const assigneeOptions: DropdownOption[] = useMemo(
    () => [
      { value: '', _id: '' },
      ...teamMemberOptions.map(member => ({
        value: memberName(member) || 'No name',
        _id: member._id,
      })),
    ],
    [teamMemberOptions]
  )

  const missing: string[] = []
  if (!title.trim()) missing.push('Title')
  if (!description.trim()) missing.push('Description')
  if (!selectedSeverityId) missing.push('Severity')
  if (isCustomer) {
    // A requirement on a list that has nothing in it could never be met — it is not a rule the
    // customer can be held to, so it only applies when there is something to choose.
    if (requireProduct && hasProducts && !customerProductId)
      missing.push('Product')
    if (requireService && hasServices && !customerServiceId)
      missing.push('Service')
  } else {
    if (!selectedStatusId) missing.push('Status')
    const hasProductServiceOptions =
      rawProducts.length > 0 || rawServices.length > 0
    if (hasProductServiceOptions && !productServiceId)
      missing.push('Product/Service')
  }
  /** The message under a required field a refused submit found empty. */
  const missingError = (field: string): string | undefined =>
    refusedSubmits > 0 && missing.includes(field)
      ? `${field} is required`
      : undefined

  const handleSubmit = () => {
    if (imageDraft.uploading > 0) return
    if (missing.length > 0) {
      setActiveTab('details')
      setRefusedSubmits(count => count + 1)
      return
    }

    setRefusedSubmits(0)

    const note = firstNote.trim()
    const images = [...imageDraft.images]
    const assignee = isCustomer
      ? undefined
      : teamMemberOptions.find(member => member._id === teamMemberId)
    const newTask: Omit<Task, '_id'> = {
      title: title.trim(),
      description: description.trim(),
      severityId: selectedSeverityId,
      // A customer does not triage: status / sub-status go out empty and the server stamps the
      // company's own defaults.
      statusId: isCustomer ? '' : selectedStatusId,
      substatusId: isCustomer ? '' : selectedSubStatusId,
      schedulingQueueId: '',
      topicIds: isCustomer ? [] : selectedTopicIds,
      articleIds: isCustomer ? [] : selectedArticleIds,
      companyId: selectedCompanyId,
      customerId: selectedCustomerId,
      commentIds: [],
      employeeIds: assignee ? [assignee._id] : [],
      createdAt: new Date(),
      updatedAt: new Date(),
      closedAt: new Date(),
      createdBy: createdUserId,
      editHistory: [],
      comments:
        note || images.length > 0
          ? [
              {
                _id: '',
                text: `[INTERNAL] ${note || imagesOnlyText(images.length)}`,
                images,
                createdAt: new Date(),
                createdBy: createdUserId,
                editHistory: [],
              },
            ]
          : [],
      caseUpdates: [],
      customerAssigned: '',
      severity:
        severityLevels.find(s => s._id === selectedSeverityId)?.description ||
        '',
      schedulingQueue: '',
      status: statuses.find(s => s._id === selectedStatusId)?.status || '',
      subStatus:
        subStatuses.find(s => s._id === selectedSubStatusId)?.subStatus || '',
      topicLabels: topics
        .filter(t => selectedTopicIds.includes(t._id))
        .map(t => t.topic),
      kbArticles: knowledgebaseArticles
        .filter(a => selectedArticleIds.includes(a._id))
        .map(a => a.articleTitle),
      teamMember: assignee ? memberName(assignee) : '',
      ...(assignee && { teamMemberId: assignee._id }),
      nextActionDate: '',
      regionId: isCustomer ? '' : selectedRegionId,
      region: isCustomer
        ? ''
        : rawRegions.find(r => r._id === selectedRegionId)?.regionName || '',
      productOrService: isCustomer
        ? customerProductId
          ? 'product'
          : 'service'
        : productOrService,
      productServiceName: isCustomer
        ? rawProducts.find(p => p._id === customerProductId)?.productName ||
          rawServices.find(s => s._id === customerServiceId)?.serviceName ||
          ''
        : productOrService === 'product'
          ? rawProducts.find(p => p._id === productServiceId)?.productName || ''
          : rawServices.find(s => s._id === productServiceId)?.serviceName ||
            '',
      productId: isCustomer
        ? customerProductId
        : productOrService === 'product'
          ? productServiceId
          : '',
      serviceId: isCustomer
        ? customerServiceId
        : productOrService === 'service'
          ? productServiceId
          : '',
      companyInternalNotes: '',
      customerInternalNotes: '',
    }

    onAdd(newTask)
  }

  return (
    <div ref={rootRef} className={cssStyles.root} data-theme={theme}>
      {/* Sidebar - Quick Info */}
      <div
        ref={sidebarRef}
        className={cssStyles.sidebar}
        // Only a tab stop when it is genuinely an unfocusable scroll trap
        // (measured above). `undefined` omits the attributes entirely so a
        // non-overflowing sidebar adds no tab-stop / screen-reader noise. When it
        // DOES overflow, tabIndex=0 makes it arrow-scrollable and role="group" +
        // aria-label give the region an accessible name announced on focus
        // (role="group" supports naming without registering a landmark per
        // sidebar — same choice as CodeCopy's scrollable `<pre>`).
        tabIndex={isSidebarScrollable ? 0 : undefined}
        role={isSidebarScrollable ? 'group' : undefined}
        aria-label={isSidebarScrollable ? 'New task requirements' : undefined}
      >
        <div className={cssStyles.sectionTitle}>
          {isCustomer ? 'New Request' : 'New Task'}
        </div>
        <p className={cssStyles.sidebarParagraph}>
          {isCustomer
            ? 'Tell us what you need. Your company reviews every request and can adjust its priority.'
            : 'Fill in the details to create a new task. All required fields are marked.'}
        </p>

        <div className={cssStyles.sidebarSection}>
          <div className={cssStyles.sectionTitle}>Required Fields</div>
          <ul className={cssStyles.requiredList}>
            <li>Title</li>
            <li>Description</li>
            {isCustomer ? (
              <>
                <li>Severity</li>
                {requireProduct && hasProducts && <li>Product</li>}
                {requireService && hasServices && <li>Service</li>}
              </>
            ) : (
              <>
                {(hasProducts || hasServices) && <li>Type</li>}
                {(hasProducts || hasServices) && <li>Product/Service</li>}
                <li>Severity</li>
                <li>Status</li>
              </>
            )}
          </ul>
        </div>
      </div>

      {/* Main Content */}
      <div className={cssStyles.mainContent}>
        {/* Tabs — real WAI-ARIA tablist: native <button role="tab">s with
            aria-selected, roving tabindex, and arrow/Home/End keyboard nav.
            (They were onClick <div>s: unfocusable and unoperable by keyboard —
            WCAG 2.1.1 / 4.1.2.) data-active is preserved for the CSS + any
            existing selectors. */}
        <div
          className={cssStyles.tabsContainer}
          role="tablist"
          aria-label="Task form sections"
        >
          <button
            type="button"
            role="tab"
            id="add-task-tab-details"
            aria-selected={activeTab === 'details'}
            aria-controls="add-task-panel-details"
            tabIndex={activeTab === 'details' ? 0 : -1}
            ref={el => {
              tabRefs.current[0] = el
            }}
            className={cssStyles.tab}
            data-active={activeTab === 'details'}
            onClick={() => setActiveTab('details')}
            onKeyDown={event => handleTabKeyDown(event, 0)}
          >
            Task Details
          </button>
          {!isCustomer && (
            <button
              type="button"
              role="tab"
              id="add-task-tab-knowledgeBase"
              aria-selected={activeTab === 'knowledgeBase'}
              aria-controls="add-task-panel-knowledgeBase"
              tabIndex={activeTab === 'knowledgeBase' ? 0 : -1}
              ref={el => {
                tabRefs.current[1] = el
              }}
              className={cssStyles.tab}
              data-active={activeTab === 'knowledgeBase'}
              onClick={() => setActiveTab('knowledgeBase')}
              onKeyDown={event => handleTabKeyDown(event, 1)}
            >
              Knowledgebase{' '}
              {selectedArticleIds.length > 0 &&
                `(${selectedArticleIds.length})`}
            </button>
          )}
        </div>

        {/* Content Area — the active tab's panel. */}
        <div
          className={cssStyles.contentArea}
          role="tabpanel"
          id={`add-task-panel-${activeTab}`}
          aria-labelledby={`add-task-tab-${activeTab}`}
        >
          {activeTab === 'details' ? (
            <>
              <SectionHeading className={cssStyles.heading}>
                {isCustomer ? 'Create New Request' : 'Create New Task'}
              </SectionHeading>

              {/* Title & Description */}
              <div className={cssStyles.fieldWrapper}>
                <TextField
                  label="Title"
                  value={title}
                  onChange={setTitle}
                  placeholder="Enter task title"
                  error={missingError('Title')}
                  styles={{ theme: styles?.theme || 'light', required: true }}
                />
              </div>

              <div className={cssStyles.fieldWrapper}>
                <ComplexTextEditor
                  label="Description"
                  value={description}
                  onChange={setDescription}
                  editorType="simple"
                  minRows={4}
                  required
                  error={missingError('Description')}
                  styles={{ theme: styles?.theme || 'light' }}
                />
              </div>

              {/* Two Column Layout */}
              <div className={cssStyles.twoColumnGrid}>
                {/* Company Selection (if applicable) */}
                {!isCustomer && rawCompanies.length > 0 && (
                  <Dropdown
                    label="Company"
                    options={companyOptions}
                    value={selectedCompanyId}
                    onChange={value => setSelectedCompanyId(value)}
                    styles={{ theme: styles?.theme || 'light' }}
                  />
                )}

                {/* Customer Selection (if applicable) */}
                {!isCustomer && rawCustomers.length > 0 && (
                  <Dropdown
                    label="Customer"
                    options={customerOptions}
                    value={selectedCustomerId}
                    onChange={value => setSelectedCustomerId(value)}
                    styles={{ theme: styles?.theme || 'light' }}
                  />
                )}

                {/* CUSTOMER: product and service are independent pickers, each required only when
                    the company says so. */}
                {isCustomer && hasProducts && (
                  <Dropdown
                    label="Product"
                    options={productOptions}
                    value={customerProductId}
                    onChange={value => setCustomerProductId(value)}
                    error={missingError('Product')}
                    styles={{
                      theme: styles?.theme || 'light',
                      required: requireProduct,
                    }}
                  />
                )}
                {isCustomer && hasServices && (
                  <Dropdown
                    label="Service"
                    options={serviceOptions}
                    value={customerServiceId}
                    onChange={value => setCustomerServiceId(value)}
                    error={missingError('Service')}
                    styles={{
                      theme: styles?.theme || 'light',
                      required: requireService,
                    }}
                  />
                )}

                {/* Product or Service Type - only show when at least one type has data */}
                {isCustomer ? null : hasProducts && hasServices ? (
                  <Dropdown
                    label="Type"
                    options={[
                      { value: 'Product', _id: 'product' },
                      { value: 'Service', _id: 'service' },
                    ]}
                    value={productOrService}
                    onChange={value => {
                      setProductOrService(value as 'product' | 'service')
                      setProductServiceId('') // Reset selection when type changes
                    }}
                    styles={{ theme: styles?.theme || 'light', required: true }}
                  />
                ) : hasProducts || hasServices ? (
                  <Dropdown
                    label="Type"
                    options={[
                      hasProducts
                        ? { value: 'Product', _id: 'product' }
                        : { value: 'Service', _id: 'service' },
                    ]}
                    value={productOrService}
                    onChange={() => {}}
                    styles={{
                      theme: styles?.theme || 'light',
                      required: true,
                      disabled: true,
                    }}
                  />
                ) : null}

                {/* Product/Service Dropdown - only show when options exist */}
                {!isCustomer && (hasProducts || hasServices) && (
                  <Dropdown
                    label={
                      productOrService === 'product' ? 'Product' : 'Service'
                    }
                    options={
                      productOrService === 'product'
                        ? productOptions
                        : serviceOptions
                    }
                    value={productServiceId}
                    error={missingError('Product/Service')}
                    onChange={value => {
                      setProductServiceId(value)
                      // Reset selection when switching between product/service
                      if (
                        (productOrService === 'product' &&
                          !rawProducts.find(p => p._id === value)) ||
                        (productOrService === 'service' &&
                          !rawServices.find(s => s._id === value))
                      ) {
                        setProductServiceId('')
                      }
                    }}
                    styles={{ theme: styles?.theme || 'light', required: true }}
                  />
                )}

                {/* Severity */}
                <Dropdown
                  label="Severity"
                  options={severityOptions}
                  value={selectedSeverityId}
                  onChange={value => setSelectedSeverityId(value)}
                  error={missingError('Severity')}
                  styles={{ theme: styles?.theme || 'light', required: true }}
                />

                {/* Status */}
                {!isCustomer && (
                  <Dropdown
                    label="Status"
                    options={statusOptions}
                    value={selectedStatusId}
                    error={missingError('Status')}
                    onChange={value => {
                      setSelectedStatusId(value)
                      setSelectedSubStatusId('') // Reset substatus when status changes
                    }}
                    styles={{ theme: styles?.theme || 'light', required: true }}
                  />
                )}

                {/* SubStatus */}
                {!isCustomer && filteredSubStatuses.length > 0 && (
                  <Dropdown
                    label="Sub Status"
                    options={subStatusOptions}
                    value={selectedSubStatusId}
                    onChange={value => setSelectedSubStatusId(value)}
                    styles={{
                      theme: styles?.theme || 'light',
                      disabled: !selectedStatusId,
                    }}
                  />
                )}

                {/* Region */}
                {!isCustomer && rawRegions.length > 0 && (
                  <Dropdown
                    label="Region"
                    options={regionOptions}
                    value={selectedRegionId}
                    onChange={value => setSelectedRegionId(value)}
                    styles={{ theme: styles?.theme || 'light' }}
                  />
                )}

                {/* Assigned To */}
                {!isCustomer && teamMemberOptions.length > 0 && (
                  <Dropdown
                    label="Assigned To"
                    options={assigneeOptions}
                    value={teamMemberId}
                    onChange={value => setTeamMemberId(value)}
                    styles={{ theme: styles?.theme || 'light' }}
                  />
                )}
              </div>

              {/* Topics */}
              {!isCustomer && topics.length > 0 && (
                <div className={cssStyles.fieldWrapper}>
                  <MultiSelectChip
                    label="Topics"
                    options={topicSelectOptions}
                    // The picker reports each option's id (its _id), which
                    // is the topic id. Each was looked up as a topic name,
                    // matched none, and every task was created with no
                    // topics (code review round 30 of goobs-frontend#87).
                    value={selectedTopicIds}
                    onChange={values => setSelectedTopicIds(values)}
                    styles={{ theme: styles?.theme || 'light' }}
                  />
                </div>
              )}

              {/* The task's first note */}
              {!isCustomer && commentImages && (
                <div className={cssStyles.fieldWrapper}>
                  <ComplexTextEditor
                    label="First comment (only visible to employees)"
                    value={firstNote}
                    onChange={setFirstNote}
                    editorType="simple"
                    minRows={2}
                    styles={{ theme: styles?.theme || 'light' }}
                  />
                  <CommentImagePicker
                    draft={imageDraft}
                    max={imageDrafts.max}
                    accept={commentImages.accept}
                    onPick={files => {
                      void imageDrafts.add(NEW_TASK, files, '')
                    }}
                    onRemove={image => imageDrafts.remove(NEW_TASK, image)}
                  />
                </div>
              )}
            </>
          ) : (
            /* Knowledge Base Tab */
            <div>
              {viewingArticle ? (
                /* Article Detail View */
                <div>
                  <div className={cssStyles.articleDetailHeader}>
                    <button
                      type="button"
                      onClick={() => setViewingArticle(null)}
                      data-action="back"
                      className={cssStyles.backButton}
                    >
                      <span aria-hidden="true">←</span> Back to Articles
                    </button>
                  </div>

                  <SectionHeading className={cssStyles.articleHeading}>
                    {viewingArticle.articleTitle}
                  </SectionHeading>

                  {/* Link/Unlink Button */}
                  <div className={cssStyles.linkActionRow}>
                    {selectedArticleIds.includes(viewingArticle._id) ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedArticleIds(prev =>
                            prev.filter(id => id !== viewingArticle._id)
                          )
                        }
                        data-action="unlink"
                        className={cssStyles.unlinkButton}
                      >
                        <span aria-hidden="true">✓ </span>Linked - Click to
                        Unlink
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedArticleIds(prev => [
                            ...prev,
                            viewingArticle._id,
                          ])
                        }
                        data-action="link"
                        className={cssStyles.linkButton}
                      >
                        Link to This Case
                      </button>
                    )}
                  </div>

                  {viewingArticle.categoryName && (
                    <div className={cssStyles.categoryChip}>
                      {viewingArticle.categoryName}
                    </div>
                  )}

                  {/* Render dynamic fieldValues if present, else fall back to legacy named fields */}
                  {viewingArticle.fieldValues &&
                  Object.keys(viewingArticle.fieldValues).length > 0 ? (
                    Object.entries(viewingArticle.fieldValues).map(
                      ([key, value]) => {
                        if (!value || value.trim() === '') return null
                        const label = key
                          .replace(/([A-Z])/g, ' $1')
                          .replace(/_/g, ' ')
                          .replace(/^\w/, c => c.toUpperCase())
                          .trim()
                        return (
                          <div key={key} className={cssStyles.articleField}>
                            <div className={cssStyles.sectionTitle}>
                              {label}
                            </div>
                            <Suspense
                              fallback={
                                <div
                                  className={cssStyles.articleFieldTextPreWrap}
                                  role="status"
                                >
                                  Loading preview…
                                </div>
                              }
                            >
                              <RichHtmlPreview
                                value={value}
                                className={cssStyles.articleFieldTextPreWrap}
                              />
                            </Suspense>
                          </div>
                        )
                      }
                    )
                  ) : (
                    <>
                      {viewingArticle.purpose && (
                        <div className={cssStyles.articleField}>
                          <div className={cssStyles.sectionTitle}>Purpose</div>
                          <p className={cssStyles.articleFieldText}>
                            {viewingArticle.purpose}
                          </p>
                        </div>
                      )}
                      {viewingArticle.symptoms && (
                        <div className={cssStyles.articleField}>
                          <div className={cssStyles.sectionTitle}>Symptoms</div>
                          <p className={cssStyles.articleFieldText}>
                            {viewingArticle.symptoms}
                          </p>
                        </div>
                      )}
                      {viewingArticle.cause && (
                        <div className={cssStyles.articleField}>
                          <div className={cssStyles.sectionTitle}>Cause</div>
                          <p className={cssStyles.articleFieldText}>
                            {viewingArticle.cause}
                          </p>
                        </div>
                      )}
                      {viewingArticle.resolution && (
                        <div className={cssStyles.articleField}>
                          <div className={cssStyles.sectionTitle}>
                            Resolution
                          </div>
                          <p className={cssStyles.articleFieldText}>
                            {viewingArticle.resolution}
                          </p>
                        </div>
                      )}
                      {viewingArticle.workaround && (
                        <div className={cssStyles.articleField}>
                          <div className={cssStyles.sectionTitle}>
                            Workaround
                          </div>
                          <p className={cssStyles.articleFieldText}>
                            {viewingArticle.workaround}
                          </p>
                        </div>
                      )}
                      {viewingArticle.impact && (
                        <div className={cssStyles.articleField}>
                          <div className={cssStyles.sectionTitle}>Impact</div>
                          <p className={cssStyles.articleFieldText}>
                            {viewingArticle.impact}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                /* Article List View */
                <>
                  <SectionHeading className={cssStyles.kbHeading}>
                    Link Knowledgebase Articles
                  </SectionHeading>
                  <p className={cssStyles.kbIntro}>
                    Search and select articles to link to this task. Click an
                    article to view details.
                  </p>

                  {/* Search Bar */}
                  <div className={cssStyles.searchWrapper}>
                    <SearchBar
                      label="Search Articles"
                      placeholder="Search by title, symptoms, resolution..."
                      value={articleSearchTerm}
                      onChange={value => setArticleSearchTerm(value)}
                      styles={{
                        theme: styles?.theme || 'light',
                      }}
                    />
                  </div>

                  {/* Selected Articles */}
                  {selectedArticleIds.length > 0 && (
                    <div className={cssStyles.selectedArticlesWrapper}>
                      <div className={cssStyles.sectionTitle}>
                        Selected Articles ({selectedArticleIds.length})
                      </div>
                      <div className={cssStyles.selectedChipRow}>
                        {selectedArticleIds.map(id => {
                          const article = knowledgebaseArticles.find(
                            a => a._id === id
                          )
                          if (!article) return null
                          return (
                            <div key={id} className={cssStyles.selectedChip}>
                              <button
                                type="button"
                                className={cssStyles.selectedChipLabel}
                                data-action="view"
                                onClick={() => setViewingArticle(article)}
                              >
                                {article.articleTitle}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${article.articleTitle}`}
                                data-action="remove"
                                onClick={e => {
                                  e.stopPropagation()
                                  setSelectedArticleIds(prev =>
                                    prev.filter(aid => aid !== id)
                                  )
                                }}
                                className={cssStyles.selectedChipRemove}
                              >
                                <span aria-hidden="true">×</span>
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Articles Grid */}
                  <div className={cssStyles.sectionTitle}>
                    {articleSearchTerm
                      ? `Search Results (${filteredArticles.length})`
                      : `All Articles (${knowledgebaseArticles.length})`}
                  </div>
                  <div className={cssStyles.articlesGrid}>
                    {filteredArticles.length === 0 ? (
                      <p className={cssStyles.emptyMessage}>
                        {articleSearchTerm
                          ? 'No articles match your search.'
                          : 'No knowledge base articles available.'}
                      </p>
                    ) : (
                      filteredArticles.map(article => {
                        const isSelected = selectedArticleIds.includes(
                          article._id
                        )
                        return (
                          <div
                            key={article._id}
                            role="button"
                            tabIndex={0}
                            aria-label={`View article: ${article.articleTitle}${
                              isSelected ? ' (linked)' : ''
                            }`}
                            onClick={() => setViewingArticle(article)}
                            onKeyDown={activateOnKey(() =>
                              setViewingArticle(article)
                            )}
                            className={cssStyles.articleCard}
                            data-selected={isSelected}
                          >
                            <div className={cssStyles.articleCardHeader}>
                              <CardHeading
                                className={cssStyles.articleCardTitle}
                              >
                                {article.articleTitle}
                              </CardHeading>
                              {isSelected && (
                                <span
                                  className={cssStyles.articleCardCheck}
                                  aria-hidden="true"
                                >
                                  ✓
                                </span>
                              )}
                            </div>
                            {article.categoryName && (
                              <div className={cssStyles.articleCardCategory}>
                                {article.categoryName}
                              </div>
                            )}
                            {article.purpose && (
                              <p className={cssStyles.articleCardPurpose}>
                                {article.purpose}
                              </p>
                            )}
                            {article.symptoms && (
                              <p className={cssStyles.articleCardSymptoms}>
                                <strong>Symptoms:</strong> {article.symptoms}
                              </p>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Validation Error — role="alert" so the missing-field summary is
              announced at each refused submit (WCAG 4.1.3), while focus goes
              to the first empty field. It shrinks as the fields are filled, and only its
              appearing is announced: the rest would talk over the typing. */}
          {refusedSubmits > 0 && missing.length > 0 && (
            <div
              key={refusedSubmits}
              className={cssStyles.validationError}
              role="alert"
              aria-relevant="additions"
            >
              {`Please fill in all required fields (${missing.join(', ')})`}
            </div>
          )}

          {/* Action Buttons */}
          <div className={cssStyles.actionButtons}>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={imageDraft.uploading > 0}
              data-action="create"
              className={cx(cssStyles.button, cssStyles.submitButton)}
            >
              Create Task
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                data-action="cancel"
                className={cx(cssStyles.button, cssStyles.cancelButton)}
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * @fileoverview Storybook stories for the zod-native Form component.
 * These stories showcase the Form across the three goobs themes plus its
 * hand-placed vs. AutoFields authoring styles, demonstrating its usage with
 * React and JSX.
 *
 * NOTE on theming: `<Form>` itself does NOT take a `styles`/`theme` prop — it is
 * a controlled form engine (`schema` + `initialValues` + `onSubmit` + children).
 * Theme is expressed by the goobs fields/buttons rendered inside it, so each
 * themed story themes its child components and sets `parameters.backgrounds`
 * to match (light bg for light, dark bg for dark + sacred), like the Button
 * exemplar.
 */
import React, { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs'
import { within, expect, fn, userEvent, waitFor } from 'storybook/test'
import { z } from 'zod'
import Form from './index'
import Button from '../Button'
import { useFormContext } from './context'
import { useFormField } from './useFormField'
import { useFieldArray } from './useFieldArray'
import { useFieldValues } from './useFieldValues'
import TextField from '../Field/Text'
import DateRangeField from '../Field/Date/DateRange'

// --------------------------------------------------------------------------
// MOCK DATA
// --------------------------------------------------------------------------

type Theme = 'light' | 'dark' | 'sacred'

const ContactSchema = z.object({
  fullName: z.string().min(1),
  email: z.email(),
  company: z.string().optional(),
  subscribe: z.boolean(),
})

type ContactValues = z.infer<typeof ContactSchema>

const initialContact: ContactValues = {
  fullName: '',
  email: '',
  company: '',
  subscribe: false,
}

/**
 * Stateful wrapper: `<Form>` is controlled and requires `schema` /
 * `initialValues` / `onSubmit` / children, so every story drives it through
 * this harness. `theme` is forwarded to the child goobs components (the Form
 * itself is theme-agnostic).
 */
const ThemedContactForm: React.FC<{ theme: Theme }> = ({ theme }) => {
  const [submitted, setSubmitted] = useState<ContactValues | null>(null)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <Form
        schema={ContactSchema}
        initialValues={initialContact}
        subject="contact"
        id="contact-form"
        onSubmit={values => setSubmitted(values)}
      >
        <Form.AutoFields theme={theme} />
        <Button
          type="submit"
          action="submit"
          subject="contact"
          text="Submit"
          styles={{ theme }}
        />
      </Form>
      {submitted && (
        <pre
          style={{
            margin: 0,
            fontSize: '0.75rem',
            color: theme === 'light' ? '#000' : '#fff',
          }}
        >
          {JSON.stringify(submitted, null, 2)}
        </pre>
      )}
    </div>
  )
}

/**
 * Harness button (inside <Form>) that injects EXTERNAL server-side field errors
 * via the engine — simulating a backend validation response (the `fieldErrors`
 * map). Reads the engine from form context.
 */
const InjectServerErrorButton: React.FC<{ theme: Theme }> = ({ theme }) => {
  const { engine } = useFormContext()
  return (
    <Button
      type="button"
      action="apply"
      text="Simulate server error"
      onClick={() =>
        engine.setExternalErrors({
          fullName: 'That name is already taken',
          email: 'This email is already registered',
        })
      }
      styles={{ theme }}
    />
  )
}

/** A form whose only control injects external (server) errors on click. */
const ServerErrorForm: React.FC<{ theme: Theme }> = ({ theme }) => (
  <Form
    schema={ContactSchema}
    initialValues={initialContact}
    subject="contact"
    id="contact-server-error"
    onSubmit={() => undefined}
  >
    <Form.AutoFields only={['fullName', 'email']} theme={theme} />
    <InjectServerErrorButton theme={theme} />
  </Form>
)

// --------------------------------------------------------------------------
// STORYBOOK METADATA
// --------------------------------------------------------------------------

const meta: Meta<typeof Form> = {
  title: 'Components/Form',
  component: Form,
  parameters: {
    layout: 'centered',
  },
  decorators: [
    Story => (
      <div style={{ padding: '2rem', minWidth: '20rem' }}>
        <Story />
      </div>
    ),
  ],
}
export default meta

type Story = StoryObj<typeof Form>

// --------------------------------------------------------------------------
// BASIC THEME STORIES
// --------------------------------------------------------------------------

/**
 * A contact form with light theme styling on its fields and submit button.
 */
export const LightTheme: Story = {
  render: () => <ThemedContactForm theme="light" />,
  globals: { backgrounds: { value: 'light' } },
}

/**
 * A contact form with dark theme styling on its fields and submit button.
 */
export const DarkTheme: Story = {
  render: () => <ThemedContactForm theme="dark" />,
  globals: { backgrounds: { value: 'dark' } },
}

/**
 * A contact form with the "sacred" theme for a stylized appearance.
 */
export const SacredTheme: Story = {
  render: () => <ThemedContactForm theme="sacred" />,
  globals: { backgrounds: { value: 'sacred' } },
}

// --------------------------------------------------------------------------
// AUTHORING-STYLE STORIES
// --------------------------------------------------------------------------

/**
 * The schema-driven escape hatch: `<Form.AutoFields>` walks the zod schema and
 * emits one goobs field per key, with no per-field wiring by the caller.
 */
export const AutoFieldsScaffold: Story = {
  name: 'Authoring/AutoFields',
  render: () => (
    <Form
      schema={ContactSchema}
      initialValues={initialContact}
      subject="contact"
      onSubmit={() => undefined}
    >
      <Form.AutoFields theme="light" />
      <Button
        type="submit"
        action="submit"
        text="Save"
        styles={{ theme: 'light' }}
      />
    </Form>
  ),
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// EXTERNAL SERVER ERRORS (regression for engine.setExternalErrors)
// --------------------------------------------------------------------------

/**
 * Regression test for `engine.setExternalErrors` (the 9th FormEngine method):
 * server-side per-field errors injected via the engine surface on the matching
 * fields REGARDLESS of touched state, and clear for a field on its next edit.
 *
 * Click "Simulate server error" → both `fullName` and `email` show their server
 * message even though they were never focused; typing into a field clears its
 * message. This is the goobs-side of the unified error story — the inline
 * counterpart to ThothOS's `<FormError>` banner (server `fieldErrors` mapped
 * onto the actual fields by `name`).
 */
export const ExternalServerErrors: Story = {
  name: 'External server errors (setExternalErrors)',
  render: () => <ServerErrorForm theme="light" />,
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// FIELD ARRAY (regression for useFieldArray)
// --------------------------------------------------------------------------

const ChecklistSchema = z.object({
  title: z.string().min(1),
  tasks: z.array(z.object({ label: z.string().min(1) })).min(1),
})
type ChecklistValues = z.infer<typeof ChecklistSchema>
const initialChecklist: ChecklistValues = { title: '', tasks: [{ label: '' }] }

/** One array-item field, bound by its dotted path (e.g. `tasks.0.label`). */
const TaskLabelField: React.FC<{ name: string }> = ({ name }) => {
  const { value, onChange, onBlur, error } = useFormField(name)
  return (
    <TextField
      name={name}
      label="Task"
      value={typeof value === 'string' ? value : ''}
      onChange={next => onChange(next)}
      onBlur={onBlur}
      error={error}
      styles={{ theme: 'light' }}
    />
  )
}

/** Dynamic list of sub-objects driven entirely by useFieldArray. */
const TasksEditor: React.FC = () => {
  const { items, append, remove, itemName } =
    useFieldArray<{ label: string }>('tasks')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {items.map((_, index) => (
        <div
          key={index}
          style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end' }}
        >
          <TaskLabelField name={`${itemName(index)}.label`} />
          <Button
            type="button"
            action="delete"
            text="Remove"
            onClick={() => remove(index)}
            styles={{ theme: 'light' }}
          />
        </div>
      ))}
      <Button
        type="button"
        action="create"
        text="Add task"
        onClick={() => append({ label: '' })}
        styles={{ theme: 'light' }}
      />
    </div>
  )
}

const ChecklistForm: React.FC = () => {
  const [submitted, setSubmitted] = useState<ChecklistValues | null>(null)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <Form
        schema={ChecklistSchema}
        initialValues={initialChecklist}
        subject="checklist"
        id="checklist-form"
        onSubmit={values => setSubmitted(values)}
      >
        <Form.AutoFields only={['title']} theme="light" />
        <TasksEditor />
        <Button type="submit" action="submit" text="Save" styles={{ theme: 'light' }} />
      </Form>
      {submitted && (
        <pre style={{ margin: 0, fontSize: '0.75rem' }}>
          {JSON.stringify(submitted, null, 2)}
        </pre>
      )}
    </div>
  )
}

/**
 * Regression for `useFieldArray`: a dynamic list of sub-objects (add/remove)
 * stored on the engine at `tasks`, each item field bound by its dotted path
 * (`tasks.N.label`). Add appends an item, Remove deletes one, and the whole
 * array validates as `z.array(z.object()).min(1)` — no parallel React state.
 */
export const FieldArray: Story = {
  name: 'Field array (useFieldArray)',
  render: () => <ChecklistForm />,
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// DYNAMIC FIELD-SET (regression for useFieldValues)
// --------------------------------------------------------------------------

/** A runtime-determined template: keys + labels come from data, not the schema. */
const ARTICLE_TEMPLATE = [
  { fieldId: 'summary', label: 'Summary' },
  { fieldId: 'resolution', label: 'Resolution' },
]

const ArticleSchema = z.object({
  title: z.string().min(1),
  // The dynamic field-set: a map of runtime-keyed string values.
  fieldValues: z.record(z.string(), z.string()),
})
type ArticleValues = z.infer<typeof ArticleSchema>
const initialArticle: ArticleValues = {
  title: '',
  fieldValues: { summary: '', resolution: '' },
}

/** One dynamic field, bound by its dotted path via useFieldValues.fieldName. */
const DynamicField: React.FC<{ name: string; label: string }> = ({
  name,
  label,
}) => {
  const { value, onChange, onBlur, error } = useFormField(name)
  return (
    <TextField
      name={name}
      label={label}
      value={typeof value === 'string' ? value : ''}
      onChange={next => onChange(next)}
      onBlur={onBlur}
      error={error}
      styles={{ theme: 'light' }}
    />
  )
}

/** The template fields, each composed onto the `fieldValues` record path. */
const DynamicFieldSet: React.FC = () => {
  const { fieldName } = useFieldValues<string>('fieldValues')
  return (
    <>
      {ARTICLE_TEMPLATE.map(f => (
        <DynamicField key={f.fieldId} name={fieldName(f.fieldId)} label={f.label} />
      ))}
    </>
  )
}

const ArticleForm: React.FC = () => {
  const [submitted, setSubmitted] = useState<ArticleValues | null>(null)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <Form
        schema={ArticleSchema}
        initialValues={initialArticle}
        subject="article"
        id="article-form"
        onSubmit={values => setSubmitted(values)}
      >
        <Form.AutoFields only={['title']} theme="light" />
        <DynamicFieldSet />
        <Button type="submit" action="submit" text="Save" styles={{ theme: 'light' }} />
      </Form>
      {submitted && (
        <pre style={{ margin: 0, fontSize: '0.75rem' }}>
          {JSON.stringify(submitted, null, 2)}
        </pre>
      )}
    </div>
  )
}

/**
 * Regression for `useFieldValues`: a DYNAMIC field-set (`fieldValues`) whose keys
 * come from a runtime template, each item bound by its dotted path
 * (`fieldValues.summary`) and validated as `z.record(z.string(), z.string())` —
 * no parallel React state. The Record analogue of the FieldArray story.
 */
export const DynamicFieldValues: Story = {
  name: 'Dynamic field-set (useFieldValues)',
  render: () => <ArticleForm />,
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// SUBMIT STATUS ANNOUNCEMENT (regression for the role="alert" live region)
// --------------------------------------------------------------------------

/**
 * Regression for the form-level submit-status announcement (WCAG 4.1.3 Status
 * Messages). Submitting the pristine (empty) contact form blocks on validation
 * — the per-field errors appear WITHOUT moving focus, so a screen-reader user
 * would otherwise get no feedback that the submit failed. The visually-hidden
 * `role="alert"` region announces a concise field-count summary ("2 fields need
 * attention…"), the audible counterpart to the visible per-field errors.
 *
 * The play scopes to the specific `[data-form-status]` node rather than
 * `getByRole('alert')`: a blocked empty submit ALSO renders a FieldShell
 * `role="alert"` error region for each required field (fullName + email), so
 * `getByRole('alert')` would match three elements and throw. It then re-submits
 * to prove the summary re-announces even with an unchanged field count (the
 * live region must produce a fresh DOM mutation each time — the flushSync
 * clear-then-set — or a repeat submit is silent to assistive tech).
 */
export const SubmitStatusAnnouncement: Story = {
  name: 'Submit status announcement (role=alert)',
  render: () => <ThemedContactForm theme="light" />,
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // The form-level live region is the specific [data-form-status] node — NOT
    // getByRole('alert'), which on a blocked empty submit also matches each
    // field's FieldShell error region and would throw on "multiple elements".
    const statusRegion = canvasElement.querySelector<HTMLElement>(
      '[data-form-status]'
    )
    if (!statusRegion) throw new Error('form-level status region is missing')

    // Submit the empty form → validation blocks it (fullName + email required).
    const submit = canvas.getByRole('button', { name: /submit/i })
    await userEvent.click(submit)
    // The form-level region announces the count of fields needing attention.
    await waitFor(() =>
      expect(statusRegion).toHaveTextContent(/fields need attention/i)
    )

    // Re-announce on a REPEATED still-invalid submit with the SAME field count.
    // An assertive live region only fires on a DOM mutation, so re-setting the
    // identical summary string must STILL mutate the region's text. Observe the
    // region across the second submit and assert it mutated (regression for the
    // flushSync clear-then-set; without it React commits no change on an
    // identical value and a screen-reader user hears the summary only once).
    let mutationCount = 0
    const observer = new MutationObserver(() => {
      mutationCount += 1
    })
    observer.observe(statusRegion, {
      childList: true,
      characterData: true,
      subtree: true,
    })
    await userEvent.click(submit)
    await waitFor(() => expect(mutationCount).toBeGreaterThan(0))
    observer.disconnect()

    // The summary is still present after the re-announcement.
    expect(statusRegion).toHaveTextContent(/fields need attention/i)
  },
}

/**
 * Regression for focus-first-invalid on a validation-blocked submit (WCAG 3.3.1
 * Error Identification / 2.4.3 Focus Order). Submitting the pristine (empty)
 * contact form blocks on validation — `fullName` and `email` are both required,
 * so the FIRST invalid field is `fullName`. Beyond announcing the summary, the
 * Form moves keyboard focus onto that first invalid control so a keyboard/AT user
 * is placed ON the problem instead of left on the submit button. The play submits
 * the empty form and asserts focus lands on the `fullName` input (queried by its
 * stable `data-field-name`, not label text). A regression that drops the
 * requestAnimationFrame focus move fails here.
 */
export const FocusFirstInvalidOnSubmit: Story = {
  name: 'Focus first invalid on submit (WCAG 3.3.1/2.4.3)',
  render: () => <ThemedContactForm theme="light" />,
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // Submit the empty form → validation blocks it (fullName + email required),
    // so fullName is the first invalid field in DOM order.
    const submit = canvas.getByRole('button', { name: /submit/i })
    await userEvent.click(submit)

    // The first invalid field's control receives focus (queried by the stable
    // data-field-name so the assertion survives label-text changes). The move is
    // deferred to the next frame (aria-invalid appears only after the engine's
    // touch-all re-render), so poll for it.
    const fullNameInput = canvasElement.querySelector<HTMLInputElement>(
      '[data-field-name="fullName"] input'
    )
    if (!fullNameInput) throw new Error('fullName input is missing')
    await waitFor(() => expect(fullNameInput).toHaveFocus())
  },
}

/**
 * Regression for the form landmark's accessible name (ARIA landmark hygiene). A
 * native `<form>` is exposed as a `form` LANDMARK only when it has an accessible
 * name; emitting an explicit `role="form"` with no name creates a nameless
 * landmark (ARIA discourages this — landmark noise with nothing to announce). So
 * the Form exposes `role="form"` + `aria-label` ONLY when a `subject` (else
 * `id`) is present, and renders a plain, non-landmark `<form>` otherwise. This
 * story renders one named and one unnamed Form and asserts both cases.
 */
export const FormLandmarkNaming: Story = {
  name: 'Form landmark naming (role=form only when named)',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <Form
        schema={ContactSchema}
        initialValues={initialContact}
        subject="contact"
        onSubmit={() => undefined}
      >
        <Form.AutoFields only={['fullName']} theme="light" />
      </Form>
      <Form
        schema={ContactSchema}
        initialValues={initialContact}
        onSubmit={() => undefined}
      >
        <Form.AutoFields only={['fullName']} theme="light" />
      </Form>
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const namedForm = canvasElement.querySelector<HTMLElement>(
      'form[data-subject="contact"]'
    )
    const unnamedForm = canvasElement.querySelector<HTMLElement>(
      'form[data-component="Form"]:not([data-subject]):not([data-form])'
    )
    if (!namedForm || !unnamedForm) {
      throw new Error('expected a named and an unnamed Form to render')
    }
    // Named form (subject="contact") → a named `form` landmark.
    expect(namedForm).toHaveAttribute('role', 'form')
    expect(namedForm).toHaveAttribute('aria-label', 'contact')
    // Unnamed form (no subject/id) → NOT a landmark: neither an explicit
    // role="form" nor a dangling nameless aria-label.
    expect(unnamedForm).not.toHaveAttribute('role')
    expect(unnamedForm).not.toHaveAttribute('aria-label')
  },
}

/**
 * Rendering only a subset of the schema's fields via `only`, demonstrating that
 * the caller controls which keys the form surfaces.
 */
export const PartialFields: Story = {
  name: 'Authoring/Partial (only)',
  render: () => (
    <Form
      schema={ContactSchema}
      initialValues={initialContact}
      subject="contact"
      onSubmit={() => undefined}
    >
      <Form.AutoFields only={['fullName', 'email']} theme="light" />
      <Button
        type="submit"
        action="submit"
        text="Save"
        styles={{ theme: 'light' }}
      />
    </Form>
  ),
  globals: { backgrounds: { value: 'light' } },
}

const CcSchema = z.object({ name: z.string().min(1) })
const onCcSubmit = fn()

/**
 * Resolves once the Form's native check has reported `control` invalid (its
 * `invalid` event): the positive signal that a submit was blocked. The block
 * is decided synchronously, before the engine runs, so asserting "not
 * submitted" after it never races a late submit (code review round 18 of
 * goobs-frontend#87: the stories waited a fixed 50 ms instead).
 */
const reportedInvalid = async (
  control: HTMLElement,
  act: () => Promise<void>
) => {
  const reported = fn()
  control.addEventListener('invalid', reported)
  try {
    await act()
    await waitFor(() => expect(reported).toHaveBeenCalled())
  } finally {
    control.removeEventListener('invalid', reported)
  }
}

/**
 * The engine validates the schema's fields; a native control the schema does
 * not own keeps the browser's constraint validation. `<form noValidate>` hands
 * bound fields to the engine (code review round 10), so the Form checks the
 * other controls itself before the engine runs (code review round 12 of
 * goobs-frontend#87): an unbound `<input type="email" required>` still blocks
 * the submit, with the browser's own message, until it holds an email.
 */
export const UnboundNativeConstraint: Story = {
  name: 'Validation/Unbound native constraint',
  render: () => (
    <Form
      schema={CcSchema}
      initialValues={{ name: '' }}
      subject="message"
      onSubmit={onCcSubmit}
    >
      <Form.AutoFields theme="light" />
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        CC email
        <input type="email" required name="cc" />
      </label>
      <Button
        type="submit"
        action="submit"
        text="Send"
        styles={{ theme: 'light' }}
      />
    </Form>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    onCcSubmit.mockClear()
    const canvas = within(canvasElement)
    const send = canvas.getByRole('button', { name: /send/i })
    const cc = canvas.getByRole('textbox', { name: /cc email/i })
    await userEvent.type(canvas.getByRole('textbox', { name: /^name/i }), 'Ada')

    // The schema is satisfied, but the unbound required email is empty: the
    // browser's check reports it (focusing it) and nothing is submitted.
    await reportedInvalid(cc, () => userEvent.click(send))
    await expect(onCcSubmit).not.toHaveBeenCalled()
    await expect(cc).toHaveFocus()

    // Not an email: still blocked.
    await userEvent.type(cc, 'not-an-email')
    await reportedInvalid(cc, () => userEvent.click(send))
    await expect(onCcSubmit).not.toHaveBeenCalled()

    // A valid email: the engine runs and submits the schema's values.
    await userEvent.clear(cc)
    await userEvent.type(cc, 'ada@example.com')
    await userEvent.click(send)
    await waitFor(() =>
      expect(onCcSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Ada' })
      )
    )
    await expect(onCcSubmit).toHaveBeenCalledTimes(1)
  },
}

const onRenamedSubmit = fn()

/**
 * A bound date range with its selector renamed: its two date inputs are
 * required and carry no `name`, so only their goobs field says they are the
 * engine's.
 */
const RenamedPeriodField: React.FC = () => {
  const { value, onChange } = useFormField('period')
  const range =
    value && typeof value === 'object'
      ? (value as { start: Date | null; end: Date | null })
      : { start: null, end: null }
  return (
    <DateRangeField
      name="period"
      dataFieldName="contact-period"
      startLabel="From"
      endLabel="To"
      value={range}
      onChange={next => onChange(next)}
      styles={{ theme: 'light', required: true }}
    />
  )
}

/** The bound email field, with its test selector renamed. */
const RenamedEmailField: React.FC = () => {
  const { name, value, onChange, onBlur, error } = useFormField('email')
  return (
    <TextField
      name={name}
      dataFieldName="contact-email"
      label="Email"
      required
      value={typeof value === 'string' ? value : ''}
      onChange={next => onChange(next)}
      onBlur={onBlur}
      error={error}
      styles={{ theme: 'light' }}
    />
  )
}

/**
 * A bound field keeps engine validation when its test selector is renamed
 * (`dataFieldName`): which controls the engine owns is decided by the field's
 * binding (its `name`), never by the selector's spelling (code review round
 * 13 of goobs-frontend#87: a renamed required field got the browser's bubble
 * instead of its engine error and the status announcement). The date range's
 * two inputs carry no `name` and inherit their field's binding.
 */
export const RenamedFieldSelector: Story = {
  name: 'Validation/Renamed field selector keeps engine validation',
  render: () => (
    <Form
      schema={z.object({
        email: z.string().min(1),
        period: z.object({ start: z.date().nullable(), end: z.date().nullable() }),
      })}
      initialValues={{ email: '', period: { start: null, end: null } }}
      subject="contact"
      onSubmit={onRenamedSubmit}
    >
      <RenamedEmailField />
      <RenamedPeriodField />
      <Button
        type="submit"
        action="submit"
        text="Send"
        styles={{ theme: 'light' }}
      />
    </Form>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    onRenamedSubmit.mockClear()
    const canvas = within(canvasElement)
    const statusRegion = canvasElement.querySelector<HTMLElement>(
      '[data-form-status]'
    )
    if (!statusRegion) throw new Error('form-level status region is missing')
    await userEvent.click(canvas.getByRole('button', { name: /send/i }))
    // The engine validated: the status announces it and the field is invalid.
    await waitFor(() =>
      expect(statusRegion).toHaveTextContent(/1 field needs attention/i)
    )
    await expect(
      canvas.getByRole('textbox', { name: /email/i })
    ).toHaveAttribute('aria-invalid', 'true')
    await expect(onRenamedSubmit).not.toHaveBeenCalled()
  },
}

const onNicknameSubmit = fn()

/**
 * A goobs field bound by `name` to a field the schema does not have, holding
 * its own value: the engine never validates `nickname`.
 */
const NicknameField: React.FC = () => {
  const [nickname, setNickname] = useState('')
  return (
    <TextField
      name="nickname"
      label="Nickname"
      required
      value={nickname}
      onChange={next => setNickname(next)}
      styles={{ theme: 'light' }}
    />
  )
}

/**
 * A goobs field whose binding is not a schema field keeps the browser's
 * constraint check: the engine never validates it, so an empty required
 * nickname blocks the submit with the browser's own message, as it did
 * before the Form turned the browser's check off (`noValidate`). Code review
 * round 14 of goobs-frontend#87: round 13 took every goobs field as the
 * engine's, so this field submitted empty. Which controls the engine owns is
 * decided by a field's binding (its `name`) being a schema field.
 */
export const UnboundGoobsField: Story = {
  name: 'Validation/Goobs field outside the schema keeps the browser check',
  render: () => (
    <Form
      schema={CcSchema}
      initialValues={{ name: '' }}
      subject="profile"
      onSubmit={onNicknameSubmit}
    >
      <Form.AutoFields theme="light" />
      <NicknameField />
      <Button
        type="submit"
        action="submit"
        text="Save"
        styles={{ theme: 'light' }}
      />
    </Form>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    onNicknameSubmit.mockClear()
    const canvas = within(canvasElement)
    const save = canvas.getByRole('button', { name: /save/i })
    const nickname = canvas.getByRole('textbox', { name: /nickname/i })
    await userEvent.type(canvas.getByRole('textbox', { name: /^name/i }), 'Ada')

    // The schema is satisfied, but the required nickname is empty: the
    // browser's check reports it (focusing it) and nothing is submitted.
    await reportedInvalid(nickname, () => userEvent.click(save))
    await expect(onNicknameSubmit).not.toHaveBeenCalled()
    await expect(nickname).toHaveFocus()

    // Filled: the engine runs and submits the schema's values.
    await userEvent.type(nickname, 'Ace')
    await userEvent.click(save)
    await waitFor(() =>
      expect(onNicknameSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Ada' })
      )
    )
    await expect(onNicknameSubmit).toHaveBeenCalledTimes(1)
  },
}

const onBoundEmailSubmit = fn()

/** A bound email field whose schema accepts any string. */
const BoundEmailField: React.FC = () => {
  const { name, value, onChange, onBlur, error } = useFormField('email')
  return (
    <TextField
      name={name}
      type="email"
      label="Email"
      value={typeof value === 'string' ? value : ''}
      onChange={next => onChange(next)}
      onBlur={onBlur}
      error={error}
      styles={{ theme: 'light' }}
    />
  )
}

/**
 * The engine validates the schema first; once it passes, every native
 * constraint must hold too, bound fields included (code review round 15 of
 * goobs-frontend#87: with `noValidate`, a bound `type="email"` field whose
 * schema is a plain `z.string()` submitted `abc`, which the browser blocked
 * before the form took over validation).
 */
export const BoundNativeConstraint: Story = {
  name: 'Validation/Bound field keeps its native constraints',
  render: () => (
    <Form
      schema={z.object({ email: z.string() })}
      initialValues={{ email: '' }}
      subject="contact"
      onSubmit={onBoundEmailSubmit}
    >
      <BoundEmailField />
      <Button
        type="submit"
        action="submit"
        text="Send"
        styles={{ theme: 'light' }}
      />
    </Form>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    onBoundEmailSubmit.mockClear()
    const canvas = within(canvasElement)
    const send = canvas.getByRole('button', { name: /send/i })
    const email = canvas.getByRole('textbox', { name: /email/i })
    await userEvent.type(email, 'abc')
    // The schema accepts any string; the browser's email check still blocks.
    await reportedInvalid(email, () => userEvent.click(send))
    await expect(onBoundEmailSubmit).not.toHaveBeenCalled()
    await expect(email).toHaveFocus()
    await userEvent.clear(email)
    await userEvent.type(email, 'ada@example.com')
    await userEvent.click(send)
    await waitFor(() =>
      expect(onBoundEmailSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'ada@example.com' })
      )
    )
    // The blocked attempt never submitted, late or not.
    await expect(onBoundEmailSubmit).toHaveBeenCalledTimes(1)
  },
}

const onDraftSubmit = fn()

/**
 * A submit button marked `formNoValidate` (a "Save draft") skips the native
 * constraint check, as it does in any HTML form; the engine still validates
 * the schema (code review round 16 of goobs-frontend#87: the Form's own
 * check, which replaces the browser's under `noValidate`, ignored it).
 */
export const DraftSkipsNativeConstraints: Story = {
  name: 'Validation/formNoValidate skips native constraints',
  render: () => (
    <Form
      schema={z.object({ name: z.string() })}
      initialValues={{ name: '' }}
      subject="draft"
      onSubmit={onDraftSubmit}
    >
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Reply-to email
        <input type="email" required name="replyTo" />
      </label>
      <button type="submit" formNoValidate>
        Save draft
      </button>
      <button type="submit">Send</button>
    </Form>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    onDraftSubmit.mockClear()
    const canvas = within(canvasElement)
    const replyTo = canvas.getByRole('textbox', { name: /reply-to email/i })
    // Send: the empty required email blocks the submit.
    await reportedInvalid(replyTo, () =>
      userEvent.click(canvas.getByRole('button', { name: 'Send' }))
    )
    await expect(onDraftSubmit).not.toHaveBeenCalled()
    // Save draft: formNoValidate skips the native check; the schema passes.
    await userEvent.click(canvas.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(onDraftSubmit).toHaveBeenCalledTimes(1))
  },
}

const onHiddenSubmit = fn()

/**
 * A native constraint on a control that cannot take focus (a hidden tab, a
 * collapsed section) still says what blocked the submit. The browser's own
 * report needs focus, so it showed nothing there, and the submit did nothing
 * (code review round 24 of goobs-frontend#87). The form's status region
 * announces the field and the browser's message as well.
 */
export const HiddenNativeConstraint: Story = {
  name: 'Validation/Hidden native constraint is announced',
  render: () => (
    <Form
      schema={z.object({ name: z.string() })}
      initialValues={{ name: '' }}
      subject="reply"
      onSubmit={onHiddenSubmit}
    >
      <div hidden>
        <label>
          Reply-to email
          <span aria-hidden="true">*</span>
          <input type="email" required name="replyTo" />
        </label>
      </div>
      <button type="submit">Send</button>
    </Form>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    onHiddenSubmit.mockClear()
    const canvas = within(canvasElement)
    const statusRegion = canvasElement.querySelector<HTMLElement>(
      '[data-form-status]'
    )
    if (!statusRegion) throw new Error('form-level status region is missing')
    // One `invalid` event per blocked submit: finding the control fired one
    // and reporting it another, so an onInvalid handler ran twice (code
    // review round 25 of goobs-frontend#87).
    const replyTo = canvasElement.querySelector('input[name="replyTo"]')
    if (!replyTo) throw new Error('no reply-to input')
    let invalidEvents = 0
    replyTo.addEventListener('invalid', () => {
      invalidEvents += 1
    })
    await userEvent.click(canvas.getByRole('button', { name: 'Send' }))
    await waitFor(() =>
      expect(statusRegion).toHaveTextContent(/1 field needs attention/i)
    )
    await expect(statusRegion).toHaveTextContent(/reply-to email/i)
    // The label's hidden required mark is not read out (code review round
    // 28 of goobs-frontend#87: "Reply-to email*: ...").
    await expect(statusRegion.textContent).not.toContain('*')
    await expect(onHiddenSubmit).not.toHaveBeenCalled()
    await expect(invalidEvents).toBe(1)
  },
}

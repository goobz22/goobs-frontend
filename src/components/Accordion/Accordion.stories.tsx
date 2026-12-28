/**
 * @fileoverview Storybook stories for the Accordion component.
 * Demonstrates different states, themes, and compositions.
 */
import React from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs'
import { userEvent, within, expect } from 'storybook/test'
import Accordion from './index'

const meta: Meta<typeof Accordion> = {
  title: 'Components/Accordion',
  component: Accordion,
  argTypes: {
    styles: {
      control: 'object',
      description:
        'Comprehensive styling options including theme, colors, layout, and more',
    },
    defaultExpanded: { control: 'boolean' },
    expanded: { control: 'boolean' },
    summary: { control: 'text' },
    details: { control: 'text' },
    onChange: { action: 'changed' },
  },
  parameters: {
    layout: 'centered',
  },
  decorators: [
    Story => (
      <div style={{ width: '500px', padding: '1rem' }}>
        <Story />
      </div>
    ),
  ],
}

export default meta
type Story = StoryObj<typeof Accordion>

const sampleDetails = (
  <p style={{ padding: '1rem', margin: 0 }}>
    This is the detailed content of the accordion. It can contain any React
    node.
  </p>
)

// --------------------------------------------------------------------------
// BASIC THEME STORIES
// --------------------------------------------------------------------------

/** A default, collapsed accordion with light theme. */
export const LightTheme: Story = {
  name: 'Light Theme (Default)',
  args: {
    summary: 'Light Theme Accordion',
    details: sampleDetails,
    styles: { theme: 'light' },
  },
}

/** A dark theme accordion. */
export const DarkTheme: Story = {
  args: {
    summary: 'Dark Theme Accordion',
    details: sampleDetails,
    styles: { theme: 'dark' },
  },
  globals: { backgrounds: { value: 'dark' } },
}

/** An alternative dark theme accordion. */
export const DarkThemeAlt: Story = {
  args: {
    summary: 'Alternative Dark Accordion',
    details: sampleDetails,
    styles: { theme: 'dark' },
  },
  globals: { backgrounds: { value: 'dark' } },
}

/**
 * Dedicated sacred baseline. Passes the component's real theme prop
 * (`styles: { theme: 'sacred' }`), so the root emits `data-theme="sacred"`
 * and renders the sacred CSS base block: `--goobs-sacred-control-bg` surface
 * with gold summary text in `--goobs-font-sacred`. Expanded by default so the
 * details region's sacred text color is pinned by this baseline too.
 */
export const SacredTheme: Story = {
  name: 'Themes/Sacred',
  args: {
    summary: 'Sacred Theme Accordion',
    details: sampleDetails,
    defaultExpanded: true,
    styles: { theme: 'sacred' },
  },
  globals: { backgrounds: { value: 'sacred' } },
}

// --------------------------------------------------------------------------
// STATE STORIES
// --------------------------------------------------------------------------

/** An accordion that is expanded by default. */
export const ExpandedByDefault: Story = {
  name: 'State/Expanded by Default',
  args: {
    summary: 'Expanded by Default',
    details: sampleDetails,
    defaultExpanded: true,
    styles: { theme: 'light' },
  },
}

/** A disabled accordion that cannot be interacted with. */
export const DisabledStates: Story = {
  name: 'State/Disabled',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <Accordion
        summary="Disabled Light"
        details={sampleDetails}
        styles={{ theme: 'light', disabled: true }}
      />
      <Accordion
        summary="Disabled Dark"
        details={sampleDetails}
        styles={{ theme: 'dark', disabled: true }}
      />
      <Accordion
        summary="Disabled Alternative"
        details={sampleDetails}
        styles={{ theme: 'dark', disabled: true }}
      />
    </div>
  ),
}

/** A dark theme accordion that is also disabled. */
export const DarkDisabled: Story = {
  name: 'State/Dark Disabled',
  args: {
    summary: 'Dark & Disabled',
    details: sampleDetails,
    styles: { theme: 'dark', disabled: true },
  },
  globals: { backgrounds: { value: 'dark' } },
}

// --------------------------------------------------------------------------
// CUSTOM STYLING STORIES
// --------------------------------------------------------------------------

/** The premium accordion without its default outline. */
export const PremiumNoOutline: Story = {
  name: 'Styling/Premium No Outline',
  args: {
    summary: 'Premium Without Outline',
    details: sampleDetails,
    styles: { theme: 'light', outline: false },
  },
}

/** Custom colors and styling. */
export const CustomColors: Story = {
  name: 'Styling/Custom Colors',
  args: {
    summary: 'Custom Styled Accordion',
    details: sampleDetails,
    styles: {
      theme: 'light',
      backgroundColor: 'rgba(255, 240, 245, 0.95)',
      borderColor: 'rgba(255, 20, 147, 0.4)',
      summaryBackgroundColor: 'rgba(255, 20, 147, 0.1)',
      summaryColor: 'rgba(139, 0, 139, 1)',
    },
  },
}

// --------------------------------------------------------------------------
// COMPOSITION STORIES
// --------------------------------------------------------------------------

/** Multiple accordions can be used together. */
export const Multiple: Story = {
  name: 'Composition/Multiple',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <Accordion
        summary="First Item"
        details={sampleDetails}
        styles={{ theme: 'light' }}
      />
      <Accordion
        summary="Second Item"
        details={sampleDetails}
        styles={{ theme: 'light' }}
      />
      <Accordion
        summary="Third Item"
        details={sampleDetails}
        defaultExpanded={true}
        styles={{ theme: 'light' }}
      />
    </div>
  ),
}

/** Accordions can be nested within each other. */
export const Nested: Story = {
  name: 'Composition/Nested',
  args: {
    summary: 'Parent Accordion',
    details: (
      <div style={{ padding: '1rem' }}>
        <p>This is the parent&apos;s content.</p>
        <Accordion
          summary="Nested Accordion"
          details={sampleDetails}
          styles={{ theme: 'light' }}
        />
      </div>
    ),
    styles: { theme: 'light' },
  },
}

// --------------------------------------------------------------------------
// CONTROLLED STORY
// --------------------------------------------------------------------------

const ControlledAccordionExample = () => {
  const [expanded, setExpanded] = React.useState<boolean>(false)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <button
        onClick={() => setExpanded(prev => !prev)}
        style={{
          padding: '8px 16px',
          backgroundColor: '#2563EB',
          color: 'white',
          border: 'none',
          borderRadius: '4px',
          cursor: 'pointer',
        }}
      >
        Toggle Externally (Current: {expanded ? 'Expanded' : 'Collapsed'})
      </button>
      <Accordion
        summary="Controlled Accordion"
        details={sampleDetails}
        expanded={expanded}
        onChange={(_, newExpanded) => setExpanded(newExpanded)}
        styles={{ theme: 'light' }}
      />
    </div>
  )
}

/** An accordion whose state is controlled by an external component. */
export const Controlled: Story = {
  name: 'State/Controlled',
  render: () => <ControlledAccordionExample />,
}

// --------------------------------------------------------------------------
// COMPREHENSIVE SHOWCASE
// --------------------------------------------------------------------------

export const ComprehensiveShowcase: Story = {
  render: () => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        gap: '2rem',
        padding: '1rem',
      }}
    >
      {/* Light Theme Section */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>Light Theme</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Accordion
            summary="Basic Light"
            details={sampleDetails}
            styles={{ theme: 'light' }}
          />
          <Accordion
            summary="Light Expanded"
            details={sampleDetails}
            defaultExpanded={true}
            styles={{ theme: 'light' }}
          />
          <Accordion
            summary="Light Disabled"
            details={sampleDetails}
            styles={{ theme: 'light', disabled: true }}
          />
        </div>
      </div>

      {/* Dark Theme Section */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>Dark Theme</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Accordion
            summary="Basic Dark"
            details={sampleDetails}
            styles={{ theme: 'dark' }}
          />
          <Accordion
            summary="Dark Expanded"
            details={sampleDetails}
            defaultExpanded={true}
            styles={{ theme: 'dark' }}
          />
          <Accordion
            summary="Dark Disabled"
            details={sampleDetails}
            styles={{ theme: 'dark', disabled: true }}
          />
        </div>
      </div>

      {/* Alternative Dark Theme Section */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Alternative Dark Theme
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Accordion
            summary="Alternative Basic"
            details={sampleDetails}
            styles={{ theme: 'dark' }}
          />
          <Accordion
            summary="Alternative Expanded"
            details={sampleDetails}
            defaultExpanded={true}
            styles={{ theme: 'dark' }}
          />
          <Accordion
            summary="Alternative Disabled"
            details={sampleDetails}
            styles={{ theme: 'dark', disabled: true }}
          />
        </div>
      </div>

      {/* Custom Styling Section */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#7C3AED' }}>
          Custom Styling
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Accordion
            summary="Custom Colors"
            details={sampleDetails}
            styles={{
              theme: 'light',
              backgroundColor: 'rgba(147, 51, 234, 0.1)',
              borderColor: 'rgba(147, 51, 234, 0.3)',
              summaryBackgroundColor: 'rgba(147, 51, 234, 0.2)',
              summaryColor: 'rgba(107, 33, 168, 1)',
            }}
          />
          <Accordion
            summary="Rounded Style"
            details={sampleDetails}
            styles={{
              theme: 'light',
              borderRadius: '16px',
              backgroundColor: 'rgba(249, 250, 251, 1)',
              borderColor: 'rgba(209, 213, 219, 1)',
            }}
          />
          <Accordion
            summary="Minimal Style"
            details={sampleDetails}
            styles={{
              theme: 'light',
              outline: false,
              borderRadius: '0px',
              backgroundColor: 'rgba(255, 255, 255, 1)',
            }}
          />
        </div>
      </div>
    </div>
  ),
  parameters: {
    layout: 'fullscreen',
  },
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// INTERACTION TEST
// --------------------------------------------------------------------------
export const InteractionTest: Story = {
  args: {
    summary: 'Test Accordion',
    details: sampleDetails,
    styles: { theme: 'light' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const summary = canvas.getByText('Test Accordion')

    // Initially collapsed — the panel stays in the DOM (SSR/SEO) but is hidden.
    await expect(
      canvas.getByText('This is the detailed content', { exact: false })
    ).not.toBeVisible()

    // Click to expand
    await userEvent.click(summary)
    await expect(
      canvas.getByText('This is the detailed content', { exact: false })
    ).toBeVisible()

    // Click to collapse — back in the DOM, hidden again.
    await userEvent.click(summary)
    await expect(
      canvas.getByText('This is the detailed content', { exact: false })
    ).not.toBeVisible()
  },
}

// --------------------------------------------------------------------------
// ACCESSIBILITY TESTS
// --------------------------------------------------------------------------

/**
 * Keyboard operability (WCAG 2.1.1) + disclosure ARIA (4.1.2). The header row
 * is a real `<button>`, so it is reachable by Tab and toggled with Enter/Space;
 * `aria-expanded` tracks state and `aria-controls` references the panel, which
 * is present whether the section is open or closed (it ships collapsed for
 * SEO). (The former `<div role="button">` had no key handler and could not be
 * operated from the keyboard at all.)
 */
export const KeyboardInteraction: Story = {
  name: 'A11y/Keyboard Toggle',
  args: {
    summary: 'Keyboard Accordion',
    details: sampleDetails,
    styles: { theme: 'light' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const trigger = canvas.getByRole('button', { name: 'Keyboard Accordion' })

    // Starts collapsed. The panel is always in the DOM (SSR/SEO), so the trigger
    // references it via aria-controls even while collapsed (no dangling IDREF).
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(trigger).toHaveAttribute('aria-controls')

    // Tab reaches it, Enter expands.
    trigger.focus()
    await expect(trigger).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(
      canvas.getByText('This is the detailed content', { exact: false })
    ).toBeVisible()

    // The panel is wired to the trigger via aria-controls ⇄ id.
    const panelId = trigger.getAttribute('aria-controls')
    await expect(panelId).toBeTruthy()
    const panel = canvasElement.querySelector(`#${panelId}`)
    await expect(panel).toHaveAttribute('role', 'region')
    await expect(panel).toHaveAttribute(
      'aria-labelledby',
      trigger.getAttribute('id') ?? ''
    )

    // Space collapses again (focus stays on the trigger).
    await userEvent.keyboard(' ')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  },
}

/**
 * Menu-type items are real, crawlable `<a href>` links (2.1.1 / 4.1.2 / SEO),
 * and the active item is programmatically the current page via
 * `aria-current="page"` — not colour alone (1.4.1).
 */
export const MenuLinkAccessibility: Story = {
  name: 'A11y/Menu Link Semantics',
  render: () => (
    <div style={{ width: '300px' }}>
      <Accordion
        type="menu"
        summary="Dashboard"
        href="/dashboard"
        isActive={true}
        styles={{ theme: 'light' }}
      />
      <Accordion
        type="menu"
        summary="Reports"
        href="/reports"
        styles={{ theme: 'light' }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // Both render as real links with a crawlable href.
    const active = canvas.getByRole('link', { name: 'Dashboard' })
    await expect(active).toHaveAttribute('href', '/dashboard')
    await expect(active).toHaveAttribute('aria-current', 'page')

    const inactive = canvas.getByRole('link', { name: 'Reports' })
    await expect(inactive).toHaveAttribute('href', '/reports')
    // Never emit aria-current on non-active items.
    await expect(inactive).not.toHaveAttribute('aria-current')
  },
}

/**
 * `headingLevel` wraps the toggle in a real `<h1>`–`<h6>` so the collapsible
 * section is exposed as a document heading (1.3.1 / SEO). The button remains
 * inside the heading and keeps its disclosure semantics.
 */
export const HeadingLevel: Story = {
  name: 'A11y/Heading Level',
  args: {
    summary: 'Section Title',
    details: sampleDetails,
    headingLevel: 3,
    styles: { theme: 'light' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const heading = canvas.getByRole('heading', {
      level: 3,
      name: 'Section Title',
    })
    await expect(heading).toBeInTheDocument()

    // The toggle button lives inside the heading and still toggles.
    const trigger = within(heading).getByRole('button', {
      name: 'Section Title',
    })
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  },
}

/**
 * SSR/SEO (1.3.1): a COLLAPSED accordion still ships its panel in the DOM, so
 * crawlers and the SSR'd HTML see the section content. The panel is hidden from
 * assistive tech and from layout via the native `hidden` attribute (disclosed,
 * not deleted); `aria-controls` on the trigger references it whether open or
 * closed. Expanding removes `hidden` and reveals it.
 */
export const CollapsedPanelInDom: Story = {
  name: 'A11y/Collapsed Panel In DOM (SEO)',
  args: {
    summary: 'Collapsed Section',
    details: sampleDetails,
    styles: { theme: 'light' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const trigger = canvas.getByRole('button', { name: 'Collapsed Section' })

    // Collapsed by default, but the trigger references its panel already.
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    const panelId = trigger.getAttribute('aria-controls')
    await expect(panelId).toBeTruthy()
    const panel = canvasElement.querySelector(`#${panelId}`)

    // The panel is in the SSR'd DOM with its content as crawlable text …
    await expect(panel).toBeInTheDocument()
    await expect(panel).toHaveTextContent('This is the detailed content')
    // … wired back to the trigger as a labelled region …
    await expect(panel).toHaveAttribute('role', 'region')
    await expect(panel).toHaveAttribute(
      'aria-labelledby',
      trigger.getAttribute('id') ?? ''
    )
    // … yet hidden from AT + layout while collapsed.
    await expect(panel).toHaveAttribute('hidden')
    await expect(panel).not.toBeVisible()

    // Expanding removes `hidden` and reveals the same panel node.
    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(panel).not.toHaveAttribute('hidden')
    await expect(panel).toBeVisible()
  },
}

/**
 * A disabled `type="menu"` link drops its `href` (so it is neither focusable nor
 * navigable and is no longer exposed as a link role) and is announced disabled
 * via `aria-disabled="true"` (4.1.2). An enabled sibling stays a real, crawlable
 * `<a href>` with no `aria-disabled`.
 */
export const DisabledMenuLink: Story = {
  name: 'A11y/Disabled Menu Link',
  render: () => (
    <div style={{ width: '300px' }}>
      <Accordion
        type="menu"
        summary="Enabled Link"
        href="/enabled"
        styles={{ theme: 'light' }}
      />
      <Accordion
        type="menu"
        summary="Disabled Link"
        href="/disabled"
        styles={{ theme: 'light', disabled: true }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // Enabled item: a real link with a crawlable href, no aria-disabled.
    const enabled = canvas.getByRole('link', { name: 'Enabled Link' })
    await expect(enabled).toHaveAttribute('href', '/enabled')
    await expect(enabled).not.toHaveAttribute('aria-disabled')

    // Disabled item: href dropped, announced disabled, no longer a link role.
    const disabled = canvas.getByText('Disabled Link').closest('a')
    await expect(disabled).not.toHaveAttribute('href')
    await expect(disabled).toHaveAttribute('aria-disabled', 'true')
    await expect(disabled).toHaveAttribute('data-disabled', 'true')
    await expect(
      canvas.queryByRole('link', { name: 'Disabled Link' })
    ).toBeNull()
  },
}

/**
 * A single accordion is a valid **Disclosure** and renders NO heading wrapper by
 * default (a context-agnostic primitive cannot know the correct document-outline
 * level; a hardcoded one would be a WCAG 1.3.1 defect and would silently change
 * every consumer's DOM). Consumers composing a multi-section accordion opt into
 * the full pattern per section via `headingLevel` (see `A11y/Heading Level`).
 * This pins the no-heading default so it cannot regress.
 */
export const DefaultNoHeading: Story = {
  name: 'A11y/Default (No Heading Wrapper)',
  args: {
    summary: 'Disclosure Toggle',
    details: sampleDetails,
    styles: { theme: 'light' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // The toggle is a real, operable button (disclosure) …
    const trigger = canvas.getByRole('button', { name: 'Disclosure Toggle' })
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    // … and is NOT wrapped in a heading by default.
    await expect(canvas.queryByRole('heading')).toBeNull()
  },
}

// --------------------------------------------------------------------------
// LEVEL TESTING STORY
// --------------------------------------------------------------------------

/** Story demonstrating the difference between menu items and accordion items */
export const MenuVsAccordion: Story = {
  name: 'Level Testing/Menu vs Accordion',
  render: () => (
    <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start' }}>
      {/* Menu Items */}
      <div style={{ minWidth: 'fit-content' }}>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Menu Items (Non-expandable)
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          <Accordion
            type="menu"
            summary="Home"
            href="/"
            isActive={true}
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="Products"
            href="/products"
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="Orders"
            onClick={() => console.log('Orders clicked')}
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="Settings"
            href="/settings"
            styles={{ theme: 'light', level: 0 }}
          />
        </div>
      </div>

      {/* Accordion Items */}
      <div style={{ minWidth: 'fit-content' }}>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Accordion Items (Expandable)
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          <Accordion
            summary="Dashboard"
            details={
              <div style={{ padding: '1rem' }}>
                Dashboard content and charts
              </div>
            }
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            summary="Analytics"
            details={
              <div style={{ padding: '1rem' }}>
                Analytics reports and metrics
              </div>
            }
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            summary="User Management"
            details={
              <div style={{ padding: '1rem' }}>User roles and permissions</div>
            }
            styles={{ theme: 'light', level: 0 }}
            defaultExpanded={true}
          />
          <Accordion
            summary="System Settings"
            details={
              <div style={{ padding: '1rem' }}>
                System configuration options
              </div>
            }
            styles={{ theme: 'light', level: 0 }}
          />
        </div>
      </div>
    </div>
  ),
  parameters: {
    layout: 'fullscreen',
  },
  globals: { backgrounds: { value: 'light' } },
}

/** Story demonstrating width behavior: fixed vs dynamic */
export const WidthBehaviorComparison: Story = {
  name: 'Level Testing/Width Behavior Comparison',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Fixed Width Container (Text gets cut off) */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#dc2626' }}>
          Fixed Width Container (Text gets cut off)
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'hidden',
          }}
        >
          <Accordion
            type="menu"
            summary="This is a very long navigation item that will be cut off in a fixed width container"
            href="/cut-off"
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="Another extremely long menu item that demonstrates text truncation in fixed containers"
            href="/truncated"
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="Short Item"
            href="/short"
            styles={{ theme: 'light', level: 0 }}
          />
        </div>
      </div>

      {/* Dynamic Width Container (Auto-expands) */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#16a34a' }}>
          Dynamic Width Container (Auto-expands)
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          <Accordion
            type="menu"
            summary="This is a very long navigation item that will be fully visible in a dynamic width container"
            href="/fully-visible"
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="Another extremely long menu item that demonstrates full text display in dynamic containers"
            href="/full-display"
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="Short Item"
            href="/short"
            styles={{ theme: 'light', level: 0 }}
          />
        </div>
      </div>
    </div>
  ),
  parameters: {
    layout: 'fullscreen',
  },
  globals: { backgrounds: { value: 'light' } },
}

const createLevelContent = (
  level: number,
  theme: 'light' | 'dark'
): React.ReactNode => {
  if (level >= 6) {
    return (
      <div style={{ padding: '0' }}>
        <Accordion
          type="menu"
          summary="Final Menu Item"
          onClick={() => console.log('Menu clicked')}
          styles={{
            theme,
            level: level + 1,
            levelIndentBase: 16,
            levelIndentIncrement: 12,
            outline: false,
          }}
        />
      </div>
    )
  }

  return (
    <div style={{ padding: '0' }}>
      <Accordion
        type="menu"
        summary={`Overview ${level + 1}`}
        onClick={() => console.log('Overview clicked')}
        styles={{
          theme,
          level: level + 1,
          levelIndentBase: 16,
          levelIndentIncrement: 12,
          outline: false,
        }}
      />
      <Accordion
        summary={`Dashboard ${level + 1}`}
        details={createLevelContent(level + 1, theme)}
        styles={{
          theme,
          level: level + 1,
          levelIndentBase: 16,
          levelIndentIncrement: 12,
          outline: false,
        }}
      />
      <Accordion
        type="menu"
        summary={`Reports ${level + 1}`}
        href="/reports"
        styles={{
          theme,
          level: level + 1,
          levelIndentBase: 16,
          levelIndentIncrement: 12,
          outline: false,
        }}
      />
      <Accordion
        summary={`Settings ${level + 1}`}
        details={createLevelContent(level + 1, theme)}
        styles={{
          theme,
          level: level + 1,
          levelIndentBase: 16,
          levelIndentIncrement: 12,
          outline: false,
        }}
      />
      <Accordion
        type="menu"
        summary={`Profile ${level + 1}`}
        onClick={() => console.log('Profile clicked')}
        isActive={level === 0}
        styles={{
          theme,
          level: level + 1,
          levelIndentBase: 16,
          levelIndentIncrement: 12,
          outline: false,
        }}
      />
    </div>
  )
}

/** Test story demonstrating 6 levels of nested navigation accordions to validate level prop functionality. */
export const SixLevelNavigationTest: Story = {
  name: 'Level Testing/Six Level Navigation',
  render: () => (
    <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start' }}>
      {/* Light Theme Navigation */}
      <div style={{ minWidth: 'fit-content' }}>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Light Theme Navigation
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          <Accordion
            type="menu"
            summary="Home"
            href="/"
            isActive={true}
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
          />
          <Accordion
            summary="Dashboard"
            details={createLevelContent(0, 'light')}
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
            defaultExpanded={true}
          />
          <Accordion
            summary="Analytics"
            details={createLevelContent(0, 'light')}
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
          />
          <Accordion
            type="menu"
            summary="Help"
            href="/help"
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
          />
          <Accordion
            summary="Settings"
            details={createLevelContent(0, 'light')}
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
          />
        </div>
      </div>

      {/* Dark Theme Navigation */}
      <div style={{ minWidth: 'fit-content' }}>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Dark Theme Navigation
        </h3>
        <div
          style={{
            width: '300px',
            backgroundColor: '#1f2937',
            border: '1px solid #374151',
            borderRadius: '8px',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          <Accordion
            type="menu"
            summary="Home"
            href="/"
            isActive={true}
            styles={{
              theme: 'dark',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
          />
          <Accordion
            summary="Dashboard"
            details={createLevelContent(0, 'dark')}
            styles={{
              theme: 'dark',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
            defaultExpanded={true}
          />
          <Accordion
            summary="Analytics"
            details={createLevelContent(0, 'dark')}
            styles={{
              theme: 'dark',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
          />
          <Accordion
            type="menu"
            summary="Help"
            href="/help"
            styles={{
              theme: 'dark',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
          />
          <Accordion
            summary="Settings"
            details={createLevelContent(0, 'dark')}
            styles={{
              theme: 'dark',
              level: 0,
              levelIndentBase: 16,
              levelIndentIncrement: 12,
              outline: false,
            }}
          />
        </div>
      </div>
    </div>
  ),
  parameters: {
    layout: 'fullscreen',
  },
  globals: { backgrounds: { value: 'light' } },
}

/** Alternative test showing different indentation configurations. */
export const IndentationVariations: Story = {
  name: 'Level Testing/Indentation Variations',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Dynamic Width Expansion Test */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Dynamic Width Expansion (Auto-expands beyond 300px)
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          <Accordion
            type="menu"
            summary="Short Item"
            href="/"
            isActive={true}
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="This is a very long navigation item that should expand the container width automatically"
            href="/long-item"
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            summary="Expandable Section with Really Long Title That Should Not Be Cut Off"
            details={
              <div style={{ padding: '0' }}>
                <Accordion
                  type="menu"
                  summary="This is an even longer nested menu item that should expand the container significantly beyond 300px"
                  href="/very-long-nested"
                  styles={{ theme: 'light', level: 1 }}
                />
                <Accordion
                  type="menu"
                  summary="Medium length nested item"
                  href="/medium"
                  styles={{ theme: 'light', level: 1 }}
                />
              </div>
            }
            styles={{ theme: 'light', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="Normal Item"
            href="/normal"
            styles={{ theme: 'light', level: 0 }}
          />
        </div>
      </div>

      {/* Sacred Theme Dynamic Width */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#A16207' }}>
          Sacred Theme - Dynamic Width Expansion
        </h3>
        <div
          style={{
            width: '300px',
            backgroundColor: '#0a0a0a',
            border: '1px solid rgba(255, 215, 0, 0.3)',
            borderRadius: '8px',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          <Accordion
            type="menu"
            summary="Sacred Home"
            href="/"
            isActive={true}
            styles={{ theme: 'sacred', level: 0 }}
          />
          <Accordion
            type="menu"
            summary="This is a very long sacred navigation item that should expand the container width automatically"
            href="/long-sacred"
            styles={{ theme: 'sacred', level: 0 }}
          />
          <Accordion
            summary="Sacred Expandable Section with Really Long Title"
            details={
              <div style={{ padding: '0' }}>
                <Accordion
                  type="menu"
                  summary="This is an extremely long nested sacred menu item that should expand the container significantly"
                  href="/very-long-sacred-nested"
                  styles={{ theme: 'sacred', level: 1 }}
                />
              </div>
            }
            styles={{ theme: 'sacred', level: 0 }}
          />
        </div>
      </div>

      {/* Mixed Navigation Types */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Mixed Navigation (Accordion + Menu Items)
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          <Accordion
            type="menu"
            summary="Home"
            href="/"
            isActive={true}
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 0,
              levelIndentIncrement: 6,
            }}
          />
          <Accordion
            summary="Products"
            details={
              <div style={{ padding: '0' }}>
                <Accordion
                  type="menu"
                  summary="All Products"
                  href="/products"
                  styles={{
                    theme: 'light',
                    level: 1,
                    levelIndentBase: 0,
                    levelIndentIncrement: 6,
                  }}
                />
                <Accordion
                  type="menu"
                  summary="Categories"
                  href="/categories"
                  styles={{
                    theme: 'light',
                    level: 1,
                    levelIndentBase: 0,
                    levelIndentIncrement: 6,
                  }}
                />
                <Accordion
                  type="menu"
                  summary="Inventory"
                  href="/inventory"
                  styles={{
                    theme: 'light',
                    level: 1,
                    levelIndentBase: 0,
                    levelIndentIncrement: 6,
                  }}
                />
              </div>
            }
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 0,
              levelIndentIncrement: 6,
            }}
          />
          <Accordion
            type="menu"
            summary="Orders"
            href="/orders"
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 0,
              levelIndentIncrement: 6,
            }}
          />
          <Accordion
            summary="Settings"
            details={
              <div style={{ padding: '0' }}>
                <Accordion
                  type="menu"
                  summary="General"
                  href="/settings/general"
                  styles={{
                    theme: 'light',
                    level: 1,
                    levelIndentBase: 0,
                    levelIndentIncrement: 6,
                  }}
                />
                <Accordion
                  summary="Advanced"
                  details={
                    <div style={{ padding: '0' }}>
                      <Accordion
                        type="menu"
                        summary="API Keys"
                        href="/settings/api"
                        styles={{
                          theme: 'light',
                          level: 2,
                          levelIndentBase: 0,
                          levelIndentIncrement: 6,
                        }}
                      />
                      <Accordion
                        type="menu"
                        summary="Security"
                        href="/settings/security"
                        styles={{
                          theme: 'light',
                          level: 2,
                          levelIndentBase: 0,
                          levelIndentIncrement: 6,
                        }}
                      />
                    </div>
                  }
                  styles={{
                    theme: 'light',
                    level: 1,
                    levelIndentBase: 0,
                    levelIndentIncrement: 6,
                  }}
                />
              </div>
            }
            styles={{
              theme: 'light',
              level: 0,
              levelIndentBase: 0,
              levelIndentIncrement: 6,
            }}
          />
        </div>
      </div>

      {/* Standard Indentation */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Standard Indentation (6px per level)
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          {[0, 1, 2, 3, 4, 5].map(level => (
            <Accordion
              key={level}
              type="menu"
              summary={`Level ${level} Navigation`}
              onClick={() => console.log(`Level ${level} clicked`)}
              styles={{
                theme: 'light',
                level,
                levelIndentBase: 0,
                levelIndentIncrement: 6,
              }}
            />
          ))}
        </div>
      </div>

      {/* Wide Indentation */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>
          Wide Indentation (20px per level)
        </h3>
        <div
          style={{
            width: '300px',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            backgroundColor: '#fff',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          {[0, 1, 2, 3, 4, 5].map(level => (
            <Accordion
              key={level}
              type="menu"
              summary={`Level ${level} Navigation`}
              onClick={() => console.log(`Level ${level} clicked`)}
              styles={{
                theme: 'light',
                level,
                levelIndentBase: 0,
                levelIndentIncrement: 20,
              }}
            />
          ))}
        </div>
      </div>

      {/* With Base Indentation */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#A16207' }}>
          Sacred Theme with Base Indentation (30px base + 15px per level)
        </h3>
        <div
          style={{
            width: '300px',
            backgroundColor: '#0a0a0a',
            border: '1px solid rgba(255, 215, 0, 0.3)',
            borderRadius: '8px',
            overflow: 'visible',
            minWidth: 'fit-content',
          }}
        >
          {[0, 1, 2, 3, 4, 5].map(level => (
            <Accordion
              key={level}
              type="menu"
              summary={`Level ${level} Navigation`}
              onClick={() => console.log(`Level ${level} clicked`)}
              isActive={level === 2}
              styles={{
                theme: 'sacred',
                level,
                levelIndentBase: 30,
                levelIndentIncrement: 15,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  ),
  parameters: {
    layout: 'fullscreen',
  },
  globals: { backgrounds: { value: 'light' } },
}

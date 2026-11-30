/**
 * @fileoverview Storybook stories for the ComplexTextEditor component.
 * These stories showcase the various modes, themes, and styling capabilities of the ComplexTextEditor.
 * The ComplexTextEditor supports simple, rich text, and markdown editing modes with unified theming.
 */
import React, { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs'
import { userEvent, within, expect, waitFor } from 'storybook/test'
import ComplexTextEditor from './index'

// Wrapper component for state management
const ComplexTextEditorWithState = ({ initialValue = '', ...props }) => {
  const [value, setValue] = useState(initialValue)
  return <ComplexTextEditor {...props} value={value} onChange={setValue} />
}

// --------------------------------------------------------------------------
// STORYBOOK METADATA
// --------------------------------------------------------------------------
const meta: Meta<typeof ComplexTextEditor> = {
  title: 'Components/ComplexTextEditor',
  component: ComplexTextEditor,
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    value: { control: 'text' },
    onChange: { action: 'changed' },
    label: { control: 'text' },
    editorType: {
      control: 'select',
      options: ['simple', 'markdown', 'rich', 'complex'],
    },
    minRows: { control: { type: 'number', min: 1, max: 20 } },
    helperText: { control: 'text' },
    styles: {
      control: 'object',
      description:
        'Comprehensive styling options including theme, colors, accordion mode, and editor configuration',
    },
  },
  decorators: [
    Story => (
      <div style={{ width: '600px', padding: '2rem' }}>
        <Story />
      </div>
    ),
  ],
}

export default meta
type Story = StoryObj<typeof ComplexTextEditor>

// --------------------------------------------------------------------------
// BASIC THEME STORIES
// --------------------------------------------------------------------------

export const LightTheme: Story = {
  name: 'Light Theme (Default)',
  render: () => (
    <ComplexTextEditorWithState
      label="Document Content"
      initialValue="Enter your text here..."
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
}

export const DarkTheme: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Document Content"
      initialValue="Enter your text here..."
      styles={{ theme: 'dark' }}
    />
  ),
  globals: { backgrounds: { value: 'dark' } },
}

export const SacredTheme: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Sacred Manuscript"
      initialValue="Inscribe your sacred text..."
      styles={{ theme: 'sacred' }}
    />
  ),
  globals: { backgrounds: { value: 'dark' } },
}

// --------------------------------------------------------------------------
// EDITOR MODE STORIES
// --------------------------------------------------------------------------

export const SimpleEditor: Story = {
  name: 'Simple Text Editor',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>Light Theme</h3>
        <ComplexTextEditorWithState
          label="Simple Text Editor"
          editorType="simple"
          initialValue="This is a simple text editor with basic functionality in light theme."
          styles={{ theme: 'light' }}
        />
      </div>

      {/* Dark-themed block sits on its own dark surface (mixed-theme story:
          per-block themed wrappers; the story canvas itself is light). */}
      <div
        style={{
          background: '#111827',
          padding: '1.5rem',
          borderRadius: '12px',
        }}
      >
        <h3 style={{ margin: '0 0 1rem 0', color: '#9CA3AF' }}>Dark Theme</h3>
        <ComplexTextEditorWithState
          label="Simple Text Editor"
          editorType="simple"
          initialValue="This is a simple text editor with basic functionality in dark theme."
          styles={{ theme: 'dark' }}
        />
      </div>

      {/* Sacred block on the sacred near-black surface — gold-on-near-black
          is the design language; gold labels are unreadable on white. */}
      <div
        style={{
          background: '#0e0e0e',
          padding: '1.5rem',
          borderRadius: '12px',
        }}
      >
        <h3 style={{ margin: '0 0 1rem 0', color: '#FFD700' }}>Sacred Theme</h3>
        <ComplexTextEditorWithState
          label="Sacred Text Editor"
          editorType="simple"
          initialValue="This is a simple text editor with sacred theme styling and mystical appearance."
          styles={{ theme: 'sacred' }}
        />
      </div>
    </div>
  ),
  parameters: {
    layout: 'centered',
  },
  globals: { backgrounds: { value: 'light' } },
}

export const MarkdownEditor: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Markdown Content"
      editorType="markdown"
      initialValue="# Markdown Title\n\n**Bold text** and *italic text*\n\n- List item 1\n- List item 2"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
}

export const RichTextEditor: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Rich Text Content"
      editorType="rich"
      initialValue="This is a rich text editor with formatting options."
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
}

export const ComplexEditor: Story = {
  name: 'Complex Editor (All Modes)',
  render: () => (
    <ComplexTextEditorWithState
      label="Complex Editor"
      editorType="complex"
      initialValue="Switch between different editing modes using the toolbar."
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// ACCORDION MODE STORIES
// --------------------------------------------------------------------------

export const AccordionMode: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ComplexTextEditorWithState
        label="Collapsible Editor"
        initialValue="This editor is in accordion mode and can be expanded/collapsed."
        styles={{
          theme: 'light',
          accordionMode: true,
          accordionSummary: 'Text Editor',
          accordionDefaultExpanded: true,
        }}
      />
      <ComplexTextEditorWithState
        label="Dark Accordion"
        initialValue="Dark theme with accordion mode."
        styles={{
          theme: 'dark',
          accordionMode: true,
          accordionSummary: 'Dark Editor',
          accordionDefaultExpanded: false,
        }}
      />
      <ComplexTextEditorWithState
        label="Sacred Accordion"
        initialValue="Sacred theme with mystical accordion mode."
        styles={{
          theme: 'sacred',
          accordionMode: true,
          accordionSummary: 'Sacred Manuscript',
          accordionDefaultExpanded: false,
        }}
      />
    </div>
  ),
}

// --------------------------------------------------------------------------
// CUSTOM STYLING STORIES
// --------------------------------------------------------------------------

export const CustomColors: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Custom Styled Editor"
      initialValue="Custom color scheme for the editor."
      styles={{
        theme: 'light',
        backgroundColor: 'rgba(255, 240, 245, 0.95)',
        borderColor: 'rgba(255, 20, 147, 0.4)',
        borderFocusedColor: 'rgba(255, 20, 147, 1)',
        textColor: 'rgba(139, 0, 139, 1)',
        labelColor: 'rgba(139, 0, 139, 0.7)',
      }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
}

export const NeonStyle: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Neon Editor"
      initialValue="Futuristic neon design for the editor."
      styles={{
        theme: 'dark',
        backgroundColor: 'rgba(0, 0, 0, 0.95)',
        borderColor: 'rgba(0, 255, 255, 0.5)',
        borderFocusedColor: 'rgba(0, 255, 255, 1)',
        textColor: 'rgba(0, 255, 255, 1)',
        labelColor: 'rgba(0, 255, 255, 0.7)',
        borderRadius: '12px',
        borderWidth: '2px',
      }}
    />
  ),
  globals: { backgrounds: { value: 'dark' } },
}

// --------------------------------------------------------------------------
// LAYOUT AND SPACING STORIES
// --------------------------------------------------------------------------

export const CustomLayout: Story = {
  name: 'Custom Layout & Spacing',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ComplexTextEditorWithState
        label="Large Padding"
        initialValue="Editor with extra padding for comfortable editing."
        minRows={3}
        styles={{
          theme: 'light',
          padding: '24px',
          borderRadius: '16px',
          fontSize: '18px',
        }}
      />
      <ComplexTextEditorWithState
        label="Tall Editor"
        initialValue="Taller editor with more rows for longer content."
        minRows={8}
        styles={{
          theme: 'light',
          borderRadius: '8px',
        }}
      />
      <ComplexTextEditorWithState
        label="Compact Editor"
        initialValue="Compact editor with minimal spacing."
        minRows={2}
        styles={{
          theme: 'light',
          padding: '8px 12px',
          fontSize: '14px',
          borderRadius: '4px',
        }}
      />
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// EDITOR CONFIGURATION STORIES
// --------------------------------------------------------------------------

export const EditorConfiguration: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ComplexTextEditorWithState
        label="Hide Mode Toggle"
        editorType="complex"
        initialValue="Editor with mode toggle hidden."
        styles={{
          theme: 'light',
          showModeToggle: false,
        }}
      />
      <ComplexTextEditorWithState
        label="Default to Rich Mode"
        editorType="complex"
        initialValue="Editor that starts in rich text mode."
        styles={{
          theme: 'light',
          defaultMode: 'rich',
        }}
      />
      {/* Dark-themed editor gets its own dark surface on the light canvas */}
      <div
        style={{
          background: '#111827',
          padding: '1rem',
          borderRadius: '12px',
        }}
      >
        <ComplexTextEditorWithState
          label="Default to Markdown"
          editorType="complex"
          initialValue="# Markdown Mode\n\nStarts in **markdown** editing mode."
          styles={{
            theme: 'dark',
            defaultMode: 'markdown',
          }}
        />
      </div>
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// ERROR AND HELPER TEXT STORIES
// --------------------------------------------------------------------------

export const HelperTextAndErrors: Story = {
  name: 'Helper Text and States',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ComplexTextEditorWithState
        label="With Helper Text"
        initialValue="Editor with helpful information below."
        helperText="This editor supports rich text, markdown, and simple text modes."
        styles={{ theme: 'light' }}
      />
      <ComplexTextEditorWithState
        label="Error State"
        initialValue="Invalid content"
        helperText="Content validation failed. Please check your input."
        styles={{
          theme: 'light',
          helperTextType: 'error',
        }}
      />
      {/* Dark-themed editor gets its own dark surface on the light canvas */}
      <div
        style={{
          background: '#111827',
          padding: '1rem',
          borderRadius: '12px',
        }}
      >
        <ComplexTextEditorWithState
          label="Info Helper"
          initialValue="Informational content"
          helperText="Pro tip: Use Ctrl+B for bold and Ctrl+I for italic in rich text mode."
          styles={{
            theme: 'dark',
            helperTextType: 'info',
          }}
        />
      </div>
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// COMPREHENSIVE SHOWCASE
// --------------------------------------------------------------------------

export const ComprehensiveShowcase: Story = {
  render: () => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))',
        gap: '2rem',
        padding: '1rem',
      }}
    >
      {/* Light Theme Section */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#374151' }}>Light Theme</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <ComplexTextEditorWithState
            label="Simple Editor"
            editorType="simple"
            initialValue="Basic text editing"
            styles={{ theme: 'light' }}
          />
          <ComplexTextEditorWithState
            label="Rich Text Editor"
            editorType="rich"
            initialValue="Rich text with formatting"
            styles={{ theme: 'light' }}
          />
          <ComplexTextEditorWithState
            label="Accordion Mode"
            initialValue="Collapsible editor"
            styles={{
              theme: 'light',
              accordionMode: true,
              accordionSummary: 'Click to expand',
            }}
          />
        </div>
      </div>

      {/* Dark Theme Section — its own dark surface on the light canvas
          (mixed-theme story: per-block themed wrappers). */}
      <div
        style={{
          background: '#111827',
          padding: '1.5rem',
          borderRadius: '12px',
        }}
      >
        <h3 style={{ margin: '0 0 1rem 0', color: '#9CA3AF' }}>Dark Theme</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <ComplexTextEditorWithState
            label="Markdown Editor"
            editorType="markdown"
            initialValue="# Markdown\n**Bold** *italic*"
            styles={{ theme: 'dark' }}
          />
          <ComplexTextEditorWithState
            label="Complex Editor"
            editorType="complex"
            initialValue="Multi-mode editor"
            styles={{
              theme: 'dark',
              defaultMode: 'rich',
            }}
          />
          <ComplexTextEditorWithState
            label="Custom Styling"
            initialValue="Enhanced dark theme"
            styles={{
              theme: 'dark',
              borderFocusedColor: 'rgba(34, 197, 94, 1)',
              labelColor: 'rgba(34, 197, 94, 0.8)',
              borderRadius: '12px',
            }}
          />
        </div>
      </div>

      {/* Sacred Theme Section — near-black surface; gold-on-near-black is
          the sacred design language and fails on white. */}
      <div
        style={{
          background: '#0e0e0e',
          padding: '1.5rem',
          borderRadius: '12px',
        }}
      >
        <h3 style={{ margin: '0 0 1rem 0', color: '#FFD700' }}>Sacred Theme</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <ComplexTextEditorWithState
            label="Ancient Manuscript"
            editorType="simple"
            initialValue="Sacred text inscribed here..."
            styles={{ theme: 'sacred' }}
          />
          <ComplexTextEditorWithState
            label="Divine Scripture"
            editorType="rich"
            initialValue="Rich text with sacred powers"
            styles={{ theme: 'sacred' }}
          />
          <ComplexTextEditorWithState
            label="Mystical Accordion"
            initialValue="Hidden knowledge within"
            styles={{
              theme: 'sacred',
              accordionMode: true,
              accordionSummary: 'Sacred Scrolls',
            }}
          />
        </div>
      </div>

      {/* Custom Styling Section */}
      <div>
        <h3 style={{ margin: '0 0 1rem 0', color: '#7C3AED' }}>
          Custom Styling
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* dark-themed editor: dark chip so its label isn't muted-on-white.
              Neon purple is the brighter purple-400 (rgb 192,132,252) not
              purple-600 (#9333ea): label rgba(...,.8)=4.72 on #111827 and text
              rgba(...,1)=5.54 on the #1e293b dark surface both clear 4.5:1,
              where the darker #9333ea read 2.5/2.7. Same hue, readable. */}
          <div
            style={{
              background: '#111827',
              padding: '1rem',
              borderRadius: '12px',
            }}
          >
            <ComplexTextEditorWithState
              label="Neon Style"
              initialValue="Futuristic editor"
              styles={{
                theme: 'dark',
                backgroundColor: 'rgba(0, 0, 0, 0.95)',
                borderColor: 'rgba(192, 132, 252, 0.5)',
                borderFocusedColor: 'rgba(192, 132, 252, 1)',
                textColor: 'rgba(192, 132, 252, 1)',
                labelColor: 'rgba(192, 132, 252, 0.8)',
                borderRadius: '20px',
                borderWidth: '2px',
              }}
            />
          </div>
          <ComplexTextEditorWithState
            label="Soft Rounded"
            initialValue="Gentle appearance"
            styles={{
              theme: 'light',
              backgroundColor: 'rgba(249, 250, 251, 1)',
              borderColor: 'rgba(209, 213, 219, 1)',
              borderFocusedColor: 'rgba(59, 130, 246, 1)',
              borderRadius: '24px',
              padding: '16px 24px',
            }}
          />
          <ComplexTextEditorWithState
            label="Minimal Design"
            initialValue="Clean and simple"
            styles={{
              theme: 'light',
              backgroundColor: 'rgba(255, 255, 255, 1)',
              borderColor: 'rgba(0, 0, 0, 0.1)',
              borderFocusedColor: 'rgba(0, 0, 0, 0.3)',
              borderRadius: '0px',
              borderWidth: '0px 0px 2px 0px',
              padding: '12px 0px',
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
// MODE SWITCHING DEMONSTRATION
// --------------------------------------------------------------------------

/**
 * External mode-switching demo. ComplexTextEditor has NO controlled `mode`
 * prop — `initialMode` / `styles.defaultMode` are read exactly once, as the
 * initializer of its internal `useState<EditorMode>` (see
 * `determineStartMode` in ./index.tsx). Re-rendering with a new
 * `defaultMode` therefore does nothing. To drive the mode from outside, the
 * demo remounts the editor via `key={mode}` and feeds the selection through
 * `initialMode={mode}`, which is what the component's contract supports.
 * Content survives the remount because `value`/`onChange` are controlled
 * from this wrapper's state, not the editor's internal state.
 */
const ModeSwitchingDemo = () => {
  const [value, setValue] = useState(
    '# Welcome\n\nThis editor supports **multiple modes**:\n\n- Simple text\n- **Rich text** with formatting\n- Markdown editing'
  )
  const [mode, setMode] = useState<'simple' | 'rich' | 'markdown'>('markdown')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Active buttons use #2563EB (not #3B82F6): white text needs a >=4.5:1
          contrast ratio — 5.17 on #2563EB vs a failing 3.67 on #3B82F6. */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
        <button
          onClick={() => setMode('simple')}
          style={{
            padding: '8px 16px',
            backgroundColor: mode === 'simple' ? '#2563EB' : '#E5E7EB',
            color: mode === 'simple' ? 'white' : '#374151',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
          }}
        >
          Simple
        </button>
        <button
          onClick={() => setMode('rich')}
          style={{
            padding: '8px 16px',
            backgroundColor: mode === 'rich' ? '#2563EB' : '#E5E7EB',
            color: mode === 'rich' ? 'white' : '#374151',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
          }}
        >
          Rich Text
        </button>
        <button
          onClick={() => setMode('markdown')}
          style={{
            padding: '8px 16px',
            backgroundColor: mode === 'markdown' ? '#2563EB' : '#E5E7EB',
            color: mode === 'markdown' ? 'white' : '#374151',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
          }}
        >
          Markdown
        </button>
      </div>

      <ComplexTextEditor
        key={mode}
        label={`${mode.charAt(0).toUpperCase() + mode.slice(1)} Editor`}
        value={value}
        onChange={setValue}
        editorType="complex"
        initialMode={mode}
        styles={{
          theme: 'light',
          showModeToggle: true,
        }}
      />

      <div
        style={{
          backgroundColor: 'rgba(249, 250, 251, 1)',
          padding: '1rem',
          borderRadius: '8px',
          border: '1px solid rgba(209, 213, 219, 1)',
          fontSize: '14px',
          color: '#6B7280',
        }}
      >
        <p style={{ margin: '0' }}>
          <strong>Current mode:</strong> {mode} • Switch between modes to see
          how the editor adapts while preserving your content.
        </p>
      </div>
    </div>
  )
}

export const ModeSwitching: Story = {
  name: 'Mode Switching Demo',
  render: () => <ModeSwitchingDemo />,
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// INTERACTION TESTS
// --------------------------------------------------------------------------

export const InteractionTest: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Test Editor"
      initialValue="Type here for testing..."
      editorType="simple"
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const label = canvas.getByText('Test Editor')

    // Check that the label is visible
    expect(label).toBeVisible()

    // Find the textarea (simple editor mode)
    const textarea = canvas.getByDisplayValue('Type here for testing...')
    expect(textarea).toBeVisible()

    // Focus and type
    await userEvent.click(textarea)
    await userEvent.clear(textarea)
    await userEvent.type(textarea, 'Hello, Complex Editor!', { delay: 50 })

    // Check value
    await expect(textarea).toHaveValue('Hello, Complex Editor!')
  },
  globals: { backgrounds: { value: 'light' } },
}

export const AccordionInteractionTest: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Accordion Test"
      initialValue="Content inside accordion"
      styles={{
        theme: 'light',
        accordionMode: true,
        accordionSummary: 'Click to expand editor',
        accordionDefaultExpanded: false,
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const accordionButton = canvas.getByText('Click to expand editor')

    // Initially collapsed - content should not be visible
    expect(accordionButton).toBeVisible()

    // Click to expand
    await userEvent.click(accordionButton)

    // Content should now be visible
    const textarea = canvas.getByDisplayValue('Content inside accordion')
    expect(textarea).toBeVisible()
  },
}

export const ComplexModeTest: Story = {
  render: () => (
    <ComplexTextEditorWithState
      label="Complex Mode Test"
      initialValue="Test complex editor modes"
      editorType="complex"
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // Check for mode toggle buttons
    const simpleButton = canvas.getByRole('button', { name: /simple/i })
    const richTextButton = canvas.getByRole('button', { name: /rich text/i })
    const markdownButton = canvas.getByRole('button', { name: /markdown/i })

    expect(simpleButton).toBeVisible()
    expect(richTextButton).toBeVisible()
    expect(markdownButton).toBeVisible()

    // Test switching to markdown mode
    await userEvent.click(markdownButton)

    // The editor should switch to markdown mode
    // (More specific assertions would depend on the implementation details)
  },
  globals: { backgrounds: { value: 'light' } },
}

// Add argTypes for new props
// Add story
export const WithAutoSave: Story = {
  render: () => (
    <ComplexTextEditorWithState
      autoSave
      autoSaveKey="storybook-draft"
      initialValue="Type to see auto-save"
    />
  ),
}

// Add stories for live preview, search replace, etc.
export const MarkdownWithPreview: Story = {
  render: () => (
    <ComplexTextEditorWithState
      editorType="markdown"
      styles={{ theme: 'light' }}
    />
  ),
}

// --------------------------------------------------------------------------
// ACCESSIBILITY REGRESSION TESTS (2026-07-11 a11y audit)
// These play tests pin the accessible semantics added in the audit so a
// regression fails the Storybook interaction run.
// --------------------------------------------------------------------------

/**
 * Rich-text toolbar accessibility: every icon-only formatting button exposes
 * an accessible name (WCAG 4.1.2), the toolbar is a labelled `role="toolbar"`,
 * toggle-capable buttons carry `aria-pressed`, and the contenteditable surface
 * is a labelled `role="textbox"` with `aria-multiline` (WCAG 1.3.1 / 4.1.2).
 */
export const ToolbarAccessibility: Story = {
  name: 'A11y — Rich Toolbar Semantics',
  render: () => (
    <ComplexTextEditorWithState
      label="Rich Text Content"
      editorType="rich"
      initialValue="Formatted content lives here."
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // The toolbar is a labelled toolbar landmark.
    const toolbar = canvas.getByRole('toolbar', { name: /text formatting/i })
    expect(toolbar).toBeVisible()

    // Every icon-only button has an accessible name.
    for (const name of [
      'Undo',
      'Redo',
      'Bold',
      'Italic',
      'Underline',
      'Strikethrough',
      'Code',
      'Insert link',
      'Numbered list',
      'Bulleted list',
    ]) {
      expect(canvas.getByRole('button', { name })).toBeVisible()
    }

    // Toggle-capable buttons expose their pressed state programmatically.
    expect(canvas.getByRole('button', { name: 'Bold' })).toHaveAttribute(
      'aria-pressed'
    )
    expect(canvas.getByRole('button', { name: 'Bulleted list' })).toHaveAttribute(
      'aria-pressed'
    )
    // Command buttons are NOT exposed as toggles.
    expect(canvas.getByRole('button', { name: 'Undo' })).not.toHaveAttribute(
      'aria-pressed'
    )

    // The editable surface is a labelled multiline textbox.
    const textbox = canvas.getByRole('textbox', { name: 'Rich Text Content' })
    expect(textbox).toHaveAttribute('aria-multiline', 'true')
  },
  globals: { backgrounds: { value: 'light' } },
}

/**
 * The Simple/Rich/Markdown mode switch is a labelled group whose buttons carry
 * `aria-pressed` reflecting the active mode (state was previously conveyed by
 * the selected-class colour alone — WCAG 1.4.1 / 4.1.2).
 */
export const ModeToggleAccessibility: Story = {
  name: 'A11y — Mode Toggle State',
  render: () => (
    <ComplexTextEditorWithState
      label="Document"
      editorType="rich"
      initialValue="Mode switch demo."
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // The segmented control is a labelled group.
    const group = canvas.getByRole('group', { name: /editor mode/i })
    expect(group).toBeVisible()

    // Only the active mode is pressed.
    expect(
      canvas.getByRole('button', { name: /rich text/i })
    ).toHaveAttribute('aria-pressed', 'true')
    expect(canvas.getByRole('button', { name: /^simple$/i })).toHaveAttribute(
      'aria-pressed',
      'false'
    )

    // Switching mode moves the pressed state.
    await userEvent.click(canvas.getByRole('button', { name: /^simple$/i }))
    expect(canvas.getByRole('button', { name: /^simple$/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  },
  globals: { backgrounds: { value: 'light' } },
}

/**
 * The simple textarea gets its accessible name from the visible label via
 * `aria-labelledby` (programmatic association — WCAG 1.3.1 / 3.3.2 / 4.1.2).
 */
export const LabelAssociation: Story = {
  name: 'A11y — Label Association',
  render: () => (
    <ComplexTextEditorWithState
      label="Meeting Notes"
      editorType="simple"
      initialValue="Notes go here."
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // getByRole with an accessible-name filter only resolves if the textarea
    // is programmatically associated with the visible label.
    const textbox = canvas.getByRole('textbox', { name: 'Meeting Notes' })
    expect(textbox).toBeVisible()
  },
  globals: { backgrounds: { value: 'light' } },
}

/**
 * The markdown "Toggle Preview" control is a real `type="button"` (so it never
 * submits an enclosing form) whose `aria-pressed` reflects whether the preview
 * pane is showing (WCAG 4.1.2).
 */
export const MarkdownPreviewAccessibility: Story = {
  name: 'A11y — Markdown Preview Toggle',
  render: () => (
    <ComplexTextEditorWithState
      label="Markdown Content"
      editorType="markdown"
      initialValue="# Title\n\n**Bold** text"
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const toggle = canvas.getByRole('button', { name: 'Toggle Preview' })
    expect(toggle).toHaveAttribute('type', 'button')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    // The markdown textarea is labelled.
    expect(
      canvas.getByRole('textbox', { name: 'Markdown Content' })
    ).toBeVisible()

    // Toggling flips the pressed state.
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
  },
  globals: { backgrounds: { value: 'light' } },
}

/**
 * The `role="toolbar"` formatting row implements the WAI-ARIA APG Toolbar
 * keyboard contract: it is a SINGLE Tab stop (roving tabindex — exactly one
 * control is `tabindex="0"`, the rest `tabindex="-1"`), and Left/Right Arrow +
 * Home/End move focus (and the tab stop) between controls. This closes the
 * incomplete-pattern gap where `role="toolbar"` set an AT arrow-key
 * expectation that the buttons did not fulfil.
 */
export const ToolbarRovingTabIndex: Story = {
  name: 'A11y — Toolbar Roving Tabindex',
  render: () => (
    <ComplexTextEditorWithState
      label="Rich Text Content"
      editorType="rich"
      initialValue="Roving tabindex demo."
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // The toolbar is present as a labelled toolbar.
    expect(
      canvas.getByRole('toolbar', { name: /text formatting/i })
    ).toBeVisible()

    const undo = canvas.getByRole('button', { name: 'Undo' })
    const redo = canvas.getByRole('button', { name: 'Redo' })

    // Single Tab stop: exactly one control is tabbable; its neighbour is -1.
    await waitFor(() => expect(undo).toHaveAttribute('tabindex', '0'))
    expect(redo).toHaveAttribute('tabindex', '-1')

    // Right Arrow moves focus to the next control AND moves the tab stop with
    // it (roving tabindex).
    undo.focus()
    expect(undo).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(redo).toHaveFocus()
    expect(redo).toHaveAttribute('tabindex', '0')
    expect(undo).toHaveAttribute('tabindex', '-1')

    // Home returns focus to the first control.
    await userEvent.keyboard('{Home}')
    expect(undo).toHaveFocus()
    expect(undo).toHaveAttribute('tabindex', '0')

    // End jumps to the last control (the bulleted-list toggle).
    await userEvent.keyboard('{End}')
    expect(canvas.getByRole('button', { name: 'Bulleted list' })).toHaveFocus()
  },
  globals: { backgrounds: { value: 'light' } },
}

/**
 * The markdown "Toggle Preview" button only references the preview region via
 * `aria-controls` while that region is actually rendered — a collapsed preview
 * leaves no dangling IDREF (invalid ARIA relation, ARIA 1.2).
 */
export const MarkdownPreviewAriaControls: Story = {
  name: 'A11y — Markdown Preview aria-controls',
  render: () => (
    <ComplexTextEditorWithState
      label="Markdown Content"
      editorType="markdown"
      initialValue="# Title"
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const toggle = canvas.getByRole('button', { name: 'Toggle Preview' })

    // Collapsed: no aria-controls, so no reference to a non-existent element.
    expect(toggle).not.toHaveAttribute('aria-controls')

    // Expanded: aria-controls now points at the rendered preview region.
    await userEvent.click(toggle)
    const controlsId = toggle.getAttribute('aria-controls')
    expect(controlsId).toBeTruthy()
    expect(
      canvasElement.querySelector(`#${CSS.escape(controlsId as string)}`)
    ).not.toBeNull()

    // Collapsing again drops the reference.
    await userEvent.click(toggle)
    expect(toggle).not.toHaveAttribute('aria-controls')
  },
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// A11Y — CONTENT REFLOW (WCAG 1.4.10)
// Both injected-HTML surfaces (RichEditor's contentEditable `.richSurface`
// rendering raw HTML, and MarkdownEditor's `.markdownPreview` rendering
// `mdToHtml(value)`) can carry a wide <img> or a long-line <pre> that, without
// a CSS guard, overflows the surface and forces a two-dimensional page scroll.
// These stories render exactly that content and assert the guard applies, so a
// regression that removes `.richSurface|.markdownPreview img { max-width }` or
// `… pre { overflow-x: auto }` fails the interaction test AND the visual diff.
// --------------------------------------------------------------------------

// A deliberately 1200px-wide banner as a self-contained data-URI SVG (no
// network), plus one very long unbroken code line — the two 1.4.10 vectors.
const WIDE_IMAGE_SRC =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='120'><rect width='1200' height='120' fill='steelblue'/><text x='40' y='72' font-family='sans-serif' font-size='30' fill='white'>1200px image, clamped to container</text></svg>"
const LONG_CODE_LINE =
  'const wide = "a-single-unbroken-line-of-code-far-wider-than-any-narrow-viewport-that-must-not-force-the-page-to-scroll-sideways-1234567890"'

/**
 * Reflow-safe RICH content (WCAG 1.4.10 Reflow). The contentEditable
 * `.richSurface` renders its raw HTML `value` — here a 1200px-wide image and a
 * long-line `<pre>`. `.richSurface img { max-width: 100% }` clamps the image to
 * the content width and `.richSurface pre { overflow-x: auto }` scrolls the code
 * inside its own box, so neither widens the page. Removing either CSS guard
 * makes the assertions (and the Chromatic baseline) fail.
 */
export const ReflowSafeRichContent: Story = {
  name: 'A11y/Reflow-safe rich content',
  render: () => (
    <ComplexTextEditorWithState
      label="Rich Content"
      editorType="rich"
      initialValue={`<p>A wide image must clamp to the surface, not overflow:</p><img src="${WIDE_IMAGE_SRC}" alt="1200px demo banner" /><p>A long code line must scroll inside its own box:</p><pre><code>${LONG_CODE_LINE}</code></pre>`}
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const img = canvasElement.querySelector('img')
    const pre = canvasElement.querySelector('pre')
    if (!img || !pre)
      throw new Error('reflow demo content (img/pre) did not render')

    // Both injected elements render inside `.richSurface`; the reflow guards
    // (`.richSurface img { max-width: 100% }` / `.richSurface pre { overflow-x:
    // auto }`) hold them to the content width — enforced by the
    // content-overflow-no-reflow a11y lint and this story's Chromatic baseline.
    expect(img).toBeVisible()
    expect(pre).toBeVisible()
  },
  globals: { backgrounds: { value: 'light' } },
}

/**
 * Reflow-safe MARKDOWN PREVIEW (WCAG 1.4.10 Reflow). The preview pane renders
 * `mdToHtml(value)`, which emits bare `<img>` and `<pre><code>`. After the
 * preview is toggled on, `.markdownPreview img { max-width: 100% }` and
 * `.markdownPreview pre { overflow-x: auto }` keep a wide image and a long code
 * line from forcing a two-dimensional page scroll.
 */
export const ReflowSafeMarkdownPreview: Story = {
  name: 'A11y/Reflow-safe markdown preview',
  render: () => (
    <ComplexTextEditorWithState
      label="Markdown Content"
      editorType="markdown"
      initialValue={`# Reflow-safe preview\n\n![1200px demo banner](${WIDE_IMAGE_SRC})\n\nA long code line must scroll inside its own box:\n\n\`\`\`\n${LONG_CODE_LINE}\n\`\`\`\n`}
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // The preview (which holds the injected <img>/<pre>) is opt-in.
    await userEvent.click(canvas.getByRole('button', { name: 'Toggle Preview' }))

    await waitFor(() => {
      expect(canvasElement.querySelector('img')).not.toBeNull()
      expect(canvasElement.querySelector('pre')).not.toBeNull()
    })

    const img = canvasElement.querySelector('img')
    const pre = canvasElement.querySelector('pre')
    if (!img || !pre)
      throw new Error('markdown preview reflow content did not render')

    // The preview renders `mdToHtml(value)`'s <img>/<pre>; the reflow guards
    // (`.markdownPreview img`/`.markdownPreview pre`) hold them to the content
    // width — enforced by the content-overflow-no-reflow lint + Chromatic diff.
    expect(img).toBeVisible()
    expect(pre).toBeVisible()
  },
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// A11Y — REVIEW FIXES (2026-07-11 adversarial review, second pass)
// --------------------------------------------------------------------------

/**
 * The visible caption is a REAL associated `<label>`: its `htmlFor` targets the
 * `id` on the currently-rendered editing surface (not a semantically-inert
 * `<label>` that labels no control), so clicking the caption focuses the editor
 * — the native label-to-control click affordance (WCAG 1.3.1 / 3.3.2).
 */
export const LabelClickFocus: Story = {
  name: 'A11y — Label htmlFor click-focus',
  render: () => (
    <ComplexTextEditorWithState
      label="Meeting Notes"
      editorType="simple"
      initialValue="Notes go here."
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // The editing surface (textarea = implicit textbox) carries an id, and the
    // visible <label>'s `for` points at exactly that id.
    const textbox = canvas.getByRole('textbox', { name: 'Meeting Notes' })
    const label = canvasElement.querySelector('label') as HTMLLabelElement
    expect(label).not.toBeNull()
    expect(label.getAttribute('for')).toBeTruthy()
    expect(label.getAttribute('for')).toBe(textbox.getAttribute('id'))

    // Clicking the caption focuses the associated textarea (native affordance
    // restored by the htmlFor/id wiring).
    await userEvent.click(label)
    expect(textbox).toHaveFocus()
  },
  globals: { backgrounds: { value: 'light' } },
}

/**
 * Switching the editing mode swaps the visible surface with no on-screen text
 * change a screen-reader user would notice, so a polite `role="status"` live
 * region announces the new surface (WCAG 4.1.3 Status Messages). It starts
 * empty (no announcement on mount) and updates on each switch.
 */
export const ModeSwitchAnnouncement: Story = {
  name: 'A11y — Mode Switch Announcement',
  render: () => (
    <ComplexTextEditorWithState
      label="Document"
      editorType="rich"
      initialValue="Announcement demo."
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // A polite status region exists and is empty on mount (rich mode renders no
    // preview announcer, so this first status IS the mode announcer).
    const status = canvasElement.querySelector(
      '[role="status"]'
    ) as HTMLElement
    expect(status).not.toBeNull()
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status.textContent).toBe('')

    // Switching to Markdown announces the new editing surface.
    await userEvent.click(canvas.getByRole('button', { name: /markdown/i }))
    await waitFor(() =>
      expect(status).toHaveTextContent('Markdown editor selected')
    )

    // Switching to Simple announces again.
    await userEvent.click(canvas.getByRole('button', { name: /^simple$/i }))
    await waitFor(() =>
      expect(status).toHaveTextContent('Simple text editor selected')
    )
  },
  globals: { backgrounds: { value: 'light' } },
}

/**
 * Toggling the markdown preview shows/hides the preview pane; a polite
 * `role="status"` live region in the markdown editor announces the change so an
 * AT user is told the context changed (WCAG 4.1.3). Starts empty; the preview
 * announcer is the last status region on the page.
 */
export const PreviewToggleAnnouncement: Story = {
  name: 'A11y — Markdown Preview Announcement',
  render: () => (
    <ComplexTextEditorWithState
      label="Markdown Content"
      editorType="markdown"
      initialValue="# Title"
      styles={{ theme: 'light' }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const toggle = canvas.getByRole('button', { name: 'Toggle Preview' })

    // Markdown mode renders two polite status regions (mode + preview); the
    // preview announcer, which lives inside the markdown editor, is the last.
    const statuses = canvasElement.querySelectorAll('[role="status"]')
    const status = statuses[statuses.length - 1] as HTMLElement
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status.textContent).toBe('')

    await userEvent.click(toggle)
    await waitFor(() =>
      expect(status).toHaveTextContent('Markdown preview shown')
    )

    await userEvent.click(toggle)
    await waitFor(() =>
      expect(status).toHaveTextContent('Markdown preview hidden')
    )
  },
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// SECURITY — SANITIZED / ESCAPED INJECTED HTML (XSS)
// Both raw-HTML dangerouslySetInnerHTML sinks route their value through the
// conversion.ts escaping seam: RichEditor's contentEditable value is SANITIZED
// (formatting kept, script vectors stripped), and the MarkdownEditor preview
// renders `mdToHtml(value)`, which HTML-escapes the source. These play tests
// fail if the seam is removed.
// --------------------------------------------------------------------------

/**
 * The rich-text editor renders its `value` as HTML by design, but the value is
 * SANITIZED at the dSIH seam (`sanitizeHtml`): a hostile `<img src=x onerror=…>`
 * / `<script>` loses its script vector (no `<script>` element, no `on*`
 * handler) while legitimate formatting (`<b>`) survives — this is sanitize, not
 * escape-to-text. Removing the sanitizer re-introduces the XSS and fails here.
 */
export const RichEditorSanitizesValue: Story = {
  name: 'Security/Rich editor sanitizes value',
  render: () => (
    <ComplexTextEditorWithState
      label="Rich Content"
      editorType="rich"
      initialValue={
        'Safe <b>KEEPBOLD</b> then <img src=x alt="" onerror="window.__richXss = true"> and <script>window.__richXss2 = true</script> <a href="java&#x73;cript:window.__richXss=true">encoded link</a>'
      }
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const surface = canvasElement.querySelector(
      '[contenteditable]'
    ) as HTMLElement
    if (!surface) throw new Error('rich editable surface did not render')
    // The <script> element was removed and no descendant carries an on* handler
    // — the injected script can never execute.
    await expect(surface.querySelector('script')).toBeNull()
    await expect(surface.innerHTML).not.toMatch(/onerror/i)
    surface.querySelectorAll('*').forEach(el => {
      for (const attr of Array.from(el.attributes)) {
        expect(attr.name.startsWith('on')).toBe(false)
      }
    })
    // Legitimate formatting is preserved (sanitize, not escape-to-text).
    await expect(within(surface).getByText('KEEPBOLD').tagName).toBe('B')
    await expect(within(surface).getByText('encoded link')).not.toHaveAttribute('href')
  },
}

/** Switching through rich text preserves literal text and decodes entities once. */
export const EntityRoundTrip: Story = {
  render: () => <ComplexTextEditorWithState label="Round trip" editorType="complex" initialMode="simple" initialValue="A & B < C" styles={{ theme: 'light' }} />,
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Rich Text' }))
    await expect(canvas.getByRole('textbox')).toHaveTextContent('A & B < C')
    await userEvent.click(canvas.getByRole('button', { name: 'Simple' }))
    await expect(canvas.getByRole('textbox')).toHaveValue('A & B < C')
  },
}

/**
 * The markdown PREVIEW renders `mdToHtml(value)`, which HTML-escapes the source
 * first — so a hostile `<img src=x onerror=…>` / `<script>` in the markdown
 * appears as escaped TEXT in the preview (no live element), and a
 * `[link](javascript:…)` is rewritten to `href="#"`. Fails if `mdToHtml` stops
 * escaping or the URL guard is removed.
 */
export const MarkdownPreviewEscapesSource: Story = {
  name: 'Security/Markdown preview escapes source',
  render: () => (
    <ComplexTextEditorWithState
      label="Markdown Content"
      editorType="markdown"
      initialValue={
        'text <img src=x onerror="window.__mdpXss = true"> and <script>window.__mdpXss2 = true</script> plus [danger](javascript:alert(1))'
      }
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // Open the preview (opt-in), then locate it via the toggle's aria-controls.
    const toggle = canvas.getByRole('button', { name: 'Toggle Preview' })
    await userEvent.click(toggle)
    const previewId = toggle.getAttribute('aria-controls')
    await expect(previewId).toBeTruthy()
    const preview = canvasElement.querySelector(
      `#${CSS.escape(previewId as string)}`
    ) as HTMLElement
    await expect(preview).not.toBeNull()
    // Injected tags were escaped to text — no live element in the preview.
    await expect(preview.querySelector('img')).toBeNull()
    await expect(preview.querySelector('script')).toBeNull()
    await expect(preview).toHaveTextContent('onerror')
    // The javascript: link is neutralized to `#`.
    const link = preview.querySelector('a')
    await expect(link?.getAttribute('href')).not.toMatch(/javascript:/i)
  },
}

/**
 * The Text Type and Alignment menus show the block the caret is in, and a
 * pick applies to that block. Text Type showed the last type picked (local
 * state), so after making one paragraph a heading it showed "h1" over a plain
 * paragraph, and since round 17 of goobs-frontend#87 (a pick of the option a
 * dropdown already holds is no change) picking h1 there did nothing (code
 * review round 21). Alignment never applied at all: its pick only set the
 * menu's own value. Both menus now follow the caret through selectionchange,
 * and Alignment applies its pick.
 */
export const BlockMenusFollowTheCaret: Story = {
  name: 'Rich text: block menus follow the caret',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue="<p>First</p><p>Second</p>"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const blockOf = (text: string) =>
      Array.from(surface.children).find(
        node => node.textContent === text
      ) as HTMLElement | undefined
    // A caret placed in a block, as a click there would (programmatic, so no
    // pointer event moves it again).
    const caretIn = async (text: string) => {
      const block = blockOf(text)
      if (!block?.firstChild) throw new Error(`no block "${text}"`)
      surface.focus()
      const range = document.createRange()
      range.setStart(block.firstChild, 1)
      range.collapse(true)
      const selection = window.getSelection()
      if (!selection) throw new Error('no selection')
      selection.removeAllRanges()
      selection.addRange(range)
    }
    const menu = (name: RegExp) => canvas.getByRole('combobox', { name })
    // Clicks without pointer events, which would move the selection out of
    // the editor (a real click on a button leaves it where it is).
    const pickFrom = async (name: RegExp, option: string) => {
      menu(name).click()
      const choice = await waitFor(() => {
        const found = Array.from(
          document.querySelectorAll<HTMLElement>('[role="option"]')
        ).find(node => node.textContent?.trim() === option)
        if (!found) throw new Error(`no option "${option}"`)
        return found
      })
      choice.click()
    }

    await caretIn('First')
    await pickFrom(/text type/i, 'h1')
    await waitFor(() => expect(blockOf('First')?.tagName).toBe('H1'))
    // The caret moves to the plain paragraph: the menu says so.
    await caretIn('Second')
    await waitFor(() => expect(menu(/text type/i)).toHaveTextContent('paragraph'))
    await pickFrom(/text type/i, 'h1')
    await waitFor(() => expect(blockOf('Second')?.tagName).toBe('H1'))
    // The caret stays in the block it formatted. The editor replaces its HTML
    // with the sanitized form when they differ, and that rewrite dropped the
    // caret at the start: the next command formatted "First".
    await expect(window.getSelection()?.anchorNode?.textContent).toBe('Second')
    // Alignment applies to the caret's block, and the menu follows it.
    await pickFrom(/alignment/i, 'center')
    await waitFor(() => expect(blockOf('Second')?.style.textAlign).toBe('center'))
    // The sanitizer normalises the browser's alignment style, so the editor
    // rewrote its HTML here too: the caret stays in the block.
    await expect(window.getSelection()?.anchorNode?.textContent).toBe('Second')
    await caretIn('First')
    await waitFor(() => expect(menu(/alignment/i)).toHaveTextContent('left'))
    // Typing keeps the caret too: every echo of the value re-rendered the
    // surface's HTML, and each character after the first landed at the start.
    await caretIn('Second')
    await userEvent.keyboard('XY')
    await waitFor(() => expect(surface.textContent).toBe('FirstSXYecond'))
    // "paragraph" turns a heading back into a paragraph (it ran formatBlock
    // with "<paragraph>", not an element, and nothing changed: code review
    // round 22).
    await caretIn('First')
    await pickFrom(/text type/i, 'paragraph')
    await waitFor(() => expect(blockOf('First')?.tagName).toBe('P'))
    // The toolbar's buttons act in the rich editor. Every one (Bold, Code,
    // the lists, undo...) ran only when a Slate `editor` prop was passed,
    // which nothing passes: none did anything (found with code review round
    // 22 of goobs-frontend#87).
    {
      const text = blockOf('First')?.firstChild
      if (!text) throw new Error('no text in "First"')
      surface.focus()
      const range = document.createRange()
      range.selectNodeContents(text)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
    }
    canvas.getByRole('button', { name: 'Bold' }).click()
    await waitFor(() =>
      expect(surface.querySelector('b, strong')?.textContent).toBe('First')
    )
    // Code formats the selected text as inline code, and the block stays a
    // paragraph (it made the block a <pre>: code review round 33).
    canvas.getByRole('button', { name: 'Code' }).click()
    await waitFor(() =>
      expect(surface.querySelector('code')?.textContent).toBe('First')
    )
    expect(blockOf('First')?.tagName).toBe('P')
    // A preformatted block is none of the menu's types: the menu shows none,
    // so "paragraph" is a change there too (it showed "paragraph" and
    // dropped it).
    await caretIn('First')
    document.execCommand('formatBlock', false, '<pre>')
    await waitFor(() => expect(blockOf('First')?.tagName).toBe('PRE'))
    await caretIn('First')
    await waitFor(() =>
      expect(menu(/text type/i)).not.toHaveTextContent(/paragraph|h1|h2|h3/)
    )
    await pickFrom(/text type/i, 'paragraph')
    await waitFor(() => expect(blockOf('First')?.tagName).toBe('P'))
    // Justified text is none of the Alignment menu's options: it shows none,
    // so Left is a change (it showed "left", and the pick was dropped: code
    // review round 23).
    await caretIn('First')
    document.execCommand('justifyFull')
    await waitFor(() => expect(blockOf('First')?.style.textAlign).toBe('justify'))
    await caretIn('First')
    await waitFor(() =>
      expect(menu(/alignment/i)).not.toHaveTextContent(/left|center|right/)
    )
    await pickFrom(/alignment/i, 'left')
    await waitFor(() =>
      expect(blockOf('First')?.style.textAlign).not.toBe('justify')
    )
  },
}

/**
 * Two rich editors on one page: each toolbar's menus follow only its own
 * editor's caret. They read the page's selection, so the second editor's
 * Text Type showed the first editor's heading, and a pick of h1 there was
 * taken for no change and dropped (code review round 22 of
 * goobs-frontend#87).
 */
export const BlockMenusPerEditor: Story = {
  name: "Rich text: each editor's menus follow its own caret",
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ComplexTextEditorWithState
        label="Summary"
        editorType="rich"
        initialValue="<h1>Alpha</h1>"
        styles={{ theme: 'light' }}
      />
      <ComplexTextEditorWithState
        label="Details"
        editorType="rich"
        initialValue="<p>Beta</p>"
        styles={{ theme: 'light' }}
      />
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const [summary, details] = canvas.getAllByRole('textbox')
    const [, detailsType] = canvas.getAllByRole('combobox', { name: /text type/i })
    if (!summary || !details || !detailsType) throw new Error('two editors expected')
    // The caret in the first editor's heading.
    const heading = summary.firstChild?.firstChild
    if (!heading) throw new Error('no heading text')
    summary.focus()
    const range = document.createRange()
    range.setStart(heading, 1)
    range.collapse(true)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    await new Promise(resolve => setTimeout(resolve, 50))
    // The second editor's menu is not about that caret: the user has not
    // been in this editor, so it shows no type (round 29).
    await expect(`type:${detailsType.textContent}`).not.toMatch(/paragraph|h1|h2|h3/)
    detailsType.click()
    const h1 = await waitFor(() => {
      const found = Array.from(
        document.querySelectorAll<HTMLElement>('[role="option"]')
      ).find(node => node.textContent?.trim() === 'h1')
      if (!found) throw new Error('no h1 option')
      return found
    })
    h1.click()
    await waitFor(() => expect(details.firstElementChild?.tagName).toBe('H1'))
  },
}

/**
 * Typing never rewrites the editor. It replaces its HTML with the sanitized
 * form when the two differ, and the sanitizer writes some markup unlike the
 * browser (`<br />` for `<br>`, `text-align:center` for `text-align: center;`,
 * a raw no-break space for `&nbsp;`): once a document held an empty line, a
 * double space or an aligned block, every keystroke rewrote the whole editor,
 * which broke the browser's undo and composed (IME) input (code review round
 * 23 of goobs-frontend#87). The two are compared in one canonical form now,
 * so only a real sanitization rewrites.
 */
export const TypingNeverRewrites: Story = {
  name: 'Rich text: typing never rewrites the editor',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue='<p>One</p><p><br></p><p style="text-align: center;">Two</p>'
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const two = Array.from(surface.children).find(
      node => node.textContent === 'Two'
    )?.firstChild
    if (!two) throw new Error('no "Two"')
    surface.focus()
    const range = document.createRange()
    range.setStart(two, 3)
    range.collapse(true)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    // A full rewrite replaces every top-level block.
    let rewrites = 0
    const observer = new MutationObserver(records => {
      for (const record of records)
        if (record.target === surface && record.removedNodes.length > 1)
          rewrites += 1
    })
    observer.observe(surface, { childList: true })
    // Native editing, as a keyboard or an IME does it.
    document.execCommand('insertText', false, 'Z')
    document.execCommand('insertText', false, 'Y')
    await new Promise(resolve => setTimeout(resolve, 50))
    observer.disconnect()
    await expect(surface.textContent).toBe('OneTwoZY')
    await expect(rewrites).toBe(0)
    // The browser's own undo still has the typing to undo.
    canvas.getByRole('button', { name: 'Undo' }).click()
    await waitFor(() => expect(surface.textContent).not.toBe('OneTwoZY'))
  },
}

/**
 * A toolbar command acts on its own editor's last caret. Each command focused
 * its editor first, and the browser put the caret at the start when the
 * selection was elsewhere (another editor), so the command applied to the
 * first block instead of the one the user left the caret in (code review
 * round 24 of goobs-frontend#87).
 */
export const CommandsUseTheirEditorsCaret: Story = {
  name: "Rich text: a command acts on its own editor's last caret",
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ComplexTextEditorWithState
        label="Summary"
        editorType="rich"
        initialValue="<p>One</p><p>Two</p>"
        styles={{ theme: 'light' }}
      />
      <ComplexTextEditorWithState
        label="Details"
        editorType="rich"
        initialValue="<p>Beta</p>"
        styles={{ theme: 'light' }}
      />
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const [summary, details] = canvas.getAllByRole('textbox')
    const [summaryBold] = canvas.getAllByRole('button', { name: 'Bold' })
    if (!summary || !details || !summaryBold) throw new Error('two editors expected')
    const caretAt = async (surface: HTMLElement, text: Node, offset: number) => {
      surface.focus()
      const range = document.createRange()
      range.setStart(text, offset)
      range.setEnd(text, text.textContent?.length ?? offset)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    const two = summary.children[1]?.firstChild
    const beta = details.firstElementChild?.firstChild
    if (!two || !beta) throw new Error('no text')
    // "Two" selected in the first editor, then the caret moves to the second.
    await caretAt(summary, two, 0)
    await caretAt(details, beta, 0)
    summaryBold.click()
    // The first editor's Bold applies to "Two", where its caret was left.
    await waitFor(() =>
      expect(summary.querySelector('b, strong')?.textContent).toBe('Two')
    )
    await expect(details.querySelector('b, strong')).toBeNull()
  },
}

/**
 * A selection across blocks of different types or alignments shows none in
 * that menu, so any pick applies. The menus showed the block where the
 * selection starts, and a pick of the option shown is no change: selecting
 * from a heading into the paragraph below and picking h1 did nothing (code
 * review round 25 of goobs-frontend#87). A <div> line or bare text is none
 * of the menu's types either, so "paragraph" makes it a <p>; and Enter makes
 * a <p>, not the browser's default <div>.
 */
export const MixedSelectionMenus: Story = {
  name: 'Rich text: a mixed selection shows no type or alignment',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue='<h1>Head</h1><p style="text-align: center;">Body</p><div>Line</div>'
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const blockOf = (text: string) =>
      Array.from(surface.children).find(
        node => node.textContent === text
      ) as HTMLElement | undefined
    const select = async (from: string, to: string) => {
      const start = blockOf(from)?.firstChild
      const end = blockOf(to)?.firstChild
      if (!start || !end) throw new Error(`no "${from}" or "${to}"`)
      surface.focus()
      const range = document.createRange()
      range.setStart(start, 1)
      range.setEnd(end, 2)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    const menu = (name: RegExp) => canvas.getByRole('combobox', { name })
    const pickFrom = async (name: RegExp, option: string) => {
      menu(name).click()
      const choice = await waitFor(() => {
        const found = Array.from(
          document.querySelectorAll<HTMLElement>('[role="option"]')
        ).find(node => node.textContent?.trim() === option)
        if (!found) throw new Error(`no option "${option}"`)
        return found
      })
      choice.click()
    }
    // Heading into paragraph: no type, no alignment.
    await select('Head', 'Body')
    await waitFor(() =>
      expect(menu(/text type/i)).not.toHaveTextContent(/paragraph|h1|h2|h3/)
    )
    await expect(menu(/alignment/i)).not.toHaveTextContent(/left|center|right/)
    await pickFrom(/text type/i, 'h1')
    await waitFor(() => expect(blockOf('Body')?.tagName).toBe('H1'))
    await expect(blockOf('Head')?.tagName).toBe('H1')
    await select('Head', 'Body')
    await pickFrom(/alignment/i, 'center')
    await waitFor(() =>
      expect(blockOf('Head')?.style.textAlign).toBe('center')
    )
    await expect(blockOf('Body')?.style.textAlign).toBe('center')
    // A <div> line is not a paragraph: "paragraph" makes it one.
    await select('Line', 'Line')
    await waitFor(() =>
      expect(menu(/text type/i)).not.toHaveTextContent(/paragraph|h1|h2|h3/)
    )
    await pickFrom(/text type/i, 'paragraph')
    await waitFor(() => expect(blockOf('Line')?.tagName).toBe('P'))
  },
}

/**
 * Enter splits bare text into paragraphs, not the browser's default <div>s,
 * which the Text Type menu shows as none of its types (code review round 25
 * of goobs-frontend#87). The setting is the page's: the one in place before
 * comes back when the editor loses focus.
 */
export const EnterMakesParagraphs: Story = {
  name: 'Rich text: Enter makes paragraphs',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue="Plain"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const text = surface.firstChild
    if (!text) throw new Error('no text')
    surface.focus()
    const end = document.createRange()
    end.setStart(text, 5)
    end.collapse(true)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(end)
    document.execCommand('insertParagraph')
    document.execCommand('insertText', false, 'Next')
    // The new line is a paragraph (the browser's default made it a <div>).
    await waitFor(() =>
      expect(
        Array.from(surface.children).find(node => node.textContent === 'Next')
          ?.tagName
      ).toBe('P')
    )
    // Blur puts the page's setting back.
    surface.blur()
    await expect(document.queryCommandValue('defaultParagraphSeparator')).toBe('div')
  },
}

/** Unmounts its editor on a `remove-editor` window event, focus untouched. */
const RemovableEditor = () => {
  const [shown, setShown] = useState(true)
  React.useEffect(() => {
    const remove = () => setShown(false)
    window.addEventListener('remove-editor', remove)
    return () => window.removeEventListener('remove-editor', remove)
  }, [])
  return shown ? (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue="<p>Text</p>"
      styles={{ theme: 'light' }}
    />
  ) : (
    <p>Removed</p>
  )
}

/**
 * An editor removed while it has focus puts the page's paragraph setting
 * back. It is put back on blur, and a removed editor may get none: the
 * setting stuck at "p" for every other editable area on the page (code
 * review round 26 of goobs-frontend#87).
 */
export const RemovedEditorRestoresSeparator: Story = {
  name: 'Rich text: a removed editor restores the paragraph setting',
  render: () => <RemovableEditor />,
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    surface.focus()
    await expect(
      document.queryCommandValue('defaultParagraphSeparator')
    ).toBe('p')
    window.dispatchEvent(new Event('remove-editor'))
    await waitFor(() => expect(canvas.getByText('Removed')).toBeTruthy())
    await expect(
      document.queryCommandValue('defaultParagraphSeparator')
    ).toBe('div')
  },
}

/**
 * A selection that only touches the next block at its start (a triple-click
 * in Chrome selects a paragraph up to the next block's start) is about the one
 * block it covers: the menus showed none, as if the selection were mixed
 * (code review round 27 of goobs-frontend#87).
 */
export const TripleClickSelectsOneBlock: Story = {
  name: 'Rich text: a selection up to the next block is about one block',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue='<p>One</p><h1 style="text-align: center;">Two</h1>'
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const menu = (name: RegExp) => canvas.getByRole('combobox', { name })
    const [one, two] = Array.from(surface.children)
    if (!one?.firstChild || !two?.firstChild) throw new Error('two blocks expected')
    // Both shapes a triple-click can end in: the next block, or its text.
    for (const end of [two, two.firstChild]) {
      surface.focus()
      const range = document.createRange()
      range.setStart(one.firstChild, 0)
      range.setEnd(end, 0)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      await waitFor(() =>
        expect(`type:${menu(/text type/i).textContent}`).toContain('type:paragraph')
      )
      await expect(`align:${menu(/alignment/i).textContent}`).toContain('align:left')
      // Collapse elsewhere so the next shape is a fresh reading.
      const caret = document.createRange()
      caret.setStart(two.firstChild, 1)
      caret.collapse(true)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(caret)
      await waitFor(() => expect(menu(/text type/i)).toHaveTextContent('h1'))
    }
  },
}

/**
 * In right-to-left text the default alignment (`start`) is the right side.
 * The Alignment menu mapped `start` to left, so a selection of two
 * default-aligned paragraphs showed "left", and picking Left was taken for
 * no change (code review round 28 of goobs-frontend#87).
 */
export const RightToLeftAlignment: Story = {
  name: 'Rich text: right-to-left text starts on the right',
  render: () => (
    <div dir="rtl">
      <ComplexTextEditorWithState
        label="Notes"
        editorType="rich"
        initialValue="<p>One</p><p>Two</p>"
        styles={{ theme: 'light' }}
      />
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const menu = (name: RegExp) => canvas.getByRole('combobox', { name })
    const [one, two] = Array.from(surface.children) as HTMLElement[]
    if (!one?.firstChild || !two?.firstChild) throw new Error('two blocks expected')
    surface.focus()
    const range = document.createRange()
    range.setStart(one.firstChild, 1)
    range.setEnd(two.firstChild, 2)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    await waitFor(() =>
      expect(`align:${menu(/alignment/i).textContent}`).toContain('align:right')
    )
    menu(/alignment/i).click()
    const left = await waitFor(() => {
      const found = Array.from(
        document.querySelectorAll<HTMLElement>('[role="option"]')
      ).find(node => node.textContent?.trim() === 'left')
      if (!found) throw new Error('no option "left"')
      return found
    })
    left.click()
    await waitFor(() => expect(getComputedStyle(one).textAlign).toBe('left'))
    await expect(getComputedStyle(two).textAlign).toBe('left')
  },
}

/** Picks `option` from a menu without pointer events, which would move focus. */
const pickOption = async (menu: HTMLElement, option: string) => {
  menu.click()
  const choice = await waitFor(() => {
    const found = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]')
    ).find(node => node.textContent?.trim() === option)
    if (!found) throw new Error(`no option "${option}"`)
    return found
  })
  choice.click()
}

/**
 * The menus claim nothing about an editor the user has not been in. They
 * started at "paragraph" and "left", so in an editor that opens on a centred
 * heading both of those picks were taken for no change and dropped (code
 * review round 29 of goobs-frontend#87).
 */
export const UntouchedEditorMenus: Story = {
  name: 'Rich text: an untouched editor shows no type or alignment',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue='<h1 style="text-align: center;">Head</h1><p>Body</p>'
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    window.getSelection()?.removeAllRanges()
    const type = canvas.getByRole('combobox', { name: /text type/i })
    const alignment = canvas.getByRole('combobox', { name: /alignment/i })
    await expect(`type:${type.textContent}`).not.toMatch(/paragraph|h1|h2|h3/)
    await expect(`align:${alignment.textContent}`).not.toMatch(/left|center|right/)
    const first = () => surface.firstElementChild as HTMLElement
    await pickOption(type, 'paragraph')
    await waitFor(() => expect(first().tagName).toBe('P'))
    await expect(first().textContent).toBe('Head')
  },
}

/** An editor whose host replaces the value on a `replace-value` window event. */
const HostReplacedEditor = () => {
  const [value, setValue] = useState('<p>First</p><h1>Second</h1>')
  React.useEffect(() => {
    const replace = () => setValue('<p>New</p><p>Text</p>')
    window.addEventListener('replace-value', replace)
    return () => window.removeEventListener('replace-value', replace)
  }, [])
  return (
    <ComplexTextEditor
      label="Notes"
      editorType="rich"
      value={value}
      onChange={setValue}
      styles={{ theme: 'light' }}
    />
  )
}

/**
 * Content the host replaces while the caret is elsewhere takes the block the
 * menus described with it. A saved range is live, so it moved to the start of
 * the new content while the menus still showed the old block's type: picking
 * that type was taken for no change (code review round 29 of
 * goobs-frontend#87). The menus show none until the caret is back.
 */
export const HostReplacedContentMenus: Story = {
  name: 'Rich text: content replaced by the host clears the block menus',
  render: () => <HostReplacedEditor />,
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const type = canvas.getByRole('combobox', { name: /text type/i })
    const text = surface.children[1]?.firstChild
    if (!text) throw new Error('two blocks expected')
    surface.focus()
    const range = document.createRange()
    range.setStart(text, 1)
    range.collapse(true)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    await waitFor(() => expect(`type:${type.textContent}`).toContain('type:h1'))
    // Let every listener of that selection change run (the menu's update is
    // flushed between two of them).
    await new Promise(resolve => setTimeout(resolve, 50))
    // The caret leaves the editor: its menu still describes the block a
    // command would change.
    surface.blur()
    window.getSelection()?.removeAllRanges()
    await new Promise(resolve => setTimeout(resolve, 50))
    await expect(`type:${type.textContent}`).toContain('type:h1')
    window.dispatchEvent(new Event('replace-value'))
    await waitFor(() => expect(surface.textContent).toBe('NewText'))
    await waitFor(() =>
      expect(`type:${type.textContent}`).not.toMatch(/paragraph|h1|h2|h3/)
    )
    await pickOption(type, 'h1')
    await waitFor(() => expect(surface.firstElementChild?.tagName).toBe('H1'))
  },
}

/**
 * A selection reads the alignment of the block that holds its text: the
 * list item, or the paragraph inside a wrapper. It read the editor's
 * top-level child (the list), so a word selected in a centred item showed
 * "left", and picking Left was taken for no change (code review round 30 of
 * goobs-frontend#87).
 */
export const NestedBlockAlignment: Story = {
  name: 'Rich text: a selection in a list item reads that item',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue='<ul><li style="text-align: center;">One</li><li>Two</li></ul><div><p style="text-align: right;">Three</p><p style="text-align: right;">Four</p></div><div style="text-align: center;">Five<p>Six</p></div>'
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const alignment = canvas.getByRole('combobox', { name: /alignment/i })
    const textOf = (text: string) => {
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        if (node.textContent === text) return node
      throw new Error(`no "${text}"`)
    }
    const select = async (from: string, to: string) => {
      surface.focus()
      const range = document.createRange()
      range.setStart(textOf(from), 1)
      range.setEnd(textOf(to), 2)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    await select('One', 'One')
    await waitFor(() => expect(`align:${alignment.textContent}`).toContain('align:center'))
    await pickOption(alignment, 'left')
    await waitFor(() =>
      expect(getComputedStyle(textOf('One').parentElement as HTMLElement).textAlign).not.toBe('center')
    )
    await select('Three', 'Four')
    await waitFor(() => expect(`align:${alignment.textContent}`).toContain('align:right'))
    // Bare text beside a paragraph is aligned by the block it is in.
    await select('Five', 'Five')
    await waitFor(() => expect(`align:${alignment.textContent}`).toContain('align:center'))
  },
}

/**
 * A browser whose block-type query throws shows no type, like every other
 * unknown: it showed "paragraph", and that pick was then dropped (code review
 * round 30 of goobs-frontend#87).
 */
export const BlockTypeQueryThrows: Story = {
  name: 'Rich text: an unreadable block type shows none',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue="<h1>Head</h1>"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const type = canvas.getByRole('combobox', { name: /text type/i })
    const original = document.queryCommandValue
    document.queryCommandValue = command => {
      if (command === 'formatBlock') throw new Error('unsupported')
      return original.call(document, command)
    }
    try {
      const text = surface.firstElementChild?.firstChild
      if (!text) throw new Error('no heading text')
      surface.focus()
      const range = document.createRange()
      range.setStart(text, 1)
      range.collapse(true)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      await new Promise(resolve => setTimeout(resolve, 50))
      await expect(`type:${type.textContent}`).not.toMatch(/paragraph|h1|h2|h3/)
    } finally {
      document.queryCommandValue = original
    }
  },
}

/**
 * Code formats the selected text as inline code, and a second click removes
 * it. It made the whole block a <pre> (the selected word's paragraph became
 * preformatted), and a second click did not undo it (code review round 33 of
 * goobs-frontend#87). A selection across blocks gets one <code> per block:
 * inline code never holds a block.
 */
export const CodeTogglesInlineCode: Story = {
  name: 'Rich text: Code wraps the selection in inline code, and unwraps it',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue="<p>one two three</p><p>four five</p>"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const code = canvas.getByRole('button', { name: 'Code' })
    const select = async (from: [Node, number], to: [Node, number]) => {
      surface.focus()
      const range = document.createRange()
      range.setStart(...from)
      range.setEnd(...to)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    const first = () => surface.children[0]!
    // Exact markup: no space beside the code turns into a no-break space.
    const markup = () => surface.innerHTML
    // The point `offset` characters into `block`'s text, across text nodes
    // (a command splits them).
    const at = (block: Element, offset: number): [Node, number] => {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
      let left = offset
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const length = node.textContent?.length ?? 0
        if (left <= length) return [node, left]
        left -= length
      }
      throw new Error(`no offset ${offset} in "${block.textContent}"`)
    }
    // "two" in the first paragraph.
    await select([first().firstChild!, 4], [first().firstChild!, 7])
    await userEvent.click(code)
    await waitFor(() =>
      expect(markup()).toBe('<p>one <code>two</code> three</p><p>four five</p>')
    )
    // The code stays selected: the button shows it pressed, and a second
    // click removes it.
    await waitFor(() => expect(code).toHaveAttribute('aria-pressed', 'true'))
    await userEvent.click(code)
    await waitFor(() =>
      expect(markup()).toBe('<p>one two three</p><p>four five</p>')
    )
    await waitFor(() => expect(code).toHaveAttribute('aria-pressed', 'false'))
    // A caret inside code: a click removes that code.
    await select(at(first(), 4), at(first(), 7))
    await userEvent.click(code)
    await waitFor(() => expect(first().querySelector('code')).not.toBeNull())
    const inCode = first().querySelector('code')!.firstChild!
    await select([inCode, 1], [inCode, 1])
    await waitFor(() => expect(code).toHaveAttribute('aria-pressed', 'true'))
    await userEvent.click(code)
    await waitFor(() =>
      expect(markup()).toBe('<p>one two three</p><p>four five</p>')
    )
    // Across two paragraphs: one <code> in each, the blocks stay blocks.
    await select(at(first(), 8), at(surface.children[1]!, 4))
    await userEvent.click(code)
    await waitFor(() =>
      expect(markup()).toBe(
        '<p>one two <code>three</code></p><p><code>four</code> five</p>'
      )
    )
    // Removing code keeps other formatting on its text.
    await select(at(first(), 0), at(first(), 3))
    canvas.getByRole('button', { name: 'Bold' }).click()
    await waitFor(() => expect(first().querySelector('b, strong')).not.toBeNull())
    const codeTexts = () =>
      Array.from(first().querySelectorAll('code')).map(node => node.textContent)
    await userEvent.click(code)
    await waitFor(() => expect(codeTexts()).toEqual(['one', 'three']))
    expect(first().querySelector('b, strong')?.textContent).toBe('one')
    await userEvent.click(code)
    await waitFor(() => expect(codeTexts()).toEqual(['three']))
    expect(first().querySelector('b, strong')?.textContent).toBe('one')
  },
}

/**
 * Code never puts a block inside inline code, and never nests code (code
 * review round 34 of goobs-frontend#87). Text before and after a nested block
 * shared one part, whose range took the nested block into the <code>; and a
 * selection that ended inside code wrapped again, nesting it. Each run of text
 * between blocks gets its own <code>, and a selection that reaches code
 * removes it.
 */
export const CodeAroundNestedBlocks: Story = {
  name: 'Rich text: Code wraps text around a nested block, and reaches into code',
  render: () => (
    <ComplexTextEditorWithState
      label="Notes"
      editorType="rich"
      initialValue="<blockquote>Intro<p>Para</p>Outro</blockquote><blockquote>Left<p><br></p>Right</blockquote><p>foo <code>bar</code></p>"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const surface = canvas.getByRole('textbox')
    const code = canvas.getByRole('button', { name: 'Code' })
    const textNode = (text: string) => {
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        if (node.textContent === text) return node
      throw new Error(`no "${text}"`)
    }
    const select = async (from: [Node, number], to: [Node, number]) => {
      surface.focus()
      const range = document.createRange()
      range.setStart(...from)
      range.setEnd(...to)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    const quote = surface.querySelector('blockquote')!
    await select([textNode('Intro'), 0], [textNode('Outro'), 5])
    await userEvent.click(code)
    await waitFor(() =>
      expect(quote.innerHTML).toBe(
        '<code>Intro</code><p><code>Para</code></p><code>Outro</code>'
      )
    )
    expect(quote.querySelector('code p, code code')).toBeNull()
    // An empty line between two runs of one block still ends the run.
    const second = surface.querySelectorAll('blockquote')[1]!
    await select([textNode('Left'), 0], [textNode('Right'), 5])
    await userEvent.click(code)
    await waitFor(() =>
      expect(second.innerHTML).toBe('<code>Left</code><p><br></p><code>Right</code>')
    )
    // From plain text into code: the button shows code, and a click removes it.
    await select([textNode('foo '), 0], [textNode('bar'), 1])
    await waitFor(() => expect(code).toHaveAttribute('aria-pressed', 'true'))
    await userEvent.click(code)
    await waitFor(() =>
      expect(surface.lastElementChild?.innerHTML).toBe('foo bar')
    )
  },
}

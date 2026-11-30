/**
 * @fileoverview Storybook stories for the PhoneNumber component.
 * These stories showcase the various states, themes, and styling capabilities of the PhoneNumber field.
 * The PhoneNumber component provides formatted phone number input with validation.
 */
import React, { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs'
import { userEvent, within, expect, fn } from 'storybook/test'
import PhoneNumberField from './index'

// Wrapper component for state management
const PhoneNumberFieldWithState = ({ initialValue = '', ...props }) => {
  const [value, setValue] = useState(initialValue)
  return <PhoneNumberField {...props} value={value} onChange={setValue} />
}

// --------------------------------------------------------------------------
// STORYBOOK METADATA
// --------------------------------------------------------------------------
const meta: Meta<typeof PhoneNumberField> = {
  title: 'Components/Field/PhoneNumber',
  component: PhoneNumberField,
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    value: { control: 'text' },
    onChange: { action: 'changed' },
    label: { control: 'text' },
    placeholder: { control: 'text' },
    helperText: { control: 'text' },
    styles: {
      control: 'object',
      description:
        'Comprehensive styling options including theme, colors, layout, and more',
    },
  },
  decorators: [
    Story => (
      <div style={{ width: '400px', padding: '2rem' }}>
        <Story />
      </div>
    ),
  ],
}

export default meta
type Story = StoryObj<typeof PhoneNumberField>

// --------------------------------------------------------------------------
// BASIC THEME STORIES
// --------------------------------------------------------------------------

export const LightTheme: Story = {
  name: 'Light Theme (Default)',
  render: () => (
    <PhoneNumberFieldWithState
      label="Phone Number"
      styles={{ theme: 'light' }}
    />
  ),
  // Light-themed content must not sit on the default sacred canvas.
  globals: { backgrounds: { value: 'light' } },
}

export const DefaultPlaceholder: Story = {
  render: () => (
    // Mixed-theme story: each field sits on its own theme-matched surface so
    // light/dark content never renders on the default sacred canvas.
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{ background: '#ffffff', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Light Theme - Default Placeholder"
          styles={{ theme: 'light' }}
        />
      </div>
      <div
        style={{ background: '#111827', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Dark Theme - Default Placeholder"
          styles={{ theme: 'dark' }}
        />
      </div>
      <div
        style={{ background: '#0e0e0e', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Sacred Theme - Default Placeholder"
          styles={{ theme: 'sacred' }}
        />
      </div>
    </div>
  ),
}

export const DarkTheme: Story = {
  render: () => (
    <PhoneNumberFieldWithState
      label="Contact Number"
      placeholder="Enter phone number"
      styles={{ theme: 'dark' }}
    />
  ),
  globals: { backgrounds: { value: 'dark' } },
}

export const SacredTheme: Story = {
  render: () => (
    <PhoneNumberFieldWithState
      label="Divine Communication"
      placeholder="Sacred contact..."
      styles={{ theme: 'sacred' }}
    />
  ),
  globals: { backgrounds: { value: 'dark' } },
}

// --------------------------------------------------------------------------
// CUSTOM COLOR STORIES
// --------------------------------------------------------------------------

export const CustomColors: Story = {
  render: () => (
    <PhoneNumberFieldWithState
      label="Custom Styled Phone"
      placeholder="555-123-4567"
      styles={{
        theme: 'light',
        backgroundColor: 'rgba(240, 248, 255, 0.95)',
        borderColor: 'rgba(59, 130, 246, 0.4)',
        borderFocusedColor: 'rgba(59, 130, 246, 1)',
        textColor: 'rgba(30, 64, 175, 1)',
        // 0.85 alpha composites to #405dbb on white — 6.00:1 (0.7 was 4.13:1).
        labelColor: 'rgba(30, 64, 175, 0.85)',
      }}
    />
  ),
  // Light-themed demo: pin the light canvas (was inheriting sacred #0e0e0e).
  globals: { backgrounds: { value: 'light' } },
}

export const NeonStyle: Story = {
  render: () => (
    <PhoneNumberFieldWithState
      label="Neon Phone Input"
      placeholder="555-123-4567"
      styles={{
        theme: 'dark',
        backgroundColor: 'rgba(0, 0, 0, 0.9)',
        borderColor: 'rgba(34, 197, 94, 0.5)',
        borderFocusedColor: 'rgba(34, 197, 94, 1)',
        textColor: 'rgba(34, 197, 94, 1)',
        // 0.8 alpha composites to #1fa253 on the #111827 canvas — 5.37:1
        // (0.7 landed at 4.40:1, just under the 4.5 requirement).
        labelColor: 'rgba(34, 197, 94, 0.8)',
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
      <PhoneNumberFieldWithState
        label="Large Padding"
        placeholder="555-123-4567"
        styles={{
          theme: 'light',
          padding: '24px',
          borderRadius: '16px',
          fontSize: '18px',
        }}
      />
      <PhoneNumberFieldWithState
        label="Custom Dimensions"
        placeholder="Fixed height"
        styles={{
          theme: 'light',
          height: '60px',
          width: '100%',
          borderRadius: '8px',
        }}
      />
      <PhoneNumberFieldWithState
        label="Asymmetric Padding"
        placeholder="Different padding sides"
        styles={{
          theme: 'light',
          paddingLeft: '32px',
          paddingRight: '16px',
          paddingTop: '20px',
          paddingBottom: '20px',
        }}
      />
    </div>
  ),
  // All-light-themed demo: pin the light canvas (was inheriting sacred).
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// TYPOGRAPHY STORIES
// --------------------------------------------------------------------------

export const CustomTypography: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <PhoneNumberFieldWithState
        label="Large Text"
        placeholder="555-123-4567"
        styles={{
          theme: 'light',
          fontSize: '20px',
          fontWeight: 'bold',
          lineHeight: '1.5',
          padding: '20px',
        }}
      />
      <PhoneNumberFieldWithState
        label="Custom Font"
        placeholder="Different font family"
        styles={{
          theme: 'light',
          fontFamily: '"Georgia", serif',
          fontSize: '16px',
          fontWeight: 400,
        }}
      />
      <PhoneNumberFieldWithState
        label="Small & Light"
        placeholder="555-123-4567"
        styles={{
          theme: 'light',
          fontSize: '14px',
          fontWeight: 300,
          padding: '12px',
        }}
      />
    </div>
  ),
  // All-light-themed demo: pin the light canvas (was inheriting sacred).
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// ERROR STATES
// --------------------------------------------------------------------------

export const ErrorStates: Story = {
  render: () => (
    // Mixed-theme story: each field sits on its own theme-matched surface so
    // the light-theme danger text (#b91c1c) isn't measured against the default
    // sacred canvas (#0e0e0e) — it was 2.98:1 there, 6.47:1 on white.
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{ background: '#ffffff', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Phone Number"
          initialValue="555-123"
          error="Please enter a valid phone number."
          styles={{ theme: 'light' }}
        />
      </div>
      <div
        style={{ background: '#111827', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Contact Number"
          placeholder="This field is required"
          error="Phone number is required."
          styles={{
            theme: 'dark',
            borderErrorColor: 'rgba(255, 99, 71, 1)',
            labelErrorColor: 'rgba(255, 99, 71, 1)',
            footerTextErrorColor: 'rgba(255, 99, 71, 1)',
          }}
        />
      </div>
      <div
        style={{ background: '#0e0e0e', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Sacred Contact"
          initialValue="invalid-number"
          error="The sacred digits are not aligned."
          styles={{ theme: 'sacred' }}
        />
      </div>
    </div>
  ),
}

// --------------------------------------------------------------------------
// REQUIRED FIELDS
// --------------------------------------------------------------------------

export const RequiredFields: Story = {
  render: () => (
    // Mixed-theme story: each theme block sits on its own matched surface so
    // light/dark content never renders on the default sacred canvas.
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{
          background: '#ffffff',
          padding: '1rem',
          borderRadius: '8px',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <PhoneNumberFieldWithState
          label="Required Phone"
          placeholder="555-123-4567"
          required
          styles={{ theme: 'light' }}
        />
        <PhoneNumberFieldWithState
          label="Emergency Contact"
          placeholder="Enter emergency contact"
          required
          error="This field is required"
          styles={{ theme: 'light' }}
        />
      </div>
      <div
        style={{ background: '#111827', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Business Phone"
          placeholder="Enter business number"
          required
          styles={{ theme: 'dark' }}
        />
      </div>
      <div
        style={{ background: '#0e0e0e', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Custom Required Indicator"
          placeholder="Enter divine number"
          required
          styles={{
            theme: 'sacred',
            requiredIndicatorText: ' (required)',
            requiredIndicatorColor: 'rgba(255, 215, 0, 1)',
          }}
        />
      </div>
    </div>
  ),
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
          <PhoneNumberFieldWithState
            label="Basic Phone"
            placeholder="555-123-4567"
            styles={{ theme: 'light' }}
          />
          <PhoneNumberFieldWithState
            label="Phone Number"
            initialValue="555-123"
            error="Invalid format"
            styles={{ theme: 'light' }}
          />
          <PhoneNumberFieldWithState
            label="Emergency Contact"
            placeholder="Required field"
            required
            styles={{ theme: 'light' }}
          />
        </div>
      </div>

      {/* Dark Theme Section — rendered on its own dark surface so the
          dark-themed labels/heading aren't measured against the light canvas */}
      <div
        style={{ background: '#111827', padding: '1rem', borderRadius: '8px' }}
      >
        <h3 style={{ margin: '0 0 1rem 0', color: '#9CA3AF' }}>Dark Theme</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <PhoneNumberFieldWithState
            label="Basic Dark"
            placeholder="555-123-4567"
            styles={{ theme: 'dark' }}
          />
          <PhoneNumberFieldWithState
            label="Custom Colors"
            placeholder="Custom styling"
            styles={{
              theme: 'dark',
              borderFocusedColor: 'rgba(34, 197, 94, 1)',
              labelColor: 'rgba(34, 197, 94, 0.8)',
            }}
          />
          <PhoneNumberFieldWithState
            label="Large Size"
            placeholder="555-123-4567"
            styles={{
              theme: 'dark',
              fontSize: '18px',
              padding: '20px',
              borderRadius: '12px',
            }}
          />
        </div>
      </div>

      {/* Sacred Theme Section — rendered on its own near-black surface (the
          sacred control bg is translucent black, unreadable over white) */}
      <div
        style={{ background: '#0e0e0e', padding: '1rem', borderRadius: '8px' }}
      >
        <h3 style={{ margin: '0 0 1rem 0', color: '#FFD700' }}>Sacred Theme</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <PhoneNumberFieldWithState
            label="Divine Contact"
            placeholder="Sacred numbers"
            styles={{ theme: 'sacred' }}
          />
          <PhoneNumberFieldWithState
            label="Sacred Phone"
            initialValue="forbidden"
            error="Invalid sacred digits"
            styles={{ theme: 'sacred' }}
          />
          <PhoneNumberFieldWithState
            label="Holy Number"
            placeholder="Enter divine digits"
            styles={{
              theme: 'sacred',
              borderRadius: '16px',
              padding: '18px',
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
          {/* Dark neon field on a matching dark sub-surface; purple-400
              #c084fc reads 6.71:1 on #111827 and 7.90:1 on the near-black
              input bg (the old #9333ea was 3.61:1 on its own background). */}
          <div
            style={{
              background: '#111827',
              padding: '1rem',
              borderRadius: '8px',
            }}
          >
            <PhoneNumberFieldWithState
              label="Neon Style"
              placeholder="555-123-4567"
              styles={{
                theme: 'dark',
                backgroundColor: 'rgba(0, 0, 0, 0.95)',
                borderColor: 'rgba(147, 51, 234, 0.5)',
                borderFocusedColor: 'rgba(147, 51, 234, 1)',
                textColor: 'rgba(192, 132, 252, 1)',
                labelColor: 'rgba(192, 132, 252, 1)',
                borderRadius: '20px',
                borderWidth: '2px',
              }}
            />
          </div>
          <PhoneNumberFieldWithState
            label="Soft Rounded"
            placeholder="555-123-4567"
            styles={{
              theme: 'light',
              backgroundColor: 'rgba(249, 250, 251, 1)',
              borderColor: 'rgba(209, 213, 219, 1)',
              borderFocusedColor: 'rgba(59, 130, 246, 1)',
              borderRadius: '24px',
              padding: '16px 24px',
            }}
          />
          <PhoneNumberFieldWithState
            label="Minimal"
            placeholder="555-123-4567"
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
// DISABLED STATE
// --------------------------------------------------------------------------

export const DisabledStates: Story = {
  render: () => (
    // Mixed-theme story: each field sits on its own theme-matched surface so
    // light/dark content never renders on the default sacred canvas.
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{ background: '#ffffff', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Disabled Light"
          initialValue="(555) 123-4567"
          disabled
          styles={{ theme: 'light' }}
        />
      </div>
      <div
        style={{ background: '#111827', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Disabled Dark"
          initialValue="(555) 123-4567"
          disabled
          styles={{ theme: 'dark' }}
        />
      </div>
      <div
        style={{ background: '#0e0e0e', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Disabled Sacred"
          initialValue="(555) 123-4567"
          disabled
          styles={{ theme: 'sacred' }}
        />
      </div>
    </div>
  ),
}

// --------------------------------------------------------------------------
// VALIDATION DEMO
// --------------------------------------------------------------------------

const onValidationSuccess = fn()

const PhoneValidationDemo = () => {
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')

  const validatePhone = (value: string) => {
    // The field emits '+1 NNN-NNN-NNNN' (onChange carries the prefix).
    const phoneRegex = /^\+1 \d{3}-\d{3}-\d{4}$/
    if (value.trim() === '') {
      setError('Phone number is required')
    } else if (!phoneRegex.test(value)) {
      setError('Please enter all 10 digits, e.g. 555-123-4567')
    } else {
      setError('')
    }
  }

  const handleSubmit = () => {
    validatePhone(phone)
    if (error === '' && phone.trim() !== '') {
      onValidationSuccess('Phone number validated successfully!')
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        width: '400px',
      }}
    >
      <h3 style={{ margin: '0 0 1rem 0' }}>Phone Number Validation</h3>
      <PhoneNumberField
        label="Phone Number"
        placeholder="555-123-4567"
        value={phone}
        onChange={value => {
          setPhone(value)
          if (error) validatePhone(value)
        }}
        helperText={error}
        styles={{ theme: 'light', required: true }}
      />
      <button
        onClick={handleSubmit}
        style={{
          padding: '12px 24px',
          // Blue-600: white text reads 5.17:1 (blue-500 #3B82F6 was 3.67:1).
          backgroundColor: '#2563EB',
          color: 'white',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
          fontSize: '16px',
          fontWeight: '500',
        }}
      >
        Validate Phone
      </button>
      <p style={{ fontSize: '14px', color: '#6B7280' }}>
        Enter a phone number in the format (555) 123-4567 to see validation in
        action.
      </p>
    </div>
  )
}

export const ValidationDemo: Story = {
  render: () => <PhoneValidationDemo />,
  // Light-themed demo (default-color heading/copy + light field): pin the
  // light canvas — on the inherited sacred canvas the #000 heading was 1.08:1.
  globals: { backgrounds: { value: 'light' } },
}

// --------------------------------------------------------------------------
// INTERACTION TEST
// --------------------------------------------------------------------------

export const InteractionTest: Story = {
  render: () => (
    <PhoneNumberFieldWithState
      label="Test Phone Input"
      placeholder="555-123-4567"
      styles={{ theme: 'light' }}
    />
  ),
  // Light-themed content: pin the light canvas (same canvas-mismatch class
  // as LightTheme; unflagged only because the play fn fills the field).
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByPlaceholderText('555-123-4567')
    const label = canvas.getByText('Test Phone Input')

    // Initial state
    expect(label).toBeVisible()
    expect(input).toBeVisible()

    // Focus and type
    await userEvent.click(input)
    await userEvent.type(input, '5551234567', { delay: 50 })

    // Check that phone formatting is applied (NNN-NNN-NNNN; the +1 prefix is
    // shown beside the input, and carried in the emitted value)
    await expect(input).toHaveValue('555-123-4567')
  },
}

// --------------------------------------------------------------------------
// A11Y: KEYBOARD FOCUS INDICATOR (WCAG 2.1.1 + 2.4.7)
// --------------------------------------------------------------------------

/**
 * Regression guard for the visible focus indicator. The input sets
 * `outline: none` and renders inside PhoneNumber's own `.inputWrapper` (not
 * FieldShell's `.inputSlot`), so a keyboard user would get no visible focus
 * indication unless the `.inputWrapper:focus-within` ring is present. The play
 * fn Tab-reaches the input (keyboard operability, WCAG 2.1.1) and asserts the
 * wrapper renders a focus ring (box-shadow) only while focused (WCAG 2.4.7).
 */
export const FocusIndicatorTest: Story = {
  render: () => (
    <PhoneNumberFieldWithState
      label="Keyboard Focus"
      placeholder="555-555-5555"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByPlaceholderText('555-555-5555')
    // The input's direct parent is the .inputWrapper (prefix + input siblings).
    const wrapper = input.parentElement as HTMLElement

    // Before focus: no ring on the wrapper.
    expect(getComputedStyle(wrapper).boxShadow).toBe('none')

    // Keyboard-reachable: a single Tab from the canvas lands on the input.
    await userEvent.tab()
    await expect(input).toHaveFocus()

    // While focused: the :focus-within ring is applied (visible indicator).
    expect(getComputedStyle(wrapper).boxShadow).not.toBe('none')
  },
}

// --------------------------------------------------------------------------
// A11Y: AUTOCOMPLETE / INPUT PURPOSE (WCAG 1.3.5)
// --------------------------------------------------------------------------

/**
 * Regression guard for input-purpose identification. The field defaults its
 * native `autocomplete` to `'tel'` so browsers / assistive tech can identify
 * the input purpose and offer the stored phone number for autofill (WCAG
 * 1.3.5). A caller-supplied token still overrides the default.
 */
export const AutocompleteDefault: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <PhoneNumberFieldWithState
        label="Default (tel)"
        placeholder="555-555-5555"
        styles={{ theme: 'light' }}
      />
      <PhoneNumberFieldWithState
        label="Override (off)"
        placeholder="No autofill"
        autoComplete="off"
        styles={{ theme: 'light' }}
      />
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const defaultInput = canvas.getByPlaceholderText('555-555-5555')
    const overrideInput = canvas.getByPlaceholderText('No autofill')

    // Accessible-by-default: purpose identified as a telephone number.
    expect(defaultInput).toHaveAttribute('autocomplete', 'tel')
    // Caller override still wins.
    expect(overrideInput).toHaveAttribute('autocomplete', 'off')
  },
}

// --------------------------------------------------------------------------
// A11Y: PLACEHOLDER CONTRAST (WCAG 1.4.3)
// --------------------------------------------------------------------------

/**
 * Regression guard for placeholder contrast. Without an explicit
 * `::placeholder` rule the hint text renders in the UA-default gray, which
 * falls below the 4.5:1 minimum on the dark surfaces this field ships on
 * (sacred #0e0e0e, dark). Each theme's placeholder is now set to that theme's
 * muted-text token — tuned in global.css to hold ≥4.5:1 on its own surface
 * (sacred rgba(255,255,255,0.5) ≈ 5.30:1 on #0e0e0e; light #4b5563 6.17–7.56:1;
 * dark #94a3b8 4.76–8.19:1) — visibly lighter than entered text yet legible.
 * The three fields sit on their theme-matched surfaces (Chromatic baseline);
 * the play fn reads the resolved `::placeholder` style and asserts the light
 * field uses the explicit muted token (rgb(75, 85, 99) = #4b5563) at full
 * opacity, not the UA default.
 */
export const PlaceholderContrastTest: Story = {
  render: () => (
    // Mixed-theme story: each field sits on its own theme-matched surface so
    // the placeholder contrast reads against the surface it actually ships on.
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{ background: '#ffffff', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Light placeholder"
          placeholder="Light 555-555-5555"
          styles={{ theme: 'light' }}
        />
      </div>
      <div
        style={{ background: '#111827', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Dark placeholder"
          placeholder="Dark 555-555-5555"
          styles={{ theme: 'dark' }}
        />
      </div>
      <div
        style={{ background: '#0e0e0e', padding: '1rem', borderRadius: '8px' }}
      >
        <PhoneNumberFieldWithState
          label="Sacred placeholder"
          placeholder="Sacred 555-555-5555"
          styles={{ theme: 'sacred' }}
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const lightInput = canvas.getByPlaceholderText('Light 555-555-5555')

    // The placeholder must NOT fall back to the UA default — it's set to the
    // light muted-text token #4b5563 = rgb(75, 85, 99), which holds ≥4.5:1 on
    // the light surface (WCAG 1.4.3). opacity:1 keeps that contrast intact
    // (Firefox otherwise dims placeholders and would erode the proven ratio).
    const placeholderStyle = getComputedStyle(lightInput, '::placeholder')
    expect(placeholderStyle.color).toBe('rgb(75, 85, 99)')
    expect(placeholderStyle.opacity).toBe('1')
  },
}

// --------------------------------------------------------------------------
// A11Y: REQUIRED STATE CONVEYED PROGRAMMATICALLY (WCAG 1.3.1 / 3.3.2 / 4.1.2)
// --------------------------------------------------------------------------

/**
 * Regression guard for the top-level `required` prop. Historically PhoneNumber
 * only read `styles.required`, so a caller passing the ergonomic top-level
 * `required` (the norm every sibling Field exposes) had it silently dropped —
 * the field rendered with NO required indicator and NO `aria-required`, so the
 * required-ness was conveyed neither visually nor programmatically. The play fn
 * asserts the top-level prop now sets the native `required` attribute AND
 * `aria-required` on the input (WCAG 4.1.2), and that the visible indicator is
 * present too (so it is never color/asterisk-alone — WCAG 1.3.1).
 */
export const RequiredStateA11y: Story = {
  name: 'A11y: Required (top-level prop)',
  render: () => (
    <PhoneNumberFieldWithState
      label="Required Phone"
      placeholder="555-555-5555"
      required
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByPlaceholderText('555-555-5555')

    // Required conveyed programmatically: native `required` + `aria-required`.
    expect(input).toBeRequired()
    expect(input).toHaveAttribute('aria-required', 'true')

    // ...and visually, via FieldShell's required indicator next to the label
    // (default ' *') — so the state is never conveyed by attribute alone. The
    // label is linked to the input by htmlFor={input.id}.
    const label = canvasElement.querySelector(`label[for="${input.id}"]`)
    expect(label?.textContent).toContain('*')
  },
}

// --------------------------------------------------------------------------
// A11Y: DISABLED STATE CONVEYED PROGRAMMATICALLY (WCAG 1.3.1 / 4.1.2)
// --------------------------------------------------------------------------

/**
 * Regression guard for the top-level `disabled` prop. Like `required`, the
 * top-level `disabled` was previously dropped (only `styles.disabled` worked),
 * so `<PhoneNumberField disabled />` rendered a fully ENABLED, focusable field
 * — the DisabledStates showcase below was a non-functional demo. The play fn
 * asserts the native `disabled` attribute is set (removing the input from the
 * tab order) and that FieldShell marks the wrapper `aria-disabled` (WCAG
 * 4.1.2), so the state is exposed to assistive tech, not color-dimming alone.
 */
export const DisabledStateA11y: Story = {
  name: 'A11y: Disabled (top-level prop)',
  render: () => (
    <PhoneNumberFieldWithState
      label="Disabled Phone"
      initialValue="5551234567"
      disabled
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByDisplayValue('555-123-4567')

    // Native disabled removes it from the tab order and blocks input.
    expect(input).toBeDisabled()

    // FieldShell exposes the disabled state on the wrapper for assistive tech.
    const wrapper = canvasElement.querySelector('[data-component="FieldShell"]')
    expect(wrapper).toHaveAttribute('aria-disabled', 'true')
  },
}

// --------------------------------------------------------------------------
// A11Y: ACCESSIBLE NAME WITHOUT A VISIBLE LABEL (WCAG 4.1.2)
// --------------------------------------------------------------------------

/**
 * Regression guard for the `ariaLabel` prop. A caller that suppresses the
 * visible label (`label={null}` for a bare input in a toolbar / table cell)
 * would otherwise leave the input anonymous to screen readers — a placeholder
 * is not an accessible name. `ariaLabel` forwards `aria-label` so the input is
 * still named (WCAG 4.1.2), reachable via its accessible name.
 */
export const AriaLabelWhenLabelless: Story = {
  name: 'A11y: ariaLabel (no visible label)',
  render: () => (
    <PhoneNumberFieldWithState
      label={null}
      ariaLabel="Mobile phone"
      placeholder="555-555-5555"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // No visible <label> is rendered, but the input still has an accessible
    // name via aria-label — findable by its accessible name.
    const input = canvas.getByRole('textbox', { name: 'Mobile phone' })
    expect(input).toHaveAttribute('aria-label', 'Mobile phone')
  },
}

// --------------------------------------------------------------------------
// A11Y: ACCESSIBLE NAME VIA AN EXTERNAL ELEMENT (WCAG 4.1.2)
// --------------------------------------------------------------------------

/**
 * Regression guard for the `ariaLabelledby` prop. When a label-less field's
 * accessible name lives in a *separate visible element* (a shared column
 * header in a table, a heading above a group of inputs) rather than in the
 * `label` prop, `ariaLabelledby` forwards `aria-labelledby` so the input is
 * named by that element (WCAG 4.1.2) — the id-reference counterpart of
 * `ariaLabel`, and takes precedence over it. The play fn renders an external
 * `<span id>` naming element, passes its id, and asserts the input is
 * reachable by that accessible name with `aria-labelledby` wired to it.
 */
export const AriaLabelledbyExternalElement: Story = {
  name: 'A11y: ariaLabelledby (external naming element)',
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <span id="phone-external-label" style={{ color: '#111827' }}>
        Work phone
      </span>
      <PhoneNumberFieldWithState
        label={null}
        ariaLabelledby="phone-external-label"
        placeholder="555-555-5555"
        styles={{ theme: 'light' }}
      />
    </div>
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    // No visible <label> is rendered; the accessible name is computed from the
    // external element referenced by aria-labelledby — findable by that name.
    const input = canvas.getByRole('textbox', { name: 'Work phone' })
    expect(input).toHaveAttribute('aria-labelledby', 'phone-external-label')
  },
}

// --------------------------------------------------------------------------
// A11Y: REDUCED-MOTION GUARD (WCAG 2.3.3 Animation from Interactions)
// --------------------------------------------------------------------------

/**
 * Regression guard for the prefers-reduced-motion guard. The `.inputWrapper`
 * animates an `all` transition (which also animates the focus ring's
 * box-shadow); a `@media (prefers-reduced-motion: reduce)` block drops that
 * transition for users who opt out of motion (WCAG 2.3.3). The OS "reduce
 * motion" preference can't be toggled from a play fn, so rather than emulating
 * it this fn asserts the CSS rule itself exists: it reads the wrapper's hashed
 * CSS-module class, then walks the CSSOM for a
 * `@media (prefers-reduced-motion: reduce)` block that sets `transition: none`
 * on that class. Media rules are always present in `cssRules` regardless of
 * whether the query currently matches, so this pins the guard's existence —
 * deleting the media block fails the story.
 */
export const ReducedMotionGuard: Story = {
  name: 'A11y: reduced-motion guard',
  render: () => (
    <PhoneNumberFieldWithState
      label="Reduced motion"
      placeholder="555-555-5555"
      styles={{ theme: 'light' }}
    />
  ),
  globals: { backgrounds: { value: 'light' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByPlaceholderText('555-555-5555')
    // The input's direct parent is the .inputWrapper (prefix + input siblings);
    // grab its hashed CSS-module class(es) to match against the rule selector.
    const wrapper = input.parentElement as HTMLElement
    const wrapperClasses = Array.from(wrapper.classList)
    expect(wrapperClasses.length).toBeGreaterThan(0)

    // Walk the CSSOM for the reduced-motion block that zeroes the wrapper
    // transition.
    let zeroedUnderReducedMotion = false
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList | null = null
      try {
        rules = sheet.cssRules
      } catch {
        // Cross-origin stylesheet — cssRules throws; skip it.
        continue
      }
      if (!rules) continue
      for (const rule of Array.from(rules)) {
        if (
          !(rule instanceof CSSMediaRule) ||
          !/prefers-reduced-motion/.test(rule.media.mediaText) ||
          !/reduce/.test(rule.media.mediaText)
        ) {
          continue
        }
        for (const inner of Array.from(rule.cssRules)) {
          if (
            inner instanceof CSSStyleRule &&
            wrapperClasses.some(cls => inner.selectorText.includes(cls)) &&
            inner.style.transition === 'none'
          ) {
            zeroedUnderReducedMotion = true
          }
        }
      }
    }

    expect(zeroedUnderReducedMotion).toBe(true)
  },
}

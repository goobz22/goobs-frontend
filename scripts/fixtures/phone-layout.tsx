/** The surfaces scripts/test-phone-layout.ts measures; `?show=` picks one. */
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import Accordion from '../../src/components/Accordion'
import CustomButton from '../../src/components/Button'
import Card from '../../src/components/Card'
import ComplexTextEditor from '../../src/components/ComplexTextEditor'
import DataGrid from '../../src/components/DataGrid'
import type {
  ColumnDef,
  DatagridProps,
} from '../../src/components/DataGrid/types'
import DateField from '../../src/components/Field/Date/DateField'
import MultiSelectChip from '../../src/components/Field/Dropdown/MultiSelect'
import SearchableSimple from '../../src/components/Field/Dropdown/SearchableSimple'
import { InlineAddTask } from '../../src/components/ProjectBoard/forms/AddTask/inline'

const theme = { theme: 'light' as const }
const options = Array.from({ length: 30 }, (_, index) => ({
  _id: `o${index}`,
  value: `Option ${index}`,
}))
const columns: ColumnDef[] = Array.from({ length: 7 }, (_, index) => ({
  field: `f${index}`,
  headerName: `Field ${index}`,
  width: 160,
}))
const rows = ['a', 'b'].map(id => ({
  _id: id,
  ...Object.fromEntries(columns.map(({ field }) => [field, `${id} ${field}`])),
}))
const LONG =
  'A very long line of words that no phone is wide enough to show in one piece'

function Grid() {
  const props = { columns, rows, styles: theme } as unknown as DatagridProps
  return <DataGrid {...props} />
}
function Dates() {
  const [value, setValue] = useState<Date | null>(new Date(2025, 11, 10))
  const [reported, setReported] = useState<string[]>([])
  return (
    <>
      <DateField
        label="Due date"
        value={value}
        onChange={date => {
          setReported(all => [...all, date ? date.toDateString() : 'none'])
          setValue(date)
        }}
        styles={theme}
      />
      <output>{JSON.stringify(reported)}</output>
    </>
  )
}
const surfaces: Record<string, () => React.ReactElement> = {
  grid: Grid,
  dates: Dates,
  'new-task': () => (
    <InlineAddTask
      onAdd={() => {}}
      onCancel={() => {}}
      topics={[]}
      severityLevels={[]}
      statuses={[{ _id: 'open', status: 'Open' }]}
      subStatuses={[]}
      createdUserId="staff"
      companyId="company"
      customerId=""
      rawServices={[]}
      rawRegions={[]}
      teamMemberOptions={[{ _id: 'e1', firstName: 'Sam', lastName: 'Lee' }]}
      styles={theme}
    />
  ),
  cards: () => (
    <Card.Grid>
      <Card styles={theme}>
        <Card.Header>
          <Card.Title>{LONG}</Card.Title>
          <Card.HeaderActions>
            {['Publish this page', 'Edit this page', 'Delete this page'].map(
              text => (
                <CustomButton key={text} text={text} styles={theme} />
              )
            )}
          </Card.HeaderActions>
        </Card.Header>
      </Card>
    </Card.Grid>
  ),
  'narrow-card': () => (
    <div style={{ width: 280 }}>
      <Card styles={theme}>
        <Card.Header>
          <Card.Title>Warehouse pallet jack</Card.Title>
          <Card.HeaderActions>
            <CustomButton text="Publish" styles={theme} />
            <CustomButton text="Duplicate" styles={theme} />
          </Card.HeaderActions>
        </Card.Header>
      </Card>
    </div>
  ),
  accordion: () => (
    <Accordion summary={LONG} details="Details" styles={theme} />
  ),
  editor: () => (
    <ComplexTextEditor
      label="Notes"
      editorType="complex"
      value=""
      onChange={() => {}}
      styles={theme}
    />
  ),
  menus: () => (
    <div style={{ paddingTop: 'calc(100vh - 120px)' }}>
      <SearchableSimple
        label="Low picker"
        options={options}
        value=""
        onChange={() => {}}
        styles={theme}
      />
      <MultiSelectChip
        label="Low chips"
        options={options}
        value={[]}
        onChange={() => {}}
        styles={theme}
      />
    </div>
  ),
}

/**
 * Draws the surface the address asks for. A call, not a side effect of the
 * import: package.json declares only the CSS to have side effects, so a bundler
 * drops a bare import of this file.
 */
export function drawPhoneSurface(): void {
  const name = new URLSearchParams(location.search).get('show') ?? ''
  const Surface = surfaces[name]
  const host = document.getElementById('root')
  if (!Surface || !host) throw new Error('No such surface: ' + name)
  document.body.style.margin = '0'
  createRoot(host).render(<Surface />)
}

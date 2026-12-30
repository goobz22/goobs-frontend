# Task edit identity and completion

W-1970 / ThothOS #1218. Staff task detail and board editors must preserve stored
status/sub-status IDs independently of labels and catalog order. Two parents may
each have a child named Ready. A title-only edit or Cancel must retain the actual
stored pair. Legacy label-only inputs resolve a child within the selected parent;
ambiguous or invalid explicit selections must not choose another record.

The editor must await the host edit promise, prevent repeated saves/cancellation
while pending, retain the draft and display a refusal, and close only after a
successful save. Case-history success messages follow successful persistence.
A customer with write access edits only the title and description, so a host
whose `onEdit` serves customers must accept and authorize those two. Host
server validation and authorization remain required and are not established by
library tests.

## Writes never guess, and a save shows only what it wrote

- Every `onEdit` payload is a partial update; the host keeps every key it
  leaves out. It is typed (`InlineShowTaskEdit`, every key optional; the
  board adds `_id`), so a host that reads a key the form never sends does
  not compile. A sidebar Save sends only the fields the user changed (a field
  put back to its stored value is not changed), plus
  each one holding the form's own write the host has not shown yet (a host
  that fills a left-out key from a lagging copy would undo it)
  (`fieldsForWrite`). The exception is a new status whose sub-status is left to
  the host: only the Save that picks it sends it. An untouched field is never written: neither a value
  the props have not refreshed, which would undo a change made elsewhere, nor
  a guess from labels. Title and description are edited in the Details tab
  beside the sidebar fields, by staff and by a customer with write access (who
  has no other field editor), and are sent trimmed; blanking
  either is refused with its draft kept, and spaces alone are no change.
  Each one sent comes with the words it was typed over in `replacesText`, which
  a refresh or a refused Save leaves as they were. Compare them with the stored
  text at the write, not with a copy that may lag, to refuse an edit that would
  undo someone else's, and accept a text that is stored already: its first save
  landed and the answer was lost. It is no field of the task: leave it out of the write.
  A Save with nothing to write makes no write at all (an empty
  payload would still reach a host, as `{ _id }` on the board). The Resolution and notes Saves follow the
  same rule: unchanged, they close the editor with no write and no history
  entry. Re-picking the option a dropdown already holds (the current status)
  is no change either: the Dropdown reports nothing, so the sub-status stays.
  A status picked away and back brings back its stored sub-status: the pair
  is where it was, so nothing is written.
  A knowledge-base link
  over an article list that is a guess (a title that names several
  articles) is refused with a message, because the link rewrites that list;
  a title that names no article is dropped and recorded, as by the sidebar
  Save. A topic or article list built from a label
  that names several catalog rows holds every such row, so a sidebar Save
  that changed it is refused too, with its draft kept: saving it would add
  rows the task may not have. (A label that names no row is left out of the
  list; the editor shows the list a change writes, and a Save that sends the
  list records the label's removal: the topic entry's previous value keeps
  the host's labels, and each such article title gets its own "Removed"
  entry.) A knowledge-base link sends only
  `{ articleIds }`: no other field rides along, so props the host has not
  refreshed are never written back over a change made elsewhere (a host
  keeps every key a payload leaves out).
- A `statusId` without a `substatusId` is the one exception: the user picked a
  new status and left its sub-status at "Default for this status", so the
  stored sub-status belongs to the old status. The host picks the new status's
  own, or clears it. `substatusId: ''` is the user's choice of none.
- Only fields the user changed become the form's own writes
  (`useEditableField.commit`). An untouched field keeps following the host,
  so a value left out of a write is never displayed as saved. A host value
  that is one of the form's own writes coming back is the host catching up:
  writes made after it stay shown and stored. That holds when the later write
  put the field back to the host's value (link, then unlink, before the host
  shows the link): the link's late refresh is catch-up, and the article stays
  unlinked. A write the host already shows is never re-sent as the form's
  own. Only a value that is not one of
  them (someone else's edit, an optimistic or normalised value) is newer: it
  replaces the form's write and wins over a write still pending.
- An own write that cleared a field shows as cleared ("Not set", for
  Queue, Region and Status alike), never the host's previous label. Case history names a cleared value "None" and an id
  the catalog cannot name "Unknown"; a previous value from the host that the
  catalog cannot name (a topic list included) keeps the host's labels.
- Every write (task edit, knowledge-base link, resolution, notes, meetings)
  runs through `useWriteBoundary`, keyed to the record it started on:
  single-flight per record (synchronously, two clicks in one turn write
  once), one refusal message per record, and post-write effects that know
  whether the form has moved to another record. Editors are read-only while
  their write is pending. Surfaces that write the same task (edit Save, KB
  link, resolution Save) share one `useWriteLock`, so a write from any of
  them blocks the others, but each keeps its own refusal: closing one editor
  never hides another's. The sidebar Save's refusal is in the always-mounted
  banner; the KB link's sits with its article and the resolution's with the
  resolution, so neither shows over another tab without its context.
- Case history records every field a sidebar Save changed, articles
  included (one entry per article linked or unlinked, the same entries the
  Knowledgebase tab writes). Comment posts and comment edits take a per-task
  lock too, so a comment still posting never blocks another task's.
- A stored sub-status id counts only under its own parent; a stale pair
  falls back to the label, and is left out of a write when nothing
  identifies it. A stored queue or region id the catalog no longer has is
  offered in the editor under the host's name, so the editor shows what the
  sidebar shows; the id stays the field's value. A status or sub-status that does
  not resolve (a deleted status, a stale child, a label that names no row or
  several) holds the host's label the same way, so clearing it is a change;
  the held child is offered under its stored parent only, and the sub-status
  is read-only while the parent is only a label (a change there would name no
  parent). A saved pick between same-named statuses is not re-sent.
- Assigned To holds the member's id (`teamMemberId`, forwarded by the board;
  else the one member with the stored name), never the name: two members
  can share one. A change writes `teamMemberId` with the member's name
  (`teamMember`) for a host that stores names. A label-only Queue, Region or
  Assigned To whose label names several rows, or none (a member since
  removed), holds the label itself, offered under that name: the editor
  shows what the sidebar shows, picking any row or none is a change, and an
  untouched Save writes nothing. Such a host names a pick between same-named
  rows by that same label before and after the write, so the label is all it
  can show: the write counts as shown (`useEditableField`'s `shows`), a
  later Save leaves the field out, and the editor holds the label again, so
  picking the same row once more is a change.
- A task switch forgets the messages the user already saw for the task it
  leaves (its editors and drafts are reset); a refusal that lands after the
  switch is kept and shown on return. A refused comment post or comment edit
  comes back with its text too (the post in its own section, the edit with
  its editor open), since the switch reset the draft it would show in.
- External comments and internal notes each keep their own draft: text
  typed as an internal note never shows in the public composer, and a note
  refused after the user switched to External stays in Internal, with a
  message that names its section.
- A meeting write belongs to the scheduling view it started from: landing
  after the user moved on, it neither resets nor leaves what they have open.
  The meeting forms are read-only while one is pending. No editor (sidebar,
  notes, resolution) opens while its own write is pending.
- Per-task UI state follows the task: a host that keeps the form mounted and
  switches records gets every editor closed and the last task's drafts,
  selections and searches dropped. The resolution is a record field too:
  optional stored props (`resolutionReason`, `resolutionPrevention`,
  `resolutionRecurring`, `resolutionWriteup`, the `onEdit` keys), a draft
  that Cancel drops, and a save that shows exactly what it sent. Its
  dropdowns save each option's code (`technical`) and the saved view and
  case history name it ("Technical Issue"); a stored value that is no code is
  shown as it is.

`scripts/lint-task-status-identity.ts` enumerates actual child-label find/filter
predicates and requires parent scoping. Its selftest has both planted and clean
controls. The ProjectBoard production scope also requires every immediate one-payload
host `onEdit` call to return or await its promise. The private board card's two-string
local-column reducer has a separate void contract. Returned callbacks can still be ignored by a
caller: the real component's pending/refusal tests establish that the shared
completion boundary actually awaits the callback. The scanner cannot resolve
aliases or arbitrary cross-statement data flow, and
does not establish server/browser persistence. Mounted and browser controls must
exercise the real components, duplicate-name catalogs in both orders, pending,
refusal, retry, Cancel and background catalog refresh. ThothOS must consume a
reviewed, built and published package before its full acceptance can pass.

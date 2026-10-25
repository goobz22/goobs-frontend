# Task edit identity and completion

W-1970 / ThothOS #1218. Staff task detail and board editors must preserve stored
status/sub-status IDs independently of labels and catalog order. Two parents may
each have a child named Ready. A title-only edit or Cancel must retain the actual
stored pair. Legacy label-only inputs resolve a child within the selected parent;
ambiguous or invalid explicit selections must not choose another record.

The editor must await the host edit promise, prevent repeated saves/cancellation
while pending, retain the draft and display a refusal, and close only after a
successful save. Case-history success messages follow successful persistence.
Customer saves retain their title/description-only payload. Host server validation
and authorization remain required and are not established by library tests.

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

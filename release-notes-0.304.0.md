An app now downloads only the components it draws, and the library faults ThothOS had been working around are fixed here. Landed through #92, which includes the commit of #90.

**Checks on `07930121` (tree identical to the tagged `97c110ad`):** the production dependency audit, typecheck, `lint:all` with 563 unit tests, build, package and bundle-budget checks pass, and the `gates` check on #92 passes with the browser suite: every story play, plus forms, severity, attribution, reply drafts, security, contrast and the new phone layouts. `npm publish` runs `prepublishOnly` again first. This release does not publish to npm by itself.

## One file per component
- The ES build is one file per source module instead of one file for everything. A button is 2.7 KB gzip, a card 6.6 KB, a text field 7.4 KB. The bundle budget now holds what single components cost.
- `'use client'` is on every file but the index. The packages under `dependencies` stay imports instead of being copied in.
- Imports do not change: `import { X } from 'goobs-frontend'`. The UMD file and the stylesheet are still one file each, and the UMD file runs from a script tag without a `process` global.

## Breaking
- **SaveButton** requires `outcome`, so type checking points at each button that does not say how its save ended. Leave the value `undefined` until the save ends, then set `'success'` or `'error'`.

## Changes an app can see
- **DataGrid:** no "0 select" with nothing selected; a phone card's expand button sits in a gridcell (#91); columns resize by touch, and a cancelled resize puts the width back.
- **DateField, DateRange:** a half-typed year stays in the field and is not reported; the finished date is reported once. A year of two digits is the year it means ("26" is 2026) when the field is left, except 00 to 09, 19 and 20. A range may start and end on one day.
- **Dates held as text** ("2026-12-10") show as that day in every time zone, in a form and in the grid's editors, and are stored as a plain day again. Any other row, an empty one too, gets an instant as before.
- **Months** from the phone add card are saved as `MM/YY`, as every other grid editor saves them.
- **ConfirmationCodeInput, QRCode:** no verdict on a code before it is complete and checked; `isValid` may be left out.
- **Card:** the header's buttons sit at the right edge, and move below the title in a card too narrow for both.
- **ComplexTextEditor:** takes `required` and `error`; bound by `name` it takes both from the form.
- **Form:** a nested field such as `items.0.name` is marked required when its schema says so.
- **New task form:** stacks on a phone, marks each empty required field and goes to the first one, and offers staff an assignee.
- **Task details:** staff, and a customer with write access, edit the title and description. Those are the only fields Edit opens for a customer, who had none before. `onEdit` can carry `title` and `description`.
- Cards, accordions, dropdown menus, the editor's mode switch and search hints stay inside a phone's width.

## Upgrading
1. Pass `outcome` to every `SaveButton`.
2. A changed status now reaches `onEdit` without `substatusId` until the user picks one. Apply the new status's own sub-status, or clear the old one. The blank choice still sends `''`.
3. Handle `title` and `description` in `onEdit`, or the user's edit is not saved.
4. A host that reads `MM/YY` month columns needs no change; one that read a whole day from the phone add card does.

Known and unchanged from 0.303.0: a row that holds midnight UTC opens on the day before in the table's date editor west of Greenwich, and Enter and Escape do nothing in that editor.

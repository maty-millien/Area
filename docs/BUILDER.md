# Workflow builder

The web builder edits one workflow as a list of steps: the trigger, the reactions below it, and an optional condition that opens two columns. This document explains how the builder keeps a workflow valid, how it stays usable with a keyboard and a screen reader, which options we rejected, and the evidence we have. It is web only: on Android, `workflows/new` and `workflows/[id]/edit` redirect to the workflow list, and no screen links to them.

## A workflow that can't take a forbidden shape

The subject forbids a second condition, a nested condition and branches that merge. [ADR 0001](adr/0001-WORKFLOW-ENGINE.md) already makes the stored graph unable to hold those shapes. The builder keeps the same property while the user edits, so there is no "invalid structure" state to detect or explain.

**The draft has no slot for what is forbidden.** [`builder/graph.ts`](../app/src/builder/graph.ts) holds the workflow being edited as a `Draft`: a name, a trigger, a list of steps, and `condition: DraftCondition | null` with its `ifTrue` and `ifFalse` lists. A branch holds reactions only, so a condition inside a branch can't be written, and two lists can't point to the same node.

**Every operation returns a valid draft.** The screen changes the draft only through pure functions:

- `addReaction` inserts into a list and returns `null` for a branch while there is no condition.
- `addCondition` does nothing when a condition exists, and the screen hides its button then.
- `removeCondition` removes both branches with it.
- `moveReaction` moves a reaction within its own list only, so a step never enters a branch or jumps from one branch to the other by being moved.
- `setReactionType` and `setTrigger` drop the parameters of the old type.

**Ids are never reused.** New nodes are `node_N`, and `nextNumber` only grows, also past the ids of a loaded workflow. A reference to a removed node therefore can't silently point to a new one.

**What the structure doesn't settle is checked like the server checks it.** A draft can still have an empty name, a missing required field or a reference to a node that runs later. [`builder/check.ts`](../app/src/builder/check.ts) mirrors the rules of the server's `validate.ts`, so the builder shows these problems before saving. The server stays the authority: a 422 from it is read by [`builder/errors.ts`](../app/src/builder/errors.ts) and shown in the same place.

**Earlier values only.** The key picker offers the trigger's keys, then those of the steps above, then those of earlier nodes in the same branch ([`builder/scope.ts`](../app/src/builder/scope.ts)). The other branch and later steps are never offered, which matches the server's "not before" rule. Only keys that `about.json` declares are offered.

**Nothing about the catalog is hard-coded.** Forms come from each node type's JSON Schema in `about.json` ([`builder/schema-form.ts`](../app/src/builder/schema-form.ts)). Field values are kept as the text the user typed and converted to the schema's types only when checking, so a half-typed number is never lost. Names and descriptions are translated with client keys (`catalog.<id>.name`, …) that fall back to the server's English text, so a new Action shows up in the builder with no client change (ENG-EXT).

## Keyboard and screen reader

Everything is plain React Native (`View`, `Pressable`, `TextInput`) rendered by react-native-web. Since that renders `<div>` elements unless told otherwise, each component declares its role and name.

**Reading order is workflow order.** The page reads top to bottom: name, steps, condition, "If true" column, "If false" column, Save. The steps are a `list` of `listitem`s, each step has a level 3 heading ("Step 1 · Post a message in a channel"), and each branch is a `group` named by its heading. Below 900 px wide the two columns stack, so nothing scrolls sideways (WCAG 1.4.10).

**Moving uses buttons, not dragging.** Each reaction has "Move up", "Move down" and "Remove" buttons whose names include the step ("Move up If true, step 1"). The buttons at the ends of a list are disabled.

**Choosing from a list.** The type selector and the value picker share one listbox ([`components/listbox.tsx`](../app/src/components/listbox.tsx), logic in [`lib/listbox.ts`](../app/src/lib/listbox.ts)) following the WAI-ARIA listbox pattern: arrows, Home, End, typing to jump, Enter or Space to choose, Escape or Tab to close, and focus back on the button. Options are grouped by service or by step. The roving `tabIndex` is set on the web only, since `tabIndex={-1}` hides an element from TalkBack.

**Inserting a value.** "Insert a value" next to a text field opens the earlier keys and inserts `{{ node.key }}` at the cursor, replacing any selection, then gives focus back to the field with the cursor after the insertion. Typing the reference by hand also works.

**Focus never gets lost.** The builder records where focus must go after each change and applies it once the screen has rendered:

| Action             | Focus goes to                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------- |
| Add a step         | the new step's type selector                                                                               |
| Move a step        | the same button, or the other move button at an end                                                        |
| Remove a step      | the type selector of the next step in the same list, else of the previous one, else that list's "Add step" |
| Add a condition    | the value to compare                                                                                       |
| Remove a condition | "Add a condition"                                                                                          |
| Save with problems | the first link of the problem summary                                                                      |

**Changes are announced.** "Step 1 added", "Moved to position 1 of 2", "Condition added", "Changes saved" are spoken through an `aria-live` region on the web ([`components/announcer.tsx`](../app/src/components/announcer.tsx)) and `announceForAccessibility` on Android.

**Removing what others use asks first.** Removing a step whose keys other fields reference, or a condition with non-empty branches, shows a confirmation in place, with focus on "Cancel". Staying in the page avoids a modal and its focus trap.

**Problems after the first save, then live.** Problems are not shown while the user fills in a new workflow. On the first save, a summary with `role="alert"` lists them, each as a link that moves focus to its field. Each invalid field has `aria-invalid`, and `aria-describedby` points to its hint and its error. After that first save, problems update as the user types.

## Rejected options

| Option                                               | Why we rejected it                                                                                                                                    | What it would have changed                                                                                          |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| React Flow canvas                                    | A DOM library that doesn't run in React Native, and a canvas of nodes is hard to make keyboard and screen reader friendly ([PROJECT.md](PROJECT.md)). | Free-form graphs, so the client would need to reject cycles and merging branches instead of making them impossible. |
| Drag and drop to reorder                             | Not usable with a keyboard or by voice, and WCAG 2.5.7 asks for a single-pointer alternative anyway.                                                  | Nicer with a mouse. The move buttons would still be needed.                                                         |
| A generic tree editor                                | The model allows one condition at the end of the main list. A tree would offer shapes the server refuses.                                             | Supporting nested conditions later would be easier, but the subject forbids them.                                   |
| Validating only on the server                        | The user would find each problem one save at a time, with no link to the field.                                                                       | One copy of the rules instead of two. We pay for the second copy with parity tests that run the server's code.      |
| Showing problems while the user types from the start | An empty new workflow would read as a list of errors, and a screen reader would announce each one.                                                    | Earlier feedback, more noise.                                                                                       |
| Typing references by hand only                       | The user would have to know node ids and key names.                                                                                                   | No picker to build. Typing still works for those who prefer it.                                                     |
| Catalog text from the server only                    | `about.json` is in English, and the app must be fully French.                                                                                         | No `catalog.*` keys to maintain. The fallback keeps new nodes working without them.                                 |
| A native `<select>` through a picker package         | A new dependency, and the value picker needs a popup listbox anyway, so one component serves both.                                                    | Native keyboard handling for free, but two different components.                                                    |

## Evidence

Collected on 2026-12-14 on branch `feat/web-builder`.

**Tests** (in `app/tests/builder/`, run by `bun run ci`):

- `graph.test.ts` includes a seeded random test: 200 runs of 40 random edits (add, remove, move, add or remove the condition, change the trigger). After each run the checked graph has unique, well-formed ids, the trigger id `trigger`, and no keys beyond `trigger`, `steps` and `condition`.
- `check.test.ts` runs 16 drafts through both `checkDraft` and the server's own `validateGraph`, and expects the same verdict.
- `references.test.ts` reads 16 samples with both the client's and the server's reference parser.
- `scope.test.ts` checks that the other branch and later steps are never offered.
- Mutation checks: widening the scope to the other branch fails 3 tests; reusing a removed id fails 4.

**Browser** (Chrome, keyboard only, French):

- A workflow with a condition and one step in a branch was built, saved and reopened without touching the mouse. The stored graph matched what was built.
- Moving a mail above the step whose output it uses shows the "runs later" problem; moving it back clears it.
- Each summary link moves focus to its field, Enter included.
- The accessible name of every control was checked in the DOM, `aria-labelledby` included.
- axe-core (WCAG 2.2 A and AA plus best practices) found no violation on the builder as loaded, with the value picker open, and with a removal confirmation shown.

**Android** (emulator, API 35, Expo Go): the workflow list has no "New workflow" button, the workflow screen has no "Edit" button, and opening `/workflows/new` or `/workflows/<id>/edit` by deep link lands on the list.

**Not yet done:** a pass with VoiceOver. axe and the DOM check cover names, roles and states, not what a screen reader actually says or in which order.

## Known limits

- Each text field adds a tab stop for its "Insert a value" button, which makes long forms slower to cross.
- Text parameters are single-line fields, so a long mail body is hard to read while editing.
- Leaving the page drops unsaved changes without a warning.
- There is no undo. Removing something that others use asks for confirmation instead.
- Workflows can't be deleted from the builder yet: the server route exists, the button doesn't.
- The client copy of the server's rules can drift. The parity tests catch a drift in the cases they cover, not in a new rule added only on the server.

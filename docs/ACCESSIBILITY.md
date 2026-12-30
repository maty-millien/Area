# Accessibility audit

Target: WCAG 2.2 AA on the web client and the Android client. This report says what we measured, with which tool, on which screens, what we fixed and what we left. It grows with each part of [#23](https://github.com/maty-millien/Area/issues/23); the parts not done yet are listed under [Left to check](#left-to-check).

## Method

| Check              | Tool                                          | Covers                                                                         | State                                                   |
| ------------------ | --------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Automated scan     | axe-core 4.14 in Playwright 1.66, on Chromium | Names, roles, contrast, landmarks, headings, 24 px targets on the web build    | Every screen, on every pull request                     |
| Keyboard           | Playwright and by hand                        | Order, focus after a change, no trap                                           | Inbox, sign-in forms and builder, on every pull request |
| Screen reader, web | VoiceOver                                     | What is actually said, and in which order                                      | [#58](https://github.com/maty-millien/Area/issues/58)   |
| Languages          | Playwright                                    | Main flow in English and French, from sign-up to a saved workflow              | Web, on every pull request                              |
| Android            | Emulator, TalkBack                            | Touch targets, 200% text, rotation, and the server screen, which the web lacks | [#60](https://github.com/maty-millien/Area/issues/60)   |

Both clients share the same screens, so a fix found on the web usually fixes Android too. axe can't run on Android and can't judge whether a name makes sense, which is why the other checks exist.

### Run the scan

```sh
cd app && bunx playwright install --only-shell chromium && cd ..
bun run accessibility
```

It needs Docker for a temporary PostgreSQL. It starts the real server, fills it with the demo data of `bun run dev`, bundles the app for every platform and scans the web build. The rules are WCAG 2.0, 2.1 and 2.2 at levels A and AA, plus axe's best practices, because react-native-web gives no landmark or heading by itself. Any violation fails the pull request, and so does an ARIA attribute that the element's role forbids, which axe only reports for review: screen readers may skip such a label.

The same run checks the keyboard on the inbox and the forms: Space checks a task, the focus moves to the next item after a removal and the change is announced, and a refused form puts the focus on the field at fault. It also builds a whole workflow without the mouse ([The builder](#the-builder)).

## Screens

Each state is scanned at desktop and mobile widths, in light and dark: 112 scans. The main flow adds 88, half of them in French ([Languages](#languages)).

| Screen                       | Scanned state                                                                                                                  | First scan                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Sign in, sign up             | Empty form                                                                                                                     | 12-17: no violation                                    |
| Sign in                      | A missing field, wrong password                                                                                                | 12-21: button text contrast while hovered              |
| Email confirmation           | Code sent, wrong code                                                                                                          | 12-21: no violation                                    |
| Workflows                    | Four workflows, none                                                                                                           | 12-17: no violation                                    |
| Workflow detail              | Condition, two branches, a failed run, no run yet                                                                              | 12-17: no violation                                    |
| Run detail                   | One succeeded, one failed                                                                                                      | 12-17: no violation                                    |
| Inbox                        | Tasks and notifications, empty                                                                                                 | 12-17: no violation                                    |
| Settings                     | No service connected                                                                                                           | 12-17: no violation                                    |
| New workflow                 | Template gallery, a template under the mouse, a template form, choosing the trigger, problems to fix                           | 12-30: contrast of "No account needed" under the mouse |
| Edit workflow                | Every step closed, just created, values for a field and for the condition, both removal warnings, leaving with unsaved changes | 12-26: contrast of the open "Value" button             |
| Server address, Android only | Not scanned, checked by hand in #60                                                                                            |                                                        |

One result is set aside in [`screens.ts`](../app/tests/accessibility/screens.ts): axe reads the inbox link as "Inbox9" and doesn't find that in its name, "Inbox, 9 waiting". The name starts with the visible label, which is what WCAG 2.5.3 asks, so we kept it.

Three labels that axe couldn't measure, because something overlaps them, were checked by hand: the muted and body text of the theme stay at 5.82:1 or more on every surface behind them (page, card, field), in light and dark.

## The builder

The web builder is the hardest screen to use without a mouse or without seeing it: it edits a structure, not a form. It answers both needs with the same choice, a list of steps instead of a canvas.

**The structure can't become invalid.** The subject forbids a second condition, a nested one, and branches that merge. The draft being edited ([`graph.ts`](../app/src/features/builder/graph.ts)) has the shape of [ADR 0001](adr/0001-WORKFLOW-ENGINE.md): a trigger, a list of steps, and one optional condition with two lists. There is no place to write a forbidden shape, so there is no such error to explain to anyone. A step moves within its own list only. The value picker offers the trigger and the steps that run before, never the other branch. What is left to check, such as an empty field, uses the same rules as the server ([`shared/graph.ts`](../shared/graph.ts)).

**Reading order is workflow order.** Name, trigger, steps, condition, "If yes", "If no". Steps are items of a list, each with its heading, and each branch is a group with its name. Below 900 px the two branches stack.

**Every change has a button.** Steps move with "Move up" and "Move down", whose names include the step. The lists of types and values follow the ARIA listbox pattern: arrows, Home, End, a letter to jump, Enter or Space to choose, Escape to close.

**The focus follows the change, and the change is announced.**

| Action                     | The focus goes to                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------- |
| Add a step                 | The list of types of the new step                                                      |
| Choose a type              | Its first field                                                                        |
| Insert a value             | Back to the field, after the value                                                     |
| Move a step                | The same button, or the other one at the end of the list                               |
| Remove a step              | The next step of the list, else the previous one, else "Add a step"                    |
| Add a condition            | The value to compare                                                                   |
| Remove what is used        | "Cancel", in a warning shown in the page                                               |
| Save with problems         | The first link of the list of problems. Each link opens its step and goes to the field |
| Leave with unsaved changes | "Keep editing", in a dialog. Staying gives the focus back to where it was              |
| Create the workflow        | The same button, now named Save                                                        |

**Leaving asks first when something isn't saved.** Cancel, a link of the navigation and the browser's back button open a dialog that keeps the focus inside, and Escape means "Keep editing". Closing or reloading the tab shows the browser's own warning. Nothing is asked without changes or after a save ([`leave-guard.tsx`](../app/src/features/builder/leave-guard.tsx)).

**Rejected options.**

| Option                         | Why not                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A canvas of nodes (React Flow) | It only runs in a browser, and its free links would allow loops and merging branches, to be refused afterwards instead of being impossible |
| Drag and drop                  | It needs a mouse, and WCAG 2.5.7 asks for another way anyway. The buttons are that way                                                     |
| Problems shown from the start  | A new workflow would open on a list of errors, read aloud one by one. They appear at the first save, then follow the typing                |

**Evidence.** One test builds a workflow with a trigger, a step that uses its value, a condition and a step in each branch, forgets a field, follows the link to fix it and saves, all with Tab, arrows, Enter and typing. It fails if Tab or the arrows can't reach a control it needs. Another moves and removes a step and checks the focus and the announcement. Others leave a changed workflow by each way out, stay, leave and save. In `graph.test.ts`, 200 runs of 40 random edits always leave a workflow the server can store.

**Limits.** Each text field adds a Tab stop for its "Value" button. There is no undo. After a reload, the router forgets the pages visited before it, so a second press on back shows the browser's own warning instead of our dialog.

## Languages

The subject asks for two languages from registration to the creation of an AREA. The app speaks English and French, and starts in the language of the browser or the phone, or in English when it is neither.

**The language can be chosen before signing in.** The choice sits above the form on sign-in, sign-up and the email confirmation, so it comes first with the keyboard, before anything that needs reading. It is the same control as in the settings, kept on the device. Each name is written in its own language and marked with it (WCAG 3.1.2), so a screen reader reads "Français" with a French voice on the web.

**Evidence.** [`languages.ts`](../app/tests/accessibility/languages.ts) follows the flow once in each language, starting from a browser set to the other one: choose the language, reload, sign up with a malformed email and then a valid one, enter the code the server sent, open the lists of Actions and REActions, apply a template and save it. Each step is scanned with axe and checks the `lang` of the page. The test then compares every text and label met in the two runs. The texts found in both must be exactly a short list of names and of words spelled the same, such as "Workflows". This catches a text written in the code and a service the catalogue has no translation for, not only a missing key, which `locales.test.ts` already refuses.

**Limits.** The comparison can't judge a translation, nor see a text left in one language on a screen outside the flow. Names typed by the user stay as typed. The confirmation email is written in both languages, because the server doesn't know which one was chosen. Android shares these screens but has no builder, and is checked by hand in #60.

## Fixed

| Finding                                                                                                         | WCAG         | Fix                                                                                                            |
| --------------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------- |
| Dates in the inbox and on a run, and the account email, had a label on plain text that hid the visible text     | 4.1.2        | The label is gone, screen readers read what is shown                                                           |
| Space didn't check an inbox task, only Enter did                                                                | 2.1.1        | The task handles Space like the switches do                                                                    |
| Removing an inbox item lost the focus and announced nothing                                                     | 2.4.3, 4.1.3 | The focus moves to the next item, or to Refresh when none is left, and the removal is announced                |
| A refused form showed its error but left the focus on the button                                                | 3.3.1        | The focus moves to the field at fault, on sign-in, sign-up, the email confirmation code and the server address |
| A primary button under the mouse or waiting for the server faded its text to 3.79:1                             | 1.4.3        | Only a disabled or pressed button fades now                                                                    |
| The "Value" button of a builder field fell to 4.08:1 in light under the mouse or while its list is open         | 1.4.3        | Its text takes the main text color in those states, 14.36:1                                                    |
| Creating a workflow opened its edit page with the focus nowhere                                                 | 2.4.3        | The focus stays on the same button, now named Save                                                             |
| Leaving a template form lost the focus, and its Cancel button had the same name as the one that leaves the page | 2.4.3, 2.4.6 | The focus goes back to the template's card, and the button says "Back to templates"                            |
| A step saved without a type showed its error next to the list of types, without tying them                      | 1.3.1, 3.3.1 | The list is marked invalid and described by the error                                                          |
| The language could only be chosen after signing in                                                              |              | The choice is on every screen before the session too                                                           |
| "Français" and "English" were read with the voice of the page's language                                        | 3.1.2        | Each name carries its own language on the web                                                                  |
| A malformed email at sign-up showed the server's English message, away from the field                           | 3.3.1        | The error is translated and tied to the email, which takes the focus                                           |
| An unexpected sign-in error, or too many attempts, showed the server's message in English                       | 3.1.2        | Every error of these screens is translated                                                                     |
| Signing in or up without a network left the button disabled and said nothing                                    | 3.3.1        | The error is shown and the button can be pressed again                                                         |
| "No account needed" on a template card fell to 4.09:1 in light under the mouse                                  | 1.4.3        | Its text takes the main text color while hovered, 14.36:1                                                      |

The announcer the builder used now serves the whole app, so any screen can say what changed.

## Found, not fixed yet

| Finding                               | WCAG  | Fixed in |
| ------------------------------------- | ----- | -------- |
| The Android app is locked in portrait | 1.3.4 | #60      |

## Left as is

| Finding                                                                                             | WCAG   | Why                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The fill of a field is 1.27:1 against its card, in light and dark, below 3:1                        | 1.4.11 | We keep the flat design. Every field has a visible label, a focus ring above 3:1, and a red ring with a written message when invalid, so the fill is never the only sign. Someone with low vision may still miss where an empty field starts. |
| The track of a switch that is off is 1.47:1 against its card in light and 1.61:1 in dark, below 3:1 | 1.4.11 | Same reason. "On" or "Off" is written next to every switch, so its state never depends on the color.                                                                                                                                          |
| The exact time of a run shows only when the mouse is over its relative time                         | 2.1.1  | The relative time, read by everyone, is enough to follow the runs. The exact time is a convenience for the mouse.                                                                                                                             |
| The message a service or the engine gives for a failed run is in English                            | 3.1.2  | It is outside the main flow and comes from the server as text, often written by the other service. On its page, a failed run is also explained in the chosen language.                                                                        |

## Left to check

- The builder with VoiceOver (#58).
- Where the focus goes after a removal or a refused form on Android, where moving the focus doesn't move TalkBack (#60).
- Everything marked #58 and #60 in the method table.

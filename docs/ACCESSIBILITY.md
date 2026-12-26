# Accessibility audit

Target: WCAG 2.2 AA on the web client and the Android client. This report says what we measured, with which tool, on which screens, what we fixed and what we left. It grows with each part of [#23](https://github.com/maty-millien/Area/issues/23); the parts not done yet are listed under [Left to check](#left-to-check).

## Method

| Check              | Tool                                          | Covers                                                                         | State                                                                                                           |
| ------------------ | --------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Automated scan     | axe-core 4.14 in Playwright 1.66, on Chromium | Names, roles, contrast, landmarks, headings, 24 px targets on the web build    | Every screen, on every pull request                                                                             |
| Keyboard           | Playwright and by hand                        | Order, focus after a change, no trap                                           | Inbox and sign-in forms on every pull request, builder in [#58](https://github.com/maty-millien/Area/issues/58) |
| Screen reader, web | VoiceOver                                     | What is actually said, and in which order                                      | [#58](https://github.com/maty-millien/Area/issues/58)                                                           |
| Languages          | Playwright                                    | Main flow in English and French, from sign-up to a saved workflow              | [#59](https://github.com/maty-millien/Area/issues/59)                                                           |
| Android            | Emulator, TalkBack                            | Touch targets, 200% text, rotation, and the server screen, which the web lacks | [#60](https://github.com/maty-millien/Area/issues/60)                                                           |

Both clients share the same screens, so a fix found on the web usually fixes Android too. axe can't run on Android and can't judge whether a name makes sense, which is why the other checks exist.

### Run the scan

```sh
cd app && bunx playwright install --only-shell chromium && cd ..
bun run accessibility
```

It needs Docker for a temporary PostgreSQL. It starts the real server, fills it with the demo data of `bun run dev`, bundles the app for every platform and scans the web build. The rules are WCAG 2.0, 2.1 and 2.2 at levels A and AA, plus axe's best practices, because react-native-web gives no landmark or heading by itself. Any violation fails the pull request, and so does an ARIA attribute that the element's role forbids, which axe only reports for review: screen readers may skip such a label.

The same run checks the keyboard on the inbox and the forms: Space checks a task, the focus moves to the next item after a removal and the change is announced, and a refused form puts the focus on the field at fault.

## Screens

Each state is scanned at desktop and mobile widths, in light and dark: 68 scans.

| Screen                       | Scanned state                                     | First scan                                |
| ---------------------------- | ------------------------------------------------- | ----------------------------------------- |
| Sign in, sign up             | Empty form                                        | 12-17: no violation                       |
| Sign in                      | A missing field, wrong password                   | 12-21: button text contrast while hovered |
| Email confirmation           | Code sent, wrong code                             | 12-21: no violation                       |
| Workflows                    | Four workflows, none                              | 12-17: no violation                       |
| Workflow detail              | Condition, two branches, a failed run, no run yet | 12-17: no violation                       |
| Run detail                   | One succeeded, one failed                         | 12-17: no violation                       |
| Inbox                        | Tasks and notifications, empty                    | 12-17: no violation                       |
| Settings                     | No service connected                              | 12-17: no violation                       |
| New workflow                 | Template gallery                                  | 12-17: no violation                       |
| Edit workflow                | Every step closed                                 | 12-17: no violation                       |
| Server address, Android only | Not scanned, checked by hand in #60               |                                           |

One result is set aside in [`screens.ts`](../app/tests/accessibility/screens.ts): axe reads the inbox link as "Inbox9" and doesn't find that in its name, "Inbox, 9 waiting". The name starts with the visible label, which is what WCAG 2.5.3 asks, so we kept it.

Three labels that axe couldn't measure, because something overlaps them, were checked by hand: the muted and body text of the theme stay at 5.82:1 or more on every surface behind them (page, card, field), in light and dark.

## Fixed

| Finding                                                                                                     | WCAG         | Fix                                                                                                            |
| ----------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------- |
| Dates in the inbox and on a run, and the account email, had a label on plain text that hid the visible text | 4.1.2        | The label is gone, screen readers read what is shown                                                           |
| Space didn't check an inbox task, only Enter did                                                            | 2.1.1        | The task handles Space like the switches do                                                                    |
| Removing an inbox item lost the focus and announced nothing                                                 | 2.4.3, 4.1.3 | The focus moves to the next item, or to Refresh when none is left, and the removal is announced                |
| A refused form showed its error but left the focus on the button                                            | 3.3.1        | The focus moves to the field at fault, on sign-in, sign-up, the email confirmation code and the server address |
| A primary button under the mouse or waiting for the server faded its text to 3.79:1                         | 1.4.3        | Only a disabled or pressed button fades now                                                                    |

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

## Left to check

- The builder with open steps, pickers and errors (#58).
- Where the focus goes after a removal or a refused form on Android, where moving the focus doesn't move TalkBack (#60).
- Everything marked #58, #59 and #60 in the method table.

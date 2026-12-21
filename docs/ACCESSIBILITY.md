# Accessibility audit

Target: WCAG 2.2 AA on the web client and the Android client. This report says what we measured, with which tool, on which screens, what we fixed and what we left. It grows with each part of [#23](https://github.com/maty-millien/Area/issues/23); the parts not done yet are listed under [Left to check](#left-to-check).

## Method

| Check              | Tool                                          | Covers                                                                         | State                                                                                                        |
| ------------------ | --------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Automated scan     | axe-core 4.14 in Playwright 1.66, on Chromium | Names, roles, contrast, landmarks, headings, 24 px targets on the web build    | Every screen, on every pull request                                                                          |
| Keyboard           | Playwright and by hand                        | Order, focus after a change, no trap                                           | [#57](https://github.com/maty-millien/Area/issues/57), [#58](https://github.com/maty-millien/Area/issues/58) |
| Screen reader, web | VoiceOver                                     | What is actually said, and in which order                                      | [#58](https://github.com/maty-millien/Area/issues/58)                                                        |
| Languages          | Playwright                                    | Main flow in English and French, from sign-up to a saved workflow              | [#59](https://github.com/maty-millien/Area/issues/59)                                                        |
| Android            | Emulator, TalkBack                            | Touch targets, 200% text, rotation, and the server screen, which the web lacks | [#60](https://github.com/maty-millien/Area/issues/60)                                                        |

Both clients share the same screens, so a fix found on the web usually fixes Android too. axe can't run on Android and can't judge whether a name makes sense, which is why the other checks exist.

### Run the scan

```sh
cd app && bunx playwright install --only-shell chromium && cd ..
bun run test e2e
```

It needs Docker for a temporary PostgreSQL. It starts the real server, fills it with the demo data of `bun run dev`, bundles the app for every platform and scans the web build. The rules are WCAG 2.0, 2.1 and 2.2 at levels A and AA, plus axe's best practices, because react-native-web gives no landmark or heading by itself. Any violation fails the pull request.

## Screens

Each one is scanned at desktop and mobile widths, in light and dark: 40 scans.

| Screen                       | Scanned state                         | First scan (2026-12-17) |
| ---------------------------- | ------------------------------------- | ----------------------- |
| Sign in, sign up             | Empty form                            | No violation            |
| Workflows                    | Four workflows                        | No violation            |
| Workflow detail              | Condition, two branches, a failed run | No violation            |
| Run detail                   | One succeeded, one failed             | No violation            |
| Inbox                        | Tasks and notifications               | No violation            |
| Settings                     | No service connected                  | No violation            |
| New workflow                 | Template gallery                      | No violation            |
| Edit workflow                | Every step closed                     | No violation            |
| Server address, Android only | Not scanned, checked by hand in #60   |                         |

One result is set aside in [`accessibility.e2e.ts`](../app/tests/e2e/accessibility.e2e.ts): axe reads the inbox link as "Inbox9" and doesn't find that in its name, "Inbox, 9 waiting". The name starts with the visible label, which is what WCAG 2.5.3 asks, so we kept it.

## Found, not fixed yet

axe reports these for manual review, or can't see them at all. We found the last four by reading the code.

| Finding                                                                                                             | WCAG         | Fixed in |
| ------------------------------------------------------------------------------------------------------------------- | ------------ | -------- |
| Dates in the inbox and on a run, and the account email, have a label on plain text, which screen readers may ignore | 4.1.2        | #57      |
| Space doesn't check an inbox task, only Enter does                                                                  | 2.1.1        | #57      |
| Removing an inbox item loses the focus and announces nothing                                                        | 2.4.3, 4.1.3 | #57      |
| A refused form shows its error but leaves the focus on the button                                                   | 3.3.1        | #57      |
| The Android app is locked in portrait                                                                               | 1.3.4        | #60      |

## Left as is

| Finding                                                                                             | WCAG   | Why                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The fill of a field is 1.27:1 against its card, in light and dark, below 3:1                        | 1.4.11 | We keep the flat design. Every field has a visible label, a focus ring above 3:1, and a red ring with a written message when invalid, so the fill is never the only sign. Someone with low vision may still miss where an empty field starts. |
| The track of a switch that is off is 1.47:1 against its card in light and 1.61:1 in dark, below 3:1 | 1.4.11 | Same reason. "On" or "Off" is written next to every switch, so its state never depends on the color.                                                                                                                                          |

## Left to check

- Screens in other states: form errors, empty lists (#57), and the builder with open steps, pickers and errors (#58).
- Text that axe couldn't measure because something overlaps it: two labels in the workflow diagram and one line in the settings (#57).
- Everything marked #58, #59 and #60 in the method table.

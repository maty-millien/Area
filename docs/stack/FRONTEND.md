# Front-end technology selection

We chose Expo (React Native with react-native-web) over React + Vite and Flutter. It is the only candidate that gives us the web client and the Android client from one TypeScript code base, keeps Eden's typed calls to the server and Better Auth's mobile integration, and lets us develop on our iPhones with Expo Go. The cost is accessibility on the web: react-native-web renders plain `<div>` elements unless each component declares its role, so the semantic structure the WCAG audit checks has to be added by hand.

Facts were collected and the evidence was produced on 2026-11-28 and 2026-11-29, with Expo SDK 58.1 (React Native 0.88.1, react-native-web 0.21.4, React 19.3), Vite 8.4 and Bun 1.4.5.

## What the front-end must do

The criteria come from the subject and from [PROJECT.md](../PROJECT.md):

- Ship a web client and an Android client with the same features, since Services, Actions and REActions are counted on the less complete client.
- Let the user set the server address in the Android client.
- Host a workflow builder on the web only: a list of steps with at most one condition, usable with a keyboard and a screen reader, with no web-only library.
- Call the server with the types of its routes, through Eden, with no hand-written fetch and no duplicated types.
- Meet WCAG AA on both clients, in English and French.
- Keep sessions safe: a cookie on the web, a token in secure storage on Android, and OAuth redirects that work on both.
- Produce an installable Android application from our `docker-compose.yml`, without a paid build service.
- Be learnable by the four of us in the first week. All four write TypeScript, all four develop on iPhones.

## Candidates

- **Expo SDK 58**: React Native with Expo's modules and tools. react-native-web renders the same components in a browser, and Expo Router handles navigation on both.
- **React + Vite 8**: a React single-page application built by Vite. It is web only, so Android needs either a second client in React Native or the web build run inside Capacitor's native container.
- **Flutter**: Google's UI toolkit in Dart, which builds Android, iOS and web from one code base.

## Comparison

| Criterion                                 | Expo                                                                                                                                                                                                                                                                                                             | React + Vite                                                                                                                                                                                              | Flutter                                                                                                                                                                                      |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web and Android from one code base        | Yes. The same components run on both, with `.web.tsx` files or `Platform.OS` where a screen must differ.                                                                                                                                                                                                         | No. Android needs a second client in React Native, or Capacitor, which runs the web build inside a native container.                                                                                      | Yes.                                                                                                                                                                                         |
| Web accessibility                         | Real HTML elements: `<a>`, `<img>`, `<input>`. Structure (headings, landmarks) only exists when declared with `role` props, otherwise everything is a `<div>`.                                                                                                                                                   | Best of the three: we write semantic HTML directly.                                                                                                                                                       | The page is drawn in a canvas. The semantics tree that screen readers use is off by default and turned on by the user or by code, and axe only sees what that tree exposes.                  |
| Android accessibility                     | Native views, read by TalkBack through `accessibilityLabel` and `role`.                                                                                                                                                                                                                                          | With Capacitor, the same HTML runs inside the native container.                                                                                                                                           | Native semantics, read by TalkBack.                                                                                                                                                          |
| Keyboard builder without web-only library | Plain `View`, `Pressable` and `TextInput`, which become focusable HTML elements on the web.                                                                                                                                                                                                                      | Plain HTML and React, the easiest for focus management.                                                                                                                                                   | Flutter's own focus system, rendered in a canvas on the web.                                                                                                                                 |
| Typed calls to the server                 | Eden Treaty, inferred from the server's types.                                                                                                                                                                                                                                                                   | Eden Treaty, inferred from the server's types.                                                                                                                                                            | No Eden in Dart. A client generated from the OpenAPI description, regenerated on every change.                                                                                               |
| Auth                                      | Better Auth documents an Expo integration, with the session in SecureStore.                                                                                                                                                                                                                                      | Better Auth's React client on the web. With Capacitor, cookies and OAuth redirects inside the native container need extra work.                                                                           | No Better Auth client in Dart. Sessions and OAuth redirects written by hand.                                                                                                                 |
| Security                                  | No raw HTML in React Native components, React escapes text on the web. SecureStore keeps the token in the Android Keystore. `expo-updates` (over-the-air updates) is not installed, so the app runs only the code in its APK. 557 packages in the template's lockfile, 1 moderate advisory found by `bun audit`. | React escapes text, `dangerouslySetInnerHTML` is the one exception to avoid. 92 packages in the template's lockfile, no advisory. A second mobile client or Capacitor plugins add their own dependencies. | No DOM, so no injected HTML in widgets. `flutter_secure_storage` encrypts values on Android with AES-GCM. Dart packages come from pub.dev, scanned by different tools than our npm packages. |
| Android build in Docker                   | `expo prebuild` and Gradle build the APK locally. EAS, Expo's cloud build service, is not needed.                                                                                                                                                                                                                | With Capacitor, a Gradle project built locally.                                                                                                                                                           | `flutter build apk` in a container with the Flutter SDK.                                                                                                                                     |
| Team knowledge                            | TypeScript and React, like the server. Expo Go runs the app on our iPhones without any native build.                                                                                                                                                                                                             | TypeScript and React. Capacitor needs Android Studio to run the app on a device.                                                                                                                          | Nobody has written Dart. A second language next to the server.                                                                                                                               |

Flutter falls first: it gives one code base for web and Android, but in a second language, without Eden or Better Auth, and with a web client drawn in a canvas that a WCAG audit can only see through a semantics layer we would have to turn on and check. React + Vite gives the best web accessibility of the three, but only for the web. With a second client in React Native, every feature is written twice and counted on the slower client. With Capacitor, the Android client is the web build in a native container, so SecureStore and Better Auth's Expo integration are replaced by plugins and redirects we would have to secure ourselves. Expo keeps one language, one code base and the server's types on both clients, and moves the accessibility work to the components we write.

## Practical evidence

We wrote no code for this selection. The evidence is the default Expo template (`bunx create-expo-app@latest`, Expo SDK 58.1), unchanged, built for the web, run in Expo Go, and scanned with axe DevTools.

### The same code on the web and on a phone

`bunx expo export --platform web` built the web client with no error. The client JavaScript weighs about 2 MB before compression. The template exports in server mode, so we served it with `bunx expo serve`.

![Default Expo template in a desktop browser](images/frontend-web.png)

`bunx expo start` served the same code to Expo Go on an iPhone, signed in to an Expo account on both the computer and the phone. The navigation adapts to each platform with no duplicated screen: a bar at the top on the web (`app-tabs.web.tsx`), native tabs at the bottom on iOS (`app-tabs.tsx`).

![Default Expo template in Expo Go on an iPhone](images/frontend-expo-go-ios.png)

### axe DevTools scan of the web build

axe DevTools (axe-core 4.13.0) scanned `http://localhost:8081/` with the WCAG 2.1 AA rules, first in a mobile viewport, then at desktop width with best practices enabled. To list the failing elements, we also ran the same axe-core version in the page with the same rules. Both found the same 13 issues.

![axe DevTools, mobile viewport, WCAG 2.1 AA: 5 issues](images/frontend-axe-mobile.png)

![axe DevTools, desktop width, WCAG 2.1 AA and best practices: 13 issues](images/frontend-axe-desktop.png)

| Rule                   | Kind          | Impact   | Count | What fails                                                                                                                            |
| ---------------------- | ------------- | -------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `image-alt`            | WCAG 1.1.1    | Critical | 4     | Three template images (`expo-image`) have no text alternative. The fourth is an icon injected by a browser extension, not by the app. |
| `document-title`       | WCAG 2.4.2    | Serious  | 1     | The page has an empty `<title>`.                                                                                                      |
| `region`               | Best practice | Moderate | 6     | The navigation bar, the main content and the footer are outside any landmark. One of the six nodes is the browser extension's.        |
| `landmark-one-main`    | Best practice | Moderate | 1     | The page has no `<main>`.                                                                                                             |
| `page-has-heading-one` | Best practice | Moderate | 1     | "Welcome to Expo" is a `<div>`, not a heading.                                                                                        |

11 issues come from the template and 2 from the browser extension. No contrast or link name issue was found. The template has no form, so form labels weren't tested.

What this tells us:

- The two WCAG failures are omissions in the template, each fixed in one line: a text alternative (or an empty one for a decorative image) and a page title with `expo-router/head`.
- The 7 best-practice issues from the template are the real cost of react-native-web: it renders `<div>` elements unless a component declares `role="heading"`, `role="main"` or `role="navigation"`. We will put that structure in a few shared components (a screen that sets the page title and the `main` landmark, a heading) so each screen gets it without thinking about it.
- A scan run in someone's browser picks up what their extensions inject. The audit of #23 will run axe in Playwright, in a clean browser, in CI.

### What the evidence doesn't cover

- Android. Expo Go ran on iOS, while Android is the subject's target. The Android emulator, SecureStore and OAuth redirects will be checked with the first real screens (#10), as [PROJECT.md](../PROJECT.md) plans.
- Screen readers. axe sees neither TalkBack nor VoiceOver, nor touch target sizes. They will be checked by hand during the audit (#23).
- The builder. A list of steps with a condition in two columns, usable with a keyboard, is argued here, not shown. It is the first thing the builder issue (#18) will build and test.
- Flutter and React + Vite were compared from their documentation, not run, apart from the size and audit of a fresh React + Vite template.

## Security

The front-end holds two things worth stealing: the user's session and, through it, their connected services. The choices that protect them:

- On Android, the session token lives in SecureStore, backed by the Android Keystore, through Better Auth's Expo integration. On the web, it is an HTTP-only cookie that scripts can't read.
- No raw HTML is rendered: React Native components have none, and React escapes text on the web. Values coming from services (mail subjects, Discord messages) are displayed as text only.
- `expo-updates` stays out of the app, so the code a user runs is the code in the APK we built, not a bundle downloaded later.
- To open a project on an iPhone, Expo Go and the Expo CLI must be signed in to the same Expo account. Expo Go is a development tool only: the APK is built locally with Gradle, and no Expo service is involved in production.

The dependency tree is the largest risk we take on. A fresh Expo template already locks 557 packages, six times the React + Vite template, and `bun audit` found one moderate advisory in it: a denial of service in `minimatch`, pulled by `@expo/fingerprint`, a build tool that never runs in the app. The dependency scan of SEC-DEPS (#13) runs on the Expo app on every pull request. Its threshold has to fail on high and critical advisories without blocking on build-time moderate ones like this one, which would otherwise fail the CI from day one.

## Decision

Expo SDK 58, with react-native-web for the web client, Expo Router for navigation, Eden Treaty for server calls, Better Auth's Expo integration with SecureStore, and i18next for English and French. The Android APK is built locally with `expo prebuild` and Gradle.

Accepted costs:

- react-native-web renders `<div>` elements by default. Every screen needs explicit roles for its headings and landmarks, and the audit (#23) will find what we forget.
- A large dependency tree, which we follow through the CI scan (#13).
- Expo Go needs an Expo account to run the app on our iPhones, and is limited to the native modules it ships. A custom native module would need a development build.
- The app depends on Expo's release cycle: each SDK pins its React Native version, and upgrading means moving the whole set together.

## Sources

- Expo: [web support](https://docs.expo.dev/workflow/web/), [Expo Router](https://docs.expo.dev/router/introduction/), [platform-specific modules](https://docs.expo.dev/router/advanced/platform-specific-modules/), [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/), [local app compilation](https://docs.expo.dev/guides/local-app-development/), [Expo Go](https://docs.expo.dev/get-started/expo-go/)
- react-native-web: [accessibility](https://necolas.github.io/react-native-web/docs/accessibility/)
- React + Vite: [Vite](https://vite.dev/guide/), [Capacitor](https://capacitorjs.com/docs)
- Flutter: [web accessibility](https://docs.flutter.dev/ui/accessibility/web-accessibility), [web renderers](https://docs.flutter.dev/platform-integration/web/renderers), [flutter_secure_storage](https://pub.dev/packages/flutter_secure_storage)
- Better Auth: [Expo integration](https://www.better-auth.com/docs/integrations/expo)
- Eden: [overview](https://elysiajs.com/eden/overview)
- axe: [axe DevTools](https://www.deque.com/axe/devtools/), [axe-core rules](https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md)
- Advisory found: [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)

# Front-end technology selection

**Choice: Expo (React Native with react-native-web).** Evidence produced on 2026-11-28 and 2026-11-29 with Expo SDK 58.1, Vite 8.4 and Bun 1.4.5.

## Criteria

From the subject and [PROJECT.md](../PROJECT.md):

- Web and Android clients with the same features.
- A keyboard-usable workflow builder on the web.
- Typed server calls through Eden.
- WCAG AA, in English and French.
- Safe sessions: cookie on the web, secure storage on Android.
- Android APK built in Docker, without a paid service.
- Learnable fast: the four of us write TypeScript and use iPhones.

## Comparison

| Criterion         | Expo SDK 58                                                                         | React + Vite 8                                               | Flutter                                                     |
| ----------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| One code base     | Yes                                                                                 | No: a second React Native client, or Capacitor               | Yes                                                         |
| Web accessibility | Real HTML, but structure needs `role` props                                         | Best: plain semantic HTML                                    | Canvas, semantics tree off by default                       |
| Typed calls       | Eden Treaty                                                                         | Eden Treaty                                                  | Generated client, no Eden                                   |
| Auth              | Better Auth Expo integration, SecureStore                                           | Better Auth on the web, extra work with Capacitor            | No Better Auth client, written by hand                      |
| Security          | No raw HTML, Keystore storage, no `expo-updates`. 557 packages, 1 moderate advisory | `dangerouslySetInnerHTML` to avoid. 92 packages, no advisory | No DOM, `flutter_secure_storage`. Separate package scanning |
| Android build     | `expo prebuild` and Gradle locally                                                  | Capacitor Gradle project                                     | `flutter build apk`                                         |
| Team knowledge    | TypeScript and React, Expo Go on iPhones                                            | TypeScript and React, Android Studio needed                  | Nobody knows Dart                                           |

Flutter adds a second language and loses Eden and Better Auth. React + Vite is web only, so Android means writing features twice or securing Capacitor ourselves. Expo keeps one language and code base, and moves accessibility work into our components.

## Practical evidence

The default Expo template (`bunx create-expo-app@latest`), unchanged.

- `bunx expo export --platform web` built with no error, about 2 MB of JavaScript before compression, served with `bunx expo serve`.
- `bunx expo start` ran the same code in Expo Go on an iPhone. Navigation adapts per platform with no duplicated screen (`app-tabs.web.tsx` and `app-tabs.tsx`).

![Default Expo template in a desktop browser](images/frontend-web.png)

![Default Expo template in Expo Go on an iPhone](images/frontend-expo-go-ios.png)

axe DevTools (axe-core 4.13.0), WCAG 2.1 AA plus best practices, at desktop width: 13 issues.

![axe DevTools, desktop width, WCAG 2.1 AA and best practices: 13 issues](images/frontend-axe-desktop.png)

| Rule                   | Kind          | Count | What fails                                              |
| ---------------------- | ------------- | ----- | ------------------------------------------------------- |
| `image-alt`            | WCAG 1.1.1    | 4     | 3 template images without alt text, 1 from an extension |
| `document-title`       | WCAG 2.4.2    | 1     | Empty `<title>`                                         |
| `region`               | Best practice | 6     | Content outside landmarks, 1 node from an extension     |
| `landmark-one-main`    | Best practice | 1     | No `<main>`                                             |
| `page-has-heading-one` | Best practice | 1     | The title is a `<div>`                                  |

The two WCAG failures are one-line fixes. The best-practice ones are the real cost of react-native-web, handled by shared screen and heading components. No contrast or link name issue.

Not covered: Android (checked in #10), screen readers and the builder (#23, #18). Flutter was compared from its docs only.

## Security

- Android keeps the session token in SecureStore (Android Keystore). The web uses an HTTP-only cookie.
- Service data (mail subjects, Discord messages) is shown as text only, never as raw HTML.
- No `expo-updates`, so users run only the code in the APK we built.

`bun audit` on the template found one moderate advisory, [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), a denial of service in `minimatch` pulled by `@expo/fingerprint`, a build tool that never runs in the app. The CI scan (#13) must fail on high and critical, not on build-time moderate.

## Decision

Expo SDK 58 with react-native-web, Expo Router, Eden Treaty, Better Auth with SecureStore, and i18next. APK built with `expo prebuild` and Gradle.

Accepted costs:

- Roles for headings and landmarks added by hand on every screen.
- A large dependency tree, watched by the CI scan.
- Expo Go needs an Expo account and only ships its own native modules.
- Upgrades follow Expo's SDK cycle.

Sources: [Expo web](https://docs.expo.dev/workflow/web/), [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/), [local builds](https://docs.expo.dev/guides/local-app-development/), [react-native-web accessibility](https://necolas.github.io/react-native-web/docs/accessibility/), [Capacitor](https://capacitorjs.com/docs), [Flutter web accessibility](https://docs.flutter.dev/ui/accessibility/web-accessibility), [Better Auth Expo](https://www.better-auth.com/docs/integrations/expo).

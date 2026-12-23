# Civilarium — Packaging note

*Phase 9 Task 12 (decision 11). The decision is the designer's. Building either package needs new dependencies and toolchains, so nothing is added without approval.*

**Decided:** option 1. Civilarium 1.0 is released in the browser only, and packaging is decided later. The iOS question waits with it.

## What the documents say

- **TDD:** "Plan Capacitor and Tauri packaging only after browser performance and save portability pass."
- **GDD:** "Proposed $12–15 on Steam, with the Aurel opening free in the browser. Decide on iOS after phase 6, not phase 9."

## Where the two conditions stand

**Browser performance: passed on desktop. Touch is still to be measured.**
- On the test Mac (Apple M6), 15-minute sessions at 1× and 20× held 60 frames a second, on the island and in the rival game.
  - Frame time p99 was 16.8 ms. Each session had two or three frames over budget.
  - At 20×, worker lag was 0 ticks at p95, peaking at 52–54.
- The 30 frames a second touch target has not been checked on a real device. That run is the designer's, using the touch profile sheet.
- Long games grow large: about 27 MB of save and 136 MB of page memory after about 49 years at 20×. This is a known limit.

**Save portability: passed.**
- Saves export to a file and import again.
- A save from each earlier rules version restores (A12). A save made under other rules opens read-only and can be continued under the current rules.
- The built game loads and plays offline in Chromium, Firefox and WebKit, and a new build replaces the cached one.

## What each package would need

### Tauri, for Steam on desktop

Tauri wraps the built game in the system's own web view, with a small Rust shell.

- **New tools:**
  - the Rust toolchain;
  - the Tauri command-line tool (a new dev dependency);
  - a `src-tauri` project in the repository;
  - a build on each of Windows, macOS and Linux, which CI would need.
- **Engines:**
  - Windows uses WebView2, which is Chromium.
  - macOS uses WKWebView, which is WebKit.
  - Both engines are tested. Linux uses WebKitGTK, which is not tested, and its WebGL and worker performance is the main unknown.
- **Saves:** IndexedDB inside the app works as in the browser, and export and import still work. Steam Cloud would need saves written as files, which is new code.
- **Offline:** the service worker is not needed, because the files ship inside the app. Its registration would be turned off in the app build.
- **Steam itself:**
  - a Steamworks account and the store page;
  - signing on Windows, and notarization on macOS (an Apple developer account).
  - Achievements and the overlay would need a native bridge. Neither is needed to sell the game.

### Capacitor, for touch (iOS and Android)

Capacitor wraps the built game in the phone's web view.

- **New tools:**
  - Capacitor (new dependencies);
  - Xcode for iOS, on a Mac;
  - Android Studio and the Android SDK;
  - an iOS and an Android project in the repository.
  - The current line is Capacitor 8, which needs Xcode 26 or later and supports iOS 15 and later. Capacitor 9 is due to need Xcode 27 and iOS 16.
- **Engines:**
  - iOS uses WKWebView, which is WebKit and tested.
  - Android uses the system WebView, which is Chromium, tested under touch emulation only.
- **Store review:** an app that is mostly a web page can be refused for "minimum functionality". The game plays fully offline, which helps, but it is a risk.
- **Accounts:** an Apple developer account and a Google Play account.

## Risks for either

- **The free browser opening.** The GDD's plan makes the Aurel opening free in the browser while the full game is sold. Today the browser build is the whole game. Limiting the browser build to the opening is not built.
- **Touch performance** is unmeasured until the designer's device run.
- **Long games:** at about 27 MB a save, saving and loading after decades of play may be slow on phones.
- **Upkeep:** each package adds a toolchain, store accounts, signing, and builds that CI must keep passing.

## The options

1. **Release 1.0 in the browser only, and decide packaging later (recommended).** No new dependencies. It waits for the touch device run and a Linux check, and lets the free-opening question be settled first.
2. **Tauri for Steam next.** First, a small trial: wrap the built game, run the full suite's checks in the app on each system, and measure on Linux.
3. **Capacitor for touch next.** After the real touch device run passes 30 frames a second.
4. **Both**, Tauri first.

**The iOS question** from Phase 6 is the designer's too. With option 1 or 2 it waits. With option 3 or 4 it is decided now.

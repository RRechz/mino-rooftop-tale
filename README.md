<div align="center">

# MINO — Rooftop Tale

### *"I want to eat. But then I can't jump."*

**A warm monochrome, weight-based 2D cat platformer set across the misty rooftops, apartment corridors, tea houses, and cobblestone streets of Istanbul.**

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-111111?style=for-the-badge)](./LICENSE)
[![Platforms](https://img.shields.io/badge/Platforms-Web%20%7C%20Android%20%7C%20Windows-333333?style=for-the-badge)](#platforms--downloads)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-777777?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tauri v2](https://img.shields.io/badge/Windows-Tauri%20v2-333333?style=for-the-badge&logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![Android](https://img.shields.io/badge/Android-Kotlin%20WebView-333333?style=for-the-badge&logo=android&logoColor=white)](./android)

**English** · [Türkçe (README.tr.md)](./README.tr.md) · [Download DEMO Release](https://github.com/RRechz/mino-rooftop-tale/releases/tag/DEMO)

<br />

<img src="./docs/screenshots/istanbul-dawn.png" alt="MINO — Rooftop Tale Dawn over Istanbul Skyline" width="840" />

</div>

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/galata-rooftop.png" alt="Chapter 01 — Galata Rooftop" />
      <p align="center"><b>Chapter 01 · Silent Rooftops</b><br /><sub>Galata Tower, crescent skyline, stratified Bosphorus mist &amp; 9-lives HUD</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/karakoy-interior.png" alt="Chapter 01 — Karaköy Apartment Corridor Interior" />
      <p align="center"><b>Living Building Interiors</b><br /><sub>Step inside Karaköy corridors and listen to neighbors whisper clues about the blackout</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/rain-market.png" alt="Chapter 02 — Misty Market Awning Bounce" />
      <p align="center"><b>Weight-Driven Platforming</b><br /><sub>Bounce off market awnings, shatter skylights when heavy, or wall-kick when nimble</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/menu.png" alt="Main Menu, Chapter Selector & Coat Wardrobe" />
      <p align="center"><b>Bauhaus Monochrome UI</b><br /><sub>5 handcrafted chapters, 4 playable breeds, Co-op modes &amp; City Lore Journal</sub></p>
    </td>
  </tr>
</table>

---

## What Makes MINO Special?

Built in a strict **6-color warm Bauhaus monochrome palette** (`#F6F4EE`, `#E6E1D7`, `#BEBBAD`, `#777777`, `#333333`, `#111111`), **MINO — Rooftop Tale** turns a cat's appetite into its core physics puzzle:

- **Dynamic Weight Physics (`0% – 100%`)**:
  - **Light (`0–34%`)**: High jumps, fast sprints, agile **wall-slide & wall-kick** off building sides, and soaring market-awning bounces.
  - **Normal (`35–69%`)**: Balanced rooftop agility with `×2` treat score multiplier.
  - **Heavy (`70–100%`)**: `×3` score multiplier, wind resistance in Bosphorus storms, counterweight lift activation, and enough mass to **smash fragile glass skylights** — at the cost of a chunky, comical jump!
  - **Zoomies / Burn Dash**: Spend energy in a forward dash to shed weight on demand.
- **9 Lives & Weight-Loss Healing**: Cats start with **9 lives**. Losing weight while plump gradually converts burned weight back into **+1 restored life**!
- **Breed-Specific Paw Swipe**:
  - **Tabby (Tekir)** unleashes a powerful street-cat claw swipe (`3.0` power) to shatter crates, shutters, and stun chasing street dogs.
  - **Calico (Sora)**, **Tuxedo (Mino)**, and **Van** each carry distinct paw strength and visual markings.
- **Living Istanbul World**:
  - Explore **rooftops, building interiors** (apartments, bakeries, tea houses, glass greenhouses, radio workshops), and **cobblestone alleys**.
  - Meet **expressive locals** (steaming angry neighbors, melancholy smokers leaning on railings who feel better when you purr beside them, happy cat lovers who chase you for pets, and chatting crowds whose conversations reveal the story).
  - **Street dogs** patrol and chase on street level — repel them with a well-timed paw swipe or escape onto upper awnings and rooftops!
  - **Anatomical Cat Model & AFK Personality**: Flexible quadruped spine, backward-pinned ears when running, sculpted paws, natural 4-paw standing posture, and autonomous AFK behaviors (stretching, pacing, grooming, tail-chasing, sleeping, and 2P co-op nose-boops).
- **Combo Streaks, Floating Callouts & City Journal**: Chain treats and stunts for up to `×4` combo multipliers, earn `★–★★★` chapter ratings, and collect story beats & overheard neighborhood dialogue in the **City Journal (*Şehir Günlüğü*)**.
- **Single-Player, 2P Local Co-op, LAN & Online WebRTC**: Play solo, locally with a friend (Mino + Sora), over local Wi-Fi via the included LAN relay, or online via Firebase WebRTC P2P signaling.
- **Tuned for 60 FPS on Mobile**: Zero `backdrop-filter` GPU stalls, adaptive mobile DPR scaling, `alpha: false` hardware-accelerated canvas, and studio-mastered offline `.wav`/`.mp3` game SFX.

---

## The 5-Chapter Story Arc — *The Quiet City & The Last Lantern*

| Chapter | Setting | Highlights |
| :--- | :--- | :--- |
| **01 · Silent Rooftops** | Galata & Karaköy | Wake up in the Great Bosphorus Blackout, slip through an apartment corridor and warm bakery, evade street dogs via awnings. |
| **02 · Misty Market Ridge** | Rainy Bazaar & Tea House | Spring across wet market awnings, eavesdrop in the neighborhood tea house, and follow Sora's ribbon through the storm. |
| **03 · Glass Greenhouse Tower** | Botanical Atrium & Stairwell | Shatter cracked conservatory roofs, operate counterweight lifts, and discover the Lantern Keeper's sketches. |
| **04 · Antenna Ridge** | Bosphorus Gale & Bridge Alley | Brave storm winds using weight grip, outsmart the bridge-side dog pack, and reach Sora's lantern. |
| **05 · Warm Window** | Golden Horn Dawn | Climb through the dawn-lit workshop and final feast trial to bring Mino & Sora home together. |
| **Endless Rooftops** | Procedural Istanbul | Infinite replayable skyline with awnings, skylights, swipable crates, friendly rooftop cats, and guard dogs. |

---

## Platforms & Downloads

Pre-built **DEMO** binaries for **Android** and **Windows** are published in the [GitHub Releases (`DEMO`)](https://github.com/RRechz/mino-rooftop-tale/releases/tag/DEMO):

| Platform | Artifact | Notes |
| :--- | :--- | :--- |
| **Android** | `app-debug.apk` | Fullscreen landscape Kotlin WebView shell with ergonomic touch controls, Play Games v2 bridge & hardware gamepad support |
| **Windows** | `mino-rooftop-tale.exe` *(+ installer)* | Native Tauri v2 desktop app with full keyboard, 2P co-op & gamepad support |
| **Web (PWA)** | Build via `npm run build` | Offline-ready HTML5 Canvas 2D + Web Audio PWA |

---

## Controls

| Action | Player 1 (Keyboard) | Player 2 Co-op | Gamepad | Mobile Touch |
| :--- | :--- | :--- | :--- | :--- |
| **Move** | `A` / `D` or `←` / `→` | `←` / `→` | Left Stick / D-Pad | Slide D-Pad (`◀ ▶`) |
| **Jump / Wall-Kick** | `Space` / `W` / `↑` | `↑` | `A` / `×` | `ZIPLA` |
| **Paw / Claw Swipe** | `F` / `J` / `X` | `H` / `Enter` | `X` / `□` | `PATİ` |
| **Meow** | `M` / `Q` | `N` / `O` | `Y` / `△` | `MİYAV` |
| **Burn Dash (Zoomies)** | `Shift` | `Right Shift` | `B` / `○` / `RB` | `YAK` |
| **Heavy Slam** | `S` / `↓` (mid-air) | `↓` (mid-air) | `LT` / Down | `DÜŞ ↓` |
| **Pause / Fullscreen** | `Esc` / `F11` | — | `Start` | `⏸` button |

---

## Tech Stack & Project Structure

```text
MinoGame/
├── src/
│   ├── engine/          # Physics, 60fps Canvas 2D renderer, Istanbul backdrop, cat model, world AI, audio
│   ├── story/           # 5 handcrafted chapters + procedural Endless Mode generator
│   ├── net/             # Local sim, LAN WebSocket, Firebase WebRTC P2P & Play Games bridge
│   ├── save/            # Cross-platform versioned save manager (localStorage + Firebase Cloud)
│   └── tests/           # 92 Vitest unit tests (physics, story reachability, renderers, LAN relay)
├── public/audio/        # Studio-mastered offline game SFX & credits
├── android/             # Native Kotlin + Gradle Android WebView app
├── src-tauri/           # Native Rust Tauri v2 Windows desktop wrapper
├── server/              # Lightweight zero-config LAN WebSocket relay (`npm run lan-relay`)
└── docs/screenshots/    # In-game screenshots
```

---

## Local Development & Building

### Prerequisites
- **Node.js 20+**
- **Rust & Cargo** (for Windows Tauri build)
- **JDK 17+ & Android SDK** (for Android APK build)

### Commands

```bash
# Install dependencies
npm install

# Start Web dev server (http://localhost:5173)
npm run dev

# Type-check & run all 92 unit tests
npm run typecheck
npm test

# Production web build
npm run build

# Sync web build into Android assets & build Debug APK
npm run android:sync
cd android && ./gradlew :app:assembleDebug

# Build Windows desktop executable (Tauri v2)
npx @tauri-apps/cli@2 build

# Start optional same-Wi-Fi LAN co-op relay server
npm run lan-relay
```

---

## License

This project is free and open-source software licensed under the **GNU General Public License v3.0 (GPL-3.0)**.
See the [LICENSE](./LICENSE) file for the full license text, and [public/audio/CREDITS.md](./public/audio/CREDITS.md) for bundled audio attributions.

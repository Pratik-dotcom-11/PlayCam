<div align="center">

# 🚀 PlayCam

### **Interact Beyond the Screen.**

*Your Camera. Your Movement. Your Digital Playground.*

An immersive, browser-based computer vision playground that transforms your webcam into a hands-free human-computer interaction system — combining real-time hand tracking, facial tracking, gesture recognition, and GPU-accelerated creative effects.

<br />

[![React](https://img.shields.io/badge/React-19.0.1-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3.0-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-0F172A?style=for-the-badge&logo=tailwind-css&logoColor=38BDF8)](https://tailwindcss.com/)
[![MediaPipe](https://img.shields.io/badge/MediaPipe_Tasks_Vision-1.5.0-0097A7?style=for-the-badge&logo=google&logoColor=white)](https://developers.google.com/mediapipe)
[![Three.js](https://img.shields.io/badge/Three.js-0.188.0-000000?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org/)
[![Vercel Ready](https://img.shields.io/badge/Deploy-Vercel_Ready-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com/)

<br />

[Overview](#-project-overview) •
[Features](#-key-features) •
[AirSpace](#-airspace--the-hands-free-experience) •
[Effects](#-playcam-studio--creative-effects) •
[Architecture](#%EF%B8%8F-system-architecture) •
[Setup](#-installation--local-development) •
[Privacy](#-privacy--security) •
[Roadmap](#-roadmap) •
[Contributing](#-contributing)

</div>

---

## ✨ Project Overview

Most web apps still assume every interaction starts with a mouse, trackpad, or keyboard. **PlayCam** explores a different direction: turning an ordinary webcam into a responsive, browser-local input and creative canvas.

Inside a single client-side React application, PlayCam brings together three dedicated experiences:

| Route | Experience | Purpose |
| :--- | :--- | :--- |
| **`/`** | **Landing Experience** | Cinematic Three.js / React Three Fiber scrollytelling showcase driven by GSAP ScrollTrigger. |
| **`/studio`** | **PlayCam Studio** | Live webcam stage with 18 modular real-time visual effects, parameter controls, PNG snapshot export, and local video recording. |
| **`/airspace`** | **AirSpace** | Hands-free spatial workspace featuring 5-point affine calibration, a One Euro–filtered precision cursor, gesture controls, and a 3D Creative Canvas. |

All computer vision inference runs **locally inside your browser** via `@mediapipe/tasks-vision`. No webcam video frames are uploaded to any server.

---

## 🎯 Key Features

### Implemented & Automated-Test Verified

- **🖐️ Real-Time Hand Tracking** — Tracks up to 2 hands with 21 anatomical landmarks per hand, palm center & orientation, finger extension ratios, openness, and cross-frame stable hand IDs using MediaPipe `HandLandmarker`.
- **🎯 Precision Virtual Cursor** — Strict index fingertip (**MediaPipe landmark 8**) tracking with sticky hand locking (prevents cursor jumping between hands), unified `object-fit: cover` coordinate projection, single-stage velocity-adaptive **One Euro Filtering**, and lightweight `rAF` interpolation between inference frames.
- **🤏 Gesture Recognition Engine** — Temporal state machine (`IDLE → CANDIDATE → ACTIVATED → HOLDING → RELEASED → COOLDOWN → TRACKING_LOST`) with hysteresis, spike clamping, configurable delays/cooldowns, and tracking-loss safety guards.
- **👤 Face & Head Tracking** — Extracts 478-point MediaPipe face/iris landmarks and computes head orientation (pitch, yaw, roll) with a projected 3D triad indicator.
- **🌌 AirSpace Workspace** — Full-screen hands-free environment with 3 interaction modes (**Precision**, **Navigation**, **Creative**), 5-target spatial calibration (center + 4 corners with MAD outlier rejection and 2D least-squares affine fit), floating workspace panels, a 3D Creative Canvas, built-in local media player controls, emergency pause, and keyboard fallbacks.
- **🎨 PlayCam Studio & 18 Effects** — Modular Canvas/WebGL effect registry with live parameter sliders, toggles, palette selectors, camera device switching, mirroring, PNG snapshots, and local WebM/MP4 recording via `MediaRecorder`.
- **⚡ Hand-Priority Adaptive Scheduling** — `AirPerformanceManager` measures real hand, face, and render timings, dynamically scales face-tracking cadence (`1/3`, `1/5`, `1/8` frames when hands drive the cursor), and optionally downscales oversized video input under load so hand and cursor responsiveness remain the top priority.
- **🔧 Developer Diagnostics & Cursor Test Mode** — Hidden by default under **Advanced Settings → Developer Diagnostics**; exposes real measured FPS/latency metrics, full face tessellation overlay, and an optional **Cursor Test Mode** showing the raw L8 ring, tether line, and live coordinate readout.

### Experimental (OFF by Default)

- **Gaze / Iris Cursor Tracking** (`enableGazeTracking: false`) — Approximate iris-based pointer reticle; disabled by default pending real-world accuracy validation.
- **Facial Blink Signals** (`enableFacialSignals: false`, `enableBlinkSelect: false`) — Experimental eye-aperture blink detection; disabled by default.
- **Head-Turn Navigation** (`enableHeadNavigation: false` in Precision/Creative; enabled in Navigation Mode) — Switches workspace sections with dead zone, activation delay, latching, and neutral-return reset.

---

## 🌌 AirSpace — The Hands-Free Experience

**AirSpace** (`/airspace`) is designed so anyone can step in front of a webcam and control a digital workspace without touching a mouse or trackpad.

Instead of letting separate tracking loops mutate UI components directly, every pointer move, gesture event, head tilt, and two-hand span change flows through a centralized coordinator (`AirInteractionEngine`) with explicit priority arbitration and safety locks (for example, switching interaction modes is automatically blocked while dragging a panel, adjusting a slider, or scaling an object).

### Default Gesture Reference

| Gesture | Action | Notes |
| :--- | :--- | :--- |
| ☝️ **Index Fingertip (L8)** | Move virtual cursor | Direct 1:1 uncalibrated `object-cover` mapping, or 2D affine mapping after 5-point calibration. |
| 🤏 **Pinch** *(short tap)* | Select or click target | Clicks buttons, tabs, menus, and objects under the cursor. |
| 🤏 **Pinch & Hold** *(≥ 260 ms)* | Drag & adjust | Drags unlocked workspace panels, scrubs sliders, or repositions objects. |
| ✌️ **Two Fingers** | Scroll / navigate tabs | Vertical movement scrolls bounded panel containers; horizontal swipe cycles deck tabs. |
| 🖐️ **Open Palm** | Toggle Quick Menu | Reveals or closes the AirSpace navigation menu when held steady. |
| ✊ **Closed Fist** | Grab & drag panel | Moves the active unlocked workspace panel. |
| 👍 **Thumb-Up** | Confirm selection | Triggers confirmation on the focused target (remappable in settings). |
| 🙌 **Two-Hand Spread / Closer** | Scale / resize | Scales the selected 3D object in Creative Canvas or resizes the focused panel. |
| 🤲 **Two-Hand Move** | Translate object | Repositions the selected 3D object using the midpoint between both hands. |
| 🔄 **Two-Hand Rotate** | Rotate object | Supported by the recognizer; unassigned by default in `DEFAULT_GESTURE_MAPPINGS`. |

> **Note:** Default gesture mappings are defined in `src/airspace/AirSpaceSettings.ts` and validated by `validateGestureMappingChange()` to prevent conflicting singleton assignments.

### Three Interaction Modes

| Mode | Focus | Key Defaults |
| :--- | :--- | :--- |
| **Precision** | Accurate cursor, clicking, dragging, sliders | Balanced speed, head navigation off |
| **Navigation** | Browsing & switching sections hands-free | Open palm menu, two-finger scroll, head navigation on |
| **Creative** | Spatial object manipulation & effects | Faster cursor speed, two-hand scale/move/rotate |

### Keyboard Accessibility Fallbacks

- `1` / `2` / `3` — Switch between Precision, Navigation, and Creative modes
- `Alt + ←` / `Alt + →` — Cycle workspace sections
- `M` — Toggle Quick Menu
- `H` / `?` — Toggle Gesture Help
- `T` — Launch guided interactive tutorial
- `Space` — Pause / resume tracking
- `Esc` — Close active modal/menu or engage Emergency Pause

---

## 🎨 PlayCam Studio — Creative Effects

PlayCam Studio (`/studio`) registers **18 independent effect modules** inside `src/effects/modules/`:

**Core Effects (6)**
- **`FRAME`** — Artistic optical viewfinder frame with animated corner brackets and light sweeps.
- **`BOXES`** — Smooth tracking bounding boxes with corner reticles around detected hands, faces, and bodies.
- **`X-RAY`** — Luminous 21-joint hand skeleton with bone glow layers, energy pulse waves, and fingertip reticles.
- **`SMOKE`** — Pre-allocated soft volumetric smoke particles driven by hand and fingertip velocity.
- **`FACE`** — Full 478-point MediaPipe face mesh wireframe, luminous contours, and 3D head orientation triad.
- **`MOON`** — Layered atmospheric lunar sphere with dynamic phase control and orbiting star dust.

**Additional Interactive Effects (12)**
- **`LILIES`** — Floating luminous blossoms reacting to live camera motion, fingertips, and gestures.
- **`HARP`** — Virtual optical harp with labeled pentatonic strings, pluck sparks, and optional audio.
- **`ASL`** — *Limited geometric demo recognizing 7 static hand poses (not a full ASL translator).*
- **`CLOAK`** — Person segmentation invisibility & reveal cloak with shimmer distortion.
- **`ARM FLAP`** — Luminous wing arcs and lift bursts triggered by raising and flapping arms.
- **`PINCH RUN`** — Mini-game steering an energy orb through moving gates using thumb-index pinch.
- **`CUTOUTS`** — Separates you from the background into layered posterized cutout compositions.
- **`CLONES`** — Delayed visual copies and chromatic motion trails from live frame history.
- **`HAND FILM`** — 35mm cinema strip stretched live between index fingertips with exposure markings.
- **`HISS`** — Signal distortion, horizontal scanline tear interference, and acoustic wave bursts.
- **`KENDAMA`** — Gesture-controlled virtual kendama with physics tama ball and catch counter.
- **`WALL`** — Interactive spatial tile wall with ripple propagation driven by hands and pose arms.

---

## 📷 Visual Showcase

> No curated public screenshots or GIFs are committed to the repository yet. The table below documents the recommended capture slots to populate under `docs/screenshots/` before publishing broadly.

| Section | Recommended Capture | Suggested File Path |
| :--- | :--- | :--- |
| 🌌 **Landing Page** | Hero optical lens 3D scene and scrollytelling transition | `docs/screenshots/landing-hero.png` |
| 🎥 **PlayCam Studio** | Live camera stage with effect sidebar and parameter panel | `docs/screenshots/studio-overview.png` |
| 🖐️ **Hand Tracking** | `X-RAY` 21-joint hand skeleton tracking in real lighting | `docs/screenshots/hand-tracking-xray.png` |
| 🎯 **Precision Cursor** | AirSpace cursor with **Cursor Test Mode** L8 tether visible | `docs/screenshots/airspace-cursor-test.png` |
| ✨ **AirSpace Workspace** | Active workspace showing Creative Canvas and Quick Menu | `docs/screenshots/airspace-workspace.png` |
| 🎨 **Creative Effects** | Collage of `MOON`, `HARP`, `SMOKE`, and `LILIES` | `docs/screenshots/creative-effects.png` |

---

## 🛠️ Technology Stack

Only dependencies confirmed in `package.json` and actively used in `src/` are listed below.

### Frontend & Routing
![React](https://img.shields.io/badge/React-19.0.1-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.3.0-646CFF?style=flat-square&logo=vite&logoColor=white)
![React Router](https://img.shields.io/badge/React_Router-7.18.8-CA4245?style=flat-square&logo=react-router&logoColor=white)

### Styling & Animation
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-0F172A?style=flat-square&logo=tailwind-css&logoColor=38BDF8)
![GSAP](https://img.shields.io/badge/GSAP-3.15.1-88CE02?style=flat-square&logo=greensock&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-15.0.3-0055FF?style=flat-square&logo=framer&logoColor=white)
![Lucide](https://img.shields.io/badge/Lucide_React-0.546.0-F56565?style=flat-square)

### Computer Vision & 3D Graphics
![MediaPipe](https://img.shields.io/badge/@mediapipe/tasks--vision-1.5.0-0097A7?style=flat-square&logo=google&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.188.0-000000?style=flat-square&logo=three.js&logoColor=white)
![React Three Fiber](https://img.shields.io/badge/React_Three_Fiber-9.8.2-111111?style=flat-square)
![Drei](https://img.shields.io/badge/Drei-10.7.9-111111?style=flat-square)
- **HTML5 Canvas 2D API** — Zero-allocation projection buffers for low-overhead tracking skeletons, virtual cursor, and 2D effects.
- **WebRTC `getUserMedia` & `MediaRecorder`** — Browser-native camera capture and local PNG/WebM/MP4 export.

### Testing & Deployment
- **Node.js Test Runner + `tsx` (`4.21.0`)** — Automated unit tests under `src/airspace/__tests__/`.
- **Vercel (`vercel.json`)** — Configured for Vite SPA builds with security headers and `Permissions-Policy: camera=(self), microphone=()`. *(No live production deployment URL is verified in this repository yet.)*

> *Note on unused template packages:* `@google/genai`, `express`, and `dotenv` are present in `package.json` from the starter template, but they are **not imported anywhere in `src/`**.

---

## 🏗️ System Architecture

PlayCam enforces clean boundaries between hardware capture, computer vision inference, coordinate/gesture math, centralized interaction state, and rendering.

<p align="center">
  <a href="docs/architecture.svg">
    <img src="docs/architecture.svg" alt="PlayCam System Architecture — Browser-local pipeline from Camera Layer and MediaPipe hand/face tracking through One Euro filtering, calibration, precision cursor, AirInteractionEngine, workspace UI, rendering overlay, 18 effects, and local capture" width="840" />
  </a>
</p>

<details>
<summary><strong>Text-only pipeline summary</strong> (screen-reader &amp; quick scan)</summary>

```text
01 · Camera Layer (CameraService / AirCameraManager)
     └─► HTMLVideoElement (local WebRTC) ─► AirPerformanceManager (hand-priority scheduler)

02 · Computer Vision Inference (MediaPipe Tasks Vision)
     ├─► Hand Tracking (every frame)   → 21 landmarks/hand, up to 2 hands
     └─► Face Tracking (adaptive)      → 478 face/iris landmarks & head pose

03 · Extraction, Filtering & Gestures
     ├─► AirTrackingStability          → One Euro skeleton filter + stable hand IDs
     ├─► AirIndexFingerTracker         → Strict landmark 8 + sticky hand lock
     ├─► AirGestureRecognizer          → Pinch, scroll, palm, fist, thumb, two-hand
     └─► Head Pose / Gaze Signals      → Optional / experimental

04 · Coordinate Mapping & Cursor
     └─► AirCalibrationManager + coordinates.ts (object-cover + 5-pt affine / 1:1 direct)
         └─► AirCursorController (single One Euro filter + rAF interpolation)

05 · Central Coordinator
     └─► AirInteractionEngine (cursor + gestures + head pose → hover, click, drag, scroll, 2-hand)

06 · Workspace State & Rendering
     ├─► AirWindowManager + AirInteractionRegistry
     ├─► AirSpace Workspace UI & 3D Creative Canvas (Three.js / R3F)
     ├─► AirSpaceRenderer (2D canvas overlay: skeleton, cursor, diagnostics)
     ├─► EffectManager (18 PlayCam Studio & AirSpace effects)
     └─► CaptureService (local PNG / WebM / MP4 downloads)
```

</details>

### Key Architectural Modules

| Module | Path | Responsibility |
| :--- | :--- | :--- |
| **Camera Manager** | `src/camera/`, `src/airspace/AirCameraManager.ts` | `getUserMedia` capture, device switching, resolution presets, disconnect detection, and guaranteed track teardown. |
| **Vision Layer** | `src/vision/`, `src/airspace/AirHandTracker.ts`, `AirFaceTracker.ts` | MediaPipe Tasks Vision wrappers (Hand, Face, Pose), model loading, and raw landmark extraction. |
| **Tracking Stability** | `src/airspace/AirTrackingStability.ts`, `AirPerformanceManager.ts` | Velocity-adaptive One Euro Filter, teleport spike guard, stable multi-hand IDs, and adaptive face cadence. |
| **Fingertip & Cursor** | `src/airspace/AirIndexFingerTracker.ts`, `AirCursorController.ts`, `coordinates.ts` | Strict landmark-8 extraction, sticky hand locking, `object-cover` crop/mirror math, 2D affine mapping, and `rAF` interpolation. |
| **Calibration** | `src/airspace/AirCalibrationManager.ts` | 5-point capture wizard with MAD outlier rejection, failed-span rejection, and least-squares affine transform solver. |
| **Gesture Engine** | `src/gestures/`, `src/airspace/AirGestureRecognizer.ts` | Deterministic classification of single- and two-hand gestures with hysteresis and tracking-loss abort. |
| **Interaction Engine** | `src/airspace/AirInteractionEngine.ts`, `AirInteractionRegistry.ts`, `AirWindowManager.ts` | Central coordinator arbitrating hover, click, drag/drop, slider scrub, scrolling, head nav, and two-hand transforms. |
| **Rendering System** | `src/airspace/AirSpaceRenderer.ts`, `src/effects/` | 2D overlay renderer (skeleton, cursor, feedback, diagnostics) and composable 18-module effects pipeline. |
| **Orchestrator** | `src/airspace/AirSpaceController.ts` | Lifecycle state machine, `requestVideoFrameCallback` + `requestAnimationFrame` loop, and throttled UI snapshots. |
| **Local Capture** | `src/capture/CaptureService.ts` | Composites `<video>` + overlay canvas into PNG blobs or local `MediaRecorder` video downloads. |

---

## 🧠 How It Works

PlayCam's real-time interaction pipeline runs entirely in browser memory on each ready camera frame:

1. **Capture** — WebRTC `getUserMedia` streams frames from your webcam into a hidden/mirrored `<video>` element (`640×480 @ 60 fps` ideal default in AirSpace; selectable presets up to `1920×1080`).
2. **Detect** — `requestVideoFrameCallback` drives non-overlapping MediaPipe inference: **hand tracking runs on every ready frame**, while face tracking scales adaptively so it never starves cursor responsiveness.
3. **Stabilize & Extract** — Hand skeleton landmarks pass through a single-stage One Euro Filter for smooth visualization. The cursor reads **unsmoothed landmark 8** (`rawIndexTip`) via `IndexFingertipTracker` to avoid double-filtering lag.
4. **Recognize** — `AirGestureRecognizer` classifies pinch (short click vs sustained hold), open palm, closed fist, two-finger scroll/swipe, thumb-up, and two-hand gestures through a debounced state machine.
5. **Map Coordinates** — `mapCameraPointToViewport()` transforms raw camera coordinates through exact `object-fit: cover` crop/aspect/single-pass mirror math, then applies either the calibrated **2D affine transform** or direct **1:1 `cover_direct`** mapping.
6. **Arbitrate Actions** — `AirInteractionEngine` receives cursor coordinates, gesture state, head pose, and workspace state, enforcing priority rules and safety locks before executing clicks, drags, scrolls, or object transforms.
7. **Render & Respond** — The 2D canvas overlay draws skeletons, the smoothed cursor, and contextual feedback directly at display refresh rate, while React state snapshots emit at a throttled cadence (~12 Hz) for smooth UI performance.

---

## 📦 Installation & Local Development

### Prerequisites

- **Node.js** (tested on `v22.24.0`; modern LTS Node 20+ recommended)
- **npm** (or Bun — a `bun.lock` file is also present)
- **Git**
- A modern desktop browser with **WebRTC webcam access** and **WebGL2** support

### Quick Start

```bash
# 1. Clone the repository
git clone <your-repository-url>

# 2. Move into the project directory
cd <project-directory>

# 3. Install dependencies
npm install

# 4. Start the development server (runs on port 3000)
npm run dev
```

Open **`http://localhost:3000`** in your browser:
- Landing page: `http://localhost:3000/`
- PlayCam Studio: `http://localhost:3000/studio`
- AirSpace: `http://localhost:3000/airspace`

> **Camera Permission Note:** Browsers require a secure context (`https://` or `http://localhost`) for webcam access via `getUserMedia`. Camera permissions are only requested when you launch PlayCam Studio or AirSpace.

### Available Scripts

All commands below match `package.json`:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server on port `3000` (`--host=0.0.0.0`). |
| `npm run build` | Builds the production bundle into `dist/`. |
| `npm run preview` | Serves the production build locally for verification. |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`). |
| `npm run clean` | Removes `dist/` and `server.js`. |
| `npx tsx --test src/airspace/__tests__/phase*.test.ts src/airspace/__tests__/performance.test.ts src/airspace/__tests__/cursor_precision.test.ts` | Runs the automated AirSpace unit test suite (**43 tests**). |

---

## 🔧 Environment Variables

**No environment variables are currently required** to run PlayCam, PlayCam Studio, or AirSpace locally.

The repository includes a starter `.env.example` file listing `GEMINI_API_KEY` and `APP_URL`, neither of which is imported or read by any file in `src/`. Leave `.env.example` free of real credentials, and never expose private secrets through a `VITE_` prefix.

---

## 📂 Project Structure

```text
.
├── docs/
│   ├── AIRSPACE_QA_AND_DEPLOYMENT.md   # Technical QA, privacy audit & Vercel guide
│   └── architecture.svg                # Responsive SVG architecture diagram (mobile + desktop)
├── public/
│   └── assets/aistudio/                # Workspace asset storage
├── src/
│   ├── airspace/                       # Hands-free AirSpace engine
│   │   ├── __tests__/                  # 43 automated unit tests (phase3–8, perf, cursor)
│   │   ├── AirCalibrationManager.ts    # 5-target calibration + MAD outlier rejection
│   │   ├── AirCameraManager.ts         # Webcam lifecycle & resolution wrapper
│   │   ├── AirCursorController.ts      # Single-stage One Euro cursor + rAF interp
│   │   ├── AirFaceTracker.ts           # Face/iris tracking & head pose wrapper
│   │   ├── AirGestureRecognizer.ts     # Single- & two-hand gesture state machine
│   │   ├── AirHandTracker.ts           # 21-point hand tracker + raw L8 pass-through
│   │   ├── AirIndexFingerTracker.ts    # Strict landmark-8 extractor & hand locking
│   │   ├── AirInteractionEngine.ts     # Centralized interaction coordinator
│   │   ├── AirInteractionRegistry.ts   # Hit-testing registry for spatial UI targets
│   │   ├── AirPerformanceManager.ts    # Hand-priority adaptive frame scheduler
│   │   ├── AirSoundFeedback.ts         # Optional subtle audio cues
│   │   ├── AirSpaceController.ts       # Top-level lifecycle & frame loop controller
│   │   ├── AirSpaceRenderer.ts         # 2D canvas overlay, cursor & diagnostics HUD
│   │   ├── AirSpaceSettings.ts         # Preferences schema, sanitization & storage
│   │   ├── AirTrackingStability.ts     # One Euro filter, spike guard & luma monitor
│   │   ├── AirTutorialLogic.ts         # 10-step real-signal tutorial evaluator
│   │   ├── AirWindowManager.ts         # Floating panel geometry, lock & z-order
│   │   ├── PlayCamMediaPlayer.ts       # Local workspace media state controller
│   │   ├── coordinates.ts              # Cover projection, affine solver & transforms
│   │   ├── index.ts                    # Public AirSpace exports
│   │   └── types.ts                    # Shared AirSpace TypeScript contracts
│   ├── app/                            # Root providers & React Router configuration
│   ├── camera/                         # Core WebRTC CameraService & hook
│   ├── capture/                        # Local PNG snapshot & MediaRecorder export
│   ├── components/ui/                  # Shared UI primitives & ErrorBoundary
│   ├── core/                           # App identity, routes, errors & shared types
│   ├── effects/                        # Registry, manager, renderer & 18 effect modules
│   │   └── modules/
│   │       ├── initial/                # frame, boxes, xray, smoke, face, moon
│   │       └── additional/             # lilies, harp, asl, cloak, armFlap, pinchRun, ...
│   ├── gestures/                       # Shared landmark classifiers & GestureEngine
│   ├── graphics/                       # WebGL2 capability detection & GPU disposal
│   ├── pages/
│   │   ├── landing/                    # 3D Three.js scrollytelling scenes & layout
│   │   ├── studio/                     # PlayCam Studio camera stage, sidebar & controls
│   │   └── airspace/                   # AirSpace workspace, setup wizard & diagnostics
│   ├── vision/                         # MediaPipe Tasks Vision services & configs
│   ├── App.tsx
│   ├── index.css                       # Global Tailwind CSS styles
│   └── main.tsx
├── .env.example
├── index.html
├── metadata.json
├── package.json
├── tsconfig.json
├── vercel.json
└── vite.config.ts
```

---

## 📷 Browser & Camera Requirements

- **Secure Context:** Must run over **HTTPS** or **`http://localhost`**.
- **Camera Hardware:** Standard desktop webcam (720p recommended). Even front lighting and sitting roughly 40–70 cm from the lens improves tracking stability.
- **Expected Browser Support:**
  - **Chrome / Edge (Desktop, Chromium)** — Primary expected target for `getUserMedia`, WebGL2, and MediaPipe GPU/CPU delegates.
  - **Firefox / Safari (Desktop)** — Code-compatible (`getUserMedia`, WebGL2, WASM CPU fallback if GPU delegate is unavailable); live cross-browser hardware QA is still pending.
  - **No WebGL / Software GPU** — Landing and AirSpace fall back gracefully to 2D rendering/ambient backdrops.

### Troubleshooting Camera & Tracking

| Issue | Resolution |
| :--- | :--- |
| **Permission blocked (`NotAllowedError`)** | Allow camera access in browser site settings, verify `localhost` or `https://`, and retry. |
| **Camera in use (`NotReadableError`)** | Close other apps or tabs holding the webcam (Zoom, Meet, OBS), then retry. |
| **Models fail to load** | Ensure outbound HTTPS access to `cdn.jsdelivr.net` and `storage.googleapis.com` for MediaPipe WASM/task assets. |
| **Cursor drift or old calibration** | Open **Settings → Camera** to reset/recalibrate using the 5-target wizard, or toggle **Cursor Test Mode** inside **Advanced Settings → Developer Diagnostics**. |
| **Jittery tracking in dim rooms** | Improve front lighting, enable Low-Light Boost, or tune smoothing inside AirSpace Settings. |

---

## 🗺️ Roadmap

### ✅ Completed *(Verified in Code, Build & 43 Automated Unit Tests)*
- Modular architecture separating camera, vision, effects, gestures, graphics, and UI routes
- Cinematic 3D scrollytelling Landing Page (`/`)
- PlayCam Studio (`/studio`) with 18 modular effects, live parameters, PNG snapshot, and local recording
- AirSpace hands-free workspace (`/airspace`) with 3 interaction modes, floating panels, and 3D Creative Canvas
- Strict index fingertip (landmark 8) tracking with sticky hand locking and zero palm fallback
- Unified `object-fit: cover` coordinate mapping + 5-point affine calibration with MAD outlier rejection
- Single-stage One Euro Filtering, dead-zone lag removal, and hand-priority adaptive scheduling
- Developer-only diagnostics overlay and Cursor Test Mode
- `vercel.json` deployment configuration with camera permissions and security headers

### 🚧 In Progress / Pending Hardware Verification
- Full live webcam QA pass across Chrome, Edge, Firefox, and Safari (lighting, occlusion, distance, unplug recovery, gesture false-positive rates)
- Live runtime FPS / motion-to-photon latency profiling on real consumer laptops
- Live production deployment to Vercel

### 🔮 Planned
- Self-hosted bundling option for MediaPipe `.task` and WASM binaries inside `public/`
- Curated public screenshots and demo GIFs under `docs/screenshots/`
- Manual Vite chunk splitting to trim lazy-loaded Three.js / AirSpace bundle sizes
- Automated end-to-end Playwright browser regression tests
- Expanded gesture library and accessibility refinements
- Improved mobile layout & touch-companion ergonomics

---

## 🔒 Privacy & Security

PlayCam is designed around **browser-local processing**:

- **Zero video uploads:** Static audit across `src/` confirms **zero** `fetch()`, `XMLHttpRequest`, `sendBeacon()`, or `WebSocket` calls.
- **No cloud recordings:** PNG snapshots and recorded videos stay entirely on your device as local browser downloads (`CaptureService.ts`).
- **Minimal local storage:** `localStorage` stores only sanitized preferences (`playcam_airspace_prefs_v8`) and calibration data (`playcam_airspace_calibration_v3`). No raw video frames or facial images are stored.
- **External model loads:** MediaPipe runtime WASM and `.task` model files are fetched over HTTPS from `cdn.jsdelivr.net` and `storage.googleapis.com` only when tracking initializes.
- **Clean camera shutdown:** Exiting AirSpace or Studio stops all active media tracks, cancels animation loops, and disposes tracking and WebGL resources.
- **Security headers:** `vercel.json` configures `Permissions-Policy: camera=(self), microphone=()`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: SAMEORIGIN`.

For the full technical audit and QA details, see [`docs/AIRSPACE_QA_AND_DEPLOYMENT.md`](docs/AIRSPACE_QA_AND_DEPLOYMENT.md).

---

## 🤝 Contributing

Contributions are welcome from developers interested in **computer vision**, **human-computer interaction (HCI)**, **creative coding**, **real-time graphics**, and **accessible web engineering**.

```bash
# 1. Fork the repository on GitHub, then clone your fork
git clone <your-fork-url>
cd <project-directory>

# 2. Create a feature branch
git checkout -b feat/your-feature-name

# 3. Install dependencies and make your changes
npm install

# 4. Verify types, automated tests, and production build
npm run lint
npx tsx --test src/airspace/__tests__/phase*.test.ts src/airspace/__tests__/performance.test.ts src/airspace/__tests__/cursor_precision.test.ts
npm run build

# 5. Commit and push
git add .
git commit -m "feat: describe your change"
git push origin feat/your-feature-name
```

Then open a **Pull Request** describing what changed, how you tested it, and whether live webcam verification was performed.

---

## 📄 License

No `LICENSE` file is currently present in this repository. All rights remain unspecified until a license file is added by the repository owner.

---

## 🙏 Author & Acknowledgements

- **Repository / Creator:** PlayCam *(add your GitHub profile URL and repository link once published)*
- **Built with:**
  - [MediaPipe Tasks Vision](https://developers.google.com/mediapipe) — Real-time hand, face, and pose landmark detection
  - [Three.js](https://threejs.org/) & [React Three Fiber](https://r3f.docs.pmnd.rs/) — Browser-native 3D rendering
  - [GSAP](https://gsap.com/) & [Framer Motion](https://www.framer.com/motion/) — Motion choreography
  - [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), and [Tailwind CSS](https://tailwindcss.com/)
  - One Euro Filter algorithm (Casiez et al., CHI 2012) for velocity-adaptive cursor & landmark smoothing

<div align="center">

<sub>Built with curiosity for more natural, touchless digital interfaces.</sub>

</div>

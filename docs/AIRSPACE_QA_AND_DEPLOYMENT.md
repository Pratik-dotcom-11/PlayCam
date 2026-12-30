# PlayCam AirSpace — QA Report, Architecture & Deployment Guide

> **Production-readiness note:** This document reflects **only** what was verified in code, automated tests, production builds, and HTTP checks inside the build environment. No live physical webcam hardware or real desktop browser GUI was available in the container, so real-world webcam gesture feel, lighting/occlusion robustness, and live frame-rate measurements **must still be verified on target hardware before declaring full production readiness.**

---

## 1. Architecture Overview

PlayCam AirSpace runs 100% client-side inside the browser and reuses PlayCam's existing camera, MediaPipe tracking, and effects infrastructure without duplicating webcam streams.

- **Camera Layer (`src/camera/CameraService.ts`, `src/airspace/AirCameraManager.ts`)** — WebRTC `getUserMedia` acquisition, device enumeration/switching, resolution presets (`640×480`, `1280×720`, `1920×1080`), permission/error mapping, disconnect detection, and guaranteed track cleanup on exit.
- **Vision Layer (`src/airspace/AirHandTracker.ts`, `src/airspace/AirFaceTracker.ts`, `src/vision/config.ts`)** — Non-overlapping frame inference via `@mediapipe/tasks-vision@1.5.0` (21-point multi-hand landmarks, 478-point face/iris mesh, head pose orientation). Loads HTTPS WASM/task models only when AirSpace launches.
- **Calibration & Cursor (`src/airspace/AirCalibrationManager.ts`, `src/airspace/AirCursorController.ts`, `src/airspace/coordinates.ts`)** — 5-point calibration (center + 4 corners), coordinate transformation (`camera → calibrated → normalized → screen`), dead zone, smoothing, acceleration, `cursorSpeed`, precision damping, and tracking-loss freeze.
- **Gesture Engine (`src/airspace/AirGestureRecognizer.ts`)** — Temporal state machine (`IDLE → CANDIDATE → ACTIVATED → HOLDING → RELEASED → COOLDOWN → TRACKING_LOST`) with hysteresis (`releaseOffset`), `activationDelayScale`, `cooldownScale`, per-gesture enable/disable flags, and two-hand spike clamping.
- **Interaction Coordinator (`src/airspace/AirInteractionEngine.ts`, `src/airspace/AirInteractionRegistry.ts`, `src/airspace/AirWindowManager.ts`)** — Centralized priority arbitration for hover, click, double-click, drag/drop, slider scrub, two-finger scroll, head navigation, two-hand scale/move/rotate, destructive-action confirmation, and mode-switch safety guards.
- **Rendering Layer (`src/airspace/AirSpaceRenderer.ts`, `src/pages/airspace/components/AirCreativeCanvas3D.tsx`, `src/pages/airspace/components/AirSpaceSpatialBackdrop.tsx`)** — Zero-allocation 2D canvas projection buffers for hand/face/cursor overlays running directly inside the animation loop; shared Three.js assets with `RoomEnvironment` and single-WebGL-context suppression during Creative Canvas 3D; steady-state React snapshot emits throttled to ~12 Hz (`>= 85ms`).
- **Settings & Onboarding (`src/airspace/AirSpaceSettings.ts`, `src/airspace/AirTutorialLogic.ts`, `src/pages/airspace/components/AirTutorialOverlay.tsx`)** — Schema-versioned local persistence (`playcam_airspace_prefs_v8` with legacy `v4` migration and corruption recovery), 6-category Settings panel, and 10-step interactive tutorial driven strictly by real tracking signals.

---

## 2. Camera Requirements & Supported Gestures

- **Camera Requirements:** HTTPS origin (or `localhost`), desktop webcam (720p recommended), even front lighting, seated ~40–70 cm from the lens.
- **Supported Gestures:**
  - `pinch` — Short pinch clicks; sustained pinch (`>= 260ms`) drags panels, sliders, or 3D objects.
  - `open_palm` — Steady open palm toggles the navigation menu.
  - `two_finger` — Vertical scroll inside panels; sideways swipe cycles deck tabs.
  - `pointing` — Single index extended for damped precision cursor control.
  - `closed_fist` — Grab and drag unlocked workspace panels.
  - `thumb_up` — Confirm selection or trigger mapped shortcut (supports `cycle_mode`).
  - `two_hand_spread` / `two_hand_pinch_zoom` — Scale selected 3D object or focused panel from anchored initial span.
  - `two_hand_swipe` — Translate selected 3D object using two-hand midpoint.
  - `two_hand_rotate` — Rotate selected 3D object using inter-hand tilt angle.

## 3. Interaction Modes & Calibration

- **Precision Mode:** Accurate cursor control, pinch click/drag, slider adjustment, head navigation off by default.
- **Navigation Mode:** Open palm menu, two-finger scroll, head left/right section switching enabled, pinch confirm.
- **Creative Mode:** Faster spatial cursor, pinch select/move, two-hand scale/move/rotate on Creative Canvas.
- **Mode Switch Safety:** Switching modes is blocked automatically while dragging a panel, scrubbing a slider, or performing a two-hand manipulation.
- **Keyboard Fallbacks:** `1`/`2`/`3` switch modes, `Alt+←`/`Alt+→` switch sections, `M` toggles menu, `T` opens tutorial, `Space` pauses/resumes, `Esc` closes menus or triggers emergency pause.
- **Calibration:** 5-target wizard (`center`, `top_left`, `top_right`, `bottom_right`, `bottom_left`) with failed-span rejection, manual capture button, recalibration, clear calibration, and neutral head/gaze reset.

---

## 4. Privacy & Security Audit (Verified in Code)

- **Local Processing Only:** Static grep across `src/airspace/`, `src/pages/airspace/`, `src/vision/`, and `src/core/` confirms **zero** `fetch()`, `XMLHttpRequest`, `sendBeacon()`, or `WebSocket` calls.
- **No Stored Media or Biometrics:** `localStorage` stores only sanitized preferences (`playcam_airspace_prefs_v8`) and reach bounds (`playcam_airspace_calibration_v3`). No webcam video, frames, or facial images are stored.
- **No Exposed Secrets:** Static scan confirms zero API keys, secrets, or `process.env` / `import.meta.env` credentials in frontend code or `vercel.json`.
- **Track Termination:** `stopCameraAndExitToIntro()` and `dispose()` call `cameraManager.stop()` / `dispose()`, stop animation loops, disconnect `ResizeObserver`, remove `devicechange` / `webglcontextlost` listeners, and dispose Three.js geometries, materials, and `PMREMGenerator` targets.
- **HTTPS External Assets (Verified HTTP 200):**
  - `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm/vision_wasm_internal.js` → `200`
  - `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` → `200`
  - `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task` → `200`
- **Security Headers (`vercel.json`):** `Permissions-Policy: camera=(self), microphone=()`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`.

---

## 5. Browser Compatibility (Expected vs. Verified)

| Browser | Camera / WebRTC / WASM / WebGL | Status |
| :--- | :--- | :--- |
| Chrome / Edge (Desktop, Chromium) | Full `getUserMedia`, WebGL2, MediaPipe GPU/CPU | Expected primary target — **live browser test pending** |
| Firefox (Desktop) | `getUserMedia`, WebGL2, MediaPipe WASM (CPU fallback if GPU unavailable) | Code-compatible — **live browser test pending** |
| Safari (Desktop macOS) | `getUserMedia`, WebGL2, strict HTTPS camera prompt | Code-compatible — **live browser test pending** |
| Software / No-WebGL environments | Falls back to 2D spatial stage and ambient CSS backdrop | Fallback verified in code |

---

## 6. Deployment (Vercel)

1. Push the repository to your Git provider and import it into Vercel.
2. Vercel automatically reads `vercel.json` (`framework: vite`, `buildCommand: npm run build`, `outputDirectory: dist`, SPA rewrites, immutable `/assets/*` caching, and `Permissions-Policy: camera=(self), microphone=()`).
3. No secret environment variables are required for AirSpace itself. (Keep `.env.example` free of real keys; do not expose server secrets with a `VITE_` prefix.)
4. Vercel serves HTTPS automatically, which is required for browser `getUserMedia` camera access.
5. **Deployment Status:** Configuration is prepared and local production build succeeds; **actual Vercel deployment has not been run from this environment.**

---

## 7. Troubleshooting

- **Camera blocked / `NotAllowedError`:** Allow camera access in browser site settings, ensure HTTPS (or `localhost`), and click **Retry Launch**.
- **Camera busy / `NotReadableError`:** Close other apps/tabs using the webcam (Zoom, Meet, OBS), then retry.
- **Model loading failure:** Confirm outbound HTTPS access to `cdn.jsdelivr.net` and `storage.googleapis.com`, then retry.
- **Poor tracking / jitter:** Add front lighting (or toggle Low-Light Boost), recalibrate in Settings → Camera, increase smoothing, or raise dead zone.
- **WebGL unavailable:** AirSpace automatically drops back to its 2D Creative Stage and static ambient gradient.
- **Corrupted settings:** AirSpace automatically recovers to defaults and removes corrupted JSON on load; use **Settings → Help → Reset All Settings** anytime.

---

## 8. Phase 10 Final QA Report

### A. Fully Implemented & Automated-Test Verified
- 33 / 33 automated Node unit tests passing across `phase3.test.ts`–`phase8.test.ts` (~3.2s total):
  - Calibration range mapping, failed-span rejection, coordinate space conversions.
  - Virtual cursor dead zone, speed scaling, precision mode, reduced-motion trail suppression, anti-jump tracking-loss recovery.
  - Gesture classification (`pinch`, `open_palm`, `closed_fist`, `pointing`, `two_finger`, `thumb_up`, two-hand spread/closer/swipe/rotate), tracking-loss safety, mapping conflict validation, `enabledGestures`, `activationDelayScale`, `cooldownScale`, `releaseOffset`.
  - Interaction coordinator: hover, click, double-click debounce, panel drag/drop, slider adjustment, bounded two-finger scroll, destructive confirmation, safety locks, `cycle_mode`.
  - Head navigation delay/latching/neutral-reset/cooldown and configurable tilt action.
  - Two-hand anchored scaling, spike clamping, translation, rotation, and confidence-drop teardown.
  - Settings sanitization, legacy `v4` migration, corrupted JSON recovery, safe mode-switch guards.
  - 10-step tutorial real-signal progression logic (`evaluateTutorialStepProgress`).
  - `PlayCamMediaPlayer`, `AirWindowManager`, and `EffectManager` parameter updates.
- `npm run build` (`vite build`) and `npm run lint` (`tsc --noEmit`) pass with **0 errors**.
- HTTP `200` verified locally on `/`, `/studio`, and `/airspace`.
- Static privacy/security audit and HTTPS `200` reachability of all 3 MediaPipe runtime URLs verified.

### B. Implemented, Requires Live Webcam / Browser Verification
- Full 25-step live user journey with real webcam hardware (permission grant, live hand/face/head detection, live gesture false-positive/missed-detection rates, live lighting/distance/angle/occlusion tests, live camera unplug recovery).
- Visual inspection of every rendered screen and state (intro, loading, error, calibration, active workspace, paused, tracking lost, tutorial) in real desktop browsers (Chrome, Edge, Firefox, Safari).
- Live runtime telemetry: actual webcam FPS, MediaPipe inference latency/FPS, cursor latency, GPU/CPU/memory profiling.
- Actual Vercel deployment (prepared, not executed in this environment).

### C. Experimental Features (OFF by Default)
- Gaze / iris tracking cursor (`enableGazeTracking: false`)
- Facial blink signals (`enableFacialSignals: false`, `enableBlinkSelect: false`)
- Head-turn navigation (`enableHeadNavigation: false` in Precision/Creative; enabled in Navigation Mode)

### D. Features Not Implemented
- Automated self-hosted bundling of `.task` / WASM MediaPipe binaries inside `public/` (currently loaded over HTTPS from jsDelivr / Google Cloud Storage with HTTP 200 verification).
- Automated headless browser / Playwright visual regression suite.
- Server-side cloud sync for preferences (intentionally local-only for privacy).

### E. Known Issues & Optimization Notes
- **Large lazy chunks:** Production build outputs `capabilities` (`~2.2 MB` uncompressed, Three.js/R3F/Drei) and `AirSpacePage` (`~872 KB` uncompressed). Routes are lazy-loaded, so the landing page remains light, but further manual chunk splitting could improve initial AirSpace load time.
- **No live gesture accuracy metrics yet:** Per QA policy, zero accuracy percentages are claimed until measured with real human webcam sessions.

### F. Production Bundle Measurements (`dist/assets/`)
- `index-BcHx-SjV.js`: `646 KB`
- `index-DHYoHoVA.css`: `77 KB`
- `LandingPage-C-s6PAKF.js`: `298 KB`
- `StudioPage-DLOz0AAf.js`: `154 KB`
- `PlayCamCanvas-CafxX8xX.js`: `186 KB`
- `HandTrackerService-pqIG-i_M.js`: `349 KB`
- `AirSpacePage-COoklda6.js`: `872 KB`
- `capabilities-7s5on88i.js`: `2.2 MB`

*(Note: Live webcam FPS, inference ms, cursor latency, CPU, and RAM measurements require a real browser with webcam access and are intentionally not fabricated.)*

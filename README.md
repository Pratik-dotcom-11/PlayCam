# PlayCam & AirSpace

Browser-based computer vision playground (`/` Landing, `/studio` PlayCam Studio, `/airspace` hands-free AirSpace environment). All webcam processing runs locally inside the browser.

## Scripts

- `npm run dev` — Start local dev server (port 3000)
- `npm run build` — Build production bundle to `dist/`
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npx tsx --test src/airspace/__tests__/phase*.test.ts` — Run automated AirSpace test suite (33 tests)

## Documentation

See [`docs/AIRSPACE_QA_AND_DEPLOYMENT.md`](docs/AIRSPACE_QA_AND_DEPLOYMENT.md) for architecture, supported gestures, interaction modes, calibration, privacy/security audit, browser compatibility, troubleshooting, Vercel deployment, and the honest Phase 10 QA report.

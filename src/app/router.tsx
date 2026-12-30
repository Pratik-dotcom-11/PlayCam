import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ROUTES } from '../core/config/app';

const LandingPage = lazy(() =>
  import('../pages/landing/LandingPage').then((mod) => ({ default: mod.LandingPage })),
);
const StudioPage = lazy(() =>
  import('../pages/studio/StudioPage').then((mod) => ({ default: mod.StudioPage })),
);
const AirSpacePage = lazy(() =>
  import('../pages/airspace/AirSpacePage').then((mod) => ({ default: mod.AirSpacePage })),
);

function RouteFallback() {
  return (
    <div
      role="status"
      aria-label="Loading PlayCam"
      className="min-h-screen bg-[#171715] flex items-center justify-center"
    >
      <div className="h-6 w-6 rounded-full border-2 border-[#D8794D]/25 border-t-[#D8794D] animate-spin" />
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path={ROUTES.landing} element={<LandingPage />} />
          <Route path={ROUTES.studio} element={<StudioPage />} />
          <Route path={ROUTES.airspace} element={<AirSpacePage />} />
          <Route path="*" element={<Navigate to={ROUTES.landing} replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

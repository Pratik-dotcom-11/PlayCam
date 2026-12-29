import { MotionConfig } from 'framer-motion';
import type { ReactNode } from 'react';
import { ErrorBoundary } from '../components/ui';

interface AppProvidersProps {
  readonly children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <ErrorBoundary fallbackTitle="PlayCam encountered a runtime error">
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ErrorBoundary>
  );
}

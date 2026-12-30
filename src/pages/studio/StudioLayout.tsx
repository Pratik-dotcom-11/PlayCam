import type { ReactNode } from 'react';

interface StudioLayoutProps {
  readonly topBar: ReactNode;
  readonly children: ReactNode;
}

export function StudioLayout({ topBar, children }: StudioLayoutProps) {
  return (
    <div className="h-[100dvh] w-full bg-[#0D0D0B] text-[#F1EDE4] flex flex-col overflow-hidden">
      {topBar}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">{children}</div>
    </div>
  );
}

import type { ReactNode } from 'react';

interface StudioLayoutProps {
  readonly topBar: ReactNode;
  readonly dock: ReactNode;
  readonly children: ReactNode;
}

export function StudioLayout({ topBar, dock, children }: StudioLayoutProps) {
  return (
    <div className="h-[100dvh] w-full bg-[#06070B] text-[#F4F6FA] flex flex-col overflow-hidden">
      {topBar}
      <div className="flex-1 min-h-0 flex overflow-hidden">{children}</div>
      {dock}
    </div>
  );
}

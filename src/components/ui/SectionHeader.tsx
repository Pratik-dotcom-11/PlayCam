import type { ReactNode } from 'react';

interface SectionHeaderProps {
  readonly index?: string;
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
}

export function SectionHeader({ index, title, description, action }: SectionHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[rgba(241,237,228,0.10)]">
      <div className="max-w-2xl">
        {index ? (
          <p className="font-mono text-xs tabular-nums text-[#8B927E] mb-2">{index}</p>
        ) : null}
        <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F1EDE4]">
          {title}
        </h2>
        {description ? (
          <p className="mt-3 text-base leading-relaxed text-[#A8A398] max-w-[65ch]">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

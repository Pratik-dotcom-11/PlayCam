import { Keyboard, Lock, X } from 'lucide-react';

interface StudioHelpModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

const SHORTCUTS: readonly { readonly key: string; readonly action: string }[] = [
  { key: 'Space', action: 'Start or stop camera' },
  { key: 'S', action: 'Capture PNG screenshot locally' },
  { key: 'R', action: 'Start or stop short video recording' },
  { key: 'M', action: 'Toggle mirror preview' },
  { key: 'D', action: 'Toggle gesture debug panel' },
  { key: 'F', action: 'Toggle fullscreen stage' },
  { key: '[ / ]', action: 'Previous / next effect' },
  { key: '?', action: 'Toggle this help dialog' },
  { key: 'Esc', action: 'Close open panels or dialogs' },
];

export function StudioHelpModal({ open, onClose }: StudioHelpModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts and privacy"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-white/15 bg-[#090C14] p-5 sm:p-6 text-[#CBD5E1] shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F4F6FA]">
              Shortcuts &amp; Privacy
            </h2>
            <p className="mt-1 text-xs text-[#9BA5B7]">
              Quick controls for PlayCam Studio and how your camera feed is handled.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-white/10 text-[#9BA5B7] hover:text-[#F4F6FA] hover:border-white/25 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <section className="py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F6FA] mb-3">
            <Keyboard className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
            <span>Keyboard shortcuts</span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
            {SHORTCUTS.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-3 py-1">
                <span className="text-[#9BA5B7]">{item.action}</span>
                <kbd className="px-2 py-0.5 rounded border border-white/15 bg-[#0E1320] font-mono text-[11px] text-[#F4F6FA] whitespace-nowrap shrink-0">
                  {item.key}
                </kbd>
              </li>
            ))}
          </ul>
        </section>

        <section className="pt-4 space-y-2 text-xs leading-relaxed text-[#9BA5B7]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F6FA]">
            <Lock className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
            <span>Local-only camera privacy</span>
          </div>
          <p>
            Every video frame, MediaPipe landmark detection, gesture classification, and visual effect runs entirely inside your browser. PlayCam never uploads or stores camera footage on any server.
          </p>
          <p>
            Screenshots and video clips are generated locally and saved directly to your device only when you click capture or stop recording. Active camera tracks stop automatically when you stop the camera or exit Studio.
          </p>
        </section>
      </div>
    </div>
  );
}

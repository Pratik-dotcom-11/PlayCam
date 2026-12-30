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

      <div className="relative z-10 w-full max-w-lg rounded-[2px] border border-[rgba(241,237,228,0.16)] bg-[#24231F] p-5 sm:p-6 text-[#D9D3C7] shadow-2xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[rgba(241,237,228,0.10)]">
          <div>
            <h2 className="font-display text-lg font-medium text-[#F1EDE4]">
              Shortcuts &amp;{' '}
              <span className="font-editorial italic font-normal text-[22px] text-[#D8794D]">
                Privacy
              </span>
            </h2>
            <p className="mt-1 text-xs text-[#A8A398]">
              Quick controls for PlayCam Studio and how your camera feed is handled.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="w-9 h-9 inline-flex items-center justify-center rounded-[2px] border border-[rgba(241,237,228,0.12)] text-[#A8A398] hover:text-[#F1EDE4] hover:border-[#D8794D] hover:bg-[#343129] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <section className="py-4 border-b border-[rgba(241,237,228,0.10)]">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#D8794D] mb-3">
            <Keyboard className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
            <span>Keyboard shortcuts</span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
            {SHORTCUTS.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-3 py-1">
                <span className="text-[#A8A398]">{item.action}</span>
                <kbd className="px-2 py-0.5 rounded-[2px] border border-[rgba(241,237,228,0.14)] bg-[#2C2A25] font-mono text-[11px] text-[#F1EDE4] whitespace-nowrap shrink-0">
                  {item.key}
                </kbd>
              </li>
            ))}
          </ul>
        </section>

        <section className="pt-4 space-y-2 text-xs leading-relaxed text-[#A8A398]">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#C6D47B]">
            <Lock className="w-3.5 h-3.5 text-[#8B927E]" aria-hidden="true" />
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

import { AnimatePresence, motion } from 'framer-motion';
import { Play, X } from 'lucide-react';
import type { AirInteractionRegistry } from '../../../airspace';
import { GestureIllustration, type GestureIllustrationKind } from './AirGestureIcons';
import { useRegisterAirTarget } from './AirTargetBinding';

interface AirGestureHelpModalProps {
  readonly open: boolean;
  readonly registry: AirInteractionRegistry;
  readonly hoveredTargetId?: string | null;
  readonly reducedMotion: boolean;
  readonly onClose: () => void;
  readonly onOpenGuidedPractice: () => void;
}

const CORE_GESTURES: readonly {
  readonly id: GestureIllustrationKind;
  readonly name: string;
  readonly action: string;
  readonly tip: string;
}[] = [
  {
    id: 'point',
    name: 'Point',
    action: 'Move the cursor',
    tip: 'Extend your index finger and move your hand smoothly across the screen.',
  },
  {
    id: 'pinch',
    name: 'Quick pinch',
    action: 'Click',
    tip: 'Gently touch your thumb and index fingertip together, then let go.',
  },
  {
    id: 'pinch_hold',
    name: 'Pinch & hold',
    action: 'Drag objects',
    tip: 'Keep your fingers pinched to move panels, sliders, or 3D shapes.',
  },
  {
    id: 'two_finger',
    name: 'Two fingers',
    action: 'Scroll up & down',
    tip: 'Hold up your index and middle fingers together and glide vertically.',
  },
  {
    id: 'open_palm',
    name: 'Open palm',
    action: 'Open or close menu',
    tip: 'Show all five fingers facing the camera to bring up the Quick Menu.',
  },
];

function HelpCloseButton({
  registry,
  hoveredTargetId,
  onClose,
}: {
  readonly registry: AirInteractionRegistry;
  readonly hoveredTargetId?: string | null;
  readonly onClose: () => void;
}) {
  const ref = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id: 'help-close',
    label: 'Close Help',
    type: 'button',
    enabled: true,
    priority: 120,
    onActivate: onClose,
  });
  const isHovered = hoveredTargetId === 'help-close';

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClose}
      aria-label="Close gesture help"
      className={`w-9 h-9 inline-flex items-center justify-center border transition-colors cursor-pointer ${
        isHovered
          ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#F1EDE4]'
          : 'border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#A8A398] hover:text-[#F1EDE4]'
      }`}
    >
      <X className="w-4 h-4" aria-hidden="true" />
    </button>
  );
}

export function AirGestureHelpModal({
  open,
  registry,
  hoveredTargetId,
  reducedMotion,
  onClose,
  onOpenGuidedPractice,
}: AirGestureHelpModalProps) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Gesture guide"
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171715]/78 backdrop-blur-[4px] p-4 sm:p-6 pointer-events-auto"
          onClick={onClose}
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-3xl max-h-[88dvh] overflow-y-auto bg-[#171715] border border-[rgba(241,237,228,0.16)] p-6 sm:p-8 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[rgba(241,237,228,0.10)]">
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
                  Simple hand gestures
                </h2>
                <p className="text-[13.5px] text-[#A8A398]">
                  Move naturally in front of your camera. You can always use your mouse or keyboard too.
                </p>
              </div>
              <HelpCloseButton
                registry={registry}
                hoveredTargetId={hoveredTargetId}
                onClose={onClose}
              />
            </div>

            {/* 5 illustrated core gestures */}
            <div className="divide-y divide-[rgba(241,237,228,0.08)]">
              {CORE_GESTURES.map((g) => (
                <div
                  key={g.id}
                  className="py-4 first:pt-1 last:pb-1 flex items-center gap-5"
                >
                  <div className="shrink-0 w-16 h-16 bg-[#24231F] border border-[rgba(241,237,228,0.08)] flex items-center justify-center">
                    <GestureIllustration kind={g.id} className="w-12 h-12" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="font-display text-[15px] font-semibold text-[#F1EDE4]">
                        {g.name}
                      </span>
                      <span className="text-[#8B927E]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[13.5px] font-medium text-[#D8794D]">{g.action}</span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-[#A8A398]">{g.tip}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Quiet optional head note & keyboard fallback */}
            <div className="pt-4 border-t border-[rgba(241,237,228,0.10)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 text-[12px] text-[#8B927E]">
                <p>Optional: Turn your head left or right in Navigation mode to switch views.</p>
                <p>Keyboard: 1 / 2 / 3 modes · M menu · H help · Space pause · Esc stop</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGuidedPractice();
                }}
                className="shrink-0 px-4 h-9 inline-flex items-center justify-center gap-2 bg-[#D8794D] text-[#171715] text-[12.5px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Practice gestures</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

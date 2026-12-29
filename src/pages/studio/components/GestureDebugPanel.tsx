import type { GestureConfig, GestureFrameSnapshot } from '../../../core/types';
import { GESTURE_LABELS } from '../../../gestures';

interface GestureDebugPanelProps {
  readonly snapshot: GestureFrameSnapshot | null;
  readonly config: GestureConfig;
  readonly onClose: () => void;
}

export function GestureDebugPanel({ snapshot, config, onClose }: GestureDebugPanelProps) {
  const hands = snapshot?.hands ?? [];
  const arms = snapshot?.arms;
  const recent = snapshot?.recentEvents ?? [];

  return (
    <aside
      aria-label="Gesture recognition debugger"
      className="absolute top-14 right-3 sm:right-4 z-30 w-[min(300px,calc(100%-1.5rem))] max-h-[calc(100%-7.5rem)] overflow-y-auto rounded-xl border border-white/15 bg-[#06070B]/92 backdrop-blur-md p-3.5 text-xs text-[#CBD5E1] shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
        <div>
          <h3 className="font-display text-xs font-semibold text-[#F4F6FA]">
            Gesture Debugger
          </h3>
          <p className="text-[10px] font-mono text-[#6F7B90]">
            Enter &lt;{config.pinchEnter.toFixed(2)} · Exit &gt;{config.pinchExit.toFixed(2)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-2 py-1 rounded border border-white/10 text-[10px] text-[#9BA5B7] hover:text-[#F4F6FA] hover:border-white/25 cursor-pointer"
        >
          Hide
        </button>
      </div>

      {/* Per-hand live gesture metrics */}
      <div className="py-2.5 space-y-2.5 border-b border-white/[0.08]">
        <div className="text-[10px] uppercase tracking-wider text-[#6F7B90]">Hands</div>
        {hands.length === 0 ? (
          <p className="text-[11px] text-[#6F7B90]">No hands detected in frame.</p>
        ) : (
          hands.map((hand, idx) => {
            const label = hand.activeGesture ? GESTURE_LABELS[hand.activeGesture] : 'Neutral';
            const confPct = Math.round(hand.confidence * 100);
            const pinchPct = Math.max(0, Math.min(100, Math.round((hand.pinchRatio / 1.2) * 100)));
            const enterPos = Math.max(0, Math.min(100, (config.pinchEnter / 1.2) * 100));
            const exitPos = Math.max(0, Math.min(100, (config.pinchExit / 1.2) * 100));

            return (
              <div key={`${hand.handedness}-${idx}`} className="space-y-1.5 rounded-lg bg-white/[0.03] p-2 border border-white/[0.06]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#F4F6FA]">
                    {hand.handedness}
                  </span>
                  <span className="font-mono text-[11px] text-[#22D3EE]">
                    {label} · {confPct}%
                  </span>
                </div>

                {/* Confidence bar */}
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#22D3EE] transition-all duration-75"
                    style={{ width: `${confPct}%` }}
                  />
                </div>

                {/* Pinch hysteresis gauge */}
                <div className="pt-1 space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-[#9BA5B7]">
                    <span>Pinch ratio: {hand.pinchRatio.toFixed(2)}</span>
                    <span className={hand.isPinching ? 'text-[#22D3EE]' : 'text-[#6F7B90]'}>
                      {hand.isPinching ? 'LOCKED' : 'OPEN'}
                    </span>
                  </div>
                  <div className="relative h-2 rounded bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hand.isPinching ? 'bg-[#22D3EE]' : 'bg-[#8B5CF6]/80'
                      }`}
                      style={{ width: `${pinchPct}%` }}
                    />
                    {/* Enter threshold marker */}
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-px bg-[#34D399]"
                      style={{ left: `${enterPos}%` }}
                    />
                    {/* Exit threshold marker */}
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-px bg-[#FBBF24]"
                      style={{ left: `${exitPos}%` }}
                    />
                  </div>
                </div>

                {/* Velocity & rotation */}
                <div className="flex justify-between text-[10px] font-mono text-[#9BA5B7] tabular-nums">
                  <span>Vel {hand.velocity.speed.toFixed(2)}</span>
                  <span>Rot {Math.round(hand.rotationDeg)}°</span>
                  <span>
                    {hand.fingers.thumb ? 'T' : '·'}
                    {hand.fingers.index ? 'I' : '·'}
                    {hand.fingers.middle ? 'M' : '·'}
                    {hand.fingers.ring ? 'R' : '·'}
                    {hand.fingers.pinky ? 'P' : '·'}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Arm motion readout */}
      <div className="py-2.5 space-y-1 border-b border-white/[0.08]">
        <div className="flex items-baseline justify-between">
          <span className="text-[10px] uppercase tracking-wider text-[#6F7B90]">Arms</span>
          <span className="font-mono text-[10px] text-[#22D3EE]">
            {arms?.detected ? arms.action.toUpperCase() : 'NO POSE'}
          </span>
        </div>
        {arms?.detected ? (
          <div className="flex justify-between text-[10px] font-mono text-[#9BA5B7] tabular-nums">
            <span>L lift {arms.leftLift.toFixed(2)}</span>
            <span>R lift {arms.rightLift.toFixed(2)}</span>
          </div>
        ) : null}
      </div>

      {/* Recent transition events */}
      <div className="pt-2.5 space-y-1.5">
        <div className="text-[10px] uppercase tracking-wider text-[#6F7B90]">Recent transitions</div>
        {recent.length === 0 ? (
          <p className="text-[11px] text-[#6F7B90]">Waiting for gestures…</p>
        ) : (
          <ul className="space-y-1 max-h-28 overflow-y-auto font-mono text-[10px]">
            {recent.slice(0, 6).map((ev, i) => (
              <li key={`${ev.timestampMs}-${ev.type}-${i}`} className="flex items-center justify-between gap-2 text-[#CBD5E1]">
                <span className="truncate">
                  {GESTURE_LABELS[ev.type]} ({ev.phase})
                </span>
                <span className="text-[#6F7B90] tabular-nums shrink-0">
                  {Math.round(ev.confidence * 100)}%
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

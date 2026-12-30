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
      className="absolute top-14 right-3 sm:right-4 z-30 w-[min(300px,calc(100%-1.5rem))] max-h-[calc(100%-7.5rem)] overflow-y-auto rounded-[2px] border border-[rgba(241,237,228,0.14)] bg-[#24231F]/95 backdrop-blur-md p-3.5 text-xs text-[#D9D3C7] shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[rgba(241,237,228,0.10)]">
        <div>
          <h3 className="font-display text-xs font-semibold text-[#F1EDE4]">
            Gesture Debugger
          </h3>
          <p className="text-[10px] font-mono text-[#8B927E]">
            Enter &lt;{config.pinchEnter.toFixed(2)} · Exit &gt;{config.pinchExit.toFixed(2)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-2 py-1 rounded-[2px] border border-[rgba(241,237,228,0.12)] text-[10px] text-[#A8A398] hover:text-[#F1EDE4] hover:border-[#D8794D] cursor-pointer"
        >
          Hide
        </button>
      </div>

      {/* Per-hand live gesture metrics */}
      <div className="py-2.5 space-y-2.5 border-b border-[rgba(241,237,228,0.10)]">
        <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8B927E]">Hands</div>
        {hands.length === 0 ? (
          <p className="text-[11px] text-[#787469]">No hands detected in frame.</p>
        ) : (
          hands.map((hand, idx) => {
            const label = hand.activeGesture ? GESTURE_LABELS[hand.activeGesture] : 'Neutral';
            const confPct = Math.round(hand.confidence * 100);
            const pinchPct = Math.max(0, Math.min(100, Math.round((hand.pinchRatio / 1.2) * 100)));
            const enterPos = Math.max(0, Math.min(100, (config.pinchEnter / 1.2) * 100));
            const exitPos = Math.max(0, Math.min(100, (config.pinchExit / 1.2) * 100));

            return (
              <div
                key={`${hand.handedness}-${idx}`}
                className="space-y-1.5 rounded-[2px] bg-[#2C2A25] p-2.5 border border-[rgba(241,237,228,0.08)]"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#F1EDE4]">
                    {hand.handedness}
                  </span>
                  <span className="font-mono text-[11px] text-[#C6D47B]">
                    {label} · {confPct}%
                  </span>
                </div>

                {/* Confidence bar */}
                <div className="h-1.5 w-full bg-[rgba(241,237,228,0.10)] overflow-hidden">
                  <div
                    className="h-full bg-[#D8794D] transition-all duration-75"
                    style={{ width: `${confPct}%` }}
                  />
                </div>

                {/* Pinch hysteresis gauge */}
                <div className="pt-1 space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-[#A8A398]">
                    <span>Pinch ratio: {hand.pinchRatio.toFixed(2)}</span>
                    <span className={hand.isPinching ? 'text-[#C6D47B]' : 'text-[#787469]'}>
                      {hand.isPinching ? 'LOCKED' : 'OPEN'}
                    </span>
                  </div>
                  <div className="relative h-2 bg-[rgba(241,237,228,0.10)] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hand.isPinching ? 'bg-[#C6D47B]' : 'bg-[#D8794D]/85'
                      }`}
                      style={{ width: `${pinchPct}%` }}
                    />
                    {/* Enter threshold marker */}
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-px bg-[#C6D47B]"
                      style={{ left: `${enterPos}%` }}
                    />
                    {/* Exit threshold marker */}
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 w-px bg-[#D8A256]"
                      style={{ left: `${exitPos}%` }}
                    />
                  </div>
                </div>

                {/* Velocity & rotation */}
                <div className="flex justify-between text-[10px] font-mono text-[#A8A398] tabular-nums">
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
      <div className="py-2.5 space-y-1 border-b border-[rgba(241,237,228,0.10)]">
        <div className="flex items-baseline justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8B927E]">Arms</span>
          <span className="font-mono text-[10px] text-[#C6D47B]">
            {arms?.detected ? arms.action.toUpperCase() : 'NO POSE'}
          </span>
        </div>
        {arms?.detected ? (
          <div className="flex justify-between text-[10px] font-mono text-[#A8A398] tabular-nums">
            <span>L lift {arms.leftLift.toFixed(2)}</span>
            <span>R lift {arms.rightLift.toFixed(2)}</span>
          </div>
        ) : null}
      </div>

      {/* Recent transition events */}
      <div className="pt-2.5 space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8B927E]">
          Recent transitions
        </div>
        {recent.length === 0 ? (
          <p className="text-[11px] text-[#787469]">Waiting for gestures…</p>
        ) : (
          <ul className="space-y-1 max-h-28 overflow-y-auto font-mono text-[10px]">
            {recent.slice(0, 6).map((ev, i) => (
              <li
                key={`${ev.timestampMs}-${ev.type}-${i}`}
                className="flex items-center justify-between gap-2 text-[#D9D3C7]"
              >
                <span className="truncate">
                  {GESTURE_LABELS[ev.type]} ({ev.phase})
                </span>
                <span className="text-[#8B927E] tabular-nums shrink-0">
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

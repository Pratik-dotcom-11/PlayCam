import { useEffect, useRef } from 'react';
import type {
  AirInteractionRegistry,
  AirSliderTargetConfig,
  AirTargetElementType,
} from '../../../airspace';

interface UseRegisterAirTargetOptions {
  readonly registry: AirInteractionRegistry;
  readonly id: string;
  readonly label: string;
  readonly type: AirTargetElementType;
  readonly enabled?: boolean;
  readonly priority?: number;
  readonly panelId?: string | null;
  readonly panelZIndex?: number;
  readonly scrollContainerId?: string | null;
  readonly destructive?: boolean;
  readonly destructiveDescription?: string;
  readonly sliderConfig?: AirSliderTargetConfig;
  readonly onActivate?: () => void;
  readonly onDoubleActivate?: () => void;
  readonly onSliderChange?: (nextValue: number) => void;
}

/**
 * Registers an actual mounted DOM element inside the controlled AirInteractionRegistry
 * with its live viewport bounding rect and explicit typed action callbacks.
 */
export function useRegisterAirTarget<T extends HTMLElement = HTMLElement>(
  options: UseRegisterAirTargetOptions,
): React.RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const {
    registry,
    id,
    label,
    type,
    enabled = true,
    priority = 1,
    panelId = null,
    panelZIndex = 10,
    scrollContainerId = null,
    destructive = false,
    destructiveDescription,
    sliderConfig,
  } = options;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const getRect = () => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    };

    const unregister = registry.register({
      id,
      label,
      type,
      rect: getRect(),
      enabled,
      priority,
      panelId,
      panelZIndex,
      scrollContainerId,
      destructive,
      destructiveDescription,
      sliderConfig,
      onActivate: optionsRef.current.onActivate
        ? () => optionsRef.current.onActivate?.()
        : undefined,
      onDoubleActivate: optionsRef.current.onDoubleActivate
        ? () => optionsRef.current.onDoubleActivate?.()
        : undefined,
      onSliderChange: optionsRef.current.onSliderChange
        ? (v) => optionsRef.current.onSliderChange?.(v)
        : undefined,
    });

    const syncRect = () => {
      const r = el.getBoundingClientRect();
      registry.updateRect(
        id,
        { x: r.left, y: r.top, width: r.width, height: r.height },
        panelZIndex,
      );
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncRect) : null;
    ro?.observe(el);

    const interval = window.setInterval(syncRect, 140);
    window.addEventListener('resize', syncRect);

    return () => {
      ro?.disconnect();
      window.clearInterval(interval);
      window.removeEventListener('resize', syncRect);
      unregister();
    };
  }, [
    registry,
    id,
    label,
    type,
    enabled,
    priority,
    panelId,
    panelZIndex,
    scrollContainerId,
    destructive,
    destructiveDescription,
    sliderConfig?.min,
    sliderConfig?.max,
    sliderConfig?.step,
    sliderConfig?.value,
    sliderConfig?.unit,
  ]);

  return ref;
}

export function useRegisterAirScrollContainer(
  registry: AirInteractionRegistry,
  id: string,
): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const getRect = () => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    };

    const unregister = registry.registerScrollContainer({
      id,
      rect: getRect(),
      scrollBy: (deltaY: number) => {
        el.scrollBy({ top: deltaY, behavior: 'auto' });
      },
      canScroll: () => el.scrollHeight > el.clientHeight + 2,
    });

    const sync = () => registry.updateScrollContainerRect(id, getRect());
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    const interval = window.setInterval(sync, 220);
    window.addEventListener('resize', sync);

    return () => {
      ro?.disconnect();
      window.clearInterval(interval);
      window.removeEventListener('resize', sync);
      unregister();
    };
  }, [registry, id]);

  return ref;
}

import { useMemo } from 'react';
import { probeCameraCapabilities } from '../../camera';
import { probeWebGLCapabilities } from '../../graphics';
import { StudioLayout } from './StudioLayout';

interface ProbeRow {
  readonly label: string;
  readonly value: string;
  readonly ok: boolean;
}

export function StudioPage() {
  const camera = useMemo(() => probeCameraCapabilities(), []);
  const webgl = useMemo(() => probeWebGLCapabilities(), []);

  const probeRows: readonly ProbeRow[] = [
    {
      label: 'Secure context',
      value: camera.isSecureContext ? 'Available' : 'Unavailable (HTTPS required)',
      ok: camera.isSecureContext,
    },
    {
      label: 'MediaDevices API',
      value: camera.hasGetUserMedia ? 'Supported' : 'Not exposed',
      ok: camera.hasGetUserMedia,
    },
    {
      label: 'WebGL2 context',
      value: webgl.webgl2 ? 'Supported' : webgl.supported ? 'WebGL1 only' : 'Unavailable',
      ok: webgl.webgl2,
    },
    {
      label: 'Graphics tier',
      value: webgl.isSoftwareRenderer
        ? `${webgl.qualityTier} (software renderer)`
        : webgl.qualityTier,
      ok: webgl.supported,
    },
  ];

  return (
    <StudioLayout>
      <div className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section
          aria-label="Camera viewport"
          className="lg:col-span-8 min-h-[420px] sm:min-h-[540px] rounded-xl border border-white/[0.08] bg-[#090B12] flex items-center justify-center p-8"
        >
          <div className="max-w-md text-center">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F4F6FA]">
              Studio viewport ready for Phase 2
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#9BA5B7]">
              Live webcam streaming, MediaPipe computer vision, real-time visual
              effects, and gesture controls are not implemented in Phase 0. No
              camera permission is requested here yet.
            </p>
          </div>
        </section>

        <aside
          aria-label="Runtime capability check"
          className="lg:col-span-4 rounded-xl playcam-glass p-6"
        >
          <h2 className="font-display text-base font-semibold text-[#F4F6FA]">
            Browser capability check
          </h2>
          <p className="mt-1.5 text-sm text-[#9BA5B7]">
            Live environment probes from the camera and graphics modules.
          </p>

          <dl className="mt-6 divide-y divide-white/[0.08]">
            {probeRows.map((row) => (
              <div
                key={row.label}
                className="py-3.5 flex items-baseline justify-between gap-4"
              >
                <dt className="text-sm text-[#9BA5B7]">{row.label}</dt>
                <dd
                  className={`text-sm font-medium text-right ${
                    row.ok ? 'text-[#F4F6FA]' : 'text-[#FBBF24]'
                  }`}
                >
                  {row.value}
                </dd>
              </div>
            ))}
            <div className="py-3.5 flex flex-col gap-1">
              <dt className="text-sm text-[#9BA5B7]">GPU renderer string</dt>
              <dd className="font-mono text-xs text-[#9BA5B7] break-words">
                {webgl.renderer}
              </dd>
            </div>
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="text-sm text-[#9BA5B7]">Max texture size</dt>
              <dd className="font-mono text-xs tabular-nums text-[#F4F6FA]">
                {webgl.maxTextureSize > 0 ? `${webgl.maxTextureSize} px` : 'N/A'}
              </dd>
            </div>
          </dl>

          {camera.reason ? (
            <p className="mt-4 pt-4 border-t border-white/[0.08] text-xs leading-relaxed text-[#FBBF24]">
              {camera.reason}
            </p>
          ) : null}
        </aside>
      </div>
    </StudioLayout>
  );
}

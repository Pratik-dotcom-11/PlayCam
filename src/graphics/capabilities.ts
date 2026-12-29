import type { RenderQualityTier, WebGLCapabilities } from '../core/types';

const SOFTWARE_RENDERER_PATTERN = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

/**
 * Probes WebGL2 availability and detects software renderers from the GPU string
 * so 3D scenes can calibrate rendering cost without altering scene content.
 */
export function probeWebGLCapabilities(): WebGLCapabilities {
  if (typeof document === 'undefined') {
    return {
      supported: false,
      webgl2: false,
      renderer: 'Unavailable',
      vendor: 'Unavailable',
      isSoftwareRenderer: true,
      maxTextureSize: 0,
      recommendedPixelRatio: 1,
      qualityTier: 'compatible',
      antialias: false,
      shadowsEnabled: false,
      transmissionEnabled: false,
    };
  }

  const canvas = document.createElement('canvas');
  const gl2 = canvas.getContext('webgl2');
  const gl = gl2 ?? canvas.getContext('webgl');

  if (!gl) {
    return {
      supported: false,
      webgl2: false,
      renderer: 'No WebGL context',
      vendor: 'Unavailable',
      isSoftwareRenderer: true,
      maxTextureSize: 0,
      recommendedPixelRatio: 1,
      qualityTier: 'compatible',
      antialias: false,
      shadowsEnabled: false,
      transmissionEnabled: false,
    };
  }

  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(
    gl.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? 'Unknown',
  );
  const vendor = String(
    gl.getParameter(debugInfo ? debugInfo.UNMASKED_VENDOR_WEBGL : gl.VENDOR) ?? 'Unknown',
  );
  const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) ?? 0);
  const isSoftwareRenderer = SOFTWARE_RENDERER_PATTERN.test(renderer);

  // Immediately release the probe context so browser context slots stay free.
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const qualityTier: RenderQualityTier = isSoftwareRenderer
    ? 'compatible'
    : gl2 && maxTextureSize >= 8192
      ? 'high'
      : 'balanced';

  return {
    supported: true,
    webgl2: Boolean(gl2),
    renderer,
    vendor,
    isSoftwareRenderer,
    maxTextureSize,
    recommendedPixelRatio: isSoftwareRenderer ? 1 : Math.min(dpr, 2),
    qualityTier,
    antialias: !isSoftwareRenderer,
    shadowsEnabled: !isSoftwareRenderer,
    transmissionEnabled: !isSoftwareRenderer,
  };
}

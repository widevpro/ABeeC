export interface WebGLCapabilities {
  supported: boolean;
  isSoftwareGl: boolean;
  rendererName: string;
}

let cachedCapabilities: WebGLCapabilities | null = null;

export function detectWebGLCapabilities(): WebGLCapabilities {
  if (cachedCapabilities) return cachedCapabilities;
  if (typeof document === 'undefined') {
    cachedCapabilities = {
      supported: false,
      isSoftwareGl: false,
      rendererName: 'ssr',
    };
    return cachedCapabilities;
  }

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);

    if (!gl) {
      cachedCapabilities = {
        supported: false,
        isSoftwareGl: false,
        rendererName: 'unavailable',
      };
      return cachedCapabilities;
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

    cachedCapabilities = {
      supported: true,
      isSoftwareGl,
      rendererName: gpu,
    };
    return cachedCapabilities;
  } catch {
    cachedCapabilities = {
      supported: false,
      isSoftwareGl: false,
      rendererName: 'error',
    };
    return cachedCapabilities;
  }
}

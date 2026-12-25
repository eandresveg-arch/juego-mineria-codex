/**
 * Sistema Automático de Diagnóstico de Compatibilidad Gráfica (WebGL / GPU)
 * Detecta WebGL2/WebGL1, proveedor/renderizador GPU, límites de texturas,
 * renderizado por software (SwiftShader/llvmpipe) y sugiere el perfil de calidad seguro.
 */
export function runGraphicsDiagnostics() {
  const report = {
    webglSupported: false,
    webglVersion: "none",
    vendor: "Desconocido",
    renderer: "Desconocido",
    maxTextureSize: 0,
    maxAnisotropy: 0,
    isSoftwareRenderer: false,
    isMobile: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ""),
    devicePixelRatio: Number((window.devicePixelRatio || 1).toFixed(2)),
    recommendedQuality: "medium",
    warnings: [],
  };

  try {
    const canvas = document.createElement("canvas");
    let gl = canvas.getContext("webgl2", { powerPreference: "high-performance" });
    if (gl) {
      report.webglSupported = true;
      report.webglVersion = "WebGL 2.0";
    } else {
      gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (gl) {
        report.webglSupported = true;
        report.webglVersion = "WebGL 1.0";
        report.warnings.push("Solo WebGL 1.0 disponible; algunas funciones avanzadas pueden degradarse.");
      }
    }

    if (!gl) {
      report.warnings.push("WebGL no está disponible en este navegador o dispositivo.");
      return report;
    }

    report.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;

    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (dbg) {
      report.vendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || "Desconocido");
      report.renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "Desconocido");
    } else {
      report.vendor = String(gl.getParameter(gl.VENDOR) || "Desconocido");
      report.renderer = String(gl.getParameter(gl.RENDERER) || "Desconocido");
    }

    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    if (aniso) {
      report.maxAnisotropy = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 0;
    }

    const rLower = report.renderer.toLowerCase();
    report.isSoftwareRenderer =
      rLower.includes("swiftshader") ||
      rLower.includes("llvmpipe") ||
      rLower.includes("software") ||
      rLower.includes("basic render");

    if (report.isSoftwareRenderer) {
      report.recommendedQuality = "low";
      report.warnings.push(`Renderizador por software detectado (${report.renderer}); FPS reducidos respecto a GPU dedicada.`);
    } else if (report.maxTextureSize < 4096) {
      report.recommendedQuality = "low";
      report.warnings.push(`MAX_TEXTURE_SIZE bajo (${report.maxTextureSize}px).`);
    } else if (report.isMobile) {
      report.recommendedQuality = "medium";
    } else {
      report.recommendedQuality = "high";
    }

    // Liberar contexto de prueba
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  } catch (err) {
    report.warnings.push(`Error en diagnóstico WebGL: ${err?.message || err}`);
  }

  return report;
}

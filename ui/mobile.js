/** Responsive shell. It is independent of WebGL so the menu can be tested separately. */
export function initMobileUI(doc = document, win = window) {
  const $ = id => doc.getElementById(id);
  const body = doc.body;
  const touch = $("touch-layer");
  const menuBtn = $("btn-mobile-menu");
  const media = win.matchMedia("(pointer: coarse), (max-width: 980px), (max-height: 480px)");
  const api = { onInputReset: () => {}, onNotice: () => {} };
  function syncLayout() {
    body.classList.toggle("mobile-ui", media.matches || touch.classList.contains("visible"));
    body.classList.toggle("touch-on", touch.classList.contains("visible"));
    $("btn-touch-toggle").classList.toggle("active", touch.classList.contains("visible"));
    $("btn-touch-toggle").textContent = touch.classList.contains("visible") ? "Ocultar mandos táctiles" : "Activar mandos táctiles";
    if (!body.classList.contains("mobile-ui")) closeMenu();
  }
  function closeMenu() {
    body.classList.remove("menu-open");
    menuBtn.setAttribute("aria-expanded", "false");
  }
  function openMenu() {
    api.onInputReset();
    body.classList.remove("hud-expanded", "context-notice");
    body.classList.add("menu-open");
    menuBtn.setAttribute("aria-expanded", "true");
  }
  api.closeMenu = closeMenu;
  api.setTouch = visible => {
    api.onInputReset();
    touch.classList.toggle("visible", !!visible);
    syncLayout();
  };
  api.setPanelOpen = visible => {
    if (visible) api.onInputReset();
    body.classList.toggle("panel-open", !!visible);
  };
  api.setCamera = mode => {
    $("btn-mobile-cam").textContent = {exterior:"Exterior", interior:"Cabina", bucket:"Balde", inspection:"Inspección"}[mode] || "Cámara";
    $("btn-mobile-cam").setAttribute("aria-label", "Cambiar cámara; actual: " + mode);
  };
  api.updateFullscreen = () => {
    const fs = !!doc.fullscreenElement;
    $("btn-fullscreen").title = fs ? "Salir de pantalla completa" : "Pantalla completa";
    $("btn-fullscreen").setAttribute("aria-label", $("btn-fullscreen").title);
    $("btn-fullscreen").classList.toggle("active", fs);
  };
  $("btn-mobile-menu").addEventListener("click", () => body.classList.contains("menu-open") ? closeMenu() : openMenu());
  $("btn-menu-close").addEventListener("click", closeMenu);
  $("menu-scrim").addEventListener("click", closeMenu);
  $("btn-mobile-cam").addEventListener("click", () => $("btn-cam").click());
  $("btn-hud-toggle").addEventListener("click", () => {
    api.onInputReset();
    closeMenu();
    body.classList.add("hud-expanded");
  });
  $("hud-close").addEventListener("click", () => body.classList.remove("hud-expanded"));
  $("btn-touch-toggle").addEventListener("click", () => api.setTouch(!touch.classList.contains("visible")));
  $("top-bar").addEventListener("click", e => {
    const button = e.target.closest("button");
    if (button && button.id !== "btn-menu-close") closeMenu();
  });
  $("sel-quality").addEventListener("change", closeMenu);
  $("btn-fullscreen").addEventListener("click", async () => {
    api.onInputReset();
    try {
      if (doc.fullscreenElement) {
        await doc.exitFullscreen();
        win.screen.orientation?.unlock?.();
      } else {
        if (!doc.documentElement.requestFullscreen) throw new Error("no disponible");
        await doc.documentElement.requestFullscreen();
        try { await win.screen.orientation?.lock?.("landscape"); } catch (_) { /* rotation remains manual */ }
      }
    } catch (_) {
      api.onNotice("Pantalla completa no disponible aquí. Abre en Chrome y gira el teléfono.");
    }
    api.updateFullscreen();
  });
  doc.addEventListener("fullscreenchange", api.updateFullscreen);
  win.addEventListener("resize", syncLayout);
  media.addEventListener?.("change", syncLayout);
  win.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      closeMenu();
      body.classList.remove("hud-expanded");
    }
  });
  api.setTouch("ontouchstart" in win || win.navigator.maxTouchPoints > 0);
  api.setCamera("exterior");
  api.updateFullscreen();
  return api;
}

(() => {
  "use strict";

  const root = document.documentElement;
  const motion = matchMedia("(prefers-reduced-motion: no-preference)");
  const cameraMotion = matchMedia(
    "(prefers-reduced-motion: no-preference) and (min-height: 460px)",
  );
  const header = document.querySelector(".site-header");
  const intro = document.getElementById("intro");
  const scenes = new Map();
  for (const image of document.querySelectorAll("img[data-scene]")) {
    const scene = image.closest(".chapter-scene, .closing-actions");
    scenes.set(scene, {
      scene,
      image,
      layer: image.parentElement,
      track: scene.closest(".chapter-track"),
      video: image.parentElement.querySelector(".chapter-film"),
      filmFailed: false,
    });
  }
  const visibleScenes = new Set();
  const photographs = new Set();
  let nextFrame = 0;
  let headerHeight = header.offsetHeight;
  let live;
  let active;
  let attempted = false;
  let failed = false;
  let pointer;
  let previousPointerY;
  let pointerMovedVertically = false;
  let pointerLayer;
  let pointerTime;
  let cameraProgress = 0;
  let pointerControlsProgress = false;
  let pointerWasActive = false;
  let lastFrame = "";
  let lastSize = "";

  function hideLive() {
    if (active) delete active.dataset.live3d;
    active = null;
    lastFrame = "";
  }

  function useStillImage() {
    hideLive();
    live?.canvas.remove();
    live = null;
    failed = true;
    syncMode();
  }

  function loadLocalRenderer() {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "./assets/recorrido/foto-3d-local.js";
      script.onload = () => resolve(window.Recorrido14H?.createLocalRenderer);
      script.onerror = reject;
      document.head.append(script);
    });
  }

  async function loadLive() {
    attempted = true;
    try {
      const createRenderer = location.protocol === "file:"
        ? await loadLocalRenderer()
        : (await import("./assets/recorrido/foto-3d.js?v=5")).createPhotoRenderer;
      live = createRenderer({ invalidate: schedule });
      live.canvas.className = "chapter-live";
      live.canvas.setAttribute("aria-hidden", "true");
      live.canvas.addEventListener("webglcontextlost", useStillImage, { once: true });
      schedule();
    } catch {
      useStillImage();
    }
  }

  function resetPointerMotion() {
    pointerLayer?.removeAttribute("data-pointer-motion");
    pointerLayer = null;
    pointerTime = undefined;
    cameraProgress = 0;
    pointerControlsProgress = false;
    pointerWasActive = false;
  }

  function moveCameraWithPointer(layer, bounds, time, scrollProgress) {
    if (pointerLayer !== layer) {
      resetPointerMotion();
      pointerLayer = layer;
      cameraProgress = scrollProgress;
    }
    const visibleTop = Math.max(headerHeight, bounds.top);
    const visibleBottom = Math.min(innerHeight, bounds.bottom);
    const visibleHeight = visibleBottom - visibleTop;
    const inside = pointer && pointer.x >= bounds.left && pointer.x <= bounds.right
      && pointer.y >= visibleTop && pointer.y <= visibleBottom;
    const hotspot = inside ? {
      x: (pointer.x - bounds.left) / bounds.width,
      y: (pointer.y - bounds.top) / bounds.height,
    } : null;
    const elapsed = time - (pointerTime ?? time - 17);
    pointerTime = time;
    pointerControlsProgress = Boolean(hotspot) && (pointerControlsProgress || pointerMovedVertically);
    const goal = pointerControlsProgress
      ? Math.max(0, Math.min(1, (pointer.y - visibleTop - visibleHeight * 0.05) / (visibleHeight * 0.9)))
      : scrollProgress;
    pointerWasActive ||= pointerControlsProgress;
    const remaining = goal - cameraProgress;
    if (pointerWasActive && Math.abs(remaining) > 0.001) {
      cameraProgress += remaining * (1 - Math.exp(-elapsed / 74));
      schedule();
    } else {
      cameraProgress = goal;
      pointerWasActive = pointerControlsProgress;
    }

    if (!layer.closest("[data-live3d], [data-film]")) {
      layer.style.setProperty("--pointer-zoom", 1 + cameraProgress * 0.28);
      layer.toggleAttribute("data-pointer-motion", pointerWasActive);
    }
    return hotspot;
  }

  function showLive({ scene, image, layer, progress, restored }, bounds, hotspot) {
    const size = `${bounds.width}x${bounds.height}@${devicePixelRatio}`;
    const frame = JSON.stringify([size, progress, restored, hotspot]);
    if (active === scene && frame === lastFrame) return;
    if (active !== scene) {
      hideLive();
      layer.append(live.canvas);
      active = scene;
    }
    if (size !== lastSize) {
      live.resize(bounds.width, bounds.height, devicePixelRatio);
      lastSize = size;
    }
    if (!live.render(image, progress, hotspot, restored)) return;
    scene.dataset.live3d = "";
    layer.removeAttribute("data-pointer-motion");
    lastFrame = frame;
  }

  function useFilmFallback(entry) {
    entry.filmFailed = true;
    delete entry.scene.dataset.film;
    syncMode();
  }

  async function loadFilm(entry) {
    if (entry.loading) return;
    const { video } = entry;
    video.preload = "auto";
    if (location.protocol === "file:") {
      video.src = video.dataset.src;
      return;
    }

    const request = new AbortController();
    entry.loading = request;
    try {
      const response = await fetch(video.dataset.src, { signal: request.signal });
      if (!response.ok) throw new Error(`Video HTTP ${response.status}`);
      const file = await response.blob();
      if (request.signal.aborted) return;
      entry.url = URL.createObjectURL(file);
      video.src = entry.url;
    } catch (error) {
      if (error.name !== "AbortError") useFilmFallback(entry);
    } finally {
      entry.loading = null;
      schedule();
    }
  }

  function showFilm(entry, progress) {
    if (intro && !intro.hidden) return;
    const { scene, layer, video } = entry;
    if (!video.getAttribute("src")) {
      void loadFilm(entry);
      return;
    }
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.seeking)
      return;
    const target = progress * Math.max(0, video.duration - 1 / 24);
    if (Math.abs(video.currentTime - target) > 1 / 48) {
      if (video.seekable.length) video.currentTime = target;
      return;
    }
    if (video.readyState >= 2 && !scene.hasAttribute("data-film")) {
      scene.dataset.film = "";
      layer.removeAttribute("data-pointer-motion");
    }
  }

  function updateCamera(time) {
    if (document.hidden || !motion.matches) {
      hideLive();
      resetPointerMotion();
      return;
    }
    let candidate;
    let bounds;
    let bestCoverage = 0;
    for (const entry of visibleScenes) {
      const { layer, image } = entry;
      if (!image.complete || !image.naturalWidth) continue;
      const rect = layer.getBoundingClientRect();
      const { top, bottom } = rect;
      const visible = Math.min(bottom, innerHeight) - Math.max(top, headerHeight);
      if (visible > bestCoverage) {
        bestCoverage = visible;
        candidate = entry;
        bounds = rect;
      }
    }
    if (!candidate) {
      hideLive();
      resetPointerMotion();
      return;
    }
    const { track, scene, layer } = candidate;
    const travelled = track
      ? headerHeight - track.getBoundingClientRect().top
      : innerHeight - bounds.top;
    const distance = track
      ? track.offsetHeight - scene.offsetHeight
      : Math.min(innerHeight * 0.74, bounds.height + 150);
    const scrollProgress = track && !cameraMotion.matches
      ? 0
      : Math.max(0, Math.min(1, travelled / Math.max(1, distance)));
    const hotspot = moveCameraWithPointer(layer, bounds, time, scrollProgress);
    if (candidate.video && !candidate.filmFailed) {
      hideLive();
      showFilm(candidate, cameraProgress);
      return;
    }
    if (failed) return;
    if (!live) {
      if (!attempted && intro.hidden) void loadLive();
      return;
    }
    try {
      showLive({ ...candidate, progress: cameraProgress, restored: track ? 0 : scrollProgress }, bounds, hotspot);
    } catch {
      useStillImage();
    }
  }

  function update(time) {
    nextFrame = 0;
    updateCamera(time);
    pointerMovedVertically = false;
    if (!motion.matches) return;
    for (const photo of photographs) {
      const bounds = photo.getBoundingClientRect();
      const offset =
        (innerHeight / 2 - bounds.top - bounds.height / 2) / innerHeight;
      const pan = Math.max(-6, Math.min(6, offset * 12));
      photo.style.setProperty("--photo-pan", pan.toFixed(2) + "%");
    }
  }

  function schedule() {
    if (!nextFrame) nextFrame = requestAnimationFrame(update);
  }

  function syncMode() {
    const availableFilm = [...scenes.values()].some(({ video, filmFailed }) => video && !filmFailed);
    root.classList.toggle("camera-motion", cameraMotion.matches && (!failed || availableFilm));
    if (!motion.matches) {
      for (const { scene } of scenes.values()) delete scene.dataset.film;
    }
    schedule();
  }

  const visibility = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      const entry = scenes.get(target);
      if (isIntersecting) visibleScenes.add(entry);
      else {
        visibleScenes.delete(entry);
        entry.loading?.abort();
      }
    }
    schedule();
  });
  for (const entry of scenes.values()) {
    const { scene, image, video } = entry;
    visibility.observe(scene);
    image.addEventListener("load", schedule);
    if (!video) continue;
    for (const event of ["loadedmetadata", "loadeddata", "progress", "seeked"])
      video.addEventListener(event, schedule);
    video.addEventListener("error", () => useFilmFallback(entry));
    scene.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch" || !motion.matches || entry.filmFailed ||
          !video.getAttribute("src") || video.readyState >= 2) return;
      void video.play().then(() => {
        video.pause();
        schedule();
      }, () => {});
    });
  }

  const photos = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) photographs.add(target);
      else photographs.delete(target);
    }
    schedule();
  });
  document
    .querySelectorAll(".photo-media")
    .forEach((photo) => photos.observe(photo));

  const reveals = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.dataset.revealed = "";
        reveals.unobserve(target);
      }
    },
    { threshold: 0.15 },
  );
  document
    .querySelectorAll(
      ".day-summary, .timeline, .dependency, .flow-copy, .flow-body, .two-col, .evidence, .photo-copy, .closing > .wrap",
    )
    .forEach((section) => reveals.observe(section));

  new ResizeObserver(() => {
    headerHeight = header.offsetHeight;
    root.style.setProperty("--camera-header", headerHeight + "px");
    schedule();
  }).observe(header);
  new MutationObserver(schedule).observe(root, {
    attributeFilter: ["data-chapter"],
  });
  new MutationObserver(schedule).observe(intro, { attributeFilter: ["hidden"] });
  document.addEventListener("visibilitychange", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("scroll", schedule, { passive: true });
  function clearPointer() {
    pointer = null;
    pointerControlsProgress = false;
    pointerMovedVertically = false;
    schedule();
  }
  function forgetPointer() {
    previousPointerY = undefined;
    clearPointer();
  }
  document.addEventListener("pointermove", (event) => {
    if (!motion.matches) return;
    if (event.pointerType === "touch") {
      if (pointer) forgetPointer();
      return;
    }
    pointerMovedVertically ||= previousPointerY !== undefined && event.clientY !== previousPointerY;
    previousPointerY = event.clientY;
    pointer = { x: event.clientX, y: event.clientY };
    schedule();
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", forgetPointer);
  window.addEventListener("wheel", clearPointer, { passive: true });
  window.addEventListener("blur", forgetPointer);
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return;
    for (const { loading, url } of scenes.values()) {
      loading?.abort();
      if (url) URL.revokeObjectURL(url);
    }
  });
  motion.addEventListener("change", () => {
    forgetPointer();
    syncMode();
  });
  cameraMotion.addEventListener("change", syncMode);
  syncMode();
})();

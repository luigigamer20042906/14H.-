(() => {
  "use strict";

  const lens = document.createElement("canvas");
  lens.className = "scene-lens";
  lens.hidden = true;
  lens.setAttribute("aria-hidden", "true");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const lensContext = lens.getContext("2d");
  const sample = document.createElement("canvas");
  const sampleContext = sample.getContext("2d", { willReadFrequently: true });
  let pointer;
  let frame = 0;
  let lastPaint = -Infinity;
  let warped;
  const unreadableMedia = new WeakSet();
  let filterLens;
  let keepVideoFilterUntil = -Infinity;

  function clearFilterLens() {
    if (!filterLens?.source) return;
    filterLens.source.style.filter = filterLens.previous;
    filterLens.source = null;
  }

  function drawFilterLens(source, radius, time) {
    if (!filterLens) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("width", "0");
      svg.setAttribute("height", "0");
      svg.setAttribute("aria-hidden", "true");
      svg.style.position = "absolute";
      svg.innerHTML = `<filter id="lente-14h" color-interpolation-filters="sRGB">
        <feImage x="0" y="0" preserveAspectRatio="none" result="campo"/>
        <feDisplacementMap in="SourceGraphic" in2="campo" xChannelSelector="R" yChannelSelector="G" scale="104"/>
      </filter>`;
      document.body.append(svg);
      const field = document.createElement("canvas");
      field.width = 112;
      field.height = 66;
      const context = field.getContext("2d");
      filterLens = {
        field, context, pixels: context.createImageData(field.width, field.height),
        map: svg.querySelector("feImage"), source: null,
      };
    }
    if (filterLens.source !== source) {
      clearFilterLens();
      filterLens.source = source;
      filterLens.previous = source.style.filter;
      const base = getComputedStyle(source).filter;
      source.style.filter = `url(#lente-14h)${base === "none" ? "" : " " + base}`;
    }
    const { field, context, pixels, map } = filterLens;
    const bounds = source.getBoundingClientRect();
    map.setAttribute("width", source.clientWidth);
    map.setAttribute("height", source.clientHeight);
    for (let row = 0; row < field.height; row++) {
      const y = (bounds.top + (row + 0.5) * bounds.height / field.height - pointer.y) / radius;
      for (let col = 0; col < field.width; col++) {
        const x = (bounds.left + (col + 0.5) * bounds.width / field.width - pointer.x) / radius;
        const distance = x * x + y * y;
        const amount = Math.max(0, 1 - distance) ** 2;
        const wave = Math.sqrt(distance) * 16 + time * 0.002;
        const offset = (row * field.width + col) * 4;
        pixels.data[offset] = 128 + amount * (x * 255 + 33 * Math.sin(wave + y));
        pixels.data[offset + 1] = 128 + amount * (y * 255 + 33 * Math.cos(wave + x));
        pixels.data[offset + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
    map.setAttribute("href", field.toDataURL());
  }

  function clearLens() {
    pointer = undefined;
    lens.hidden = true;
    clearFilterLens();
  }

  function renderLens(time) {
    frame = 0;
    if (!pointer || motion.matches || document.hidden) {
      lens.hidden = true;
      clearFilterLens();
      return;
    }
    const element = document.elementFromPoint(pointer.x, pointer.y);
    const stage = element?.closest(".chapter-scene, .closing-actions, .editorial-photo");
    if (stage?.hasAttribute("data-live3d")) {
      lens.hidden = true;
      clearFilterLens();
      return;
    }
    const layer = stage?.querySelector(".chapter-frames, .closing-frames, .photo-media");
    const video = stage?.hasAttribute("data-film") ? layer?.querySelector("video") : null;
    const source = video || layer?.querySelector("[data-scene], .documentary-image.is-loaded");
    const width = video ? video.videoWidth : source?.naturalWidth;
    const height = video ? video.videoHeight : source?.naturalHeight;
    if (filterLens?.source && filterLens.source !== source) clearFilterLens();
    if (!width || !height) {
      lens.hidden = true;
      clearFilterLens();
      return;
    }
    const bounds = layer.getBoundingClientRect();
    const x = pointer.x - bounds.left;
    const y = pointer.y - bounds.top;
    if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) {
      lens.hidden = true;
      clearFilterLens();
      return;
    }
    requestLens();
    if (video && (video.seeking || video.readyState < 2))
      keepVideoFilterUntil = time + 140;
    if (time - lastPaint < 42 &&
        ((lens.parentElement === layer && !lens.hidden) || filterLens?.source === source))
      return;
    lastPaint = time;
    if (lens.parentElement !== layer) layer.append(lens);

    const radius = Math.round(
      Math.max(92, Math.min(178, bounds.width * 0.158)),
    );
    // El filtro actúa sobre el video visible aunque el siguiente fotograma siga cargando.
    if (unreadableMedia.has(source) || (video && time < keepVideoFilterUntil)) {
      lens.hidden = true;
      drawFilterLens(source, radius, time);
      return;
    }
    clearFilterLens();
    const ratio = 0.75;
    const center = Math.round(radius * ratio);
    const size = 2 * center;
    const margin = 32;
    if (!warped || lens.width !== size) {
      lens.width = lens.height = size;
      lens.style.width = lens.style.height = 2 * radius + "px";
      sample.width = sample.height = size + margin * 2;
      warped = lensContext.createImageData(size, size);
    }

    // Muestrea el mismo encuadre object-fit: cover que se ve bajo el lienzo.
    const media = source.getBoundingClientRect();
    const scale = Math.max(media.width / width, media.height / height);
    const style = getComputedStyle(source);
    const [positionX, positionY] = style.objectPosition
      .split(" ")
      .map(parseFloat);
    const left = Math.round(x - radius);
    const top = Math.round(y - radius);
    const imageX =
      media.left -
      bounds.left +
      ((media.width - width * scale) * positionX) / 100;
    const imageY =
      media.top -
      bounds.top +
      ((media.height - height * scale) * positionY) / 100;
    sampleContext.clearRect(0, 0, sample.width, sample.height);
    let pixels;
    try {
      sampleContext.drawImage(
        source,
        (imageX - left) * ratio + margin,
        (imageY - top) * ratio + margin,
        width * scale * ratio,
        height * scale * ratio,
      );
      pixels = sampleContext.getImageData(0, 0, sample.width, sample.height).data;
    } catch (error) {
      if (error.name === "SecurityError") {
        unreadableMedia.add(source);
        sample.width = size + margin * 2;
      }
      if (video || unreadableMedia.has(source)) {
        if (video) keepVideoFilterUntil = time + 140;
        drawFilterLens(source, radius, time);
      }
      lens.hidden = true;
      return;
    }
    const stride = sample.width * 4;
    for (let row = 0; row < size; row++) {
      const ny = (row - center) / center;
      for (let column = 0; column < size; column++) {
        const nx = (column - center) / center;
        const squaredRadius = nx * nx + ny * ny;
        if (squaredRadius >= 1) continue;
        const envelope = (1 - squaredRadius) ** 2;
        const wave = Math.sqrt(squaredRadius) * 17 + ny * 3 + time * 0.0014;
        const sx =
          column +
          margin +
          envelope * (nx * center * 0.63 + 16 * Math.sin(wave + x * 0.012));
        const sy =
          row +
          margin +
          envelope * (ny * center * 0.63 + 11 * Math.cos(wave + nx * 6));
        const ix = Math.floor(sx);
        const iy = Math.floor(sy);
        const fx = sx - ix;
        const fy = sy - iy;
        const from = (iy * sample.width + ix) * 4;
        const to = (row * size + column) * 4;
        // Interpolación bilineal para que las líneas de las fachadas se curven sin escalones.
        for (let component = 0; component < 4; component++) {
          const offset = from + component;
          const a = pixels[offset] * (1 - fx) + pixels[offset + 4] * fx;
          const b =
            pixels[offset + stride] * (1 - fx) +
            pixels[offset + stride + 4] * fx;
          warped.data[to + component] = a * (1 - fy) + b * fy;
        }
        warped.data[to + 3] *= Math.min(1, 3.2 * envelope);
      }
    }

    lensContext.putImageData(warped, 0, 0);
    lens.style.filter = style.filter;
    lens.style.transform = `translate(${left}px, ${top}px)`;
    lens.hidden = false;
  }

  function requestLens() {
    if (pointer && !frame) frame = requestAnimationFrame(renderLens);
  }

  if (lensContext && sampleContext) {
    document.addEventListener(
      "pointermove",
      (event) => {
        if (motion.matches || event.pointerType === "touch") {
          clearLens();
          return;
        }
        pointer = { x: event.clientX, y: event.clientY };
        requestLens();
      },
      { passive: true },
    );
    document.documentElement.addEventListener("pointerleave", clearLens);
    motion.addEventListener("change", clearLens);
    window.addEventListener("blur", clearLens);
    document.addEventListener("visibilitychange", requestLens);
    document.addEventListener("load", requestLens, true);
    document.addEventListener("seeked", requestLens, true);
    window.addEventListener("scroll", requestLens, { passive: true });
  }

  const soundToggle = document.getElementById("sonido");
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio || !soundToggle) return;

  let audio;
  let pageActive = true;
  let soundEnabled = false;
  let activation = 0;
  let soundtrack;
  let restoreTimer;
  let lastCue = -Infinity;
  let previousAudioSessionType;
  const activeCues = new Set();
  const touchAudio = matchMedia("(pointer: coarse)");
  const inputs = "#timeline, #flow-hydro, #hydro, #month-a, #month-b";
  const dataControls =
    "[data-flow-source], #flow-reset, [data-metric], [data-alt], #chart-canvas";
  const textures = {
    impacto: {
      filter: "bandpass",
      frequency: 360,
      level: 0.12,
      cue: [356, 245],
    },
    analisis: {
      filter: "lowpass",
      frequency: 1250,
      level: 0.098,
      cue: [308, 209],
    },
    futuro: {
      filter: "bandpass",
      frequency: 200,
      level: 0.048,
      cue: [394, 265],
    },
  };
  const currentChapter = () => document.documentElement.dataset.chapter;
  const isAudible = () => soundEnabled && pageActive && !document.hidden;

  function updateAudioSession() {
    const session = window.navigator?.audioSession;
    if (!session) return;
    try {
      if (isAudible()) {
        if (previousAudioSessionType !== undefined || session.type === "playback") return;
        const previousType = session.type;
        session.type = "playback";
        previousAudioSessionType = previousType;
      } else if (previousAudioSessionType !== undefined) {
        if (session.type === "playback") session.type = previousAudioSessionType;
        previousAudioSessionType = undefined;
      }
    } catch {
      // La síntesis sigue disponible si el navegador restringe la sesión.
    }
  }

  function createSoundscape() {
    const master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);
    const ambient = audio.createGain();
    ambient.gain.value = 0.72;
    ambient.connect(master);

    const wind = audio.createBufferSource();
    const buffer = audio.createBuffer(
      1,
      audio.sampleRate * 3,
      audio.sampleRate,
    );
    const samples = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < samples.length; i++) {
      last = 0.76 * last + 0.24 * (Math.random() * 2 - 1);
      samples[i] = last * Math.min(1, i / 128, (samples.length - i - 1) / 128);
    }
    wind.buffer = buffer;
    wind.loop = true;

    const scenes = Object.fromEntries(
      Object.entries(textures).map(([name, config]) => {
        const filter = audio.createBiquadFilter();
        filter.type = config.filter;
        filter.frequency.value = config.frequency;
        const texture = audio.createGain();
        texture.gain.value = config.level;
        const output = audio.createGain();
        output.gain.value = 0;
        wind.connect(filter).connect(texture).connect(output).connect(ambient);
        return [name, { output, texture }];
      }),
    );

    // El embalse respira despacio; en la subestación predomina un zumbido bajo.
    const tide = audio.createOscillator();
    tide.frequency.value = 0.24;
    const ripple = audio.createGain();
    ripple.gain.value = 0.029;
    tide.connect(ripple).connect(scenes.analisis.texture.gain);
    const hum = audio.createOscillator();
    hum.type = "triangle";
    hum.frequency.value = 120;
    const tone = audio.createGain();
    tone.gain.value = 0.013;
    hum.connect(tone).connect(scenes.futuro.output);
    wind.start();
    tide.start();
    hum.start();
    return { master, ambient, scenes };
  }

  function duck() {
    if (!soundtrack || !isAudible() || audio.state !== "running") return;
    clearTimeout(restoreTimer);
    soundtrack.ambient.gain.setTargetAtTime(0.23, audio.currentTime, 0.09);
    restoreTimer = setTimeout(() => {
      soundtrack.ambient.gain.setTargetAtTime(0.72, audio.currentTime, 0.37);
    }, 520);
  }

  function playCue(frequency, settle, options = {}) {
    if (!soundtrack || !isAudible()) return;
    if (audio.state !== "running") {
      const attempt = activation;
      void audio.resume().then(() => {
        if (attempt !== activation || audio.state !== "running") return;
        mix();
        playCue(frequency, settle, options);
      }, () => {});
      return;
    }
    const { level = 0.043, duration = 0.068, spacing = 0.14, waveform = "sine" } = options;
    const pitchScale = touchAudio.matches ? 1.75 : 1;
    const cueLevel = touchAudio.matches ? level * 1.5 : level;
    const now = audio.currentTime;
    if (now - lastCue < spacing) return;
    lastCue = now;

    const click = audio.createOscillator();
    const envelope = audio.createGain();
    click.type = waveform;
    click.frequency.setValueAtTime(frequency * pitchScale, now);
    click.frequency.exponentialRampToValueAtTime(settle * pitchScale, now + duration * 0.65);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(cueLevel, now + 0.014);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration - 0.006);
    click.connect(envelope).connect(soundtrack.master);
    click.onended = () => {
      activeCues.delete(click);
      click.disconnect();
      envelope.disconnect();
    };
    activeCues.add(click);
    click.start(now);
    click.stop(now + duration);
  }

  function clickSound(level = 0.092) {
    playCue(...(textures[currentChapter()] ?? textures.impacto).cue, {
      level,
      duration: 0.09,
      spacing: 0.105,
      waveform: "triangle",
    });
  }

  function mix() {
    if (!soundtrack) return;
    const now = audio.currentTime;
    const { scenes } = soundtrack;
    const active = scenes[currentChapter()] ?? scenes.impacto;
    for (const scene of Object.values(scenes)) {
      scene.output.gain.setTargetAtTime(scene === active ? 1 : 0, now, 0.52);
    }
    const gain = soundtrack.master.gain;
    gain.cancelScheduledValues(now);
    if (isAudible() && audio.state === "running")
      gain.setTargetAtTime(0.29, now, touchAudio.matches ? 0.02 : 0.06);
    else gain.setValueAtTime(0, now);
  }

  function muteSound() {
    soundEnabled = false;
    soundToggle.setAttribute("aria-pressed", "false");
    mix();
    updateAudioSession();
    for (const cue of activeCues) cue.stop();
    activeCues.clear();
    lastCue = -Infinity;
    clearTimeout(restoreTimer);
    soundtrack?.ambient.gain.setTargetAtTime(0.72, audio.currentTime, 0.12);
  }

  soundToggle.hidden = false;
  soundToggle.addEventListener("click", async () => {
    const attempt = ++activation;
    if (soundEnabled) {
      muteSound();
      return;
    }
    soundEnabled = true;
    soundToggle.setAttribute("aria-pressed", "true");
    soundToggle.removeAttribute("title");
    try {
      updateAudioSession();
      if (!audio) {
        audio = new Audio();
        audio.addEventListener("statechange", mix);
      }
      soundtrack ??= createSoundscape();
      if (audio.state !== "running") await audio.resume();
      if (attempt !== activation) return;
      mix();
      clickSound();
    } catch {
      if (attempt !== activation) return;
      muteSound();
      soundToggle.title = "El navegador no pudo iniciar el sonido";
    }
  });

  document.addEventListener("click", (event) => {
    const target = event.target;
    const control = target.closest(
      "button, a[href^='#'], summary, #chart-canvas",
    );
    if (control) {
      if (control === soundToggle || control.matches(":disabled")) return;
      if (control.matches(dataControls)) duck();
      clickSound();
    } else if (target.closest(".chapter-scene, .closing-actions")) {
      clickSound(0.072);
    }
  });
  document.addEventListener("input", (event) => {
    if (event.target.matches(inputs)) duck();
  });
  document.addEventListener("change", (event) => {
    if (!event.target.matches(inputs)) return;
    duck();
    clickSound();
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.target.matches("#impact-canvas, #chart-canvas") &&
      ["ArrowLeft", "ArrowRight", "Home", "End", "Enter", " "].includes(
        event.key,
      )
    ) {
      duck();
      if (
        !event.repeat &&
        event.target.id === "chart-canvas" &&
        ["Enter", " "].includes(event.key)
      )
        clickSound();
    }
  });
  document
    .getElementById("impact-canvas")
    .addEventListener("citytone", ({ detail }) => {
      const { unit, row, col, powered } = detail;
      const notes = [0, 2, 4, 7, 9, 12, 14, 16];
      const note =
        notes[(unit + row * 2 + col) % notes.length] +
        unit * 0.038 +
        row * 0.075 +
        col * 0.16;
      const pitch = (powered ? 220 : 174.61) * 2 ** (note / 12);
      duck();
      playCue(pitch, pitch * 0.98, {
        level: powered ? 0.051 : 0.033,
        duration: 0.125,
        spacing: 0.085,
      });
    });

  const observer = new MutationObserver(mix);
  observer.observe(document.documentElement, {
    attributeFilter: ["data-chapter"],
  });
  function updateAudioVisibility() {
    updateAudioSession();
    mix();
    if (isAudible() && soundtrack && audio.state !== "running") {
      void audio.resume().then(mix, () => {});
    }
  }
  document.addEventListener("visibilitychange", updateAudioVisibility);
  window.addEventListener("pagehide", () => {
    pageActive = false;
    updateAudioVisibility();
  });
  window.addEventListener("pageshow", () => {
    pageActive = true;
    updateAudioVisibility();
  });
})();

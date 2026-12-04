/* Navegación, datos históricos y controles de 14H. Los dibujos viven en sketches.js. */
"use strict";

const byId = (id) => document.getElementById(id);
const all = (selector) => [...document.querySelectorAll(selector)];
const formatters = [0, 1, 2].map(
  (digits) =>
    new Intl.NumberFormat("es-EC", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
);
const format = (value, digits = 1) => formatters[digits].format(value);
const signed = (value, digits = 2) =>
  (value > 0 ? "+" : "") + format(value, digits);
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const chapters = ["impacto", "analisis", "futuro"];
const storyAnchors = new Set([
  ...chapters,
  "recorrido",
  "impacto-datos",
  "photo-title-1",
  "represa",
  "simulacion",
  "fuentes",
  "contenido",
]);
const chapterDates = [
  "ABR 2024",
  "23 SEP 2024",
  "10 OCT 2024",
  "25 OCT 2024",
  "NOV 2024",
  "20 DIC 2024",
];
const sourceNames = { bce: "BCE", cenace: "CENACE", septiembre: "El Universo" };

let data = window.DATA_FALLBACK;
let eventIndex = 3;
let cityFocus = null;
let lastCityUnit = 0;
let metric = "variation";
let selected = [2, 9];
let monthFocus = null;
let nextSlot = 0;
let flowFocus = -1;
let hydro = 75;
let alternative = 0;
let supply = 0;
const refreshSketches = {};

function bindNavigation() {
  const header = document.querySelector(".site-header");
  const sections = chapters.map(byId);
  const links = all("nav [data-route]");
  const root = document.documentElement;
  let frame = 0;

  function markChapter() {
    frame = 0;
    const marker = Math.min(
      innerHeight * 0.48,
      header.getBoundingClientRect().bottom + 105,
    );
    const current =
      sections.findLast(
        (section) => section.getBoundingClientRect().top <= marker,
      ) ?? sections[0];
    if (current.id === root.dataset.chapter) return;
    root.dataset.chapter = current.id;
    links.forEach((link) => {
      if (link.dataset.route === current.id)
        link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }
  function scheduleChapter() {
    if (!frame) frame = requestAnimationFrame(markChapter);
  }
  function showAnchor(focus) {
    const id = location.hash.slice(1);
    if (!storyAnchors.has(id)) {
      scheduleChapter();
      return;
    }
    const target = byId(id);
    const sources = id === "fuentes";
    if (sources) byId("source-details").open = true;
    if (focus) {
      const focusTarget = sources
        ? target.querySelector("summary")
        : (target.querySelector("h1[tabindex], h2[tabindex]") ?? target);
      focusTarget.focus({ preventScroll: true });
    }
    target.scrollIntoView({ block: "start", behavior: "instant" });
    scheduleChapter();
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (
      !link ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !storyAnchors.has(link.hash.slice(1))
    )
      return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    showAnchor(true);
  });
  window.addEventListener("hashchange", () => showAnchor(false));
  window.addEventListener("scroll", scheduleChapter, { passive: true });
  window.addEventListener("resize", scheduleChapter);
  window.addEventListener("pageshow", scheduleChapter);
  new ResizeObserver(scheduleChapter).observe(header);
  showAnchor(false);
}

const activeEvent = () => data.cronologia[eventIndex];
const duration = (hours) => hours + "\u00a0h";
const eventDuration = (event) =>
  event.horas === 0
    ? "Fin del racionamiento"
    : (event.tipo === "hasta" ? "Hasta " : "") + duration(event.horas);

function updateImpact() {
  const event = activeEvent();
  const hours = event.horas;
  const lit = 24 - hours;
  byId("viz-date").textContent = chapterDates[eventIndex];
  byId("impact-off").textContent = duration(hours) + " sin servicio";
  byId("impact-on").textContent = duration(lit) + " con servicio";
  byId("day-off").textContent = duration(hours) + " sin servicio";
  byId("day-on").textContent = duration(lit) + " con servicio";
  byId("event-title").textContent =
    event.periodo + " · " + eventDuration(event);
  byId("day-percent").textContent = format((hours / 24) * 100) + "%";
  byId("event-note").textContent = event.nota.replace(
    /(\d+)\s+(horas?|h)\b/gi,
    "$1\u00a0$2",
  );
  const source = byId("event-source");
  source.href = data.fuentes[event.fuente].url;
  source.textContent =
    "Fuente del hito · " +
    sourceNames[event.fuente] +
    (event.pagina ? " · p. " + event.pagina : "");
  byId("timeline").setAttribute(
    "aria-valuetext",
    event.periodo + ", " + eventDuration(event),
  );
  byId("daybar").replaceChildren(
    ...Array.from({ length: 24 }, (_, index) => {
      const unit = document.createElement("span");
      unit.classList.toggle("off", index < hours);
      return unit;
    }),
  );
  clearCityFocus();
}

function showCityUnit(index, pointer) {
  const unit = Math.min(23, Math.max(0, index));
  if (unit === cityFocus) return;
  lastCityUnit = cityFocus = unit;
  const event = activeEvent();
  const tip = byId("impact-tip");
  const service = unit < event.horas ? "sin servicio" : "con servicio";
  tip.textContent =
    "Unidad " + (unit + 1) + " de 24 · " + service + " · " + event.periodo;
  tip.hidden = false;

  const figure = tip.parentElement.getBoundingClientRect();
  const preferredX =
    (pointer?.clientX ?? figure.left + figure.width / 2) - figure.left;
  const inset = Math.min(
    figure.width - tip.offsetWidth - 8,
    preferredX - tip.offsetWidth / 2,
  );
  tip.style.left = Math.max(8, inset) + "px";
  tip.style.top = "48px";
  refreshSketches.city?.();
}

function clearCityFocus() {
  cityFocus = null;
  byId("impact-tip").hidden = true;
  refreshSketches.city?.();
}

function bindImpact() {
  const host = byId("impact-canvas");
  const touchInput = matchMedia("(any-pointer: coarse)");
  const playCityTone = (unit, coordinates) => {
    host.dispatchEvent(
      new CustomEvent("citytone", {
        detail: { unit, ...coordinates, powered: unit >= activeEvent().horas },
      }),
    );
  };
  const pointToUnit = (event) => {
    const bounds = host.getBoundingClientRect();
    showCityUnit(
      Sketches.cityUnitAt(event.clientX - bounds.left, bounds.width),
      event,
    );
  };
  host.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch") pointToUnit(event);
  });
  host.addEventListener("pointerup", pointToUnit);
  host.addEventListener("click", (event) => {
    const touch = event.pointerType === "touch" || (!event.pointerType && touchInput.matches);
    if ((!event.detail && !touch) || host.hasAttribute("data-unavailable")) return;
    const bounds = host.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const coordinates = Sketches.cityWindowAt(
      x,
      event.clientY - bounds.top,
      bounds.width,
      bounds.height,
      touch ? 10 : 0,
    );
    if (coordinates)
      playCityTone(Sketches.cityUnitAt(x, bounds.width), coordinates);
  });
  host.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") clearCityFocus();
  });
  host.addEventListener("blur", clearCityFocus);
  host.addEventListener("keydown", (event) => {
    const steps = { ArrowLeft: -1, ArrowRight: 1, Enter: 0, " ": 0 };
    if (event.key in steps) {
      event.preventDefault();
      const position =
        cityFocus === null ? lastCityUnit : lastCityUnit + steps[event.key];
      showCityUnit(position);
      if (
        steps[event.key] === 0 &&
        !event.repeat &&
        !host.hasAttribute("data-unavailable")
      ) {
        playCityTone(cityFocus, { row: 0, col: 0 });
      }
    }
    if (event.key === "Escape") clearCityFocus();
  });
  byId("timeline").addEventListener("input", ({ target }) => {
    eventIndex = Number(target.value);
    updateImpact();
  });
}

function flowShares() {
  return data.matriz_2024.categorias.map((category, i) =>
    i === 0 ? (category.porcentaje * hydro) / 100 : category.porcentaje,
  );
}

function updateFlow() {
  const slider = byId("flow-hydro");
  slider.value = String(hydro);
  const shares = flowShares();
  const total = shares.reduce((a, b) => a + b, 0);
  const isHistorical = hydro === 100;
  const mode = isHistorical
    ? "Referencia histórica / 2024"
    : "Escenario hipotético";
  byId("flow-hydro-value").textContent = hydro + "%";
  byId("flow-mode").textContent = mode;
  byId("flow-total").textContent = format(total) + "%";
  byId("flow-missing").textContent = format(Math.max(0, 100 - total)) + "%";
  shares.forEach((value, i) => {
    byId("flow-share-" + i).textContent = format(value, 2) + "%";
  });
  all("[data-flow-source]").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(Number(button.dataset.flowSource) === flowFocus),
    );
  });
  byId("flow-source-note").textContent =
    flowFocus === -1
      ? "Elige una fuente para destacar su aporte."
      : "Aporte frente a 2024 · " + format(shares[flowFocus], 2) + "%.";
  byId("flow-canvas").setAttribute(
    "aria-label",
    mode +
      ". Suministro disponible: " +
      format(total) +
      "% de la referencia de 2024.",
  );
  slider.setAttribute(
    "aria-valuetext",
    hydro + "% de disponibilidad hidroeléctrica",
  );
  refreshSketches.flow?.();
}

function setHydro(value) {
  hydro = Number(value);
  updateFlow();
  updateSupply();
}

function bindFlow() {
  byId("flow-hydro").addEventListener("input", (event) =>
    setHydro(event.target.value),
  );
  byId("flow-reset").addEventListener("click", () => {
    flowFocus = -1;
    setHydro(100);
  });
  all("[data-flow-source]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.flowSource);
      flowFocus = flowFocus === index ? -1 : index;
      updateFlow();
    });
  });
}

function updateChart() {
  const variation = metric === "variation";
  all("[data-metric]").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.metric === metric),
    );
  });
  byId("chart-title").textContent = variation
    ? "Variación interanual / %"
    : "Demanda mensual / GWh";
  byId("chart-canvas").setAttribute(
    "aria-label",
    variation
      ? "Variación interanual de la demanda mensual"
      : "Ondas de demanda mensual",
  );
  byId("chart-legend").innerHTML = variation
    ? '<span><i class="swatch yellow" aria-hidden="true"></i>2024 vs. 2023</span><span>0% · Sin cambio</span>'
    : '<span><i class="swatch gray" aria-hidden="true"></i>2023</span><span><i class="swatch yellow" aria-hidden="true"></i>2024</span><span>A y B · Selección</span>';
  byId("chart-scale").textContent = variation
    ? "Variación frente al mismo mes de 2023."
    : "Demanda mensual registrada por CENACE.";
  const months = selected.map((index) => data.demanda.meses[index]);
  for (const [i, slot] of ["a", "b"].entries()) {
    const month = months[i];
    byId("month-" + slot).value = selected[i];
    byId("value-" + slot).textContent = variation
      ? signed(month.variacion_pct_publicada) + "%"
      : format(month.gwh_2024, 2);
    byId("detail-" + slot).textContent = variation
      ? "2024 vs. 2023"
      : "GWh · 2024 (2023: " + format(month.gwh_2023, 2) + ")";
  }
  const key = variation ? "variacion_pct_publicada" : "gwh_2024";
  const delta = months[1][key] - months[0][key];
  byId("comparison").textContent =
    months[1].mes +
    " frente a " +
    months[0].mes.toLowerCase() +
    " · " +
    signed(delta) +
    (variation ? " puntos porcentuales." : " GWh.");
  refreshSketches.chart?.();
}

function pickMonth(index) {
  const previous = selected.indexOf(index);
  if (previous !== -1) {
    nextSlot = 1 - previous;
    return;
  }
  selected[nextSlot] = index;
  nextSlot = 1 - nextSlot;
  updateChart();
}

function bindChart() {
  const months = data.demanda.meses;
  for (const [slot, suffix] of ["a", "b"].entries()) {
    const select = byId("month-" + suffix);
    months.forEach((month, i) => select.add(new Option(month.mes, i)));
    select.addEventListener("change", () => {
      const index = Number(select.value);
      if (index === selected[1 - slot]) selected[1 - slot] = selected[slot];
      selected[slot] = index;
      nextSlot = 1 - slot;
      updateChart();
    });
  }

  for (const month of months) {
    const row = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = month.mes;
    row.append(name);
    for (const value of [
      format(month.gwh_2023, 2),
      format(month.gwh_2024, 2),
      signed(month.variacion_pct_publicada) + "%",
    ]) {
      const cell = row.insertCell();
      cell.textContent = value;
    }
    byId("demand-rows").append(row);
  }

  all("[data-metric]").forEach((button) => {
    button.addEventListener("click", () => {
      metric = button.dataset.metric;
      updateChart();
    });
  });

  const host = byId("chart-canvas");
  host.addEventListener("pointerup", (event) => {
    const bounds = host.getBoundingClientRect();
    pickMonth(Sketches.monthAt(event.clientX - bounds.left, bounds.width));
  });
  host.addEventListener("blur", () => {
    monthFocus = null;
    refreshSketches.chart?.();
  });
  host.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Enter", " "].includes(event.key)) return;
    event.preventDefault();
    const current = monthFocus ?? selected[nextSlot];
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      monthFocus = (current + (event.key === "ArrowRight" ? 1 : 11)) % 12;
      byId("chart-announcement").textContent =
        months[monthFocus].mes + ". Pulsa Enter para comparar.";
      refreshSketches.chart?.();
    } else {
      pickMonth(current);
    }
  });
}

function updateSupply() {
  const slider = byId("hydro");
  slider.value = String(hydro);
  const baseline = data.matriz_2024.categorias[0].porcentaje;
  supply =
    (baseline * hydro) / 100 + (100 - baseline) * (1 + alternative / 100);
  const activeNodes = Math.min(100, Math.round(supply));
  byId("hydro-value").textContent = hydro + "%";
  byId("supply").textContent = format(supply) + "%";
  byId("network-count").textContent = activeNodes + " / 100 nodos activos";
  byId("scenario-note").textContent =
    supply < 100
      ? "Déficit de " +
        format(100 - supply) +
        " puntos porcentuales respecto al suministro de referencia."
      : supply > 100
        ? "Excedente de " +
          format(supply - 100) +
          " puntos porcentuales respecto al suministro de referencia."
        : "El escenario iguala el suministro de referencia de 2024.";
  all("[data-alt]").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(Number(button.dataset.alt) === alternative),
    );
  });
  byId("network-canvas").setAttribute(
    "aria-label",
    "Red hipotética: " + activeNodes + " de 100 nodos encendidos.",
  );
  slider.setAttribute(
    "aria-valuetext",
    hydro + "% de disponibilidad hidroeléctrica",
  );
  refreshSketches.network?.();
}

function bindSimulation() {
  byId("hydro").addEventListener("input", (event) =>
    setHydro(event.target.value),
  );
  all("[data-alt]").forEach((button) => {
    button.addEventListener("click", () => {
      alternative = Number(button.dataset.alt);
      updateSupply();
    });
  });
}

function prepareIntro() {
  if (motionPreference.matches || !["", "#impacto"].includes(location.hash))
    return;
  try {
    if (sessionStorage.getItem("14h-intro")) return;
    sessionStorage.setItem("14h-intro", "1");
  } catch {
    // En file:// o con almacenamiento bloqueado, la intro sigue siendo saltable.
  }
  const intro = byId("intro");
  const skip = byId("intro-skip");
  const background = all(".site-header, main, .sources, .skip");
  let finished = false;

  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    motionPreference.removeEventListener("change", finish);
    intro.classList.add("is-leaving");
    intro.inert = true;
    intro.setAttribute("aria-hidden", "true");
    document.body.classList.remove("intro-open");
    background.forEach((element) => {
      element.inert = false;
    });
    document.querySelector(".brand").focus({ preventScroll: true });
    setTimeout(() => {
      intro.hidden = true;
    }, 330);
  }

  intro.hidden = false;
  document.body.classList.add("intro-open");
  background.forEach((element) => {
    element.inert = true;
  });
  const timer = setTimeout(finish, 1800);
  skip.addEventListener("click", finish, { once: true });
  motionPreference.addEventListener("change", finish, { once: true });
  intro.addEventListener("keydown", (event) => {
    if (event.key === "Escape") finish();
    if (event.key === "Tab") event.preventDefault();
  });
  skip.focus({ preventScroll: true });
}

function preparePhotos() {
  for (const image of all(".documentary-image")) {
    const fallback = image.parentElement.querySelector(".photo-fallback");
    const loaded = () => {
      image.classList.add("is-loaded");
      fallback.hidden = true;
    };
    const failed = () => {
      image.hidden = true;
    };
    image.addEventListener("load", loaded, { once: true });
    image.addEventListener("error", failed, { once: true });
    if (image.complete) {
      if (image.naturalWidth) loaded();
      else failed();
    }
  }
}

function mountSketches() {
  const sketches = [
    [
      "city",
      "impact-canvas",
      Sketches.city(() => ({ hours: activeEvent().horas, focus: cityFocus })),
    ],
    [
      "flow",
      "flow-canvas",
      Sketches.flows(() => ({ shares: flowShares(), focus: flowFocus })),
    ],
    [
      "chart",
      "chart-canvas",
      Sketches.waves(() => ({
        metric,
        months: data.demanda.meses,
        selected,
        focus: monthFocus,
      })),
    ],
    ["network", "network-canvas", Sketches.network(() => ({ supply, hydro }))],
  ];
  const status = byId("engine-status");
  if (typeof window.p5 !== "function") {
    for (const [, id] of sketches) byId(id).dataset.unavailable = "";
    status.textContent =
      "p5.js no se pudo cargar. Los datos y controles HTML siguen disponibles.";
    return;
  }

  const ready = new Map();
  for (const [name, id, draw] of sketches) {
    refreshSketches[name] = Sketches.create(byId(id), draw, (ok) => {
      ready.set(name, ok);
      if ([...ready.values()].includes(false)) {
        status.textContent =
          "Una visualización no pudo iniciarse. Consulta los datos de cada capítulo.";
      } else if (ready.size === sketches.length) {
        status.textContent =
          "Motor activo · p5.js " + p5.VERSION + " · cuatro lienzos";
      }
    });
  }
}

async function init() {
  bindNavigation();
  prepareIntro();
  preparePhotos();
  if (location.protocol !== "file:") {
    try {
      const response = await fetch("data/datos.json");
      if (response.ok) data = await response.json();
    } catch (error) {
      console.warn("Se utiliza la copia local del dataset.", error);
    }
  }
  if (!data) throw new Error("No se pudo cargar el dataset.");

  for (const source of Object.values(data.fuentes)) {
    const link = document.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = source.titulo;
    byId("source-links").append(link);
  }

  bindImpact();
  bindFlow();
  bindChart();
  bindSimulation();
  updateImpact();
  updateFlow();
  updateChart();
  updateSupply();
  mountSketches();
}

init().catch((error) => {
  console.error(error);
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent =
    "No se pudo iniciar la experiencia. Comprueba los archivos del proyecto.";
  document.body.prepend(message);
});

/* Los cuatro dibujos se ejecutan como instancias independientes de p5.js. */
"use strict";

const Sketches = (() => {
  const theme = getComputedStyle(document.documentElement);
  const token = (name) => theme.getPropertyValue(name).trim();
  const colors = {
    night: token("--night"),
    surface: token("--surface"),
    paper: token("--paper"),
    accent: token("--accent"),
    soft: token("--soft"),
    dim: token("--dim"),
    line: "#656b61",
  };
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const monthNames = "ENE FEB MAR ABR MAY JUN JUL AGO SEP OCT NOV DIC".split(
    " ",
  );
  const unitCount = 24;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function alpha(p, value, opacity) {
    const color = p.color(value);
    color.setAlpha(opacity);
    return color;
  }

  function label(p, value, x, y, options = {}) {
    p.noStroke();
    p.fill(options.color ?? colors.soft);
    p.textAlign(options.align ?? p.CENTER, p.CENTER);
    p.textSize(12);
    p.text(value, x, y);
  }

  function create(host, render, report) {
    let instance;
    let ready = false;
    let failed = false;
    let inViewport = false;
    let frame = 0;

    function fail(error) {
      if (failed) return;
      failed = true;
      host.dataset.unavailable = "";
      if (instance?.canvas) instance.canvas.hidden = true;
      instance?.noLoop();
      report(false);
      console.error("No se pudo dibujar " + host.id, error);
    }

    function refresh() {
      if (!ready || failed || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!host.getClientRects().length || !inViewport || document.hidden) {
          instance.noLoop();
          return;
        }
        const width = Math.max(1, Math.round(host.clientWidth));
        const height = Math.max(1, Math.round(host.clientHeight));
        if (instance.width !== width || instance.height !== height) {
          instance.resizeCanvas(width, height, true);
        }
        if (reducedMotion.matches) {
          instance.noLoop();
          instance.redraw();
        } else if (!instance.isLooping()) {
          instance.loop();
        }
      });
    }

    try {
      new window.p5((p) => {
        instance = p;
        p.setup = () => {
          try {
            p.pixelDensity(Math.min(devicePixelRatio || 1, 1.5));
            const canvas = p.createCanvas(1, 1);
            canvas.elt.setAttribute("aria-hidden", "true");
            p.textFont("IBM Plex Mono");
            p.frameRate(24);
            p.noLoop();
            ready = true;
            report(true);
            refresh();
          } catch (error) {
            fail(error);
          }
        };
        p.draw = () => {
          if (failed || p.width <= 1 || p.height <= 1) return;
          try {
            render(p, reducedMotion.matches ? 0 : p.millis());
            p.canvas.dataset.rendered = "true";
          } catch (error) {
            fail(error);
          }
        };
      }, host);
    } catch (error) {
      fail(error);
    }

    new IntersectionObserver(([entry]) => {
      inViewport = entry.isIntersecting;
      refresh();
    }).observe(host);
    new ResizeObserver(refresh).observe(host);
    document.addEventListener("visibilitychange", refresh);
    reducedMotion.addEventListener("change", refresh);
    document.fonts.ready.then(refresh);
    return refresh;
  }

  // La altura y la forma de los edificios son ilustrativas. Cada uno vale una unidad.
  const towerHeights = [
    0.23, 0.36, 0.31, 0.57, 0.42, 0.19, 0.28, 0.47, 0.38, 0.28, 0.53, 0.66,
    0.34, 0.49, 0.27, 0.36, 0.53, 0.45, 0.31, 0.62, 0.47, 0.35, 0.42, 0.25,
  ];

  function cityGeometry(width, height) {
    const margin = Math.max(5, width * 0.025);
    return {
      margin,
      step: (width - margin * 2) / unitCount,
      ground: height - 28,
    };
  }

  function cityUnitAt(x, width) {
    const { margin, step } = cityGeometry(width, 0);
    return clamp(Math.floor((x - margin) / step), 0, unitCount - 1);
  }

  function cityTower(unit, canvasHeight, { margin, step, ground }) {
    const x = margin + step * unit;
    const width = step * (unit % 3 === 1 ? 0.88 : 0.75);
    const height = canvasHeight * towerHeights[unit];
    const columns = width > 18 ? 3 : 2;
    const rowHeight = canvasHeight > 300 ? 9 : 7;
    return {
      x,
      y: ground - height,
      width,
      height,
      columns,
      rowHeight,
      cell: (width * 0.69) / columns,
      rows: Math.floor((height - 8) / rowHeight),
    };
  }

  function cityWindowAt(x, y, width, height, padding = 0) {
    const unit = cityUnitAt(x, width);
    const tower = cityTower(unit, height, cityGeometry(width, height));
    if (
      tower.rows < 1 ||
      x < tower.x - padding ||
      x >= tower.x + tower.width + padding ||
      y < tower.y - padding ||
      y >= tower.y + tower.height + padding
    )
      return null;
    // Dentro de la fachada, toma la ventana más cercana para facilitar el toque.
    return {
      row: clamp(
        Math.round((y - tower.y - 7.25) / tower.rowHeight),
        0,
        tower.rows - 1,
      ),
      col: clamp(
        Math.round(
          (x - tower.x - tower.width * 0.1 - tower.cell * 0.275) / tower.cell,
        ),
        0,
        tower.columns - 1,
      ),
    };
  }

  function city(getState) {
    let brightness;
    let lastTime = 0;

    return (p, time) => {
      const { width: w, height: h } = p;
      const { hours, focus } = getState();
      const target = unitCount - hours;
      const elapsed = time - lastTime;
      if (!time || brightness === undefined || elapsed > 240)
        brightness = target;
      else
        brightness = p.lerp(brightness, target, 1 - Math.exp(-elapsed / 105));
      lastTime = time;
      const layout = cityGeometry(w, h);
      const { margin, ground } = layout;

      p.background(colors.night);
      // Las laderas y las calles de fondo sitúan la ciudad sin representar un mapa real.
      for (let layer = 0; layer < 3; layer++) {
        const ridge = [
          0.4, 0.48, 0.43, 0.29, 0.35, 0.49, 0.58, 0.54, 0.38, 0.31, 0.45, 0.5,
          0.42,
        ];
        p.fill(["#171917", "#1b1e1b", "#222622"][layer]);
        p.noStroke();
        p.beginShape();
        ridge.forEach((point, i) => {
          const offset = Math.sin(i * 0.98 + layer) * 0.055;
          p.vertex(
            (w * i) / (ridge.length - 1),
            h * (point + layer * 0.077 + offset),
          );
        });
        p.vertex(w, ground);
        p.vertex(0, ground);
        p.endShape(p.CLOSE);
      }

      p.noStroke();
      for (let k = 0; k < 46; k++) {
        const x = (w * (k + 0.5)) / 46;
        const y = ground - h * (0.07 + ((k * 17) % 23) / 200);
        const lit = brightness > 24 - cityUnitAt(x, w) - 0.33;
        p.fill(lit ? "#737858" : "#383d36");
        p.rect(x, y, 1.5, 1.5);
      }

      for (let i = 0; i < unitCount; i++) {
        const { x, y, width, height, columns, rowHeight, cell, rows } =
          cityTower(i, h, layout);
        const power = clamp(brightness - (23 - i), 0, 1);

        p.noStroke();
        p.fill(i % 2 === 0 ? "#272c27" : "#2b302a");
        p.rect(x, y, width, height);
        p.fill("#353a33");
        p.rect(x + width * 0.73, y, width * 0.27, height);
        if (i % 4 === 1 || i % 7 === 0) {
          p.rect(x + width * 0.15, y - 4, width * 0.55, 4);
        }
        p.fill("#444a40");
        p.rect(x, y, width, 1);

        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < columns; col++) {
            const tone = (row * 7 + col * 11 + i) % 13;
            const windowX = x + width * 0.1 + cell * col;
            const windowY = y + 6 + rowHeight * row;
            p.fill("#43483e");
            p.rect(windowX, windowY, Math.max(1, cell * 0.55), 2.5);
            if (power > 0.006 && tone !== 0) {
              p.fill(
                alpha(
                  p,
                  tone % 5 === 0 ? colors.paper : colors.accent,
                  power * (170 + tone * 6),
                ),
              );
              p.rect(windowX, windowY, Math.max(1, cell * 0.55), 2.5);
            }
          }
        }

        if (i === focus) {
          p.noFill();
          p.stroke(colors.paper);
          p.strokeWeight(1);
          p.rect(x - 1, y - 2, width + 2, height + 2);
        }
        p.noStroke();
        p.fill(i < hours ? colors.line : colors.accent);
        p.rect(x, ground + 6, width, 2);
      }
      label(p, "24 UNIDADES DE TIEMPO", margin, h - 8, {
        align: p.LEFT,
      });
      if (w > 420) {
        label(p, "CIUDAD SIMBÓLICA", w - margin, h - 8, {
          align: p.RIGHT,
        });
      }
    };
  }

  function plotBounds(width, height) {
    return {
      left: width < 365 ? 40 : 45,
      right: width - 13,
      top: 34,
      bottom: height - 31,
    };
  }

  function monthAt(x, width) {
    const { left, right } = plotBounds(width, 0);
    return clamp(Math.round(((x - left) * 11) / (right - left)), 0, 11);
  }

  function waves(getState) {
    return (p, time) => {
      const { width: w, height: h } = p;
      const { metric, months, selected, focus } = getState();
      const variation = metric === "variation";
      const min = variation ? -30 : 0;
      const max = variation ? 10 : 3000;
      const { left, right, top, bottom } = plotBounds(w, h);
      const step = (right - left) / 11;
      const x = (index) => left + index * step;
      const y = (value) => p.map(value, min, max, bottom, top);
      const levels = variation ? [-30, -20, -10, 0, 10] : [0, 1000, 2000, 3000];

      p.background(colors.surface);
      selected.forEach((index, i) => {
        p.noStroke();
        p.fill("#30342b");
        p.rect(x(index) - step * 0.31, top, step * 0.62, bottom - top);
        label(p, i === 0 ? "A" : "B", x(index), top - 13, {
          color: colors.accent,
        });
      });

      for (const level of levels) {
        p.stroke(variation && level === 0 ? colors.soft : colors.dim);
        p.strokeWeight(1);
        p.line(left, y(level), right, y(level));
        const units = variation
          ? level + "%"
          : level === 0
            ? "0"
            : level / 1000 + "k";
        label(p, units, left - 5, y(level), { align: p.RIGHT });
      }

      if (focus !== null) {
        p.stroke(colors.soft);
        p.strokeWeight(1);
        p.line(x(focus), top, x(focus), bottom);
      }

      for (let i = 0; i < 12; i++) {
        // En pantallas pequeñas, reducir marcas evita solapar nombres contiguos.
        if (w < 480 && i % (w < 330 ? 3 : 2) !== 0 && i !== 11) continue;
        label(p, monthNames[i], x(i), bottom + 16, {
          color: selected.includes(i) ? colors.accent : colors.soft,
        });
      }

      const keys = variation
        ? ["variacion_pct_publicada"]
        : ["gwh_2023", "gwh_2024"];
      keys.forEach((key) => {
        const prior = key === "gwh_2023";
        const color = prior ? colors.soft : colors.accent;
        const points = months.map((month, i) => [x(i), y(month[key])]);
        // Las curvas pasan por cada observación. Los filamentos se dibujan alrededor.
        function strand(offset) {
          const shifts = points.map(([, py], i) =>
            clamp(
              py + offset * (1 + Math.sin(i * 0.86 + time * 0.0011) * 0.3),
              top,
              bottom,
            ),
          );
          p.beginShape();
          p.vertex(points[0][0], shifts[0]);
          for (let i = 1; i < points.length; i++) {
            p.bezierVertex(
              x(i - 1) + step * 0.38,
              shifts[i - 1],
              x(i) - step * 0.38,
              shifts[i],
              x(i),
              shifts[i],
            );
          }
          p.endShape();
        }
        p.noFill();
        p.strokeWeight(0.8);
        p.stroke(alpha(p, color, prior ? 34 : 47));
        for (let i = 1; i <= 5; i++) {
          const offset = i * (w < 400 ? 1.3 : 2.35);
          strand(offset);
          strand(-offset);
        }
        p.stroke(color);
        p.strokeWeight(prior ? 1.3 : 2);
        strand(0);
        points.forEach(([px, py], i) => {
          if (prior) {
            p.noFill();
            p.stroke(color);
            p.strokeWeight(1.2);
          } else {
            p.noStroke();
            p.fill(color);
          }
          p.circle(px, py, selected.includes(i) ? 8 : 4.5);
        });
      });
    };
  }

  const streamColors = [colors.accent, colors.paper, colors.soft, "#92998b"];

  function sourceSymbol(p, index, x, y, color) {
    p.stroke(color);
    p.strokeWeight(1.3);
    p.noFill();
    switch (index) {
      case 0:
        p.fill(color);
        p.rect(x - 3.5, y - 3.5, 7, 7);
        break;
      case 1:
        p.circle(x, y, 8);
        break;
      case 2:
        p.quad(x, y - 5, x + 5, y, x, y + 5, x - 5, y);
        break;
      case 3:
        p.point(x - 3, y - 3);
        p.point(x + 3, y - 3);
        p.point(x - 3, y + 3);
        p.point(x + 3, y + 3);
        break;
    }
  }

  function flows(getState) {
    let currentHydro;
    let lastTime = 0;
    return (p, time) => {
      const { width: w, height: h } = p;
      const { shares, focus } = getState();
      const elapsed = time - lastTime;
      if (!time || currentHydro === undefined || elapsed > 240)
        currentHydro = shares[0];
      else
        currentHydro = p.lerp(
          currentHydro,
          shares[0],
          1 - Math.exp(-elapsed / 92),
        );
      lastTime = time;

      const right = w * 0.91;
      const bandHeight = h * 0.31;
      const endpoint = h * 0.52;
      const railWidth = w < 380 ? 11 : 17;
      let endTop = endpoint;

      p.clear();
      p.noFill();
      p.strokeWeight(1);
      p.stroke(alpha(p, colors.paper, 136));
      p.rect(right, endpoint, railWidth, bandHeight);

      shares.forEach((share, i) => {
        const current = i === 0 ? currentHydro : share;
        // La altura de referencia siempre representa el 100% de 2024.
        const thickness = (bandHeight * current) / 100;
        const hydro = i === 0;
        const left = w * (hydro ? 0.51 : 0.08);
        const sourceTop = h * (hydro ? 0.388 : 0.61 + i * 0.09);
        const x1 = w * (hydro ? 0.59 : 0.34);
        const x2 = w * 0.69;
        const y1 = sourceTop + (hydro ? h * 0.035 : 0);
        const y2 = endTop + h * (hydro ? 0.06 : 0.1);
        const highlight = focus === -1 || focus === i;
        const strength = highlight ? 1 : 0.18;
        const color = streamColors[i];

        if (!hydro) {
          sourceSymbol(
            p,
            i,
            left - 11,
            sourceTop + thickness / 2,
            alpha(p, color, 255 * strength),
          );
        }
        if (thickness <= 0.06) return;

        // El cauce del agua sale de la maqueta y se une al resto en el medidor.
        const opening = thickness * (hydro ? 0.29 : 0.68);
        p.fill(alpha(p, color, 34 * strength));
        p.stroke(alpha(p, color, 128 * strength));
        p.strokeWeight(1);
        p.beginShape();
        p.vertex(left, sourceTop);
        p.bezierVertex(x1, y1, x2, y2, right, endTop);
        p.vertex(right, endTop + thickness);
        p.bezierVertex(
          x2,
          y2 + thickness,
          x1,
          y1 + opening,
          left,
          sourceTop + opening,
        );
        p.endShape(p.CLOSE);

        p.noFill();
        p.stroke(alpha(p, color, 150 * strength));
        const count = Math.max(1, Math.round(thickness / 3.5));
        for (let j = 0; j < count; j++) {
          const fraction = (j + 0.5) / count;
          p.bezier(
            left,
            sourceTop + opening * fraction,
            x1,
            y1 + opening * fraction,
            x2,
            y2 + thickness * fraction,
            right,
            endTop + thickness * fraction,
          );
        }

        p.noStroke();
        p.fill(alpha(p, color, 208 * strength));
        p.rect(right + 1, endTop, railWidth - 2, thickness);
        if (time && highlight) {
          for (let j = 0; j < Math.min(5, Math.ceil(current / 9)); j++) {
            const progress = (time * 0.00019 + j * 0.23 + i * 0.13) % 1;
            const fraction = 0.2 + 0.3 * (j % 3);
            const x = p.bezierPoint(left, x1, x2, right, progress);
            const y = p.bezierPoint(
              sourceTop + opening * fraction,
              y1 + opening * fraction,
              y2 + thickness * fraction,
              endTop + thickness * fraction,
              progress,
            );
            p.circle(x, y, hydro ? 3.5 : 2.4);
          }
        }
        endTop += thickness;
      });

      p.stroke(alpha(p, colors.paper, 135));
      p.strokeWeight(1);
      for (let y = endTop + 3; y < endpoint + bandHeight - 1; y += 5) {
        p.line(right + 2, y, right + railWidth - 2, y - 1);
      }
      label(p, "BASE 2024", right + railWidth, endpoint + bandHeight + 15, {
        align: p.RIGHT,
        color: colors.paper,
      });
    };
  }

  function network(getState) {
    let litNodes;
    let lastTime = 0;
    return (p, time) => {
      const { width: w, height: h } = p;
      const { supply, hydro } = getState();
      const active = clamp(Math.round(supply), 0, 100);
      const elapsed = time - lastTime;
      if (!time || litNodes === undefined || elapsed > 240) litNodes = active;
      else litNodes = p.lerp(litNodes, active, 1 - Math.exp(-elapsed / 110));
      lastTime = time;
      const compact = w < 440;
      const sourceX = Math.max(w * 0.125, 42);
      const spine = { x: w * 0.32, y: h * 0.49 };
      p.background(colors.surface);

      function wire(x1, y1, x2, y2, color, weight) {
        const reach = (x2 - x1) * 0.48;
        p.noFill();
        p.stroke(color);
        p.strokeWeight(weight);
        p.bezier(x1, y1, x1 + reach, y1, x2 - reach, y2, x2, y2);
      }

      const sources = [
        {
          y: h * 0.28,
          label: "HIDRO",
          enabled: hydro > 0,
          color: colors.accent,
        },
        { y: h * 0.7, label: "OTRAS", enabled: true, color: colors.paper },
      ];
      sources.forEach((source) => {
        const x = sourceX;
        const color = source.enabled ? source.color : colors.line;
        wire(x, source.y, spine.x, spine.y, color, source.enabled ? 1.8 : 1);
        p.stroke(color);
        p.strokeWeight(1);
        p.fill(colors.surface);
        p.circle(x, source.y, compact ? 10 : 15);
        label(p, source.label, x, source.y - 18, { color });
      });

      for (let branch = 0; branch < 5; branch++) {
        const y = p.map(branch, 0, 4, h * 0.12, h * 0.85);
        const x = w * (0.46 + (branch % 2) * 0.03);
        const remaining = litNodes - 20 * branch;
        wire(
          spine.x,
          spine.y,
          x,
          y,
          remaining > 0.01 ? "#777d4d" : colors.dim,
          1.35,
        );
        p.noStroke();
        p.fill(remaining > 0.01 ? colors.accent : colors.line);
        p.circle(x, y, 5);

        for (let arm = 0; arm < 2; arm++) {
          const endX = w * (0.95 - ((branch + arm) % 3) * 0.029);
          const bend = (arm ? 1 : -1) * (compact ? 13 : 16);
          const firstX = x + w * 0.06;
          const nodes = Array.from({ length: 10 }, (_, index) => {
            const t = index / 9;
            return [
              p.lerp(firstX, endX, t),
              y + bend * (0.58 + 0.32 * Math.sin(t * 2.8 + branch * 0.35)),
            ];
          });

          let prevX = x;
          let prevY = y;
          nodes.forEach(([nx, ny], index) => {
            const power = clamp(remaining - index * 2 - arm, 0, 1);
            p.stroke(power > 0.01 ? "#737b45" : colors.dim);
            p.strokeWeight(1);
            p.line(prevX, prevY, nx, ny);
            p.noStroke();
            p.fill(
              power > 0.01
                ? alpha(p, colors.accent, 105 + power * 150)
                : colors.line,
            );
            p.circle(nx, ny, compact ? 3.5 : 5.2);
            prevX = nx;
            prevY = ny;
          });
        }
      }

      p.noStroke();
      p.fill(colors.accent);
      p.circle(spine.x, spine.y, compact ? 10 : 15);
      label(p, "GENERACIÓN", sourceX, h - 11);
      label(p, "RED · 100 UNIDADES", w * 0.72, h - 11);
    };
  }

  return {
    create,
    city,
    cityUnitAt,
    cityWindowAt,
    waves,
    monthAt,
    flows,
    network,
  };
})();

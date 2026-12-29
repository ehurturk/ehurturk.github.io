// Interactive figures.
//
// A post opts in with an empty placeholder in its markdown:
//   <div class="ifig" data-fig="mc-estimator"></div>
// A TikZ figure whose file name matches an entry below (e.g. figures/brdf.tex)
// is replaced by its interactive version; without JS the TikZ render stays.
//
// Everything is plain SVG; labels are KaTeX, colours come from CSS variables
// so the figures follow the light/dark theme. Palette matches the TikZ figures.
"use strict";
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const DEG = Math.PI / 180;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const FG = "var(--fg)", MUTED = "var(--muted)", INC = "var(--inc)", EXT = "var(--ext)", AMBER = "var(--amber)", GRN = "var(--grn)";
  let uid = 0;

  function el(tag, attrs = {}, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  const tex = (s, display = false) => {
    try {
      return katex.renderToString(s, { throwOnError: false, displayMode: display });
    } catch {
      return s;
    }
  };
  const f2 = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "\\infty");
  const pathOf = (pts) => (pts.length ? "M" + pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join("L") : "");

  // Seeded PRNG (mulberry32) so "resample" is reproducible and sliders don't flicker.
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Tabulated 1D distribution on [a, b] from an unnormalised density g.
  function tabulate(g, a = 0, b = 1, n = 2048) {
    const xs = new Float64Array(n + 1), cdf = new Float64Array(n + 1);
    const h = (b - a) / n;
    let prev = g(a);
    xs[0] = a;
    for (let i = 1; i <= n; i++) {
      xs[i] = a + i * h;
      const cur = g(xs[i]);
      cdf[i] = cdf[i - 1] + 0.5 * (prev + cur) * h;
      prev = cur;
    }
    const Z = cdf[n];
    return {
      Z,
      pdf: (x) => g(x) / Z,
      cdf: (x) => {
        const i = clamp(Math.floor((x - a) / h), 0, n - 1);
        return (cdf[i] + ((x - xs[i]) / h) * (cdf[i + 1] - cdf[i])) / Z;
      },
      // F^{-1}(u) by binary search on the table, linear inside a cell.
      inv: (u) => {
        const t = u * Z;
        let lo = 0, hi = n;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (cdf[mid] < t) lo = mid;
          else hi = mid;
        }
        const span = cdf[hi] - cdf[lo];
        return xs[lo] + (span > 0 ? (t - cdf[lo]) / span : 0) * h;
      },
    };
  }

  // ---------------------------------------------------------------- scaffold
  function figure(host, { width, height }) {
    host.innerHTML = "";
    host.classList.add("ifig");
    const stage = document.createElement("div");
    stage.className = "ifig-stage";
    const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, role: "img" });
    stage.appendChild(svg);
    host.appendChild(stage);
    let controls = null;

    const fig = {
      svg,
      id: () => `ifig${++uid}`,
      g: (parent = svg, attrs = {}) => el("g", attrs, parent),
      label(t) {
        const d = document.createElement("div");
        d.className = "lbl";
        stage.appendChild(d);
        let cur = null;
        const L = {
          set(s) {
            if (s !== cur) {
              cur = s;
              d.innerHTML = tex(s);
            }
            return L;
          },
          at(x, y) {
            d.style.left = (x / width) * 100 + "%";
            d.style.top = (y / height) * 100 + "%";
            d.style.display = "";
            return L;
          },
          color(c) {
            d.style.color = c;
            return L;
          },
          hide() {
            d.style.display = "none";
            return L;
          },
        };
        return L.set(t);
      },
      controls() {
        if (!controls) {
          controls = document.createElement("div");
          controls.className = "ifig-controls";
          host.appendChild(controls);
        }
        return controls;
      },
      slider({ label, min, max, step = "any", value, show = (v) => f2(v), onInput }) {
        const c = fig.controls();
        const lab = document.createElement("label");
        lab.innerHTML = tex(label);
        const input = document.createElement("input");
        Object.assign(input, { type: "range", min, max, step, value });
        const out = document.createElement("output");
        const sync = () => (out.innerHTML = tex(show(+input.value)));
        input.addEventListener("input", () => {
          sync();
          onInput(+input.value);
        });
        c.append(lab, input, out);
        sync();
        return {
          set(v) {
            input.value = v;
            sync();
          },
        };
      },
      buttons(items, { group = false, onClick }) {
        const c = fig.controls();
        const row = document.createElement("div");
        row.className = "row-full";
        const bs = items.map((it, i) => {
          const b = document.createElement("button");
          b.type = "button";
          b.innerHTML = it.tex ? tex(it.tex) : it.text;
          if (group) b.setAttribute("aria-pressed", String(i === 0));
          b.addEventListener("click", () => {
            if (group) bs.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
            onClick(it.value, i);
          });
          row.appendChild(b);
          return b;
        });
        c.appendChild(row);
      },
      readout() {
        const p = document.createElement("p");
        p.className = "ifig-readout";
        host.appendChild(p);
        let cur = null;
        return {
          set(s) {
            if (s !== cur) {
              cur = s;
              p.innerHTML = tex(s);
            }
          },
        };
      },
      hint(text) {
        const p = document.createElement("p");
        p.className = "ifig-hint";
        p.textContent = text;
        host.appendChild(p);
      },
      point(evt) {
        const r = svg.getBoundingClientRect();
        return [((evt.clientX - r.left) / r.width) * width, ((evt.clientY - r.top) / r.height) * height];
      },
      drag(target, onMove, onStart) {
        target.classList.add("drag");
        target.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          target.setPointerCapture(e.pointerId);
          onStart?.(...fig.point(e));
          const move = (ev) => onMove(...fig.point(ev));
          const up = () => {
            target.removeEventListener("pointermove", move);
            target.removeEventListener("pointerup", up);
            target.removeEventListener("pointercancel", up);
          };
          target.addEventListener("pointermove", move);
          target.addEventListener("pointerup", up);
          target.addEventListener("pointercancel", up);
        });
      },
    };
    return fig;
  }

  // Stealth-style arrow, as in the TikZ figures.
  function arrow(parent, color, w = 1.4, hl = 9, hw = 3.4) {
    const g = el("g", {}, parent);
    const line = el("path", { fill: "none", "stroke-width": w, "stroke-linecap": "round", style: `stroke:${color}` }, g);
    const head = el("path", { stroke: "none", style: `fill:${color}` }, g);
    return {
      g,
      set(x1, y1, x2, y2) {
        const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
        g.style.display = L < 2 ? "none" : "";
        if (L < 2) return;
        const ux = dx / L, uy = dy / L;
        const bx = x2 - ux * hl, by = y2 - uy * hl, ix = x2 - ux * hl * 0.7, iy = y2 - uy * hl * 0.7;
        line.setAttribute("d", `M${x1},${y1}L${ix},${iy}`);
        head.setAttribute("d", `M${x2},${y2}L${bx - uy * hw},${by + ux * hw}L${ix},${iy}L${bx + uy * hw},${by - ux * hw}Z`);
      },
    };
  }

  // Plot axes: left and bottom rules with a few ticks, pgfplots-like.
  function axes(fig, parent, { x0, y0, w, h, xmin = 0, xmax = 1, ymin = 0, ymax = 1, xticks = [], yticks = [], xlabel, ylabel }) {
    const X = (v) => x0 + ((v - xmin) / (xmax - xmin)) * w;
    const Y = (v) => y0 + h - ((v - ymin) / (ymax - ymin)) * h;
    const g = el("g", {}, parent);
    el("path", { d: `M${x0},${y0}V${y0 + h}H${x0 + w}`, fill: "none", "stroke-width": 0.9, style: `stroke:${FG}` }, g);
    for (const t of xticks) {
      el("path", { d: `M${X(t)},${y0 + h}v4`, "stroke-width": 0.8, style: `stroke:${FG}` }, g);
      el("text", { x: X(t), y: y0 + h + 17, "text-anchor": "middle", "font-size": 13 }, g).textContent = t;
    }
    const yt = [];
    for (const t of yticks) {
      el("path", { d: `M${x0},${Y(t)}h-4`, "stroke-width": 0.8, style: `stroke:${FG}` }, g);
      const txt = el("text", { x: x0 - 7, y: Y(t) + 4, "text-anchor": "end", "font-size": 13 }, g);
      txt.textContent = t;
      yt.push(txt);
    }
    if (xlabel) fig.label(xlabel).at(x0 + w + 12, y0 + h);
    if (ylabel) fig.label(ylabel).at(x0, y0 - 12);
    return { X, Y, g };
  }

  const sunStar = (r1 = 15, r2 = 11, n = 24) => {
    const pts = [];
    for (let i = 0; i < 2 * n; i++) {
      const a = (i * Math.PI) / n, r = i % 2 ? r2 : r1;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return pathOf(pts) + "Z";
  };

  // Profile eye glyph pointing along +x (towards what it looks at), unit size.
  function eyeGlyph(parent) {
    const g = el("g", {}, parent);
    const st = `stroke:${FG}`;
    el("path", { d: "M-0.65,0 Q-0.12,0.15 0.39,0.45 M-0.65,0 Q-0.12,-0.15 0.39,-0.45", fill: "none", "stroke-width": 1.6, "vector-effect": "non-scaling-stroke", "stroke-linecap": "round", style: st }, g);
    el("path", { d: "M0.237,0.363 A0.434,0.434 0 0 0 0.237,-0.363", fill: "none", "stroke-width": 1.5, "vector-effect": "non-scaling-stroke", style: st }, g);
    el("ellipse", { cx: 0.31, cy: 0, rx: 0.075, ry: 0.1, style: `fill:${FG}` }, g);
    return g;
  }

  // ------------------------------------------------------------------- BRDF
  // Radiometry: the BRDF set-up. Drag the sun (omega_i) and the eye (omega_o);
  // the beam footprint dA grows as 1/cos(theta_i) while its cross-section dA_perp is fixed.
  function brdf(host) {
    const W = 640, H = 340;
    const fig = figure(host, { width: W, height: H });
    const O = [320, 236], R = 150, se = 0.3, ce = Math.sqrt(1 - se * se);
    const proj = ([x, y, z], s = 1) => [O[0] + R * s * x, O[1] - R * s * (z * ce + y * se)];
    const dir = (th, ph) => [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
    const st = { ti: 38 * DEG, pi: 20 * DEG, to: 52 * DEG, po: 165 * DEG };
    const svg = fig.svg;

    // Plane: the sheared parallelogram of the TikZ figure (units of R/2.4).
    const u = R / 2.4;
    const planePts = [[-4.18, -0.82], [3.32, -0.82], [4.38, 0.88], [-3.12, 0.88]].map(([x, y]) => [O[0] + u * x, O[1] - u * y]);
    el("path", { d: pathOf(planePts.map(([x, y]) => [x + 4, y + 4])) + "Z", style: `fill:${FG}`, opacity: 0.05 }, svg);
    el("path", { d: pathOf(planePts) + "Z", "stroke-width": 1, style: `fill:var(--bg);stroke:${FG}` }, svg);

    const footprint = el("path", { "stroke-width": 1, style: `fill:${AMBER};fill-opacity:.22;stroke:${AMBER}` }, svg);
    const shadowI = el("path", { "stroke-width": 3, "stroke-linecap": "round", style: `stroke:${FG}`, opacity: 0.1 }, svg);
    const shadowO = el("path", { "stroke-width": 3, "stroke-linecap": "round", style: `stroke:${FG}`, opacity: 0.1 }, svg);

    const gid = fig.id();
    const defs = el("defs", {}, svg);
    const grad = el("radialGradient", { id: gid, cx: 0.58, cy: 0.62, r: 0.75 }, defs);
    for (const [o, a] of [[0, 0], [0.45, 0.03], [0.75, 0.08], [1, 0.14]]) el("stop", { offset: o, style: `stop-color:${FG};stop-opacity:${a}` }, grad);
    el("path", { d: `M${O[0] - R},${O[1]}A${R},${R} 0 0 1 ${O[0] + R},${O[1]}A${R},${R * se} 0 0 1 ${O[0] - R},${O[1]}Z`, fill: `url(#${gid})` }, svg);
    el("path", { d: `M${O[0] - R},${O[1]}A${R},${R} 0 0 1 ${O[0] + R},${O[1]}`, fill: "none", "stroke-width": 0.6, style: `stroke:${FG}`, opacity: 0.25 }, svg);
    el("ellipse", { cx: O[0], cy: O[1], rx: R, ry: R * se, fill: "none", "stroke-width": 1, style: `stroke:${FG}`, opacity: 0.8 }, svg);

    const beam = el("g", { "stroke-dasharray": "5 4", "stroke-width": 1.1, style: `stroke:${AMBER}`, fill: "none" }, svg);
    const rays = [0, 1, 2].map(() => el("path", {}, beam));
    const perpDisc = el("path", { "stroke-width": 1, style: `fill:${AMBER};fill-opacity:.35;stroke:${AMBER}` }, svg);

    const arcI = el("path", { fill: "none", "stroke-width": 0.8, style: `stroke:${FG}`, opacity: 0.7 }, svg);
    const arcO = el("path", { fill: "none", "stroke-width": 0.8, style: `stroke:${FG}`, opacity: 0.7 }, svg);
    const aN = arrow(svg, FG, 1.5), aO = arrow(svg, EXT, 1.6), aI = arrow(svg, INC, 1.6);
    el("circle", { cx: O[0], cy: O[1], r: 3, style: `fill:${FG}` }, svg);

    const sun = el("g", {}, svg);
    el("path", { d: sunStar(), fill: "#fcd61e", stroke: "#333", "stroke-width": 0.7 }, sun);
    el("circle", { r: 24, fill: "transparent" }, sun);
    const eye = el("g", {}, svg);
    const eyeG = eyeGlyph(eye);
    el("circle", { r: 24, fill: "transparent" }, eye);

    const L = {
      n: fig.label("\\mathbf{n}"),
      wi: fig.label("\\omega_{\\mathrm{i}}").color(INC),
      wo: fig.label("\\omega_{\\mathrm{o}}").color(EXT),
      ti: fig.label("\\theta_{\\mathrm{i}}"),
      to: fig.label("\\theta_{\\mathrm{o}}"),
      p: fig.label("\\mathrm{p}"),
      dA: fig.label("dA").color(AMBER),
      dAp: fig.label("dA^{\\bot}").color(AMBER),
    };
    const out = fig.readout();
    const rho = 0.13, SUN = 1.62, EYE = 1.62;

    function draw() {
      const wi = dir(st.ti, st.pi), wo = dir(st.to, st.po);
      const t = [Math.cos(st.pi), Math.sin(st.pi), 0], b = [-Math.sin(st.pi), Math.cos(st.pi), 0];
      const e1 = [Math.cos(st.ti) * t[0], Math.cos(st.ti) * t[1], -Math.sin(st.ti)];
      const ci = Math.cos(st.ti);
      const add = (...vs) => vs.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0]);
      const mul = (v, s) => [v[0] * s, v[1] * s, v[2] * s];

      // Footprint on the plane and the beam's perpendicular cross-section.
      const fp = [], disc = [];
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * 2 * Math.PI;
        fp.push(proj(add(mul(t, (rho * Math.cos(a)) / ci), mul(b, rho * Math.sin(a)))));
        disc.push(proj(add(mul(wi, 1.08), mul(e1, rho * Math.cos(a)), mul(b, rho * Math.sin(a)))));
      }
      footprint.setAttribute("d", pathOf(fp) + "Z");
      perpDisc.setAttribute("d", pathOf(disc) + "Z");
      [-1, 0, 1].forEach((s, k) => {
        const hit = mul(t, (s * rho) / ci);
        const a = proj(add(hit, mul(wi, SUN - 0.2))), c = proj(hit);
        rays[k].setAttribute("d", `M${a[0]},${a[1]}L${c[0]},${c[1]}`);
      });

      const ti = proj(wi, 0.86), to = proj(wo, 0.86), nn = proj([0, 0, 1], 0.92);
      aN.set(O[0], O[1], nn[0], nn[1]);
      aI.set(O[0], O[1], ti[0], ti[1]);
      aO.set(O[0], O[1], to[0], to[1]);
      const si = proj([wi[0], wi[1], 0], 0.62), so = proj([wo[0], wo[1], 0], 0.62);
      shadowI.setAttribute("d", `M${O[0]},${O[1]}L${si[0]},${si[1]}`);
      shadowO.setAttribute("d", `M${O[0]},${O[1]}L${so[0]},${so[1]}`);

      const arc = (th, ph, r) => {
        const pts = [];
        for (let k = 0; k <= 24; k++) pts.push(proj(dir((k / 24) * th, ph), r));
        return pathOf(pts);
      };
      arcI.setAttribute("d", arc(st.ti, st.pi, 0.3));
      arcO.setAttribute("d", arc(st.to, st.po, 0.24));

      const sp = proj(wi, SUN), ep = proj(wo, EYE);
      sun.setAttribute("transform", `translate(${sp[0]},${sp[1]})`);
      eye.setAttribute("transform", `translate(${ep[0]},${ep[1]})`);
      const ang = Math.atan2(O[1] - ep[1], O[0] - ep[0]) / DEG;
      eyeG.setAttribute("transform", `rotate(${ang}) scale(34)`);

      L.n.at(nn[0] + 13, nn[1] + 8);
      const li = proj(wi, 0.98), lo = proj(wo, 0.98);
      L.wi.at(li[0] + 14, li[1] + 2);
      L.wo.at(lo[0] - 14, lo[1] + 2);
      const lti = proj(dir(st.ti / 2, st.pi), 0.42), lto = proj(dir(st.to / 2, st.po), 0.36);
      L.ti.at(lti[0] + 2, lti[1]);
      L.to.at(lto[0] - 2, lto[1]);
      L.p.at(O[0] - 4, O[1] + 16);
      const lfp = proj(mul(t, rho / ci + 0.12));
      L.dA.at(lfp[0] + 8, lfp[1] + 10);
      const ld = proj(add(mul(wi, 1.08), mul(e1, -rho - 0.1)));
      L.dAp.at(ld[0] + 12, ld[1]);

      out.set(
        `\\theta_{\\mathrm{i}} = ${(st.ti / DEG).toFixed(0)}^\\circ,\\quad \\cos\\theta_{\\mathrm{i}} = ${f2(ci)},\\quad dA = \\frac{dA^{\\bot}}{\\cos\\theta_{\\mathrm{i}}} = ${f2(1 / ci)}\\,dA^{\\bot},\\quad \\theta_{\\mathrm{o}} = ${(st.to / DEG).toFixed(0)}^\\circ`,
      );
    }

    // Screen point -> direction on the hemisphere, picking the front/back
    // solution closest to the current direction so drags stay continuous.
    const asinSe = Math.asin(se);
    function pick(px, py, dist, th, ph) {
      const X = clamp((px - O[0]) / (R * dist), -0.995, 0.995);
      const Y = (O[1] - py) / (R * dist);
      const r = Math.sqrt(1 - X * X);
      const a = Math.acos(clamp(Y / r, -1, 1));
      const prev = dir(th, ph), prevB = Math.atan2(prev[1], prev[2]);
      const beta = [asinSe + a, asinSe - a].reduce((best, c) => (Math.abs(c - prevB) < Math.abs(best - prevB) ? c : best));
      const v = [X, r * Math.sin(beta), Math.max(0, r * Math.cos(beta))];
      return [Math.min(Math.acos(clamp(v[2] / Math.hypot(...v), -1, 1)), 84 * DEG), Math.atan2(v[1], v[0])];
    }
    fig.drag(sun, (x, y) => {
      [st.ti, st.pi] = pick(x, y, SUN, st.ti, st.pi);
      draw();
    });
    fig.drag(eye, (x, y) => {
      [st.to, st.po] = pick(x, y, EYE, st.to, st.po);
      draw();
    });
    fig.buttons([{ tex: "\\omega_{\\mathrm{i}} \\leftrightarrow \\omega_{\\mathrm{o}}" }], {
      onClick: () => {
        [st.ti, st.pi, st.to, st.po] = [st.to, st.po, st.ti, st.pi];
        draw();
      },
    });
    fig.hint("Drag the sun or the eye.");
    draw();
  }

  // ------------------------------------------------------------ point light
  function pointLight(host) {
    const W = 640, H = 270;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { r: 1.2, phi: 1000 };
    const C = [118, 135], k = 36, A = 0.25;

    for (const rr of [1, 2, 3]) el("circle", { cx: C[0], cy: C[1], r: rr * k, fill: "none", "stroke-dasharray": "3 4", "stroke-width": 0.7, style: `stroke:${FG}`, opacity: 0.3 }, svg);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 2 * Math.PI;
      el("path", { d: `M${C[0] + 12 * Math.cos(a)},${C[1] + 12 * Math.sin(a)}L${C[0] + 112 * Math.cos(a)},${C[1] + 112 * Math.sin(a)}`, "stroke-width": 0.8, style: `stroke:${AMBER}`, opacity: 0.35 }, svg);
    }
    const sphere = el("circle", { cx: C[0], cy: C[1], fill: "none", "stroke-width": 1.2, style: `stroke:${FG}` }, svg);
    const patch = el("path", { "stroke-width": 4, "stroke-linecap": "butt", style: `stroke:${EXT}` }, svg);
    const patchHit = el("circle", { r: 16, fill: "transparent" }, svg);
    el("circle", { cx: C[0], cy: C[1], r: 7, fill: "#fac82d", "stroke-width": 1.2, style: `stroke:${AMBER}` }, svg);
    const rArrow = arrow(svg, FG, 0.9, 7, 2.6);

    // what the patch receives
    const sq = { x: 262, y: 60, s: 140 };
    el("rect", { x: sq.x, y: sq.y, width: sq.s, height: sq.s, "stroke-width": 1.2, style: `fill:var(--bg);stroke:${EXT}` }, svg);
    const dots = el("g", { style: `fill:${AMBER}` }, svg);
    const rnd = rng(7), pts = [];
    for (let i = 0; i < 400; i++) pts.push([sq.x + 4 + rnd() * (sq.s - 8), sq.y + 4 + rnd() * (sq.s - 8)]);
    const dotEls = pts.map(([x, y]) => el("circle", { cx: x, cy: y, r: 2.2 }, dots));

    const ax = axes(fig, svg, { x0: 462, y0: 40, w: 150, h: 170, xmin: 0, xmax: 3, ymin: 0, ymax: 1, xticks: [1, 2, 3], xlabel: "r", ylabel: "E" });
    const curve = el("path", { fill: "none", "stroke-width": 1.3, style: `stroke:${FG}` }, svg);
    const marker = el("circle", { r: 4, style: `fill:${EXT}` }, svg);

    fig.label("\\Phi").at(C[0] - 16, C[1] - 16);
    const lr = fig.label("r");
    const ldA = fig.label("dA").color(EXT);
    fig.label("\\text{photons through } dA").at(sq.x + sq.s / 2, sq.y - 18);
    const out = fig.readout();

    function draw() {
      const r = st.r, E = st.phi / (4 * Math.PI * r * r);
      sphere.setAttribute("r", r * k);
      const a = -35 * DEG, cx = C[0] + r * k * Math.cos(a), cy = C[1] + r * k * Math.sin(a);
      const half = (Math.sqrt(A) * k) / 2, tx = -Math.sin(a), ty = Math.cos(a);
      patch.setAttribute("d", `M${cx - tx * half},${cy - ty * half}L${cx + tx * half},${cy + ty * half}`);
      patchHit.setAttribute("cx", cx);
      patchHit.setAttribute("cy", cy);
      const b = 35 * DEG;
      rArrow.set(C[0], C[1], C[0] + r * k * Math.cos(b), C[1] + r * k * Math.sin(b));
      lr.at(C[0] + (r * k * Math.cos(b)) / 2 + 2, C[1] + (r * k * Math.sin(b)) / 2 + 12);
      ldA.at(cx + 16, cy - 12);

      const n = Math.round(E * A);
      dotEls.forEach((d, i) => (d.style.display = i < n ? "" : "none"));

      const Emax = st.phi / (4 * Math.PI * 0.25);
      const c = [];
      for (let x = 0.5; x <= 3.0001; x += 0.025) c.push([ax.X(x), ax.Y(st.phi / (4 * Math.PI * x * x) / Emax)]);
      curve.setAttribute("d", pathOf(c));
      marker.setAttribute("cx", ax.X(r));
      marker.setAttribute("cy", ax.Y(E / Emax));
      out.set(`E = \\frac{\\Phi}{4\\pi r^2} = \\frac{${st.phi.toFixed(0)}}{4\\pi \\cdot ${f2(r)}^2} = ${E.toFixed(1)}, \\qquad E\\,dA \\approx ${n}\\ \\text{photons}`);
    }
    fig.drag(patchHit, (x, y) => {
      st.r = clamp(Math.hypot(x - C[0], y - C[1]) / k, 0.5, 3);
      rs.set(st.r);
      draw();
    });
    const rs = fig.slider({ label: "r", min: 0.5, max: 3, value: st.r, onInput: (v) => ((st.r = v), draw()) });
    fig.slider({ label: "\\Phi", min: 200, max: 4000, step: 50, value: st.phi, show: (v) => v.toFixed(0), onInput: (v) => ((st.phi = v), draw()) });
    fig.hint("Drag the patch dA, or use the sliders.");
    draw();
  }

  // ------------------------------------------------------------ solid angle
  function solidAngle(host) {
    const W = 640, H = 300;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { r: 1.8, alpha: 30 * DEG };
    const C = [190, 175], k = 62, axis = -60 * DEG;

    const sector = el("path", { style: `fill:${EXT};fill-opacity:.1` }, svg);
    el("circle", { cx: C[0], cy: C[1], r: k, fill: "none", "stroke-dasharray": "4 4", "stroke-width": 0.9, style: `stroke:${INC}`, opacity: 0.8 }, svg);
    const sphere = el("circle", { cx: C[0], cy: C[1], fill: "none", "stroke-width": 1.1, style: `stroke:${FG}` }, svg);
    const capEll = el("ellipse", { fill: "none", "stroke-width": 0.9, style: `stroke:${EXT}`, opacity: 0.7 }, svg);
    const edges = el("path", { fill: "none", "stroke-width": 1, style: `stroke:${FG}` }, svg);
    const arcA = el("path", { fill: "none", "stroke-width": 3.2, style: `stroke:${EXT}` }, svg);
    const arcU = el("path", { fill: "none", "stroke-width": 3.2, style: `stroke:${INC}` }, svg);
    const arcAl = el("path", { fill: "none", "stroke-width": 0.8, style: `stroke:${FG}` }, svg);
    el("circle", { cx: C[0], cy: C[1], r: 2.6, style: `fill:${FG}` }, svg);
    const handle = el("circle", { r: 6, "stroke-width": 1.2, style: `fill:var(--bg);stroke:${FG}` }, svg);
    const handleHit = el("circle", { r: 18, fill: "transparent" }, svg);

    // Omega on [0, 4pi]
    const bar = { x: 420, y: 150, w: 190 };
    el("path", { d: `M${bar.x},${bar.y}H${bar.x + bar.w}`, "stroke-width": 1, style: `stroke:${FG}` }, svg);
    const ticks = ["0", "\\pi", "2\\pi", "3\\pi", "4\\pi"];
    ticks.forEach((t, i) => {
      const x = bar.x + (i / 4) * bar.w;
      el("path", { d: `M${x},${bar.y - 4}v8`, "stroke-width": 0.9, style: `stroke:${FG}` }, svg);
      fig.label(t).at(x, bar.y + 20);
    });
    const barFill = el("rect", { x: bar.x, y: bar.y - 7, height: 14, style: `fill:${INC}`, opacity: 0.7 }, svg);
    fig.label("\\Omega\\ \\text{(sr)}").at(bar.x + bar.w / 2, bar.y - 26);

    const L = { r: fig.label("r"), A: fig.label("A").color(EXT), O: fig.label("\\Omega").color(INC), a: fig.label("\\alpha") };
    const out = fig.readout();

    function draw() {
      const { r, alpha } = st, R = r * k;
      const a1 = axis - alpha, a2 = axis + alpha;
      const P = (rad, a) => [C[0] + rad * Math.cos(a), C[1] + rad * Math.sin(a)];
      const big = alpha > Math.PI / 2 ? 1 : 0;
      const outer = Math.max(R, k);
      const p1 = P(outer, a1), p2 = P(outer, a2);
      sector.setAttribute("d", `M${C[0]},${C[1]}L${p1[0]},${p1[1]}A${outer},${outer} 0 ${big} 1 ${p2[0]},${p2[1]}Z`);
      sphere.setAttribute("r", R);
      edges.setAttribute("d", `M${p1[0]},${p1[1]}L${C[0]},${C[1]}L${p2[0]},${p2[1]}`);
      const arc = (rad) => {
        const s = P(rad, a1), e = P(rad, a2);
        return `M${s[0]},${s[1]}A${rad},${rad} 0 ${big} 1 ${e[0]},${e[1]}`;
      };
      arcA.setAttribute("d", arc(R));
      arcU.setAttribute("d", arc(k));
      // Edge-on circle bounding the cap, drawn as a thin ellipse across the chord.
      const s = P(R, a1), e = P(R, a2);
      const mx = (s[0] + e[0]) / 2, my = (s[1] + e[1]) / 2, half = Math.hypot(e[0] - s[0], e[1] - s[1]) / 2;
      capEll.setAttribute("cx", mx);
      capEll.setAttribute("cy", my);
      capEll.setAttribute("rx", half);
      capEll.setAttribute("ry", half * 0.22);
      capEll.setAttribute("transform", `rotate(${(axis / DEG + 90).toFixed(2)} ${mx} ${my})`);
      const ra = 22;
      const q1 = P(ra, axis), q2 = P(ra, a2);
      arcAl.setAttribute("d", `M${q1[0]},${q1[1]}A${ra},${ra} 0 0 1 ${q2[0]},${q2[1]}`);
      const h = P(R, a2);
      handle.setAttribute("cx", h[0]);
      handle.setAttribute("cy", h[1]);
      handleHit.setAttribute("cx", h[0]);
      handleHit.setAttribute("cy", h[1]);

      L.r.at(...P(R / 2, a2 + 0.22));
      L.A.at(...P(R + 18, axis));
      L.O.at(...P(k + 16, axis - alpha / 2 - 0.12));
      L.a.at(...P(30, axis + alpha / 2));

      const Om = 2 * Math.PI * (1 - Math.cos(alpha)), Ar = r * r * Om;
      barFill.setAttribute("width", (Om / (4 * Math.PI)) * bar.w);
      out.set(`A = ${f2(Ar)},\\quad r^2 = ${f2(r * r)},\\quad \\Omega = \\frac{A}{r^2} = ${f2(Om)}\\ \\text{sr}\\ \\ (${((Om / (4 * Math.PI)) * 100).toFixed(1)}\\%\\ \\text{of}\\ 4\\pi)`);
    }
    fig.drag(handleHit, (x, y) => {
      const dx = x - C[0], dy = y - C[1];
      st.r = clamp(Math.hypot(dx, dy) / k, 0.6, 2.2);
      let d = Math.atan2(dy, dx) - axis;
      d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
      st.alpha = clamp(d, 2 * DEG, 180 * DEG);
      rs.set(st.r);
      as.set(st.alpha / DEG);
      draw();
    });
    const rs = fig.slider({ label: "r", min: 0.6, max: 2.2, value: st.r, onInput: (v) => ((st.r = v), draw()) });
    const as = fig.slider({ label: "\\alpha", min: 2, max: 180, value: st.alpha / DEG, show: (v) => `${v.toFixed(0)}^\\circ`, onInput: (v) => ((st.alpha = v * DEG), draw()) });
    fig.hint("Drag the handle on the cone's edge: A changes with r, Ω does not.");
    draw();
  }

  // ------------------------------------------------- radiance vs. distance
  function radianceDistance(host) {
    const W = 640, H = 300;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { d: 1 };
    const E = [56, 100], s = 120, half = 7 * DEG;

    const glow = el("rect", { y: 10, height: 180, width: 30, style: `fill:${AMBER}`, opacity: 0.12 }, svg);
    const ghost = el("path", { d: `M${E[0] + s},12V188`, "stroke-dasharray": "3 4", "stroke-width": 0.8, style: `stroke:${FG}`, opacity: 0.35 }, svg);
    const wall = el("path", { "stroke-width": 1.6, style: `stroke:${FG}` }, svg);
    const cone = el("path", { style: `fill:${AMBER};fill-opacity:.18;stroke:${AMBER};stroke-width:.8` }, svg);
    const spot = el("path", { "stroke-width": 5, style: `stroke:${AMBER}` }, svg);
    const eye = el("g", { transform: `translate(${E[0]},${E[1]}) scale(30)` }, svg);
    eyeGlyph(eye);
    const dim = el("path", { fill: "none", "stroke-width": 0.8, style: `stroke:${FG}` }, svg);
    const wallHit = el("rect", { y: 10, height: 180, width: 30, fill: "transparent" }, svg);
    const ld = fig.label("d");
    fig.label("d_0").at(E[0] + s, 202).color(MUTED);

    const rows = [
      { t: "\\text{patch area} \\propto d^2", c: AMBER, f: (d) => d * d },
      { t: "\\text{light per spot} \\propto 1/d^2", c: INC, f: (d) => 1 / (d * d) },
      { t: "\\text{reaching the eye}", c: EXT, f: () => 1 },
    ];
    const bx = 250, bw = 300 / 9;
    rows.forEach((row, i) => {
      const y = 224 + i * 25;
      fig.label(row.t).at(bx - 100, y);
      row.bar = el("rect", { x: bx, y: y - 6, height: 12, style: `fill:${row.c}`, opacity: 0.75 }, svg);
      row.val = el("text", { y: y + 5, "font-size": 13 }, svg);
    });
    const out = fig.readout();

    function draw() {
      const x = E[0] + st.d * s, h = st.d * s * Math.tan(half);
      wall.setAttribute("d", `M${x},10V190`);
      glow.setAttribute("x", x);
      wallHit.setAttribute("x", x - 15);
      cone.setAttribute("d", `M${E[0] + 14},${E[1]}L${x},${E[1] - h}L${x},${E[1] + h}Z`);
      spot.setAttribute("d", `M${x},${E[1] - h}V${E[1] + h}`);
      dim.setAttribute("d", `M${E[0]},178v8M${E[0]},182H${x}M${x},178v8`);
      ld.at((E[0] + x) / 2, 168);
      ghost.style.display = Math.abs(st.d - 1) < 0.02 ? "none" : "";
      rows.forEach((row) => {
        const v = row.f(st.d);
        row.bar.setAttribute("width", Math.max(1, v * bw));
        row.val.setAttribute("x", bx + v * bw + 6);
        row.val.textContent = `×${v.toFixed(2)}`;
      });
      out.set(`d = ${f2(st.d)}\\,d_0`);
    }
    fig.drag(wallHit, (x) => {
      st.d = clamp((x - E[0]) / s, 1, 3);
      ds.set(st.d);
      draw();
    });
    const ds = fig.slider({ label: "d / d_0", min: 1, max: 3, value: st.d, onInput: (v) => ((st.d = v), draw()) });
    fig.hint("Drag the wall back.");
    draw();
  }

  // ---------------------------------------------------------- MC estimator
  function mcEstimator(host) {
    const W = 640, H = 350;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const gauss = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2);
    const f = (x) => 0.15 + 6 * gauss(x, 0.7, 0.06);
    const I = tabulate(f).Z;
    const pdfs = {
      uniform: tabulate(() => 1),
      importance: tabulate((x) => 0.15 + 5 * gauss(x, 0.7, 0.07)),
      bad: tabulate((x) => 0.15 + 5 * gauss(x, 0.25, 0.07)),
    };
    const st = { which: "uniform", N: 64, seed: 1 };

    const top = axes(fig, svg, { x0: 50, y0: 18, w: 560, h: 140, xmin: 0, xmax: 1, ymin: 0, ymax: 6.5, xticks: [0, 0.5, 1], xlabel: "x" });
    const fPath = el("path", { fill: "none", "stroke-width": 1.5, style: `stroke:${FG}` }, svg);
    const pPath = el("path", { fill: "none", "stroke-width": 1.4, "stroke-dasharray": "5 3", style: `stroke:${INC}` }, svg);
    const ticks = el("path", { "stroke-width": 1, style: `stroke:${EXT}`, opacity: 0.55 }, svg);
    const lf = fig.label("f(x)"), lp = fig.label("p(x)").color(INC);
    const fp = [];
    for (let x = 0; x <= 1.0001; x += 0.002) fp.push([top.X(x), top.Y(f(x))]);
    fPath.setAttribute("d", pathOf(fp));
    lf.at(top.X(0.7) + 34, top.Y(6) + 4);

    const bot = axes(fig, svg, { x0: 50, y0: 214, w: 560, h: 100, xmin: 1, xmax: 64, ymin: 0, ymax: 2 * I, yticks: [0, 1, 2], xlabel: "n" });
    const truth = el("path", { "stroke-dasharray": "4 4", "stroke-width": 1, style: `stroke:${FG}`, opacity: 0.6 }, svg);
    const run = el("path", { fill: "none", "stroke-width": 1.3, style: `stroke:${EXT}` }, svg);
    fig.label("Q_n").at(50, 200).color(EXT);
    const nMax = el("text", { y: 331, "text-anchor": "end", "font-size": 13 }, svg);
    const out = fig.readout();

    function draw() {
      const p = pdfs[st.which];
      const pp = [];
      for (let x = 0; x <= 1.0001; x += 0.002) pp.push([top.X(x), top.Y(Math.min(p.pdf(x), 6.5))]);
      pPath.setAttribute("d", pathOf(pp));
      const peak = st.which === "bad" ? 0.25 : st.which === "importance" ? 0.7 : 0.15;
      lp.at(top.X(peak) + (st.which === "uniform" ? 0 : -40), top.Y(Math.min(p.pdf(peak), 6.5)) - 12);

      const r = rng(st.seed * 7919);
      let sum = 0, sum2 = 0, d = "";
      const run_ = [];
      const step = Math.max(1, Math.floor(st.N / 600));
      for (let i = 1; i <= st.N; i++) {
        const x = p.inv(r());
        const w = f(x) / p.pdf(x);
        sum += w;
        sum2 += w * w;
        if (i <= 400) d += `M${top.X(x).toFixed(1)},${top.Y(0) + 4}v10`;
        if (i % step === 0 || i === st.N) run_.push([i, sum / i]);
      }
      ticks.setAttribute("d", d);
      const X = (n) => bot.X(1 + ((n - 1) / Math.max(1, st.N - 1)) * 63);
      truth.setAttribute("d", `M${bot.X(1)},${bot.Y(I)}H${bot.X(64)}`);
      run.setAttribute("d", pathOf(run_.map(([n, q]) => [X(n), bot.Y(clamp(q, 0, 2 * I))])));
      nMax.setAttribute("x", bot.X(64));
      nMax.textContent = st.N;
      const Q = sum / st.N, sd = Math.sqrt(Math.max(0, sum2 / st.N - Q * Q) / st.N);
      out.set(`Q_N = ${Q.toFixed(3)},\\quad \\int_0^1 f(x)\\,dx = ${I.toFixed(3)},\\quad \\text{std. error} \\approx ${sd.toFixed(3)}`);
    }
    fig.buttons(
      [
        { text: "uniform p", value: "uniform" },
        { text: "p shaped like f", value: "importance" },
        { text: "bad p", value: "bad" },
      ],
      { group: true, onClick: (v) => ((st.which = v), draw()) },
    );
    fig.slider({
      label: "N",
      min: 0,
      max: 1,
      step: 0.001,
      value: Math.log(64) / Math.log(4000),
      show: (v) => String(Math.max(1, Math.round(4000 ** v))),
      onInput: (v) => ((st.N = Math.max(1, Math.round(4000 ** v))), draw()),
    });
    fig.buttons([{ text: "new samples" }], { onClick: () => (st.seed++, draw()) });
    draw();
  }

  // --------------------------------------------- gradient importance sampling
  function gradientSampling(host) {
    const W = 640, H = 350;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    // A specular lobe on a diffuse base; only the lobe moves with pi.
    const st = { sigma: 0.06, pi: 0.45, N: 8, seed: 1, base: 0.25 };
    const M = 150;

    const top = axes(fig, svg, { x0: 50, y0: 16, w: 560, h: 120, xmin: 0, xmax: 1, ymin: 0, ymax: 1.3, xticks: [0, 0.5, 1], xlabel: "x" });
    const fPath = el("path", { fill: "none", "stroke-width": 1.5, style: `stroke:${FG}` }, svg);
    const gPath = el("path", { fill: "none", "stroke-width": 1.4, style: `stroke:${EXT}` }, svg);
    const tf = el("path", { "stroke-width": 1, style: `stroke:${INC}`, opacity: 0.6 }, svg);
    const tg = el("path", { "stroke-width": 1, style: `stroke:${GRN}`, opacity: 0.6 }, svg);
    const lf = fig.label("f"), lg = fig.label("|\\partial_\\pi f|").color(EXT);

    const rowY = [250, 304], x0 = 150, w = 440;
    const strips = rowY.map((y, i) => {
      el("path", { d: `M${x0},${y}H${x0 + w}`, "stroke-width": 0.6, style: `stroke:${FG}`, opacity: 0.3 }, svg);
      fig.label(i ? "p \\propto |\\partial_\\pi f|" : "p \\propto f").at(84, y).color(i ? GRN : INC);
      return el("g", { style: `fill:${i ? GRN : INC}` }, svg);
    });
    const truth = el("path", { "stroke-dasharray": "4 3", "stroke-width": 1, style: `stroke:${FG}` }, svg);
    const lt = fig.label("\\partial_\\pi I");
    const scaleTxt = [el("text", { y: 340, "text-anchor": "middle", "font-size": 12 }, svg), el("text", { y: 340, "text-anchor": "middle", "font-size": 12 }, svg)];
    const out = fig.readout();

    function draw() {
      const { sigma: s, pi } = st;
      const lobe = (x) => Math.exp(-0.5 * ((x - pi) / s) ** 2);
      const f = (x) => st.base + lobe(x);
      const df = (x) => ((x - pi) / (s * s)) * lobe(x);
      const pf = tabulate(f), pg = tabulate((x) => Math.abs(df(x)));
      const gmax = Math.max(1e-9, 1 / (s * Math.sqrt(Math.E)));
      const fp = [], gp = [];
      for (let x = 0; x <= 1.0001; x += 0.002) {
        fp.push([top.X(x), top.Y(f(x))]);
        gp.push([top.X(x), top.Y(Math.abs(df(x)) / gmax)]);
      }
      fPath.setAttribute("d", pathOf(fp));
      gPath.setAttribute("d", pathOf(gp));
      lf.at(top.X(pi) + 12, top.Y(f(pi)) - 8);
      lg.at(clamp(top.X(pi + s) + 48, 80, 600), top.Y(0.92));

      const truthV = f(0) - f(1);
      const r = rng(st.seed * 104729);
      const est = [[], []];
      let df1 = "", dg1 = "";
      for (let m = 0; m < M; m++) {
        let a = 0, b = 0;
        for (let i = 0; i < st.N; i++) {
          const x1 = pf.inv(r()), x2 = pg.inv(r());
          a += df(x1) / pf.pdf(x1);
          b += df(x2) / Math.max(1e-12, pg.pdf(x2));
          if (m === 0 && i < 64) {
            df1 += `M${top.X(x1).toFixed(1)},${top.Y(0) + 26}v8`;
            dg1 += `M${top.X(x2).toFixed(1)},${top.Y(0) + 38}v8`;
          }
        }
        est[0].push(a / st.N);
        est[1].push(b / st.N);
      }
      tf.setAttribute("d", df1);
      tg.setAttribute("d", dg1);
      const sd = est.map((e) => {
        const mu = e.reduce((p, q) => p + q, 0) / e.length;
        return Math.sqrt(e.reduce((p, q) => p + (q - mu) ** 2, 0) / e.length);
      });
      const span = Math.max(1e-6, 3 * Math.max(sd[0], sd[1]));
      const X = (v) => x0 + w / 2 + ((v - truthV) / span) * (w / 2);
      const rj = rng(3);
      strips.forEach((g, i) => {
        g.innerHTML = "";
        for (const v of est[i]) {
          if (Math.abs(v - truthV) > span * 1.02) continue;
          el("circle", { cx: X(v), cy: rowY[i] + (rj() - 0.5) * 22, r: 2, opacity: 0.45 }, g);
        }
      });
      truth.setAttribute("d", `M${X(truthV)},${rowY[0] - 20}V${rowY[1] + 20}`);
      lt.at(X(truthV), rowY[0] - 30);
      scaleTxt[0].setAttribute("x", x0);
      scaleTxt[0].textContent = (truthV - span).toFixed(2);
      scaleTxt[1].setAttribute("x", x0 + w);
      scaleTxt[1].textContent = (truthV + span).toFixed(2);
      out.set(`\\partial_\\pi I = ${truthV.toFixed(3)},\\quad \\text{std}_{p\\propto f} = ${sd[0].toFixed(3)},\\quad \\text{std}_{p \\propto |\\partial_\\pi f|} = ${sd[1].toFixed(3)}`);
    }
    fig.slider({ label: "\\text{lobe width}", min: 0.025, max: 0.2, value: st.sigma, show: (v) => f2(v, 3), onInput: (v) => ((st.sigma = v), draw()) });
    fig.slider({ label: "\\pi", min: 0.05, max: 0.95, value: st.pi, onInput: (v) => ((st.pi = v), draw()) });
    fig.slider({ label: "N", min: 1, max: 64, step: 1, value: st.N, show: (v) => v.toFixed(0), onInput: (v) => ((st.N = v), draw()) });
    fig.buttons([{ text: "new samples" }], { onClick: () => (st.seed++, draw()) });
    fig.hint(`Each dot is one N-sample estimate of the gradient (${M} runs per sampler).`);
    draw();
  }

  // ---------------------------------------------- inverse transform sampling
  function inverseTransform(host) {
    const W = 640, H = 310;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const gauss = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2);
    const dists = {
      linear: tabulate((x) => 2 * x),
      exp: tabulate((x) => Math.exp(-4 * x)),
      bimodal: tabulate((x) => gauss(x, 0.25, 0.07) + 0.7 * gauss(x, 0.72, 0.1)),
    };
    const st = { which: "linear", u: 0.6, N: 2000 };

    const L = axes(fig, svg, { x0: 46, y0: 24, w: 240, h: 230, xticks: [0, 0.5, 1], yticks: [0, 0.5, 1], xlabel: "x", ylabel: "F_X(x)" });
    const Rt = axes(fig, svg, { x0: 370, y0: 24, w: 240, h: 230, ymax: 4, xticks: [0, 0.5, 1], xlabel: "x", ylabel: "p(x)" });
    const warp = el("path", { fill: "none", "stroke-width": 0.7, style: `stroke:${INC}`, opacity: 0.35 }, svg);
    const cdf = el("path", { fill: "none", "stroke-width": 1.5, style: `stroke:${FG}` }, svg);
    const hist = el("path", { style: `fill:${AMBER}`, opacity: 0.35 }, svg);
    const pdf = el("path", { fill: "none", "stroke-width": 1.5, style: `stroke:${FG}` }, svg);
    const guide = el("path", { fill: "none", "stroke-dasharray": "4 3", "stroke-width": 1.1, style: `stroke:${EXT}` }, svg);
    const guideR = el("path", { fill: "none", "stroke-dasharray": "4 3", "stroke-width": 1.1, style: `stroke:${EXT}` }, svg);
    const uDot = el("circle", { r: 5, "stroke-width": 1.2, style: `fill:var(--bg);stroke:${EXT}` }, svg);
    const uHit = el("rect", { x: 10, y: 14, width: 290, height: 250, fill: "transparent" }, svg);
    svg.insertBefore(uHit, warp);
    const xDot = el("circle", { r: 3.5, style: `fill:${EXT}` }, svg);
    const lu = fig.label("u").color(EXT), lx = fig.label("x").color(EXT);
    const out = fig.readout();

    function draw() {
      const D = dists[st.which];
      const c = [], p = [];
      let pmax = 0;
      for (let x = 0; x <= 1.0001; x += 0.004) pmax = Math.max(pmax, D.pdf(x));
      const ys = 4 / Math.max(pmax * 1.1, 1e-9);
      for (let x = 0; x <= 1.0001; x += 0.004) {
        c.push([L.X(x), L.Y(D.cdf(x))]);
        p.push([Rt.X(x), Rt.Y(D.pdf(x) * ys)]);
      }
      cdf.setAttribute("d", pathOf(c));
      pdf.setAttribute("d", pathOf(p));

      // Evenly spaced u's and where they land: the warp is the whole idea.
      let wd = "";
      for (let k = 0; k < 24; k++) {
        const u = (k + 0.5) / 24, x = D.inv(u);
        wd += `M${L.X(0)},${L.Y(u)}H${L.X(x)}V${L.Y(0)}`;
      }
      warp.setAttribute("d", wd);

      const x = D.inv(st.u);
      guide.setAttribute("d", `M${L.X(0)},${L.Y(st.u)}H${L.X(x)}V${L.Y(0)}`);
      guideR.setAttribute("d", `M${Rt.X(x)},${Rt.Y(0)}V${Rt.Y(4)}`);
      uDot.setAttribute("cx", L.X(0));
      uDot.setAttribute("cy", L.Y(st.u));
      xDot.setAttribute("cx", L.X(x));
      xDot.setAttribute("cy", L.Y(0));
      lu.at(L.X(0) - 30, L.Y(st.u));
      lx.at(L.X(x), L.Y(0) + 30);

      const bins = 40, counts = new Array(bins).fill(0), r = rng(11);
      for (let i = 0; i < st.N; i++) counts[Math.min(bins - 1, Math.floor(D.inv(r()) * bins))]++;
      let hd = "";
      counts.forEach((n, i) => {
        const dens = st.N ? (n / st.N) * bins : 0;
        const y = Rt.Y(Math.min(4, dens * ys));
        hd += `M${Rt.X(i / bins)},${Rt.Y(0)}V${y}H${Rt.X((i + 1) / bins)}V${Rt.Y(0)}Z`;
      });
      hist.setAttribute("d", hd);
      out.set(`u = ${st.u.toFixed(3)} \\;\\longmapsto\\; x = F_X^{-1}(u) = ${x.toFixed(3)}`);
    }
    fig.drag(uHit, (_, y) => {
      st.u = clamp((L.Y(0) - y) / (L.Y(0) - L.Y(1)), 0, 0.999);
      us.set(st.u);
      draw();
    });
    fig.buttons(
      [
        { tex: "p(x) = 2x", value: "linear" },
        { tex: "p(x) \\propto e^{-4x}", value: "exp" },
        { text: "two bumps", value: "bimodal" },
      ],
      { group: true, onClick: (v) => ((st.which = v), draw()) },
    );
    const us = fig.slider({ label: "u", min: 0, max: 0.999, step: 0.001, value: st.u, show: (v) => v.toFixed(3), onInput: (v) => ((st.u = v), draw()) });
    fig.slider({ label: "\\text{samples}", min: 0, max: 20000, step: 100, value: st.N, show: (v) => v.toFixed(0), onInput: (v) => ((st.N = v), draw()) });
    fig.hint("Drag up and down on the CDF to move u; the histogram is of F⁻¹(U) for uniform U.");
    draw();
  }

  // ---------------------------------------------------- sphere tangent space
  function tangentSpace(host) {
    const W = 640, H = 380;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const C = [320, 190], S = 150;
    const st = { u: 300 * DEG, v: 60 * DEG, a: 0.8, b: 0.6, yaw: -25 * DEG, tilt: 22 * DEG };

    const view = ([x, y, z]) => {
      const x1 = x * Math.cos(st.yaw) - y * Math.sin(st.yaw), y1 = x * Math.sin(st.yaw) + y * Math.cos(st.yaw);
      const up = z * Math.cos(st.tilt) + y1 * Math.sin(st.tilt);
      const depth = -y1 * Math.cos(st.tilt) + z * Math.sin(st.tilt);
      return [C[0] + S * x1, C[1] - S * up, depth];
    };
    const unview = (sx, sy) => {
      const X = (sx - C[0]) / S, U = (C[1] - sy) / S;
      const r2 = X * X + U * U;
      if (r2 > 0.98) return null;
      const D = Math.sqrt(1 - r2);
      // invert: up = z cos t + y1 sin t, depth = -y1 cos t + z sin t
      const z = U * Math.cos(st.tilt) + D * Math.sin(st.tilt), y1 = U * Math.sin(st.tilt) - D * Math.cos(st.tilt);
      const x = X * Math.cos(st.yaw) + y1 * Math.sin(st.yaw), y = -X * Math.sin(st.yaw) + y1 * Math.cos(st.yaw);
      return [x, y, z];
    };
    const f = (u, v) => [Math.sin(v) * Math.cos(u), Math.sin(v) * Math.sin(u), Math.cos(v)];

    const gid = fig.id();
    const defs = el("defs", {}, svg);
    const grad = el("radialGradient", { id: gid, cx: 0.38, cy: 0.32, r: 0.8 }, defs);
    for (const [o, a] of [[0, 0.02], [0.7, 0.07], [1, 0.16]]) el("stop", { offset: o, style: `stop-color:${FG};stop-opacity:${a}` }, grad);
    const ball = el("circle", { cx: C[0], cy: C[1], r: S, fill: `url(#${gid})`, "stroke-width": 1.2, style: `stroke:${FG}` }, svg);
    const back = el("path", { fill: "none", "stroke-width": 0.6, "stroke-dasharray": "2 3", style: `stroke:${FG}`, opacity: 0.35 }, svg);
    const front = el("path", { fill: "none", "stroke-width": 0.7, style: `stroke:${FG}`, opacity: 0.55 }, svg);
    const plane = el("path", { "stroke-width": 1, style: `fill:var(--bg);fill-opacity:.78;stroke:${FG}` }, svg);
    const comps = el("path", { fill: "none", "stroke-dasharray": "3 3", "stroke-width": 0.9, style: `stroke:${FG}`, opacity: 0.55 }, svg);
    const aU = arrow(svg, INC, 1.6), aV = arrow(svg, EXT, 1.6), aJ = arrow(svg, GRN, 1.8);
    const pDot = el("circle", { r: 4, style: `fill:${FG}` }, svg);
    const pHit = el("circle", { r: 18, fill: "transparent" }, svg);
    const Lb = { p: fig.label("p"), fu: fig.label("f_u").color(INC), fv: fig.label("f_v").color(EXT), J: fig.label("J\\binom{a}{b}").color(GRN), T: fig.label("T_pM"), M: fig.label("M") };
    const out = fig.readout();

    function draw() {
      // latitude / longitude lines, split by visibility
      let fd = "", bd = "";
      const line = (pts) => {
        let prev = null;
        for (const p of pts) {
          const q = view(p);
          if (prev) {
            const seg = `M${prev[0].toFixed(1)},${prev[1].toFixed(1)}L${q[0].toFixed(1)},${q[1].toFixed(1)}`;
            if (q[2] + prev[2] > 0) fd += seg;
            else bd += seg;
          }
          prev = q;
        }
      };
      for (let k = 0; k < 12; k++) {
        const u = (k / 12) * 2 * Math.PI, pts = [];
        for (let j = 0; j <= 60; j++) pts.push(f(u, (j / 60) * Math.PI));
        line(pts);
      }
      for (let k = 1; k < 6; k++) {
        const v = (k / 6) * Math.PI, pts = [];
        for (let j = 0; j <= 120; j++) pts.push(f((j / 120) * 2 * Math.PI, v));
        line(pts);
      }
      front.setAttribute("d", fd);
      back.setAttribute("d", bd);

      const { u, v, a, b } = st;
      const p = f(u, v);
      const fu = [-Math.sin(v) * Math.sin(u), Math.sin(v) * Math.cos(u), 0];
      const fv = [Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), -Math.sin(v)];
      const eu = [-Math.sin(u), Math.cos(u), 0];
      const add = (...vs) => vs.reduce((s, w) => [s[0] + w[0], s[1] + w[1], s[2] + w[2]], [0, 0, 0]);
      const mul = (w, s) => [w[0] * s, w[1] * s, w[2] * s];
      const k = 0.55;
      const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([s1, s2]) => view(add(p, mul(eu, 0.62 * s1), mul(fv, 0.62 * s2))));
      plane.setAttribute("d", pathOf(corners) + "Z");
      const P = view(p);
      const vis = P[2] > 0;
      plane.style.opacity = vis ? 1 : 0.35;
      const tipU = view(add(p, mul(fu, k))), tipV = view(add(p, mul(fv, k)));
      const J = add(mul(fu, a), mul(fv, b)), tipJ = view(add(p, mul(J, k)));
      const cu = view(add(p, mul(fu, k * a))), cv = view(add(p, mul(fv, k * b)));
      comps.setAttribute("d", `M${cu[0]},${cu[1]}L${tipJ[0]},${tipJ[1]}L${cv[0]},${cv[1]}`);
      aU.set(P[0], P[1], tipU[0], tipU[1]);
      aV.set(P[0], P[1], tipV[0], tipV[1]);
      aJ.set(P[0], P[1], tipJ[0], tipJ[1]);
      for (const g of [aU.g, aV.g, aJ.g, comps, pDot]) g.style.opacity = vis ? 1 : 0.4;
      pDot.setAttribute("cx", P[0]);
      pDot.setAttribute("cy", P[1]);
      pHit.setAttribute("cx", P[0]);
      pHit.setAttribute("cy", P[1]);
      const off = (t, d = 14) => {
        const dx = t[0] - P[0], dy = t[1] - P[1], n = Math.hypot(dx, dy) || 1;
        return [t[0] + (dx / n) * d, t[1] + (dy / n) * d];
      };
      Lb.p.at(P[0] - 10, P[1] + 14);
      Lb.fu.at(...off(tipU));
      Lb.fv.at(...off(tipV));
      Lb.J.at(...off(tipJ, 22));
      const top = corners.reduce((m, c) => (c[1] < m[1] ? c : m));
      Lb.T.at(top[0], top[1] - 14);
      Lb.M.at(C[0] - S * 0.82, C[1] + S * 0.86);

      const m = (x) => (Math.abs(x) < 5e-4 ? "0.00" : x.toFixed(2));
      out.set(
        `J = \\begin{bmatrix} f_u & f_v \\end{bmatrix} = \\begin{bmatrix} ${m(fu[0])} & ${m(fv[0])} \\\\ ${m(fu[1])} & ${m(fv[1])} \\\\ ${m(fu[2])} & ${m(fv[2])} \\end{bmatrix},\\qquad J\\begin{pmatrix} ${f2(a)} \\\\ ${f2(b)} \\end{pmatrix} = \\begin{pmatrix} ${m(J[0])} \\\\ ${m(J[1])} \\\\ ${m(J[2])} \\end{pmatrix}`,
      );
    }

    // Drag p across the sphere; drag anywhere else to turn the sphere.
    fig.drag(pHit, (x, y) => {
      const q = unview(x, y);
      if (!q) return;
      st.u = Math.atan2(q[1], q[0]);
      st.v = clamp(Math.acos(clamp(q[2], -1, 1)), 6 * DEG, 174 * DEG);
      us.set((((st.u / DEG) % 360) + 360) % 360);
      vs.set(st.v / DEG);
      draw();
    });
    let last = null;
    fig.drag(
      ball,
      (x, y) => {
        st.yaw += (x - last[0]) * 0.01;
        st.tilt = clamp(st.tilt + (y - last[1]) * 0.01, -80 * DEG, 80 * DEG);
        last = [x, y];
        draw();
      },
      (x, y) => (last = [x, y]),
    );
    const us = fig.slider({ label: "u", min: 0, max: 360, value: st.u / DEG, show: (v) => `${v.toFixed(0)}^\\circ`, onInput: (v) => ((st.u = v * DEG), draw()) });
    const vs = fig.slider({ label: "v", min: 6, max: 174, value: st.v / DEG, show: (v) => `${v.toFixed(0)}^\\circ`, onInput: (v) => ((st.v = v * DEG), draw()) });
    fig.slider({ label: "a", min: -1.5, max: 1.5, value: st.a, onInput: (v) => ((st.a = v), draw()) });
    fig.slider({ label: "b", min: -1.5, max: 1.5, value: st.b, onInput: (v) => ((st.b = v), draw()) });
    fig.hint("f(u, v) = (sin v cos u, sin v sin u, cos v). Drag p, or drag the sphere to turn it.");
    draw();
  }

  // ------------------------------------------------------------- call tree
  // Path replay backpropagation: primal(N) is a chain of N ray traces, while
  // diff(N) calls diff(N-1) *and* primal(N-1), giving N(N+1)/2 ray traces.
  function callTree(host) {
    const W = 640, H = 290;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { N: 5 };
    const edges = el("g", { fill: "none", "stroke-width": 1.1 }, svg);
    const nodes = el("g", {}, svg);
    const cnt = el("g", {}, svg);
    fig.label("\\texttt{primal}(N)").at(80, 18).color(INC);
    fig.label("\\texttt{diff}(N)").at(200, 18).color(EXT);
    const out = fig.readout();

    function node(x, y, d, color, filled) {
      el("circle", { cx: x, cy: y, r: 11, "stroke-width": 1.2, style: `stroke:${color};fill:${filled ? color : "var(--bg)"}`, "fill-opacity": filled ? 0.16 : 1 }, nodes);
      el("text", { x, y: y + 4, "text-anchor": "middle", "font-size": 12 }, nodes).textContent = d;
    }
    function edge(x1, y1, x2, y2, color) {
      const a = arrow(edges, color, 1.1, 7, 2.6);
      const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
      a.set(x1 + ux * 12, y1 + uy * 12, x2 - ux * 12, y2 - uy * 12);
    }

    function draw() {
      const N = st.N;
      edges.replaceChildren();
      nodes.replaceChildren();
      cnt.replaceChildren();
      const top = 48, dy = Math.min(42, (H - 30 - top) / Math.max(1, N - 1)), dx = Math.min(44, 380 / Math.max(1, N - 1));
      // primal(N): one ray trace per bounce, one recursive call.
      for (let k = 0; k < N; k++) {
        const y = top + k * dy;
        if (k) edge(80, y - dy, 80, y, INC);
        node(80, y, N - k, INC, false);
      }
      // diff(N): spine of diff calls, each also running a full primal chain.
      const x0 = 200;
      for (let k = 0; k < N; k++) {
        const y = top + k * dy, d = N - k;
        if (k) edge(x0, y - dy, x0, y, EXT);
        for (let j = 1; j < d; j++) {
          edge(x0 + (j - 1) * dx, y, x0 + j * dx, y, INC);
          node(x0 + j * dx, y, d - j, INC, false);
        }
        node(x0, y, d, EXT, true);
        el("text", { x: x0 + (d - 1) * dx + 22, y: y + 4, "font-size": 12, style: `fill:${MUTED}` }, cnt).textContent = d > 1 ? `1 + ${d - 1}` : "1";
      }
      el("path", { d: `M140,${top - 14}V${top + (N - 1) * dy + 14}`, "stroke-width": 0.6, style: `stroke:${FG}`, opacity: 0.2 }, cnt);
      out.set(`\\texttt{primal}(${N}) = ${N} \\text{ ray traces}, \\qquad \\texttt{diff}(${N}) = \\textstyle\\sum_{d=1}^{${N}} d = \\frac{${N}(${N}+1)}{2} = ${(N * (N + 1)) / 2} \\text{ ray traces}`);
    }
    fig.slider({ label: "N", min: 1, max: 8, step: 1, value: st.N, show: (v) => String(v), onInput: (v) => ((st.N = v), draw()) });
    fig.hint("Each circle is one call (one ray trace), labelled with its remaining depth. Blue: primal calls, red: diff calls.");
    draw();
  }

  // ------------------------------------------------------------ microfacets
  // A rough surface is many tiny mirrors. A parallel beam reflects cleanly off
  // each facet, but the facet normals m are spread around the macro normal n,
  // so the reflected rays fan out over the hemisphere.
  function microfacets(host) {
    const W = 640, H = 340;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { rough: 22 * DEG, ti: 40 * DEG, seed: 3 };
    const base = 290, Cx = 320, R = 170, seg = 13;

    const hemi = el("path", { d: `M${Cx - R},${base}A${R},${R} 0 0 1 ${Cx + R},${base}`, fill: "none", "stroke-dasharray": "4 4", "stroke-width": 0.9, style: `stroke:${FG}`, opacity: 0.35 }, svg);
    const lobe = el("path", { "stroke-width": 1, style: `fill:${EXT};fill-opacity:.1;stroke:${EXT};stroke-opacity:.5` }, svg);
    const mirror = el("path", { fill: "none", "stroke-dasharray": "5 4", "stroke-width": 1, style: `stroke:${FG}`, opacity: 0.45 }, svg);
    const inRays = el("g", {}, svg);
    const outRays = el("g", {}, svg);
    el("path", { d: `M20,${base}H${W - 20}`, "stroke-dasharray": "6 4", "stroke-width": 1, style: `stroke:${EXT}`, opacity: 0.5 }, svg);
    const surf = el("path", { fill: "none", "stroke-width": 2, "stroke-linejoin": "round", style: `stroke:${FG}` }, svg);
    const under = el("path", { style: `fill:${FG}`, opacity: 0.06 }, svg);
    const mGroup = el("g", {}, svg);
    const nArrow = arrow(svg, FG, 2.2, 12, 5);
    void hemi;
    fig.label("\\mathbf{n}").at(Cx + 14, base - R + 6);
    const lm = fig.label("\\mathbf{m}").color(GRN);
    fig.label("\\text{macrosurface}").at(78, base + 22).color(EXT);
    const out = fig.readout();

    // Height profile: facet angles ~ N(0, rough), heights kept near the baseline.
    let facets = [];
    function build() {
      const r = rng(st.seed * 131);
      const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
      facets = [];
      let x = 20, y = base;
      while (x < W - 20) {
        let a = clamp(gauss() * st.rough, -65 * DEG, 65 * DEG);
        // pull back towards the baseline so the surface stays put
        a = clamp(a + clamp((y - base) / 60, -0.6, 0.6) * Math.min(1, st.rough / (10 * DEG)), -70 * DEG, 70 * DEG);
        const nx = x + seg * Math.cos(a), ny = y - seg * Math.sin(a);
        facets.push([x, y, nx, ny]);
        x = nx;
        y = ny;
      }
    }

    // First hit of the ray o + t d with the facet polyline.
    function hit(o, d) {
      let best = null;
      for (const [x1, y1, x2, y2] of facets) {
        const ex = x2 - x1, ey = y2 - y1, den = d[0] * ey - d[1] * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((x1 - o[0]) * ey - (y1 - o[1]) * ex) / den;
        const s = ((x1 - o[0]) * d[1] - (y1 - o[1]) * d[0]) / den;
        if (t > 1e-6 && s >= 0 && s <= 1 && (!best || t < best.t)) {
          const L = Math.hypot(ex, ey);
          best = { t, p: [o[0] + t * d[0], o[1] + t * d[1]], m: [ey / L, -ex / L] };
        }
      }
      return best;
    }

    function draw() {
      const d = [Math.sin(st.ti), Math.cos(st.ti)]; // travelling down and to the right
      surf.setAttribute("d", pathOf([facets[0].slice(0, 2), ...facets.map((f) => f.slice(2))]));
      under.setAttribute("d", pathOf([facets[0].slice(0, 2), ...facets.map((f) => f.slice(2)), [W - 20, H], [20, H]]) + "Z");
      inRays.replaceChildren();
      outRays.replaceChildren();
      mGroup.replaceChildren();
      nArrow.set(Cx, base, Cx, base - R + 18);
      mirror.setAttribute("d", `M${Cx},${base}L${Cx + R * Math.sin(st.ti)},${base - R * Math.cos(st.ti)}`);

      // A beam of parallel rays aimed at the middle of the surface.
      const K = 11, span = 150;
      let up = 0, lastM = null;
      for (let i = 0; i < K; i++) {
        const tx = Cx - span / 2 + (i * span) / (K - 1);
        const target = [tx, base];
        const o = [target[0] - d[0] * 400, target[1] - d[1] * 400];
        const h = hit(o, d);
        if (!h) continue;
        const start = [h.p[0] - d[0] * Math.min(h.t, (h.p[1] - 14) / d[1]), h.p[1] - d[1] * Math.min(h.t, (h.p[1] - 14) / d[1])];
        arrow(inRays, AMBER, 1.1, 7, 2.6).set(start[0], start[1], h.p[0], h.p[1]);
        const dm = d[0] * h.m[0] + d[1] * h.m[1];
        const rr = [d[0] - 2 * dm * h.m[0], d[1] - 2 * dm * h.m[1]];
        const goesUp = rr[1] < -0.02 && !hit([h.p[0] + rr[0] * 0.5, h.p[1] + rr[1] * 0.5], rr);
        if (goesUp) up++;
        const len = goesUp ? 120 : 26;
        const a = arrow(outRays, EXT, 1.1, 7, 2.6);
        a.set(h.p[0], h.p[1], h.p[0] + rr[0] * len, h.p[1] + rr[1] * len);
        if (!goesUp) a.g.setAttribute("opacity", 0.35);
        arrow(mGroup, GRN, 1.2, 6, 2.4).set(h.p[0], h.p[1], h.p[0] + h.m[0] * 24, h.p[1] + h.m[1] * 24);
        lastM = [h.p[0] + h.m[0] * 30, h.p[1] + h.m[1] * 30];
      }
      if (lastM) lm.at(lastM[0] + 6, lastM[1] - 4);
      else lm.hide();

      // Outgoing distribution over the hemisphere: reflect the beam off many
      // facets (weighted by how much of the beam each facet catches).
      const bins = new Float64Array(90);
      const r = rng(99);
      const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
      for (let s = 0; s < 20000; s++) {
        const a = clamp(gauss() * st.rough, -80 * DEG, 80 * DEG);
        const m = [Math.sin(a), -Math.cos(a)];
        const dm = d[0] * m[0] + d[1] * m[1];
        if (dm >= 0) continue; // facet faces away from the light
        const rr = [d[0] - 2 * dm * m[0], d[1] - 2 * dm * m[1]];
        if (rr[1] >= 0) continue; // reflected into the surface: bounces again
        const ang = Math.atan2(rr[0], -rr[1]); // from the normal, -90..90 deg
        bins[clamp(Math.floor((ang / Math.PI + 0.5) * 90), 0, 89)] += -dm / Math.cos(a);
      }
      // light smoothing so the lobe is not dominated by sampling noise
      const sm = bins.map((_, b) => {
        let acc = 0, w = 0;
        for (let k = -3; k <= 3; k++) if (b + k >= 0 && b + k < 90) (acc += bins[b + k] * (4 - Math.abs(k))), (w += 4 - Math.abs(k));
        return acc / w;
      });
      const peak = Math.max(...sm) || 1;
      const pts = [[Cx, base]];
      for (let b = 0; b < 90; b++) {
        const ang = ((b + 0.5) / 90 - 0.5) * Math.PI, rad = (R - 10) * (sm[b] / peak);
        pts.push([Cx + rad * Math.sin(ang), base - rad * Math.cos(ang)]);
      }
      lobe.setAttribute("d", pathOf(pts) + "Z");
      out.set(`\\theta_{\\mathrm{i}} = ${(st.ti / DEG).toFixed(0)}^\\circ, \\quad \\text{facet slopes} \\sim \\mathcal{N}(0, ${(st.rough / DEG).toFixed(0)}^\\circ), \\quad ${up}/${K} \\text{ rays leave directly}`);
    }
    fig.slider({ label: "\\text{roughness}", min: 0, max: 40, value: st.rough / DEG, show: (v) => `${v.toFixed(0)}^\\circ`, onInput: (v) => ((st.rough = v * DEG), build(), draw()) });
    fig.slider({ label: "\\theta_{\\mathrm{i}}", min: 0, max: 75, value: st.ti / DEG, show: (v) => `${v.toFixed(0)}^\\circ`, onInput: (v) => ((st.ti = v * DEG), draw()) });
    fig.buttons([{ text: "new surface" }], { onClick: () => (st.seed++, build(), draw()) });
    fig.hint("Amber: incoming beam. Green: facet normals m at the hit points. Red: reflected rays (faded ones head back into the surface and would bounce again). The shaded lobe is where the reflected light goes; the dashed line is the mirror direction.");
    build();
    draw();
  }

  // ----------------------------------------------------------- sample paths
  // Path tracing in a 2D box: every sample from the same pixel picks one random
  // continuation per bounce, so each sample is a chain (a path), not a tree.
  function pathSamples(host) {
    const W = 640, H = 360;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { D: 5, seed: 4 };
    const COLS = [INC, EXT, GRN, AMBER];
    const Le = 4;

    // Scene: an open-fronted box (open on the left), a ball, a block, a ceiling light.
    const X0 = 105, X1 = 375, Y0 = 30, Y1 = 330;
    const segs = [
      { a: [X0, Y0], b: [X1, Y0], name: "ceiling", rho: 0.7 },
      { a: [X1, Y0], b: [X1, Y1], name: "wall", rho: 0.7 },
      { a: [X1, Y1], b: [X0, Y1], name: "floor", rho: 0.7 },
      { a: [205, 32], b: [285, 32], name: "light", rho: 0, light: true },
      { a: [165, 330], b: [165, 250], name: "block", rho: 0.5 },
      { a: [165, 250], b: [235, 250], name: "block", rho: 0.5 },
      { a: [235, 250], b: [235, 330], name: "block", rho: 0.5 },
    ];
    const ball = { c: [305, 200], r: 42, name: "ball", rho: 0.6 };
    const eye = [38, 168];

    el("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, style: `fill:${FG}`, opacity: 0.03 }, svg);
    el("path", { d: `M${X0},${Y0}H${X1}V${Y1}H${X0}`, fill: "none", "stroke-width": 1.6, style: `stroke:${FG}` }, svg);
    el("rect", { x: 165, y: 250, width: 70, height: 80, "stroke-width": 1.2, style: `fill:var(--fill);stroke:${FG}` }, svg);
    el("circle", { cx: ball.c[0], cy: ball.c[1], r: ball.r, "stroke-width": 1.2, style: `fill:var(--fill);stroke:${FG}` }, svg);
    el("path", { d: "M205,33H285", "stroke-width": 5, style: "stroke:#fac82d" }, svg);
    el("path", { d: "M70,148V188", "stroke-width": 1.2, style: `stroke:${FG}`, opacity: 0.6 }, svg);
    el("rect", { x: 67, y: 163, width: 6, height: 8, "fill-opacity": 0.3, "stroke-width": 0.8, style: `fill:${EXT};stroke:${FG}` }, svg);
    const eg = eyeGlyph(svg);
    eg.setAttribute("transform", `translate(${eye[0]},${eye[1]}) scale(26,26)`);
    const paths = el("g", { fill: "none" }, svg);
    const chains = el("g", {}, svg);
    el("path", { d: `M400,20V${H - 20}`, "stroke-width": 0.6, style: `stroke:${FG}`, opacity: 0.2 }, svg);
    const out = fig.readout();

    function trace(o, d) {
      let best = null;
      for (const s of segs) {
        const ex = s.b[0] - s.a[0], ey = s.b[1] - s.a[1], den = d[0] * ey - d[1] * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((s.a[0] - o[0]) * ey - (s.a[1] - o[1]) * ex) / den;
        const u = ((s.a[0] - o[0]) * d[1] - (s.a[1] - o[1]) * d[0]) / den;
        if (t > 1e-4 && u >= 0 && u <= 1 && (!best || t < best.t)) {
          const L = Math.hypot(ex, ey);
          let n = [ey / L, -ex / L];
          if (n[0] * d[0] + n[1] * d[1] > 0) n = [-n[0], -n[1]];
          best = { t, obj: s, n };
        }
      }
      const oc = [o[0] - ball.c[0], o[1] - ball.c[1]], b = oc[0] * d[0] + oc[1] * d[1], h = b * b - (oc[0] ** 2 + oc[1] ** 2 - ball.r ** 2);
      if (h > 0) {
        const t = -b - Math.sqrt(h);
        if (t > 1e-4 && (!best || t < best.t)) {
          const p = [o[0] + t * d[0], o[1] + t * d[1]];
          best = { t, obj: ball, n: [(p[0] - ball.c[0]) / ball.r, (p[1] - ball.c[1]) / ball.r] };
        }
      }
      if (best) best.p = [o[0] + best.t * d[0], o[1] + best.t * d[1]];
      return best;
    }

    function draw() {
      paths.replaceChildren();
      chains.replaceChildren();
      const r = rng(st.seed * 977);
      const ests = [];
      const colX = [430, 482, 534, 586], top = 40, dy = Math.min(44, (H - 40 - top) / st.D);
      for (let k = 0; k < 4; k++) {
        // same pixel, a tiny jitter inside it
        let o = eye, d = (() => { const t = [70 - eye[0], 163 + r() * 8 - eye[1]]; const L = Math.hypot(...t); return [t[0] / L, t[1] / L]; })();
        const verts = [eye], names = [];
        let beta = 1, L = 0;
        for (let depth = 0; depth < st.D; depth++) {
          const h = trace(o, d);
          if (!h) {
            verts.push([o[0] + d[0] * 60, o[1] + d[1] * 60]);
            names.push("miss");
            break;
          }
          verts.push(h.p);
          names.push(h.obj.name);
          if (h.obj.light) {
            L = beta * Le;
            break;
          }
          // cosine-weighted direction about the normal (flatland): sin(theta) ~ U(-1, 1)
          const s = 2 * r() - 1, c = Math.sqrt(1 - s * s), n = h.n, tdir = [-n[1], n[0]];
          d = [c * n[0] + s * tdir[0], c * n[1] + s * tdir[1]];
          o = h.p;
          beta *= h.obj.rho; // W = f cos / p = rho for a diffuse surface
        }
        ests.push(L);
        const col = COLS[k];
        const pg = el("g", {}, paths);
        for (let i = 1; i < verts.length; i++) {
          const a = arrow(pg, col, 1.3, 7, 2.6);
          a.set(...verts[i - 1], ...verts[i]);
          if (names[i - 1] === "miss") a.g.setAttribute("stroke-dasharray", "3 3");
        }
        for (let i = 1; i < verts.length; i++) if (names[i - 1] !== "miss") el("circle", { cx: verts[i][0], cy: verts[i][1], r: 3, style: `fill:${col}` }, pg);

        // the same path as a chain of calls
        const x = colX[k];
        el("circle", { cx: x, cy: top - 12, r: 5, style: `fill:${col}`, "fill-opacity": 0.3, stroke: "none" }, chains);
        names.forEach((nm, i) => {
          const y = top + 14 + i * dy;
          arrow(chains, col, 1.1, 6, 2.4).set(x, y - dy + (i ? 6 : 8), x, y - 6);
          el("circle", { cx: x, cy: y, r: 4, style: nm === "light" ? "fill:#fac82d;stroke:" + AMBER : `fill:var(--bg);stroke:${col}`, "stroke-width": 1.2 }, chains);
          el("text", { x: x + 8, y: y + 4, "font-size": 11, style: `fill:${nm === "miss" ? MUTED : FG}` }, chains).textContent = nm;
        });
        el("text", { x, y: H - 10, "text-anchor": "middle", "font-size": 12, style: `fill:${col}` }, chains).textContent = L.toFixed(2);
      }
      const mean = ests.reduce((a, b) => a + b, 0) / ests.length;
      out.set(`\\hat{L} = \\tfrac{1}{4}\\left(${ests.map((e) => e.toFixed(2)).join(" + ")}\\right) = ${mean.toFixed(2)}`);
    }
    fig.slider({ label: "\\mathcal{D}", min: 1, max: 8, step: 1, value: st.D, show: (v) => String(v), onInput: (v) => ((st.D = v), draw()) });
    fig.buttons([{ text: "new samples" }], { onClick: () => (st.seed++, draw()) });
    fig.hint("Four samples through the same pixel. Each bounce picks one random direction, so every sample is a chain of hits (right) rather than a tree. A path only contributes (number under its chain) if it reaches the light within the maximum depth.");
    draw();
  }

  // ------------------------------------------------------- comb computation graph
  // Path replay backpropagation: a path as a chain of bounces L_o = L_i * f_s,
  // where each bounce's output is the next bounce's input (L_o = L_i').
  // Forward mode extends the comb; adjoint mode walks the adjoints back down it.
  function combGraph(host, adjoint) {
    const W = 640, H = adjoint ? 300 : 210;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { n: 3, step: 0 };
    const FS = [0.8, 0.5, 0.7, 0.6, 0.9, 0.75];
    const L0 = 2;
    const ySpine = adjoint ? 205 : 140, yFs = ySpine - 72, yPi = yFs - 62;
    const layer = el("g", {}, svg);
    const pool = [];
    let used = 0;
    const label = () => (used < pool.length ? pool[used++] : (pool.push(fig.label("")), pool[used++])).color(FG);
    const out = fig.readout();
    const primes = (k) => "'".repeat(k);
    const Lname = (k) => `L_{i}${primes(k)}`;
    const Oname = (k) => `L_{o}${primes(k)}`;
    const Fname = (k) => `f_{s}${primes(k)}`;

    function box(x, y, color, w = 50, h = 26, ring = null) {
      if (ring) el("rect", { x: x - w / 2 - 4, y: y - h / 2 - 4, width: w + 8, height: h + 8, rx: 6, "stroke-width": 2, fill: "none", style: `stroke:${ring}` }, layer);
      el("rect", { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 4, "stroke-width": 1.5, style: `fill:var(--bg);stroke:${color}` }, layer);
    }
    function num(x, y, s, color = MUTED, anchor = "middle") {
      el("text", { x, y, "text-anchor": anchor, "font-size": 11.5, style: `fill:${color}` }, layer).textContent = s;
    }
    function edge(x1, y1, x2, y2, color = FG, back = false) {
      const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
      const a = arrow(layer, color, back ? 1.4 : 1.1, 7, 2.6);
      a.set(x1, y1, x2, y2);
      if (back) a.g.setAttribute("stroke-dasharray", "4 3");
      void ux, uy;
    }

    function draw() {
      const n = st.n;
      layer.replaceChildren();
      used = 0;
      // forward values: v[0] = L_i, v[k+1] = v[k] * f_s^(k)
      const v = [L0];
      for (let k = 0; k < n; k++) v.push(v[k] * FS[k]);
      // adjoints: start from dg/dL_o = 1 at the final output and walk back
      const dv = new Array(n + 1).fill(null), dfs = new Array(n).fill(null);
      dv[n] = 1;
      for (let s = 1; s <= st.step; s++) {
        const k = n - s;
        dfs[k] = dv[k + 1] * v[k];
        dv[k] = dv[k + 1] * FS[k];
      }
      const cur = adjoint && st.step > 0 ? n - st.step : -1;

      const slots = 2 * n + 1, x0 = 45, dx = (W - 90) / (slots - 1);
      const X = (j) => x0 + j * dx;
      const bw = Math.min(54, dx * 0.95);

      for (let k = 0; k < n; k++) {
        const xo = X(2 * k + 1);
        edge(X(2 * k) + bw / 2, ySpine, xo - 12, ySpine);
        edge(xo, yFs + 13, xo, ySpine - 12);
        edge(xo + 12, ySpine, X(2 * k + 2) - bw / 2, ySpine);
        if (adjoint) edge(xo, yPi + 12, xo, yFs - 13, AMBER);
      }
      // backward (adjoint) edges for the bounces processed so far
      if (adjoint)
        for (let k = n - 1; k >= n - st.step; k--) {
          const xo = X(2 * k + 1), off = 9;
          edge(X(2 * k + 2) - bw / 2, ySpine + off, xo + 12, ySpine + off, EXT, true);
          edge(xo - 12, ySpine + off, X(2 * k) + bw / 2, ySpine + off, EXT, true);
          edge(xo - 9, ySpine - 14, xo - 9, yFs + 13, EXT, true);
          edge(xo - 9, yFs - 13, xo - 9, yPi + 12, EXT, true);
        }

      // spine values
      for (let k = 0; k <= n; k++) {
        const x = X(2 * k);
        const isFinal = k === n;
        box(x, ySpine, INC, bw, 26, k === cur ? AMBER : null);
        label().set(isFinal && k > 0 ? Oname(k - 1) : Lname(k)).at(x, ySpine).color(FG);
        if (k > 0 && !isFinal) label().set(`=${Oname(k - 1)}`).at(x, ySpine + 26).color(MUTED);
        if (isFinal) num(x, ySpine + 30, k === 0 ? "" : "pixel");
        num(x, ySpine - 20, v[k].toFixed(2));
        if (adjoint && dv[k] !== null) {
          label().set(`\\delta\\!=\\!${dv[k].toFixed(2)}`).at(x, ySpine + (k > 0 && !isFinal ? 46 : 48)).color(EXT);
        }
      }
      // multiply nodes and BSDF teeth
      for (let k = 0; k < n; k++) {
        const xo = X(2 * k + 1);
        el("circle", { cx: xo, cy: ySpine, r: 12, "stroke-width": 1.2, style: `fill:var(--bg);stroke:${FG}` }, layer);
        el("text", { x: xo, y: ySpine + 5, "text-anchor": "middle", "font-size": 15 }, layer).textContent = "×";
        box(xo, yFs, GRN, bw, 26);
        label().set(Fname(k)).at(xo, yFs);
        num(xo + bw / 2 + 4, yFs + 4, FS[k].toFixed(2), MUTED, "start");
        if (adjoint) {
          el("circle", { cx: xo, cy: yPi, r: 12, "stroke-width": 1.2, style: `fill:var(--bg);stroke:${AMBER}` }, layer);
          label().set("\\pi").at(xo, yPi);
          if (dfs[k] !== null) {
            label().set(`\\delta ${Fname(k)}\\!=\\!${dfs[k].toFixed(2)}`).at(xo - 48, yFs - 26).color(EXT);
            label().set(`\\mathrel{+}\\delta ${Fname(k)}\\,\\partial_\\pi ${Fname(k)}`).at(xo, yPi - 24).color(EXT);
          }
        }
      }
      for (; used < pool.length; ) pool[used++].hide();

      if (!adjoint) {
        out.set(`${Oname(n - 1)} = L_{i}\\cdot ${FS.slice(0, n).map((_, k) => Fname(k)).join("\\cdot ")} = ${v[n].toFixed(3)}`);
      } else if (st.step === 0) {
        out.set(`\\text{start: } \\delta ${Oname(n - 1)} = \\partial g / \\partial ${Oname(n - 1)} = 1`);
      } else {
        const k = cur, up = dv[k + 1].toFixed(2);
        out.set(`\\delta ${Fname(k)} = \\delta ${Oname(k)} \\cdot ${Lname(k)} = ${up}\\cdot ${v[k].toFixed(2)} = ${dfs[k].toFixed(2)}, \\quad \\delta ${Lname(k)} = \\delta ${Oname(k)} \\cdot ${Fname(k)} = ${up}\\cdot ${FS[k].toFixed(2)} = ${dv[k].toFixed(2)}`);
      }
    }

    fig.slider({
      label: "\\text{bounces}",
      min: 1,
      max: adjoint ? 5 : 6,
      step: 1,
      value: st.n,
      show: (v) => String(v),
      onInput: (v) => ((st.n = v), (st.step = Math.min(st.step, v)), draw()),
    });
    if (adjoint) {
      fig.buttons(
        [
          { text: "◀ undo", value: -1 },
          { text: "backprop one bounce ▶", value: 1 },
          { text: "reset", value: 0 },
        ],
        { onClick: (d) => ((st.step = d === 0 ? 0 : clamp(st.step + d, 0, st.n)), draw()) },
      );
      fig.hint("Red dashed arrows are adjoints flowing back from the pixel. At each bounce the multiply node splits the upstream adjoint in two: one part goes up through the BSDF value to the scene parameters π, the other keeps flowing down the spine to the previous bounce. The amber box marks the primal incident radiance this bounce needs.");
    } else {
      fig.hint("Each bounce's exitant radiance is the next bounce's incident radiance. Grey numbers are example primal values.");
    }
    draw();
  }

  // ------------------------------------------------------------- geodesics
  const LAV = "var(--lav)", LAVD = "var(--lav-deep)";
  const cubic = (b, t) => [0, 1].map((k) => (1 - t) ** 3 * b[0][k] + 3 * t * (1 - t) ** 2 * b[1][k] + 3 * t * t * (1 - t) * b[2][k] + t ** 3 * b[3][k]);
  // Arc-length lookup on a polyline (any dimension): at(s) for s in [0, 1].
  function byLength(pts) {
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])));
    const total = acc[acc.length - 1];
    return {
      total,
      at(s) {
        const t = clamp(s, 0, 1) * total;
        let lo = 0, hi = acc.length - 1;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (acc[mid] <= t) lo = mid;
          else hi = mid;
        }
        const u = (t - acc[lo]) / (acc[hi] - acc[lo] || 1);
        return pts[lo].map((v, k) => v + u * (pts[hi][k] - v));
      },
    };
  }

  // Speed function c(t) next to the curve it parameterises. The slider blends
  // an ease-in/ease-out c into the straight line of slope L.
  function speedFunction(host) {
    const W = 640, H = 300, N = 22;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { s: 0 };
    const ease = (t) => t ** 3 * (10 - 15 * t + 6 * t * t);
    const c = (t) => st.s * t + (1 - st.s) * ease(t); // in units of L

    // left: the graph of c
    const x0 = 48, y0 = 40, w = 220, h = 210, X = (t) => x0 + w * t, Y = (v) => y0 + h * (1 - v);
    const guides = el("path", { fill: "none", "stroke-width": 0.6, style: `stroke:${FG}`, opacity: 0.22 }, svg);
    el("path", { d: `M${x0},${y0 - 12}V${Y(0)}H${x0 + w + 14}M${x0 - 6},${Y(1)}h12M${X(1)},${Y(0) - 6}v12`, fill: "none", "stroke-width": 1.1, style: `stroke:${FG}` }, svg);
    const graph = el("path", { fill: "none", "stroke-width": 3, "stroke-linecap": "round", style: `stroke:${LAV}` }, svg);
    fig.label("c(t)").at(x0, y0 - 26);
    fig.label("t").at(X(1) + 26, Y(0));
    fig.label("0").at(X(0), Y(0) + 18);
    fig.label("1").at(X(1), Y(0) + 18);
    fig.label("0").at(x0 - 16, Y(0));
    fig.label("L").at(x0 - 18, Y(1));

    // right: the curve
    const k = 0.58, at = ([x, y]) => [336 + k * (x - 42), 26 + k * (y - 5)];
    const seg = [[[42, 25], [130, 50], [210, 60], [255, 125]], [[255, 125], [300, 190], [285, 270], [320, 335]], [[320, 335], [350, 390], [400, 405], [425, 403]], [[425, 403], [500, 398], [530, 310], [505, 205]]];
    const pts = seg.flatMap((b) => Array.from({ length: 101 }, (_, i) => at(cubic(b, i / 100))));
    const curve = byLength(pts);
    el("path", { d: pathOf(pts), fill: "none", "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round", style: `stroke:${LAV}` }, svg);
    fig.label("p").at(pts[0][0] - 6, pts[0][1] - 14);
    fig.label("q").at(pts.at(-1)[0] + 14, pts.at(-1)[1] - 6);

    // the interval [0, 1] and the arrow of gamma
    const ix = 488, iw = 112, iy = 32;
    arrow(svg, FG, 1, 9, 3.4).set(ix - 8, iy, ix + iw + 24, iy);
    el("path", { d: `M${ix},${iy - 7}v14M${ix + iw},${iy - 7}v14`, "stroke-width": 1.1, style: `stroke:${FG}` }, svg);
    fig.label("0").at(ix, iy + 19);
    fig.label("1").at(ix + iw, iy + 19);
    fig.label("t").at(ix + iw + 34, iy);
    el("path", { d: "M545,54Q540,88 517,112L513.5,108.5Q537,84 545,54Z", style: `fill:${FG}` }, svg);
    el("path", { d: "M506,121L511.5,103.5L514.8,110.6L522,113.8Z", style: `fill:${FG}` }, svg);
    fig.label("\\gamma").at(551, 96);

    const dot = (r) => el("circle", { r, style: `fill:${FG}` }, svg);
    const put = (e, [x, y]) => (e.setAttribute("cx", x), e.setAttribute("cy", y));
    const ts = Array.from({ length: N + 1 }, (_, i) => i / N);
    ts.forEach((t) => (put(dot(1.9), [ix + iw * t, iy]), put(dot(1.9), [X(t), Y(0)])));
    const onAxis = ts.map(() => dot(1.9)), onCurve = ts.map(() => dot(2.8));

    function draw() {
      graph.setAttribute("d", pathOf(Array.from({ length: 121 }, (_, i) => [X(i / 120), Y(c(i / 120))])));
      guides.setAttribute("d", ts.slice(1).map((t) => `M${X(t)},${Y(0)}V${Y(c(t))}H${x0}`).join(""));
      ts.forEach((t, i) => (put(onAxis[i], [x0, Y(c(t))]), put(onCurve[i], curve.at(c(t)))));
    }
    fig.slider({ label: "\\text{smoothness}", min: 0, max: 1, value: st.s, show: () => "", onInput: (v) => ((st.s = v), draw()) });
    draw();
  }

  // A family of curves from p to q on a curved surface, bent sideways away from
  // the geodesic. Arrows are the tangential part of the curvature, kappa_g B.
  // Length, energy and geodesic curvature all bottom out at the same curve.
  function shortestStraightest(host) {
    const W = 640, H = 330, BEND = 0.85;
    const fig = figure(host, { width: W, height: H });
    const svg = fig.svg;
    const st = { e: 0.6 };

    // surface z = h(x, y) and its derivatives
    const A = 0.62, a = 0.85, b = 0.8, x1 = 0.15;
    const hz = (x, y) => A * Math.cos(a * (x + x1)) * Math.cos(b * y);
    const hx = (x, y) => -A * a * Math.sin(a * (x + x1)) * Math.cos(b * y);
    const hy = (x, y) => -A * b * Math.cos(a * (x + x1)) * Math.sin(b * y);
    const hxy = (x, y) => A * a * b * Math.sin(a * (x + x1)) * Math.sin(b * y);
    const lift = ([x, y]) => [x, y, hz(x, y)];
    const yaw = 14 * DEG, tilt = 46 * DEG, S = 92, O = [206, 190];
    const view = ([x, y, z]) => {
      const u = x * Math.cos(yaw) - y * Math.sin(yaw), v = x * Math.sin(yaw) + y * Math.cos(yaw);
      return [O[0] + S * u, O[1] - S * (v * Math.sin(tilt) + z * Math.cos(tilt))];
    };

    // shaded patch, back to front
    const X0 = -1.9, X1 = 1.9, Y0 = -1.45, Y1 = 1.45, nx = 30, ny = 22;
    const sx = (i) => X0 + ((X1 - X0) * i) / nx, sy = (j) => Y0 + ((Y1 - Y0) * j) / ny;
    for (let j = ny - 1; j >= 0; j--)
      for (let i = 0; i < nx; i++) {
        const gx = hx(sx(i + 0.5), sy(j + 0.5)), gy = hy(sx(i + 0.5), sy(j + 0.5));
        const lit = (0.45 * gx - 0.15 * gy + 0.88) / Math.hypot(gx, gy, 1);
        const col = `color-mix(in srgb, var(--fg) ${clamp(3 + 34 * (1 - lit), 2, 30).toFixed(1)}%, var(--bg))`;
        el("path", { d: pathOf([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([m, n]) => view(lift([sx(m), sy(n)])))) + "Z", "stroke-width": 0.7, style: `fill:${col};stroke:${col}` }, svg);
      }
    const rim = [];
    for (let i = 0; i < nx; i++) rim.push([sx(i), Y0]);
    for (let j = 0; j < ny; j++) rim.push([X1, sy(j)]);
    for (let i = nx; i > 0; i--) rim.push([sx(i), Y1]);
    for (let j = ny; j > 0; j--) rim.push([X0, sy(j)]);
    el("path", { d: pathOf(rim.map((r) => view(lift(r)))) + "Z", fill: "none", "stroke-width": 1.2, "stroke-linejoin": "round", style: `stroke:${FG}` }, svg);

    // geodesic from P to Q: shoot, then correct the initial velocity by Newton
    const P = [-1.4, -0.45], Q = [1.4, -0.2], n = 240;
    const acc = ([x, y, u, v]) => {
      const gx = hx(x, y), gy = hy(x, y), hh = hz(x, y);
      const k = (-a * a * hh * u * u + 2 * hxy(x, y) * u * v - b * b * hh * v * v) / (1 + gx * gx + gy * gy);
      return [u, v, -gx * k, -gy * k];
    };
    const shoot = (v0) => {
      let s = [...P, ...v0];
      const out = [P], d = 1 / n, plus = (p, q, m) => p.map((z, i) => z + m * q[i]);
      for (let i = 0; i < n; i++) {
        const k1 = acc(s), k2 = acc(plus(s, k1, d / 2)), k3 = acc(plus(s, k2, d / 2)), k4 = acc(plus(s, k3, d));
        s = s.map((z, j) => z + (d / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
        out.push([s[0], s[1]]);
      }
      return out;
    };
    let v0 = [Q[0] - P[0], Q[1] - P[1]];
    for (let it = 0; it < 12; it++) {
      const miss = (v) => shoot(v)[n].map((z, i) => z - Q[i]), d = 1e-4;
      const m = miss(v0), m1 = miss([v0[0] + d, v0[1]]), m2 = miss([v0[0], v0[1] + d]);
      const j = [(m1[0] - m[0]) / d, (m2[0] - m[0]) / d, (m1[1] - m[1]) / d, (m2[1] - m[1]) / d], det = j[0] * j[3] - j[1] * j[2];
      v0 = [v0[0] - (j[3] * m[0] - j[1] * m[1]) / det, v0[1] - (j[0] * m[1] - j[2] * m[0]) / det];
    }
    const geo = shoot(v0);

    // the curve bent by e, at constant speed, with its geodesic curvature vectors
    function bent(e) {
      const flat = geo.map(([x, y], i) => [x, y + e * Math.sin((Math.PI * i) / n)]);
      const c = byLength(flat.map(lift)), m = 80, ds = c.total / m;
      const pts = Array.from({ length: m + 1 }, (_, i) => lift(c.at(i / m)));
      const kg = pts.map((p, i) => {
        if (i === 0 || i === m) return [0, 0, 0];
        const k = p.map((z, d) => (pts[i - 1][d] - 2 * z + pts[i + 1][d]) / (ds * ds));
        const N = [-hx(p[0], p[1]), -hy(p[0], p[1]), 1], kn = (k[0] * N[0] + k[1] * N[1] + k[2]) / (N[0] ** 2 + N[1] ** 2 + 1);
        return k.map((z, d) => z - kn * N[d]);
      });
      return { pts, kg, L: c.total, E: c.total ** 2, K: kg.reduce((s, k) => s + (k[0] ** 2 + k[1] ** 2 + k[2] ** 2) * ds, 0) };
    }

    el("path", { d: pathOf(geo.map((p) => view(lift(p)))), fill: "none", "stroke-width": 1.4, "stroke-dasharray": "4 4", style: `stroke:${LAVD}` }, svg);
    const path = el("path", { fill: "none", "stroke-width": 3.4, "stroke-linecap": "round", "stroke-linejoin": "round", style: `stroke:${LAVD}` }, svg);
    const at = [10, 20, 30, 40, 50, 60, 70], arrows = at.map(() => arrow(svg, FG, 1.3, 8, 3.2));
    for (const [r, name, dx] of [[P, "p", -13], [Q, "q", 13]]) {
      const [x, y] = view(lift(r));
      el("circle", { cx: x, cy: y, r: 4, style: `fill:${FG}` }, svg);
      fig.label(name).at(x + dx, y + 8);
    }
    const [mx, my] = view(lift([1.6, -1.2]));
    fig.label("M").at(mx, my);

    // three small plots sharing the bend axis
    const px = 462, pw = 150, ph = 62, fam = Array.from({ length: 61 }, (_, i) => -BEND + (2 * BEND * i) / 60).map((e) => [e, bent(e)]);
    const U = (e) => px + pw * (0.5 + e / (2 * BEND));
    el("path", { d: `M${U(0)},22V306`, "stroke-width": 1, "stroke-dasharray": "2 4", style: `stroke:${FG}`, opacity: 0.5 }, svg);
    const plots = [["L", "L"], ["E", "E_D"], ["K", "\\int\\!\\kappa_g^2"]].map(([key, name], r) => {
      const base = 92 + r * 104, vs = fam.map(([, f]) => f[key]), lo = Math.min(...vs), hi = Math.max(...vs);
      const V = (v) => base - 9 - ((v - lo) / (hi - lo)) * (ph - 9);
      el("path", { d: `M${px},${base - ph - 6}V${base}H${px + pw}`, fill: "none", "stroke-width": 1.1, style: `stroke:${FG}` }, svg);
      el("path", { d: pathOf(fam.map(([e, f]) => [U(e), V(f[key])])), fill: "none", "stroke-width": 2.6, "stroke-linecap": "round", style: `stroke:${LAV}` }, svg);
      fig.label(name).at(px - 26, base - ph / 2);
      return { key, V, dot: el("circle", { r: 4, style: `fill:${LAVD}` }, svg) };
    });

    function draw() {
      const f = bent(st.e);
      path.setAttribute("d", pathOf(f.pts.map(view)));
      at.forEach((i, j) => {
        const p = f.pts[i], tip = p.map((z, d) => z + 0.5 * f.kg[i][d]);
        arrows[j].set(...view(p), ...view(tip));
      });
      for (const p of plots) (p.dot.setAttribute("cx", U(st.e)), p.dot.setAttribute("cy", p.V(f[p.key])));
    }
    fig.slider({ label: "\\text{bend}", min: -BEND, max: BEND, value: st.e, show: () => "", onInput: (v) => ((st.e = Math.abs(v) < 0.03 ? 0 : v), draw()) });
    draw();
  }

  // ---------------------------------------------------------------- mount
  const FIGS = {
    brdf,
    "point-light": pointLight,
    "solid-angle": solidAngle,
    "radiance-distance": radianceDistance,
    "mc-estimator": mcEstimator,
    "gradient-sampling": gradientSampling,
    "inverse-transform": inverseTransform,
    "tangent-space": tangentSpace,
    "call-tree": callTree,
    microfacets,
    "path-samples": pathSamples,
    "comb-graph": (h) => combGraph(h, false),
    "comb-adjoint": (h) => combGraph(h, true),
    "speed-function": speedFunction,
    "shortest-straightest": shortestStraightest,
  };
  if (typeof katex === "undefined") return;
  for (const node of document.querySelectorAll(".ifig[data-fig], figure.tikz[data-fig]")) {
    const make = FIGS[node.dataset.fig];
    if (!make) continue;
    const host = document.createElement("div");
    host.className = "ifig";
    host.dataset.fig = node.dataset.fig;
    if (node.classList.contains("ifig")) host.style.maxWidth = node.style.maxWidth;
    try {
      // Built off-DOM, so a failure leaves the static TikZ render in place.
      make(host);
      node.replaceWith(host);
    } catch (e) {
      console.error(`figure ${node.dataset.fig}:`, e);
    }
  }
})();

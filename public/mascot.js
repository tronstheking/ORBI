(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  let instanceCounter = 0;

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  /**
   * Generates a closed SVG path string for a mathematical superellipse (Lamé curve).
   * |x / rx|^n + |y / ry|^n = 1, with optional subtle top taper for a chubby mochi silhouette.
   */
  function superellipsePath(cx, cy, rx, ry, n = 3.8, samples = 96, topTaper = 1.0) {
    const exp = 2 / n;
    const parts = [];
    for (let i = 0; i < samples; i++) {
      const t = (i / samples) * Math.PI * 2;
      const cosT = Math.cos(t);
      const sinT = Math.sin(t);
      const rawX = Math.sign(cosT) * Math.pow(Math.abs(cosT), exp) * rx;
      const rawY = Math.sign(sinT) * Math.pow(Math.abs(sinT), exp) * ry;
      let x = rawX;
      if (topTaper !== 1.0) {
        const taperFactor = 1 - (1 - topTaper) * (0.5 - 0.5 * (rawY / ry));
        x = rawX * taperFactor;
      }
      const px = round2(cx + x);
      const py = round2(cy + rawY);
      parts.push((i === 0 ? "M " : "L ") + px + " " + py);
    }
    parts.push("Z");
    return parts.join(" ");
  }

  function svgEl(tag, attrs, parent) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const key in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, key) && attrs[key] !== undefined && attrs[key] !== null) {
          el.setAttribute(key, String(attrs[key]));
        }
      }
    }
    if (parent) {
      parent.appendChild(el);
    }
    return el;
  }

  function clearEl(el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function starPath(cx, cy, outerR, innerR, points = 4) {
    const coords = [];
    const total = points * 2;
    for (let i = 0; i < total; i++) {
      const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      coords.push(
        (i === 0 ? "M " : "L ") +
          round2(cx + Math.cos(angle) * r) +
          " " +
          round2(cy + Math.sin(angle) * r)
      );
    }
    coords.push("Z");
    return coords.join(" ");
  }

  function spiralPath(maxR = 14, turns = 2.35, steps = 54) {
    const parts = [];
    for (let i = 0; i <= steps; i++) {
      const p = i / steps;
      const angle = p * turns * Math.PI * 2;
      const r = p * maxR;
      const x = round2(Math.cos(angle) * r);
      const y = round2(Math.sin(angle) * r);
      parts.push((i === 0 ? "M " : "L ") + x + " " + y);
    }
    return parts.join(" ");
  }

  /**
   * Damped harmonic spring channel with adjustable stiffness & damping multipliers.
   */
  class Spring {
    constructor(value, stiffness = 180, damping = 12) {
      this.x = value;
      this.v = 0;
      this.target = value;
      this.baseStiffness = stiffness;
      this.baseDamping = damping;
      this.stiffnessScale = 1;
      this.dampingScale = 1;
    }

    step(dt) {
      const k = this.baseStiffness * this.stiffnessScale;
      const c = this.baseDamping * this.dampingScale;
      const force = -k * (this.x - this.target) - c * this.v;
      this.v += force * dt;
      this.x += this.v * dt;
      return this.x;
    }

    impulse(dv) {
      this.v += dv;
    }
  }

  function createRoundedEye(parent, rx, ry, color, highlight = true, n = 3.4) {
    svgEl(
      "path",
      {
        d: superellipsePath(0, 0, rx, ry, n, 48),
        fill: color,
      },
      parent
    );
    if (highlight) {
      svgEl(
        "ellipse",
        {
          cx: round2(-rx * 0.28),
          cy: round2(-ry * 0.34),
          rx: round2(Math.max(2.2, rx * 0.28)),
          ry: round2(Math.max(2.0, ry * 0.24)),
          fill: "#FFFFFF",
          opacity: "0.88",
        },
        parent
      );
      svgEl(
        "circle",
        {
          cx: round2(rx * 0.26),
          cy: round2(ry * 0.28),
          r: round2(Math.max(1.3, rx * 0.14)),
          fill: "#E0F2FE",
          opacity: "0.7",
        },
        parent
      );
    }
  }

  const EXPRESSIONS = [
    {
      id: "idle",
      label: "Friendly",
      symbol: "••",
      eyeColor: "#38BDF8",
      blushOpacity: 0.22,
      antennaMode: "calm",
      allowBlink: true,
      fxType: null,
      pose: { tilt: 0, y: 0, armL: 14, armR: -14 },
      renderEyes(leftG, rightG) {
        createRoundedEye(leftG, 12.5, 15.5, "#38BDF8", true);
        createRoundedEye(rightG, 12.5, 15.5, "#38BDF8", true);
      },
    },
    {
      id: "happy",
      label: "Happy",
      symbol: "^^",
      eyeColor: "#38BDF8",
      blushOpacity: 0.68,
      antennaMode: "pulse",
      allowBlink: false,
      fxType: null,
      pose: { tilt: 3, y: -5, armL: 44, armR: -44 },
      renderEyes(leftG, rightG) {
        [leftG, rightG].forEach((g) => {
          svgEl(
            "path",
            {
              d: "M -13 4 Q 0 -14 13 4",
              fill: "none",
              stroke: "#38BDF8",
              "stroke-width": "6.5",
              "stroke-linecap": "round",
            },
            g
          );
          svgEl(
            "path",
            {
              d: "M -7 -3 Q 0 -9 7 -3",
              fill: "none",
              stroke: "#E0F2FE",
              "stroke-width": "2.2",
              "stroke-linecap": "round",
              opacity: "0.85",
            },
            g
          );
        });
      },
    },
    {
      id: "excited",
      label: "Excited",
      symbol: "★★",
      eyeColor: "#38BDF8",
      blushOpacity: 0.72,
      antennaMode: "strobe",
      allowBlink: false,
      fxType: "sparkles",
      pose: { tilt: 0, y: -9, armL: 132, armR: -132 },
      renderEyes(leftG, rightG) {
        [leftG, rightG].forEach((g, idx) => {
          svgEl(
            "path",
            {
              d: starPath(0, 0, 15.5, 5.6, 4),
              fill: "#38BDF8",
            },
            g
          );
          svgEl(
            "path",
            {
              d: starPath(0, 0, 8.2, 2.8, 4),
              fill: "#E0F2FE",
            },
            g
          );
          svgEl(
            "path",
            {
              d: starPath(idx === 0 ? -13 : 13, -12, 4.5, 1.5, 4),
              fill: "#BAE6FD",
            },
            g
          );
        });
      },
    },
    {
      id: "love",
      label: "Love",
      symbol: "♥♥",
      eyeColor: "#FB7185",
      blushOpacity: 0.88,
      antennaMode: "pulse",
      allowBlink: false,
      fxType: "hearts",
      pose: { tilt: 6, y: -3, armL: -28, armR: 28 },
      renderEyes(leftG, rightG) {
        const heartD =
          "M 0 13 C -2 11.5 -15 2.5 -15 -5.5 C -15 -11.2 -10.3 -14.5 -5.5 -14.5 C -2.3 -14.5 -0.4 -12.8 0 -10.6 C 0.4 -12.8 2.3 -14.5 5.5 -14.5 C 10.3 -14.5 15 -11.2 15 -5.5 C 15 2.5 2 11.5 0 13 Z";
        [leftG, rightG].forEach((g) => {
          svgEl("path", { d: heartD, fill: "#FB7185" }, g);
          svgEl(
            "ellipse",
            {
              cx: -5.2,
              cy: -6.8,
              rx: 3.4,
              ry: 2.1,
              transform: "rotate(-28 -5.2 -6.8)",
              fill: "#FFE4E6",
              opacity: "0.9",
            },
            g
          );
        });
      },
    },
    {
      id: "wink",
      label: "Wink",
      symbol: "•~",
      eyeColor: "#38BDF8",
      blushOpacity: 0.5,
      antennaMode: "calm",
      allowBlink: "left-only",
      fxType: null,
      pose: { tilt: 8, y: 0, armL: 118, armR: -18 },
      renderEyes(leftG, rightG) {
        createRoundedEye(leftG, 12.8, 15.8, "#38BDF8", true);
        svgEl(
          "path",
          {
            d: "M 11 -7 L -10 0.5 L 11 8",
            fill: "none",
            stroke: "#38BDF8",
            "stroke-width": "6",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          rightG
        );
        svgEl(
          "path",
          {
            d: "M 7 -4.5 L -5 0.5 L 7 5.5",
            fill: "none",
            stroke: "#E0F2FE",
            "stroke-width": "2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          rightG
        );
      },
    },
    {
      id: "laughing",
      label: "Laughing",
      symbol: "><",
      eyeColor: "#38BDF8",
      blushOpacity: 0.78,
      antennaMode: "pulse",
      allowBlink: false,
      fxType: "sparkles",
      pose: { tilt: -3, y: 2, armL: -24, armR: 24 },
      renderEyes(leftG, rightG) {
        svgEl(
          "path",
          {
            d: "M -11 -9.5 L 10 0 L -11 9.5",
            fill: "none",
            stroke: "#38BDF8",
            "stroke-width": "6.2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          leftG
        );
        svgEl(
          "path",
          {
            d: "M 11 -9.5 L -10 0 L 11 9.5",
            fill: "none",
            stroke: "#38BDF8",
            "stroke-width": "6.2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          rightG
        );
        svgEl(
          "path",
          {
            d: "M -6 -5.5 L 5 0 L -6 5.5",
            fill: "none",
            stroke: "#E0F2FE",
            "stroke-width": "2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          leftG
        );
        svgEl(
          "path",
          {
            d: "M 6 -5.5 L -5 0 L 6 5.5",
            fill: "none",
            stroke: "#E0F2FE",
            "stroke-width": "2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          },
          rightG
        );
      },
    },
    {
      id: "surprised",
      label: "Surprised",
      symbol: "OO",
      eyeColor: "#38BDF8",
      blushOpacity: 0.35,
      antennaMode: "flare",
      allowBlink: true,
      fxType: "exclaim",
      pose: { tilt: 0, y: -11, armL: 74, armR: -74 },
      renderEyes(leftG, rightG) {
        [leftG, rightG].forEach((g) => {
          svgEl(
            "circle",
            {
              cx: 0,
              cy: 0,
              r: 14,
              fill: "none",
              stroke: "#38BDF8",
              "stroke-width": "4.6",
            },
            g
          );
          svgEl(
            "circle",
            {
              cx: 0,
              cy: 0,
              r: 11.8,
              fill: "none",
              stroke: "#E0F2FE",
              "stroke-width": "1.2",
              opacity: "0.75",
            },
            g
          );
          svgEl("circle", { cx: 0, cy: 0, r: 3.4, fill: "#E0F2FE" }, g);
        });
      },
    },
    {
      id: "curious",
      label: "Curious",
      symbol: "oO",
      eyeColor: "#38BDF8",
      blushOpacity: 0.25,
      antennaMode: "calm",
      allowBlink: true,
      fxType: "question",
      pose: { tilt: 11, y: 0, armL: 28, armR: -58 },
      renderEyes(leftG, rightG) {
        const leftWrap = svgEl("g", { transform: "translate(0, 3)" }, leftG);
        createRoundedEye(leftWrap, 10, 9.5, "#38BDF8", true);
        const rightWrap = svgEl("g", { transform: "translate(0, -2)" }, rightG);
        createRoundedEye(rightWrap, 15, 18, "#38BDF8", true);
      },
    },
    {
      id: "angry",
      label: "Grumpy",
      symbol: "òó",
      eyeColor: "#F87171",
      blushOpacity: 0.35,
      antennaMode: "strobe",
      allowBlink: false,
      fxType: "steam",
      pose: { tilt: 0, y: 3, armL: 34, armR: -34 },
      renderEyes(leftG, rightG) {
        svgEl(
          "path",
          {
            d: "M -13 -8 L 13 1 C 13 9 6 13 -3 13 C -11 13 -14 7 -13 -8 Z",
            fill: "#F87171",
          },
          leftG
        );
        svgEl(
          "path",
          {
            d: "M -9 -2 L 8 3",
            stroke: "#FECACA",
            "stroke-width": "2.2",
            "stroke-linecap": "round",
          },
          leftG
        );
        svgEl(
          "path",
          {
            d: "M 13 -8 L -13 1 C -13 9 -6 13 3 13 C 11 13 14 7 13 -8 Z",
            fill: "#F87171",
          },
          rightG
        );
        svgEl(
          "path",
          {
            d: "M 9 -2 L -8 3",
            stroke: "#FECACA",
            "stroke-width": "2.2",
            "stroke-linecap": "round",
          },
          rightG
        );
      },
    },
    {
      id: "sad",
      label: "Sad",
      symbol: "QQ",
      eyeColor: "#60A5FA",
      blushOpacity: 0.2,
      antennaMode: "dim",
      allowBlink: true,
      fxType: null,
      pose: { tilt: -5, y: 9, armL: 6, armR: -6 },
      renderEyes(leftG, rightG, extrasG) {
        svgEl(
          "path",
          {
            d: "M -13 2 C -13 -5 -3 -11 11 -11 C 13 -4 13 12 0 13 C -10 13 -13 8 -13 2 Z",
            fill: "#60A5FA",
          },
          leftG
        );
        svgEl(
          "circle",
          { cx: -4, cy: -1, r: 3.3, fill: "#FFFFFF", opacity: "0.85" },
          leftG
        );
        svgEl(
          "path",
          {
            d: "M 13 2 C 13 -5 3 -11 -11 -11 C -13 -4 -13 12 0 13 C 10 13 13 8 13 2 Z",
            fill: "#60A5FA",
          },
          rightG
        );
        svgEl(
          "circle",
          { cx: 4, cy: -1, r: 3.3, fill: "#FFFFFF", opacity: "0.85" },
          rightG
        );
        // Shimmering tear drops inside visor
        svgEl(
          "path",
          {
            d: "M -41 2 C -45 8 -45 14 -41 14 C -37 14 -37 8 -41 2 Z",
            fill: "#93C5FD",
            opacity: "0.9",
          },
          extrasG
        );
        svgEl(
          "path",
          {
            d: "M 41 2 C 37 8 37 14 41 14 C 45 14 45 8 41 2 Z",
            fill: "#93C5FD",
            opacity: "0.9",
          },
          extrasG
        );
      },
    },
    {
      id: "sleepy",
      label: "Sleepy",
      symbol: "uu",
      eyeColor: "#38BDF8",
      blushOpacity: 0.4,
      antennaMode: "dim",
      allowBlink: false,
      fxType: "zzz",
      pose: { tilt: -7, y: 7, armL: 5, armR: -5 },
      renderEyes(leftG, rightG) {
        [leftG, rightG].forEach((g) => {
          svgEl(
            "path",
            {
              d: "M -13 -2 Q 0 11 13 -2",
              fill: "none",
              stroke: "#38BDF8",
              "stroke-width": "5.5",
              "stroke-linecap": "round",
              opacity: "0.9",
            },
            g
          );
          svgEl(
            "path",
            {
              d: "M -8 1 Q 0 7 8 1",
              fill: "none",
              stroke: "#BAE6FD",
              "stroke-width": "1.8",
              "stroke-linecap": "round",
              opacity: "0.75",
            },
            g
          );
        });
      },
    },
    {
      id: "dizzy",
      label: "Dizzy",
      symbol: "@@",
      eyeColor: "#FBBF24",
      blushOpacity: 0.45,
      antennaMode: "strobe",
      allowBlink: false,
      fxType: "stars",
      pose: { tilt: 9, y: 2, armL: 58, armR: -32 },
      renderEyes(leftG, rightG) {
        const spD = spiralPath(14, 2.35, 56);
        const lSpin = svgEl("g", { class: "orbi-spin-left" }, leftG);
        const rSpin = svgEl("g", { class: "orbi-spin-right" }, rightG);
        svgEl(
          "path",
          {
            d: spD,
            fill: "none",
            stroke: "#FBBF24",
            "stroke-width": "3.6",
            "stroke-linecap": "round",
          },
          lSpin
        );
        svgEl(
          "path",
          {
            d: spD,
            fill: "none",
            stroke: "#38BDF8",
            "stroke-width": "3.6",
            "stroke-linecap": "round",
          },
          rSpin
        );
      },
    },
    {
      id: "cool",
      label: "Cool",
      symbol: "⌐■",
      eyeColor: "#22D3EE",
      blushOpacity: 0.12,
      antennaMode: "calm",
      allowBlink: false,
      fxType: null,
      pose: { tilt: -5, y: -2, armL: -18, armR: 26 },
      renderEyes(leftG, rightG, extrasG) {
        const lensL = "M -17 -9 L 15 -9 L 13 6 C 12 12 4 14 -6 14 C -14 14 -17 9 -17 -9 Z";
        const lensR = "M -15 -9 L 17 -9 C 17 9 14 14 6 14 C -4 14 -12 12 -13 6 L -15 -9 Z";
        svgEl("path", { d: lensL, fill: "#22D3EE" }, leftG);
        svgEl(
          "path",
          {
            d: "M -12 -6 L -4 -6 L -12 7 Z",
            fill: "#ECFEFF",
            opacity: "0.75",
          },
          leftG
        );
        svgEl("path", { d: lensR, fill: "#22D3EE" }, rightG);
        svgEl(
          "path",
          {
            d: "M -10 -6 L -2 -6 L -10 7 Z",
            fill: "#ECFEFF",
            opacity: "0.75",
          },
          rightG
        );
        // Cyber bridge bar connecting the two lenses
        svgEl(
          "rect",
          {
            x: -44,
            y: -22,
            width: 88,
            height: 4.5,
            rx: 2.2,
            fill: "#67E8F9",
          },
          extrasG
        );
      },
    },
    {
      id: "shy",
      label: "Shy",
      symbol: ">.<",
      eyeColor: "#38BDF8",
      blushOpacity: 0.92,
      antennaMode: "pulse",
      allowBlink: true,
      fxType: null,
      pose: { tilt: -8, y: 5, armL: -34, armR: 34 },
      renderEyes(leftG, rightG, extrasG) {
        const lWrap = svgEl("g", { transform: "translate(3, 3)" }, leftG);
        const rWrap = svgEl("g", { transform: "translate(-3, 3)" }, rightG);
        createRoundedEye(lWrap, 10.5, 12, "#38BDF8", true);
        createRoundedEye(rWrap, 10.5, 12, "#38BDF8", true);
        // Cute blush hash marks & glowing sweat drop
        [
          [-46, 5, -42, 11],
          [-40, 5, -36, 11],
          [38, 5, 42, 11],
          [44, 5, 48, 11],
        ].forEach(([x1, y1, x2, y2]) => {
          svgEl(
            "line",
            {
              x1,
              y1,
              x2,
              y2,
              stroke: "#FDA4AF",
              "stroke-width": "2.2",
              "stroke-linecap": "round",
              opacity: "0.85",
            },
            extrasG
          );
        });
        svgEl(
          "path",
          {
            d: "M 49 -31 C 44 -23 44 -17 49 -17 C 54 -17 54 -23 49 -31 Z",
            fill: "#7DD3FC",
            opacity: "0.9",
          },
          extrasG
        );
      },
    },
    {
      id: "skeptical",
      label: "Skeptical",
      symbol: "-_O",
      eyeColor: "#38BDF8",
      blushOpacity: 0.15,
      antennaMode: "calm",
      allowBlink: false,
      fxType: null,
      pose: { tilt: -7, y: 0, armL: -26, armR: 18 },
      renderEyes(leftG, rightG, extrasG) {
        svgEl(
          "rect",
          {
            x: -13,
            y: -3,
            width: 26,
            height: 6.5,
            rx: 3.2,
            fill: "#38BDF8",
          },
          leftG
        );
        svgEl(
          "rect",
          {
            x: -9,
            y: -1.5,
            width: 12,
            height: 2,
            rx: 1,
            fill: "#E0F2FE",
          },
          leftG
        );
        const rWrap = svgEl("g", { transform: "translate(0, -1)" }, rightG);
        createRoundedEye(rWrap, 12.5, 16, "#38BDF8", true);
        svgEl(
          "path",
          {
            d: "M 13 -33 Q 26 -40 39 -33",
            fill: "none",
            stroke: "#7DD3FC",
            "stroke-width": "3.4",
            "stroke-linecap": "round",
          },
          extrasG
        );
      },
    },
    {
      id: "zen",
      label: "Zen",
      symbol: "◡◡",
      eyeColor: "#2DD4BF",
      blushOpacity: 0.36,
      antennaMode: "calm",
      allowBlink: false,
      fxType: "aura",
      pose: { tilt: 0, y: -14, armL: -36, armR: 36 },
      renderEyes(leftG, rightG) {
        [leftG, rightG].forEach((g) => {
          svgEl(
            "path",
            {
              d: "M -13 2 Q 0 -10 13 2",
              fill: "none",
              stroke: "#2DD4BF",
              "stroke-width": "5.5",
              "stroke-linecap": "round",
            },
            g
          );
          svgEl(
            "path",
            {
              d: "M -8 -1 Q 0 -6 8 -1",
              fill: "none",
              stroke: "#CCFBF1",
              "stroke-width": "1.8",
              "stroke-linecap": "round",
            },
            g
          );
        });
      },
    },
  ];

  const OUTFITS = [
    {
      id: "classic",
      label: "Classic Bot",
      accent: "#F97316",
      antennaBaseY: -88,
      render() {},
    },
    {
      id: "astronaut",
      label: "Star Explorer",
      accent: "#3B82F6",
      antennaBaseY: -88,
      render(layers) {
        // EVA Jetpack behind body
        svgEl(
          "path",
          {
            d: superellipsePath(0, 6, 108, 66, 3.6, 48),
            fill: "#CBD5E1",
            stroke: "#64748B",
            "stroke-width": "2.5",
          },
          layers.back
        );
        svgEl(
          "rect",
          { x: -102, y: -28, width: 22, height: 64, rx: 10, fill: "#E2E8F0", stroke: "#94A3B8", "stroke-width": "2" },
          layers.back
        );
        svgEl(
          "rect",
          { x: 80, y: -28, width: 22, height: 64, rx: 10, fill: "#E2E8F0", stroke: "#94A3B8", "stroke-width": "2" },
          layers.back
        );
        // Clipped EVA torso stripes
        svgEl(
          "rect",
          { x: -100, y: 28, width: 200, height: 70, fill: "#F8FAFC" },
          layers.torsoClipped
        );
        svgEl(
          "rect",
          { x: -100, y: 66, width: 200, height: 11, fill: "#2563EB" },
          layers.torsoClipped
        );
        svgEl(
          "rect",
          { x: -100, y: 77, width: 200, height: 6, fill: "#F97316" },
          layers.torsoClipped
        );
        // Chest life-support telemetry box & neck ring
        svgEl(
          "path",
          {
            d: "M -58 29 Q 0 42 58 29",
            fill: "none",
            stroke: "#94A3B8",
            "stroke-width": "6",
            "stroke-linecap": "round",
          },
          layers.torsoFront
        );
        svgEl(
          "rect",
          {
            x: -24,
            y: 41,
            width: 48,
            height: 22,
            rx: 6,
            fill: "#1E293B",
            stroke: "#94A3B8",
            "stroke-width": "2",
          },
          layers.torsoFront
        );
        svgEl("circle", { cx: -12, cy: 52, r: 3.3, fill: "#FB923C" }, layers.torsoFront);
        svgEl("circle", { cx: 0, cy: 52, r: 3.3, fill: "#38BDF8" }, layers.torsoFront);
        svgEl("circle", { cx: 12, cy: 52, r: 3.3, fill: "#4ADE80" }, layers.torsoFront);
        // Orange EVA wrist cuffs
        svgEl("rect", { x: -14, y: 6, width: 28, height: 7, rx: 3.5, fill: "#F97316" }, layers.armL);
        svgEl("rect", { x: -14, y: 6, width: 28, height: 7, rx: 3.5, fill: "#F97316" }, layers.armR);
        // Glass bubble helmet framing upper head + airlock grommet for antenna
        svgEl(
          "path",
          {
            d: superellipsePath(0, -14, 102, 98, 2.8, 64),
            fill: "rgba(186, 230, 253, 0.12)",
            stroke: "#93C5FD",
            "stroke-width": "3",
          },
          layers.head
        );
        svgEl(
          "path",
          {
            d: "M -74 -58 A 82 78 0 0 1 -22 -101",
            fill: "none",
            stroke: "#FFFFFF",
            "stroke-width": "4.5",
            "stroke-linecap": "round",
            opacity: "0.65",
          },
          layers.head
        );
        svgEl(
          "ellipse",
          {
            cx: 0,
            cy: -112,
            rx: 12,
            ry: 5,
            fill: "#475569",
            stroke: "#CBD5E1",
            "stroke-width": "2",
          },
          layers.head
        );
      },
    },
    {
      id: "wizard",
      label: "Techno-Mage",
      accent: "#8B5CF6",
      antennaBaseY: -114,
      render(layers) {
        // Billowing indigo star cape
        svgEl(
          "path",
          {
            d: "M -72 16 Q -114 58 -102 104 Q 0 116 102 104 Q 114 58 72 16 Z",
            fill: "#312E81",
            stroke: "#FBBF24",
            "stroke-width": "3",
          },
          layers.back
        );
        // Purple velvet robe
        svgEl(
          "rect",
          { x: -100, y: 26, width: 200, height: 72, fill: "#4338CA" },
          layers.torsoClipped
        );
        svgEl(
          "path",
          { d: "M -14 26 L 14 26 L 18 92 L -18 92 Z", fill: "#312E81" },
          layers.torsoClipped
        );
        svgEl("path", { d: starPath(-44, 58, 7, 2.5, 4), fill: "#FDE047" }, layers.torsoClipped);
        svgEl("path", { d: starPath(44, 58, 7, 2.5, 4), fill: "#FDE047" }, layers.torsoClipped);
        svgEl("path", { d: starPath(-28, 76, 4.5, 1.6, 4), fill: "#FEF08A" }, layers.torsoClipped);
        svgEl("path", { d: starPath(28, 76, 4.5, 1.6, 4), fill: "#FEF08A" }, layers.torsoClipped);
        // Golden robe collar + glowing gem clasp
        svgEl(
          "path",
          {
            d: "M -52 29 Q 0 43 52 29",
            fill: "none",
            stroke: "#FBBF24",
            "stroke-width": "5",
            "stroke-linecap": "round",
          },
          layers.torsoFront
        );
        svgEl(
          "circle",
          { cx: 0, cy: 36, r: 7.5, fill: "#F59E0B", stroke: "#FEF3C7", "stroke-width": "2" },
          layers.torsoFront
        );
        // Magic wand held in right mitten
        svgEl(
          "line",
          {
            x1: 3,
            y1: 36,
            x2: 24,
            y2: -14,
            stroke: "#92400E",
            "stroke-width": "4.5",
            "stroke-linecap": "round",
          },
          layers.armR
        );
        svgEl("path", { d: starPath(25, -17, 10, 4, 5), fill: "#FACC15" }, layers.armR);
        // Starry pointed wizard hat with gold grommet at (0, -114)
        svgEl(
          "ellipse",
          {
            cx: 0,
            cy: -75,
            rx: 88,
            ry: 15,
            fill: "#312E81",
            stroke: "#FBBF24",
            "stroke-width": "2.5",
          },
          layers.head
        );
        svgEl(
          "path",
          {
            d: "M -52 -77 Q -34 -105 -5 -114 L 5 -114 Q 34 -105 52 -77 Z",
            fill: "#4338CA",
            stroke: "#312E81",
            "stroke-width": "2",
          },
          layers.head
        );
        svgEl(
          "path",
          {
            d: "M -50 -80 Q 0 -72 50 -80",
            fill: "none",
            stroke: "#FBBF24",
            "stroke-width": "6",
            "stroke-linecap": "round",
          },
          layers.head
        );
        svgEl("path", { d: starPath(-18, -95, 5.5, 2, 4), fill: "#FDE047" }, layers.head);
        svgEl("path", { d: starPath(20, -92, 4.5, 1.6, 4), fill: "#FDE047" }, layers.head);
        svgEl(
          "ellipse",
          {
            cx: 0,
            cy: -114,
            rx: 9,
            ry: 4,
            fill: "#F59E0B",
            stroke: "#FEF3C7",
            "stroke-width": "1.8",
          },
          layers.head
        );
      },
    },
    {
      id: "chef",
      label: "Bistro Chef",
      accent: "#EF4444",
      antennaBaseY: -115,
      render(layers) {
        // Double-breasted white chef jacket
        svgEl(
          "rect",
          { x: -100, y: 26, width: 200, height: 72, fill: "#FFFFFF" },
          layers.torsoClipped
        );
        svgEl(
          "path",
          {
            d: "M -14 28 L -14 90 M 14 28 L 14 90",
            stroke: "#CBD5E1",
            "stroke-width": "2",
          },
          layers.torsoClipped
        );
        [-14, 14].forEach((bx) => {
          [44, 58, 72].forEach((by) => {
            svgEl("circle", { cx: bx, cy: by, r: 3.3, fill: "#334155" }, layers.torsoClipped);
          });
        });
        // Red chef neckerchief
        svgEl(
          "path",
          {
            d: "M -36 28 Q 0 43 36 28 L 18 39 L 25 53 L 8 44 L -6 56 L -12 41 Z",
            fill: "#EF4444",
            stroke: "#B91C1C",
            "stroke-width": "1.5",
            "stroke-linejoin": "round",
          },
          layers.torsoFront
        );
        // Cute wire whisk in right hand
        svgEl(
          "line",
          {
            x1: 2,
            y1: 36,
            x2: 14,
            y2: 2,
            stroke: "#64748B",
            "stroke-width": "4",
            "stroke-linecap": "round",
          },
          layers.armR
        );
        svgEl(
          "ellipse",
          {
            cx: 18,
            cy: -10,
            rx: 8,
            ry: 13,
            transform: "rotate(20 18 -10)",
            fill: "none",
            stroke: "#CBD5E1",
            "stroke-width": "2",
          },
          layers.armR
        );
        svgEl(
          "ellipse",
          {
            cx: 18,
            cy: -10,
            rx: 4,
            ry: 13,
            transform: "rotate(20 18 -10)",
            fill: "none",
            stroke: "#94A3B8",
            "stroke-width": "1.8",
          },
          layers.armR
        );
        // Puffy white chef toque with antenna grommet at (0, -115)
        svgEl(
          "path",
          {
            d: "M -42 -77 C -60 -94 -46 -116 -22 -112 C -12 -121 12 -121 22 -112 C 46 -116 60 -94 42 -77 Z",
            fill: "#FFFFFF",
            stroke: "#CBD5E1",
            "stroke-width": "2.2",
          },
          layers.head
        );
        svgEl(
          "rect",
          {
            x: -44,
            y: -85,
            width: 88,
            height: 12,
            rx: 5,
            fill: "#F8FAFC",
            stroke: "#CBD5E1",
            "stroke-width": "2",
          },
          layers.head
        );
        svgEl(
          "ellipse",
          {
            cx: 0,
            cy: -115,
            rx: 8.5,
            ry: 3.8,
            fill: "#64748B",
            stroke: "#E2E8F0",
            "stroke-width": "1.6",
          },
          layers.head
        );
      },
    },
    {
      id: "superhero",
      label: "Hyper Hero",
      accent: "#DC2626",
      antennaBaseY: -88,
      render(layers) {
        // Dynamic crimson cape behind body
        svgEl(
          "path",
          {
            d: "M -74 14 Q -118 62 -106 108 Q 0 118 106 108 Q 118 62 74 14 Z",
            fill: "#DC2626",
            stroke: "#991B1B",
            "stroke-width": "2.5",
          },
          layers.back
        );
        // Cobalt suit + crimson side stripes
        svgEl(
          "rect",
          { x: -100, y: 26, width: 200, height: 72, fill: "#1D4ED8" },
          layers.torsoClipped
        );
        svgEl(
          "path",
          { d: "M -96 26 L -60 26 L -74 92 L -96 92 Z", fill: "#DC2626" },
          layers.torsoClipped
        );
        svgEl(
          "path",
          { d: "M 96 26 L 60 26 L 74 92 L 96 92 Z", fill: "#DC2626" },
          layers.torsoClipped
        );
        // Golden utility belt & lightning chest medallion
        svgEl(
          "path",
          {
            d: "M -84 64 L 0 72 L 84 64 L 84 73 L 0 81 L -84 73 Z",
            fill: "#F59E0B",
          },
          layers.torsoFront
        );
        svgEl(
          "circle",
          {
            cx: 0,
            cy: 45,
            r: 13.5,
            fill: "#F59E0B",
            stroke: "#FEF08A",
            "stroke-width": "2.2",
          },
          layers.torsoFront
        );
        svgEl(
          "path",
          {
            d: "M 2 35 L -6 46 L 0 46 L -3 55 L 7 43 L 1 43 Z",
            fill: "#DC2626",
          },
          layers.torsoFront
        );
        // Crimson & gold gauntlets
        svgEl("rect", { x: -13.5, y: 12, width: 27, height: 22, rx: 7, fill: "#DC2626" }, layers.armL);
        svgEl("rect", { x: -14, y: 10, width: 28, height: 5, rx: 2.5, fill: "#FBBF24" }, layers.armL);
        svgEl("rect", { x: -13.5, y: 12, width: 27, height: 22, rx: 7, fill: "#DC2626" }, layers.armR);
        svgEl("rect", { x: -14, y: 10, width: 28, height: 5, rx: 2.5, fill: "#FBBF24" }, layers.armR);
        // Golden V-crest headband below antenna
        svgEl(
          "path",
          {
            d: "M -58 -68 Q 0 -76 58 -68",
            fill: "none",
            stroke: "#F59E0B",
            "stroke-width": "6",
            "stroke-linecap": "round",
          },
          layers.head
        );
        svgEl(
          "path",
          {
            d: "M -14 -72 L 0 -86 L 14 -72 L 0 -64 Z",
            fill: "#FBBF24",
            stroke: "#FEF08A",
            "stroke-width": "1.8",
          },
          layers.head
        );
      },
    },
    {
      id: "dapper",
      label: "Dapper Tux",
      accent: "#E11D48",
      antennaBaseY: -116,
      render(layers) {
        // Charcoal tuxedo jacket + crisp white pleated shirt V
        svgEl(
          "rect",
          { x: -100, y: 26, width: 200, height: 72, fill: "#0F172A" },
          layers.torsoClipped
        );
        svgEl(
          "path",
          { d: "M -28 26 L 28 26 L 0 76 Z", fill: "#F8FAFC" },
          layers.torsoClipped
        );
        svgEl(
          "path",
          {
            d: "M -36 26 L -20 26 L 0 76 L -24 54 Z",
            fill: "#334155",
          },
          layers.torsoClipped
        );
        svgEl(
          "path",
          {
            d: "M 36 26 L 20 26 L 0 76 L 24 54 Z",
            fill: "#334155",
          },
          layers.torsoClipped
        );
        svgEl("circle", { cx: 0, cy: 50, r: 2.3, fill: "#F59E0B" }, layers.torsoClipped);
        svgEl("circle", { cx: 0, cy: 61, r: 2.3, fill: "#F59E0B" }, layers.torsoClipped);
        // Crimson pocket square
        svgEl(
          "path",
          { d: "M 34 52 L 42 43 L 49 52 Z", fill: "#E11D48" },
          layers.torsoClipped
        );
        // Plump crimson silk bow tie
        svgEl(
          "path",
          {
            d: "M -18 26 L 0 33 L -18 40 C -22 36 -22 30 -18 26 Z",
            fill: "#E11D48",
            stroke: "#9F1239",
            "stroke-width": "1.4",
          },
          layers.torsoFront
        );
        svgEl(
          "path",
          {
            d: "M 18 26 L 0 33 L 18 40 C 22 36 22 30 18 26 Z",
            fill: "#E11D48",
            stroke: "#9F1239",
            "stroke-width": "1.4",
          },
          layers.torsoFront
        );
        svgEl(
          "rect",
          { x: -4.5, y: 29, width: 9, height: 8, rx: 3, fill: "#FB7185" },
          layers.torsoFront
        );
        // Tuxedo cuffs
        svgEl("rect", { x: -13.5, y: 8, width: 27, height: 22, rx: 6, fill: "#0F172A" }, layers.armL);
        svgEl("rect", { x: -12, y: 26, width: 24, height: 5, rx: 2, fill: "#F8FAFC" }, layers.armL);
        svgEl("rect", { x: -13.5, y: 8, width: 27, height: 22, rx: 6, fill: "#0F172A" }, layers.armR);
        svgEl("rect", { x: -12, y: 26, width: 24, height: 5, rx: 2, fill: "#F8FAFC" }, layers.armR);
        // Classic midnight top hat with crimson ribbon & brass antenna grommet
        svgEl(
          "ellipse",
          {
            cx: 0,
            cy: -77,
            rx: 64,
            ry: 10,
            fill: "#0F172A",
            stroke: "#334155",
            "stroke-width": "2",
          },
          layers.head
        );
        svgEl(
          "rect",
          {
            x: -36,
            y: -116,
            width: 72,
            height: 40,
            rx: 6,
            fill: "#1E293B",
            stroke: "#334155",
            "stroke-width": "2",
          },
          layers.head
        );
        svgEl(
          "rect",
          { x: -36, y: -88, width: 72, height: 8.5, fill: "#E11D48" },
          layers.head
        );
        svgEl(
          "ellipse",
          {
            cx: 0,
            cy: -116,
            rx: 9,
            ry: 3.8,
            fill: "#B45309",
            stroke: "#FDE68A",
            "stroke-width": "1.6",
          },
          layers.head
        );
      },
    },
  ];

  const EXPRESSION_MAP = Object.create(null);
  EXPRESSIONS.forEach((e) => {
    EXPRESSION_MAP[e.id] = e;
  });

  const OUTFIT_MAP = Object.create(null);
  OUTFITS.forEach((o) => {
    OUTFIT_MAP[o.id] = o;
  });

  /**
   * Creates an interactive SVG Robot Mascot ("ORBI") inside containerEl.
   */
  function createRobotMascot(containerEl, options = {}) {
    if (!containerEl) {
      throw new Error("createRobotMascot requires a valid container element.");
    }

    const uid = "orbi-" + ++instanceCounter;
    const listeners = { change: [] };

    const state = {
      expression: options.expression || "idle",
      outfit: options.outfit || "classic",
      isDancing: Boolean(options.dancing),
      stiffnessScale: 1.0,
      bounceScale: 1.0,
      antennaBaseY: -88,
      spinAngle: 0,
      spinVel: 0,
      flareTimer: 0,
      boopTimer: 0,
      boopSavedExpr: null,
      nextBlinkAt: 2.2,
      blinkProgress: 0,
      isBlinking: false,
      pointerDragging: false,
      dragMoved: false,
      dragStartClient: { x: 0, y: 0 },
      dragOriginTarget: { x: 0, y: 0 },
      pointerInStage: false,
      destroyed: false,
    };

    // Spring physics channels
    const springs = {
      posX: new Spring(0, 180, 13),
      posY: new Spring(0, 180, 13),
      scaleX: new Spring(1, 280, 15),
      scaleY: new Spring(1, 280, 15),
      tilt: new Spring(0, 160, 11),
      lookX: new Spring(0, 220, 18),
      lookY: new Spring(0, 220, 18),
      antennaX: new Spring(0, 105, 5.8),
      antennaY: new Spring(0, 140, 8),
      armL: new Spring(14, 170, 11),
      armR: new Spring(-14, 170, 11),
      footLY: new Spring(0, 190, 13),
      footRY: new Spring(0, 190, 13),
      capeSway: new Spring(0, 110, 7),
    };

    // Build SVG DOM structure strictly with createElementNS
    clearEl(containerEl);
    const svg = svgEl(
      "svg",
      {
        viewBox: "0 0 420 430",
        width: "100%",
        height: "100%",
        role: "img",
        "aria-label": "Interactive superellipse robot mascot with glowing eyes and orange antenna light",
        style: "display:block;user-select:none;-webkit-user-select:none;touch-action:none;overflow:visible;",
      },
      containerEl
    );

    const defs = svgEl("defs", null, svg);

    // Gradients
    const bodyGrad = svgEl("linearGradient", { id: uid + "-body-grad", x1: "18%", y1: "8%", x2: "85%", y2: "95%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "#FFFFFF" }, bodyGrad);
    svgEl("stop", { offset: "54%", "stop-color": "#F1F5F9" }, bodyGrad);
    svgEl("stop", { offset: "100%", "stop-color": "#CBD5E1" }, bodyGrad);

    const visorGrad = svgEl("linearGradient", { id: uid + "-visor-grad", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "#040711" }, visorGrad);
    svgEl("stop", { offset: "60%", "stop-color": "#0B1222" }, visorGrad);
    svgEl("stop", { offset: "100%", "stop-color": "#151F38" }, visorGrad);

    const bezelGrad = svgEl("linearGradient", { id: uid + "-bezel-grad", x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "#475569" }, bezelGrad);
    svgEl("stop", { offset: "100%", "stop-color": "#0F172A" }, bezelGrad);

    const metalGrad = svgEl("linearGradient", { id: uid + "-metal-grad", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "#CBD5E1" }, metalGrad);
    svgEl("stop", { offset: "50%", "stop-color": "#F8FAFC" }, metalGrad);
    svgEl("stop", { offset: "100%", "stop-color": "#64748B" }, metalGrad);

    const antennaCore = svgEl("radialGradient", { id: uid + "-antenna-core", cx: "38%", cy: "35%", r: "65%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "#FFFBEB" }, antennaCore);
    svgEl("stop", { offset: "38%", "stop-color": "#FB923C" }, antennaCore);
    svgEl("stop", { offset: "100%", "stop-color": "#EA580C" }, antennaCore);

    const antennaHalo = svgEl("radialGradient", { id: uid + "-antenna-halo", cx: "50%", cy: "50%", r: "50%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "#FF7A00", "stop-opacity": "0.85" }, antennaHalo);
    svgEl("stop", { offset: "55%", "stop-color": "#F97316", "stop-opacity": "0.35" }, antennaHalo);
    svgEl("stop", { offset: "100%", "stop-color": "#EA580C", "stop-opacity": "0" }, antennaHalo);

    const stageGlow = svgEl("radialGradient", { id: uid + "-stage-glow", cx: "50%", cy: "50%", r: "50%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": "#38BDF8", "stop-opacity": "0.14" }, stageGlow);
    svgEl("stop", { offset: "60%", "stop-color": "#F97316", "stop-opacity": "0.06" }, stageGlow);
    svgEl("stop", { offset: "100%", "stop-color": "#0F172A", "stop-opacity": "0" }, stageGlow);

    // Filters
    const eyeGlow = svgEl("filter", { id: uid + "-eye-glow", x: "-45%", y: "-45%", width: "190%", height: "190%" }, defs);
    svgEl("feGaussianBlur", { stdDeviation: "3.1", result: "blur" }, eyeGlow);
    const eyeMerge = svgEl("feMerge", null, eyeGlow);
    svgEl("feMergeNode", { in: "blur" }, eyeMerge);
    svgEl("feMergeNode", { in: "SourceGraphic" }, eyeMerge);

    const orangeBloom = svgEl("filter", { id: uid + "-orange-bloom", x: "-80%", y: "-80%", width: "260%", height: "260%" }, defs);
    svgEl("feGaussianBlur", { stdDeviation: "5.2", result: "blur" }, orangeBloom);
    const orangeMerge = svgEl("feMerge", null, orangeBloom);
    svgEl("feMergeNode", { in: "blur" }, orangeMerge);
    svgEl("feMergeNode", { in: "SourceGraphic" }, orangeMerge);

    // ClipPaths
    const bodySuperPath = superellipsePath(0, 0, 94, 88, 3.8, 96, 0.96);
    const visorOuterPath = superellipsePath(0, -12, 70, 44, 3.6, 80);
    const visorInnerPath = superellipsePath(0, -12, 66, 40, 3.6, 80);

    const bodyClip = svgEl("clipPath", { id: uid + "-body-clip" }, defs);
    svgEl("path", { d: bodySuperPath }, bodyClip);

    const visorClip = svgEl("clipPath", { id: uid + "-visor-clip" }, defs);
    svgEl("path", { d: visorInnerPath }, visorClip);

    // Layer 1: Ambient stage glow
    svgEl("circle", { cx: 210, cy: 230, r: 165, fill: `url(#${uid}-stage-glow)` }, svg);

    // Layer 2: Ground shadow
    const groundShadow = svgEl(
      "ellipse",
      { cx: 210, cy: 368, rx: 72, ry: 12, fill: "rgba(2, 6, 23, 0.45)" },
      svg
    );

    // Layer 3: Background FX
    const fxBack = svgEl("g", { id: uid + "-fx-back" }, svg);

    // Layer 4: Feet Group (independent spring follow)
    const feetGroup = svgEl("g", { transform: "translate(210, 250)" }, svg);
    const footLeft = svgEl("g", { transform: "translate(-40, 92)" }, feetGroup);
    const footRight = svgEl("g", { transform: "translate(40, 92)" }, feetGroup);
    [footLeft, footRight].forEach((foot) => {
      svgEl(
        "path",
        {
          d: superellipsePath(0, 0, 22, 12, 3.5, 48),
          fill: "#1E293B",
          stroke: "#475569",
          "stroke-width": "2",
        },
        foot
      );
      svgEl(
        "rect",
        { x: -13, y: 5, width: 26, height: 3.5, rx: 1.7, fill: "#FB923C", opacity: "0.9" },
        foot
      );
    });

    // Layer 5: Main Robot Rig
    const botRig = svgEl(
      "g",
      { id: uid + "-bot-rig", transform: "translate(210, 250)", style: "cursor:grab;" },
      svg
    );

    // 5a. Back Outfit Layer (capes, jetpack)
    const outfitBack = svgEl("g", null, botRig);

    // 5b. Superellipse Ear Pods
    const earsGroup = svgEl("g", null, botRig);
    [-96, 96].forEach((ex) => {
      const ear = svgEl("g", { transform: `translate(${ex}, -10)` }, earsGroup);
      svgEl(
        "path",
        {
          d: superellipsePath(0, 0, 10.5, 22, 3.4, 48),
          fill: `url(#${uid}-metal-grad)`,
          stroke: "#475569",
          "stroke-width": "2",
        },
        ear
      );
      svgEl(
        "rect",
        { x: ex < 0 ? -4 : 1, y: -9, width: 3, height: 18, rx: 1.5, fill: "#FB923C" },
        ear
      );
    });

    // 5c. Main Superellipse Body Shell
    const bodyShell = svgEl("g", null, botRig);
    svgEl(
      "path",
      {
        d: bodySuperPath,
        fill: `url(#${uid}-body-grad)`,
        stroke: "#94A3B8",
        "stroke-width": "2",
      },
      bodyShell
    );
    // Soft glossy highlight on upper-left cheek
    svgEl(
      "path",
      {
        d: "M -74 -48 Q -66 -74 -34 -78",
        fill: "none",
        stroke: "#FFFFFF",
        "stroke-width": "5",
        "stroke-linecap": "round",
        opacity: "0.8",
      },
      bodyShell
    );
    // Subtle chest core emblem on default chassis
    svgEl(
      "rect",
      {
        x: -16,
        y: 50,
        width: 32,
        height: 11,
        rx: 5.5,
        fill: "#E2E8F0",
        stroke: "#CBD5E1",
        "stroke-width": "1.2",
      },
      bodyShell
    );
    const bellyLed = svgEl(
      "circle",
      { cx: 0, cy: 55.5, r: 3.2, fill: "#FB923C" },
      bodyShell
    );

    // 5d. Clipped Torso Outfit Layer
    const outfitTorsoClipped = svgEl(
      "g",
      { "clip-path": `url(#${uid}-body-clip)` },
      botRig
    );

    // 5e. Body Contour Overlay for crisp glossy edge
    svgEl(
      "path",
      {
        d: bodySuperPath,
        fill: "none",
        stroke: "rgba(255,255,255,0.5)",
        "stroke-width": "1.5",
      },
      botRig
    );

    // 5f. Front Unclipped Torso Details
    const outfitTorsoFront = svgEl("g", null, botRig);

    // 5g. Black Visor Group
    const visorGroup = svgEl("g", { style: "cursor:pointer;" }, botRig);
    svgEl("path", { d: visorOuterPath, fill: `url(#${uid}-bezel-grad)` }, visorGroup);
    svgEl("path", { d: visorInnerPath, fill: `url(#${uid}-visor-grad)` }, visorGroup);

    const visorScreen = svgEl(
      "g",
      { "clip-path": `url(#${uid}-visor-clip)` },
      visorGroup
    );
    const visorBlush = svgEl("g", { opacity: "0.22" }, visorScreen);
    svgEl("ellipse", { cx: -42, cy: 10, rx: 11, ry: 5.5, fill: "#FB7185" }, visorBlush);
    svgEl("ellipse", { cx: 42, cy: 10, rx: 11, ry: 5.5, fill: "#FB7185" }, visorBlush);

    const eyesRig = svgEl("g", null, visorScreen);
    const eyeLeft = svgEl(
      "g",
      { transform: "translate(-26, -13)", filter: `url(#${uid}-eye-glow)` },
      eyesRig
    );
    const eyeRight = svgEl(
      "g",
      { transform: "translate(26, -13)", filter: `url(#${uid}-eye-glow)` },
      eyesRig
    );
    const visorExtras = svgEl("g", { transform: "translate(0, -13)" }, eyesRig);

    // Glossy visor glass specular arc
    svgEl(
      "path",
      {
        d: "M -52 -34 C -32 -47 16 -49 44 -39",
        fill: "none",
        stroke: "rgba(255, 255, 255, 0.24)",
        "stroke-width": "4.5",
        "stroke-linecap": "round",
      },
      visorGroup
    );
    svgEl(
      "path",
      {
        d: visorInnerPath,
        fill: "none",
        stroke: "rgba(148, 163, 184, 0.28)",
        "stroke-width": "1.2",
      },
      visorGroup
    );

    // 5h. Arms Group
    const armsGroup = svgEl("g", null, botRig);
    const armLeft = svgEl("g", { transform: "translate(-88, 6) rotate(14)" }, armsGroup);
    const armRight = svgEl("g", { transform: "translate(88, 6) rotate(-14)" }, armsGroup);

    svgEl(
      "path",
      {
        d: superellipsePath(0, 22, 13, 25, 3.5, 48),
        fill: `url(#${uid}-body-grad)`,
        stroke: "#94A3B8",
        "stroke-width": "2",
      },
      armLeft
    );
    svgEl(
      "path",
      {
        d: superellipsePath(0, 22, 13, 25, 3.5, 48),
        fill: `url(#${uid}-body-grad)`,
        stroke: "#94A3B8",
        "stroke-width": "2",
      },
      armRight
    );
    const armLeftOutfit = svgEl("g", null, armLeft);
    const armRightOutfit = svgEl("g", null, armRight);

    // 5i. Head Accessories Layer
    const outfitHead = svgEl("g", null, botRig);

    // 5j. Orange Antenna Light Group (mounted AFTER outfitHead so it is never covered!)
    const antennaGroup = svgEl("g", null, botRig);
    const antennaSocket = svgEl(
      "ellipse",
      {
        cx: 0,
        cy: -88,
        rx: 11,
        ry: 4.5,
        fill: "#475569",
        stroke: "#CBD5E1",
        "stroke-width": "1.8",
      },
      antennaGroup
    );
    const antennaStem = svgEl(
      "path",
      {
        d: "M 0 -88 Q 0 -114 0 -138",
        fill: "none",
        stroke: `url(#${uid}-metal-grad)`,
        "stroke-width": "5",
        "stroke-linecap": "round",
      },
      antennaGroup
    );
    const antennaBulbGroup = svgEl("g", { transform: "translate(0, -140)" }, antennaGroup);
    const antennaHaloEl = svgEl(
      "circle",
      { cx: 0, cy: 0, r: 25, fill: `url(#${uid}-antenna-halo)` },
      antennaBulbGroup
    );
    const antennaCoreEl = svgEl(
      "circle",
      {
        cx: 0,
        cy: 0,
        r: 10.5,
        fill: `url(#${uid}-antenna-core)`,
        filter: `url(#${uid}-orange-bloom)`,
      },
      antennaBulbGroup
    );
    svgEl(
      "ellipse",
      { cx: -3.2, cy: -3.3, rx: 3.4, ry: 2.1, fill: "#FFFFFF", opacity: "0.92" },
      antennaBulbGroup
    );
    const antennaHit = svgEl(
      "circle",
      { cx: 0, cy: 0, r: 23, fill: "transparent", style: "cursor:pointer;" },
      antennaBulbGroup
    );

    // 5k. Front Floating Expression FX
    const fxFront = svgEl("g", null, botRig);
    const fxState = { type: null, nodes: [] };

    function rebuildFx(type) {
      clearEl(fxFront);
      clearEl(fxBack);
      fxState.type = type;
      fxState.nodes = [];
      if (!type) return;

      if (type === "zzz") {
        ["Z", "z", "z"].forEach((ch, idx) => {
          const el = svgEl(
            "text",
            {
              x: 56 + idx * 14,
              y: -74 - idx * 16,
              fill: "#7DD3FC",
              "font-size": String(18 - idx * 3),
              "font-weight": "800",
              "font-family": "system-ui, sans-serif",
              opacity: "0.85",
            },
            fxFront
          );
          el.textContent = ch;
          fxState.nodes.push({ el, baseX: 56 + idx * 14, baseY: -74 - idx * 16, phase: idx * 1.1 });
        });
      } else if (type === "hearts") {
        const d =
          "M 0 6 C -1 5 -7 1 -7 -2.5 C -7 -5.2 -4.8 -6.8 -2.5 -6.8 C -1 -6.8 0 -5.8 0 -4.8 C 0 -5.8 1 -6.8 2.5 -6.8 C 4.8 -6.8 7 -5.2 7 -2.5 C 7 1 1 5 0 6 Z";
        [
          { x: -78, y: -64, p: 0 },
          { x: 76, y: -74, p: 1.6 },
          { x: 56, y: -98, p: 3.1 },
        ].forEach((cfg) => {
          const el = svgEl("path", { d, fill: "#FB7185" }, fxFront);
          fxState.nodes.push({ el, baseX: cfg.x, baseY: cfg.y, phase: cfg.p });
        });
      } else if (type === "sparkles") {
        [
          { x: -82, y: -68, s: 8, p: 0 },
          { x: 84, y: -62, s: 7.5, p: 1.2 },
          { x: -64, y: -102, s: 5.5, p: 2.4 },
          { x: 64, y: -104, s: 6.5, p: 3.4 },
        ].forEach((cfg) => {
          const el = svgEl(
            "path",
            { d: starPath(0, 0, cfg.s, cfg.s * 0.36, 4), fill: "#7DD3FC" },
            fxFront
          );
          fxState.nodes.push({ el, baseX: cfg.x, baseY: cfg.y, phase: cfg.p });
        });
      } else if (type === "question") {
        const el = svgEl(
          "text",
          {
            x: 78,
            y: -74,
            fill: "#38BDF8",
            "font-size": "24",
            "font-weight": "900",
            "font-family": "system-ui, sans-serif",
          },
          fxFront
        );
        el.textContent = "?";
        fxState.nodes.push({ el, baseX: 78, baseY: -74, phase: 0 });
      } else if (type === "exclaim") {
        const el = svgEl(
          "text",
          {
            x: 76,
            y: -78,
            fill: "#FB923C",
            "font-size": "24",
            "font-weight": "900",
            "font-family": "system-ui, sans-serif",
          },
          fxFront
        );
        el.textContent = "!";
        fxState.nodes.push({ el, baseX: 76, baseY: -78, phase: 0 });
      } else if (type === "steam") {
        [-74, 74].forEach((sx, idx) => {
          const el = svgEl(
            "circle",
            { cx: sx, cy: -74, r: 7, fill: "#FCA5A5", opacity: "0.8" },
            fxFront
          );
          fxState.nodes.push({ el, baseX: sx, baseY: -74, phase: idx * 1.5 });
        });
      } else if (type === "stars") {
        [0, 2.1, 4.2].forEach((p) => {
          const el = svgEl(
            "path",
            { d: starPath(0, 0, 6.5, 2.4, 5), fill: "#FBBF24" },
            fxFront
          );
          fxState.nodes.push({ el, baseX: 0, baseY: -102, phase: p });
        });
      } else if (type === "aura") {
        const el = svgEl(
          "ellipse",
          {
            cx: 210,
            cy: 245,
            rx: 126,
            ry: 118,
            fill: "none",
            stroke: "#2DD4BF",
            "stroke-width": "2.2",
            "stroke-dasharray": "6 8",
            opacity: "0.45",
          },
          fxBack
        );
        fxState.nodes.push({ el, baseX: 210, baseY: 245, phase: 0 });
      }
    }

    function applyExpression(id, skipImpulse = false) {
      const expr = EXPRESSION_MAP[id] || EXPRESSION_MAP.idle;
      state.expression = expr.id;
      clearEl(eyeLeft);
      clearEl(eyeRight);
      clearEl(visorExtras);

      expr.renderEyes(eyeLeft, eyeRight, visorExtras, state);
      visorBlush.setAttribute("opacity", String(expr.blushOpacity));
      bellyLed.setAttribute("fill", expr.id === "zen" ? "#2DD4BF" : expr.id === "love" ? "#FB7185" : "#FB923C");

      springs.tilt.target = expr.pose.tilt;
      springs.posY.target = expr.pose.y;
      springs.armL.target = expr.pose.armL;
      springs.armR.target = expr.pose.armR;

      rebuildFx(expr.fxType);

      if (!skipImpulse) {
        springs.scaleX.impulse(1.8);
        springs.scaleY.impulse(-1.8);
        springs.antennaX.impulse((Math.random() > 0.5 ? 1 : -1) * 160);
        if (expr.id === "surprised" || expr.id === "excited") {
          springs.posY.impulse(-240);
        }
      }
      emitChange();
    }

    function applyOutfit(id, skipImpulse = false) {
      const outfit = OUTFIT_MAP[id] || OUTFIT_MAP.classic;
      state.outfit = outfit.id;
      state.antennaBaseY = outfit.antennaBaseY;

      clearEl(outfitBack);
      clearEl(outfitTorsoClipped);
      clearEl(outfitTorsoFront);
      clearEl(outfitHead);
      clearEl(armLeftOutfit);
      clearEl(armRightOutfit);

      outfit.render({
        back: outfitBack,
        torsoClipped: outfitTorsoClipped,
        torsoFront: outfitTorsoFront,
        head: outfitHead,
        armL: armLeftOutfit,
        armR: armRightOutfit,
      });

      // Keep base antenna socket hidden when hat provides its own top grommet
      antennaSocket.setAttribute("opacity", outfit.antennaBaseY < -95 ? "0" : "1");

      if (!skipImpulse) {
        springs.scaleX.impulse(2.1);
        springs.scaleY.impulse(-2.1);
        springs.posY.impulse(-140);
        springs.antennaX.impulse(140);
      }
      emitChange();
    }

    function emitChange() {
      const snapshot = getState();
      listeners.change.forEach((cb) => {
        try {
          cb(snapshot);
        } catch (_) {}
      });
    }

    function getState() {
      return {
        expression: state.expression,
        expressionLabel: (EXPRESSION_MAP[state.expression] || EXPRESSION_MAP.idle).label,
        outfit: state.outfit,
        outfitLabel: (OUTFIT_MAP[state.outfit] || OUTFIT_MAP.classic).label,
        dancing: state.isDancing,
        stiffnessScale: state.stiffnessScale,
        bounceScale: state.bounceScale,
      };
    }

    function jump() {
      springs.posY.impulse(-470);
      springs.scaleX.impulse(-2.4);
      springs.scaleY.impulse(2.8);
      springs.antennaY.impulse(160);
      springs.antennaX.impulse((Math.random() > 0.5 ? 1 : -1) * 210);
      springs.armL.impulse(260);
      springs.armR.impulse(-260);
    }

    function boop() {
      springs.scaleX.impulse(3.2);
      springs.scaleY.impulse(-3.0);
      springs.posY.impulse(130);
      springs.antennaX.impulse((Math.random() > 0.5 ? 1 : -1) * 240);
      state.flareTimer = 0.45;
      if (state.expression === "idle") {
        state.boopSavedExpr = "idle";
        state.boopTimer = 0.85;
        applyExpression("happy", true);
      }
    }

    function pluckAntenna() {
      const dir = Math.random() > 0.5 ? 1 : -1;
      springs.antennaX.impulse(dir * 520);
      springs.antennaY.impulse(-140);
      springs.tilt.impulse(dir * 75);
      springs.posY.impulse(-110);
      state.flareTimer = 0.55;
    }

    function spin() {
      state.spinVel = 780;
      springs.posY.impulse(-260);
      springs.scaleX.impulse(-1.4);
      springs.scaleY.impulse(1.6);
      springs.antennaX.impulse(280);
    }

    function setDancing(flag) {
      state.isDancing = Boolean(flag);
      if (state.isDancing) {
        springs.posY.impulse(-180);
      } else {
        const expr = EXPRESSION_MAP[state.expression] || EXPRESSION_MAP.idle;
        springs.posX.target = 0;
        springs.posY.target = expr.pose.y;
        springs.tilt.target = expr.pose.tilt;
        springs.armL.target = expr.pose.armL;
        springs.armR.target = expr.pose.armR;
      }
      emitChange();
    }

    function setSpringPhysics({ stiffnessScale, bounceScale }) {
      if (typeof stiffnessScale === "number") {
        state.stiffnessScale = clamp(stiffnessScale, 0.45, 2.2);
      }
      if (typeof bounceScale === "number") {
        state.bounceScale = clamp(bounceScale, 0.45, 2.2);
      }
      const dampScale = 1 / state.bounceScale;
      for (const key in springs) {
        springs[key].stiffnessScale = state.stiffnessScale;
        springs[key].dampingScale = dampScale;
      }
      emitChange();
    }

    // Pointer Interaction Handlers
    function svgPointFromClient(clientX, clientY) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: 210, y: 250 };
      return {
        x: ((clientX - rect.left) / rect.width) * 420,
        y: ((clientY - rect.top) / rect.height) * 430,
      };
    }

    function onPointerMove(e) {
      if (state.destroyed) return;
      const pt = svgPointFromClient(e.clientX, e.clientY);
      if (state.pointerDragging) {
        const dx = pt.x - state.dragStartClient.x;
        const dy = pt.y - state.dragStartClient.y;
        if (Math.hypot(dx, dy) > 4) {
          state.dragMoved = true;
        }
        springs.posX.target = clamp(state.dragOriginTarget.x + dx, -92, 92);
        springs.posY.target = clamp(state.dragOriginTarget.y + dy, -74, 58);
        springs.tilt.target = clamp((springs.posX.target - springs.posX.x) * 0.35, -18, 18);
      }

      const relX = clamp((pt.x - (210 + springs.posX.x)) / 150, -1, 1);
      const relY = clamp((pt.y - (238 + springs.posY.x)) / 150, -1, 1);
      springs.lookX.target = relX * 13;
      springs.lookY.target = relY * 9;
      state.pointerInStage = true;
    }

    function onWindowPointerMove(e) {
      if (!state.pointerInStage && !state.pointerDragging) {
        const rect = svg.getBoundingClientRect();
        if (rect.width && rect.height) {
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.55;
          springs.lookX.target = clamp((e.clientX - cx) / 360, -1, 1) * 10;
          springs.lookY.target = clamp((e.clientY - cy) / 360, -1, 1) * 7;
        }
      } else if (state.pointerDragging) {
        onPointerMove(e);
      }
    }

    function onPointerLeave() {
      state.pointerInStage = false;
      if (!state.pointerDragging) {
        springs.lookX.target = 0;
        springs.lookY.target = 0;
      }
    }

    function onRigPointerDown(e) {
      if (e.target === antennaHit) return;
      e.preventDefault();
      state.pointerDragging = true;
      state.dragMoved = false;
      state.dragStartClient = svgPointFromClient(e.clientX, e.clientY);
      state.dragOriginTarget = { x: springs.posX.target, y: springs.posY.target };
      botRig.style.cursor = "grabbing";
    }

    function onWindowPointerUp() {
      if (!state.pointerDragging) return;
      state.pointerDragging = false;
      botRig.style.cursor = "grab";
      const expr = EXPRESSION_MAP[state.expression] || EXPRESSION_MAP.idle;
      springs.posX.target = 0;
      springs.posY.target = expr.pose.y;
      springs.tilt.target = expr.pose.tilt;
      if (state.dragMoved) {
        springs.scaleX.impulse(1.6);
        springs.scaleY.impulse(-1.6);
      }
    }

    function onVisorClick(e) {
      e.stopPropagation();
      if (!state.dragMoved) {
        boop();
      }
    }

    function onAntennaDown(e) {
      e.stopPropagation();
      e.preventDefault();
      pluckAntenna();
    }

    svg.addEventListener("pointermove", onPointerMove);
    svg.addEventListener("pointerleave", onPointerLeave);
    botRig.addEventListener("pointerdown", onRigPointerDown);
    visorGroup.addEventListener("click", onVisorClick);
    antennaHit.addEventListener("pointerdown", onAntennaDown);
    global.addEventListener("pointermove", onWindowPointerMove);
    global.addEventListener("pointerup", onWindowPointerUp);

    // Main Physics & Animation Loop
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    function tick(now) {
      if (state.destroyed) return;
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;
      elapsed += dt;

      const expr = EXPRESSION_MAP[state.expression] || EXPRESSION_MAP.idle;

      // Temporary boop smile revert
      if (state.boopTimer > 0) {
        state.boopTimer -= dt;
        if (state.boopTimer <= 0 && state.boopSavedExpr) {
          const prev = state.boopSavedExpr;
          state.boopSavedExpr = null;
          applyExpression(prev, true);
        }
      }

      if (state.flareTimer > 0) {
        state.flareTimer = Math.max(0, state.flareTimer - dt);
      }

      // Natural blinking
      if (expr.allowBlink) {
        if (!state.isBlinking) {
          state.nextBlinkAt -= dt;
          if (state.nextBlinkAt <= 0) {
            state.isBlinking = true;
            state.blinkProgress = 0;
          }
        } else {
          state.blinkProgress += dt * 7.2;
          if (state.blinkProgress >= 1) {
            state.isBlinking = false;
            state.blinkProgress = 0;
            state.nextBlinkAt = 2.0 + Math.random() * 2.8;
          }
        }
      } else {
        state.isBlinking = false;
        state.blinkProgress = 0;
      }

      const blinkWave = state.isBlinking ? Math.sin(state.blinkProgress * Math.PI) : 0;
      const blinkScale = clamp(1 - blinkWave * 0.92, 0.08, 1);

      // Dance vs. Calm idle wave targets
      let idleBob = Math.sin(elapsed * 2.3) * 4.5;
      let danceX = 0;
      let danceTilt = 0;
      let armWaveL = 0;
      let armWaveR = 0;
      let footOffsetL = 0;
      let footOffsetR = 0;

      if (state.isDancing && !state.pointerDragging) {
        const beat = elapsed * 6.4;
        idleBob = -Math.abs(Math.sin(beat)) * 16;
        danceX = Math.sin(beat * 0.5) * 14;
        danceTilt = Math.sin(beat * 0.5) * 9;
        armWaveL = Math.sin(beat) * 32 + 24;
        armWaveR = Math.sin(beat) * 32 - 24;
        footOffsetL = Math.max(0, Math.sin(beat)) * -10;
        footOffsetR = Math.max(0, -Math.sin(beat)) * -10;
        springs.posX.target = danceX;
        springs.posY.target = expr.pose.y + idleBob;
        springs.tilt.target = expr.pose.tilt + danceTilt;
        springs.armL.target = expr.pose.armL + armWaveL;
        springs.armR.target = expr.pose.armR + armWaveR;
      } else if (!state.pointerDragging) {
        if (expr.id === "laughing") {
          idleBob = Math.sin(elapsed * 15) * 3.5;
        } else if (expr.id === "angry") {
          danceX = Math.sin(elapsed * 32) * 1.4;
        } else if (expr.id === "dizzy") {
          danceX = Math.cos(elapsed * 3.2) * 7;
          idleBob = Math.sin(elapsed * 3.2) * 5;
        } else if (expr.id === "sleepy") {
          idleBob = Math.sin(elapsed * 1.3) * 3.2;
        }
        springs.posX.target = danceX;
        springs.posY.target = expr.pose.y + idleBob;
        springs.tilt.target = expr.pose.tilt;
        springs.armL.target = expr.pose.armL + Math.sin(elapsed * 2.3) * 3;
        springs.armR.target = expr.pose.armR - Math.sin(elapsed * 2.3) * 3;
      }

      // Secondary coupling: antenna inertia, feet follow, cape sway
      springs.antennaX.target = clamp(
        -springs.posX.v * 0.065 - springs.tilt.v * 0.16 + Math.sin(elapsed * 2.2) * 2.5,
        -42,
        42
      );
      springs.antennaY.target = clamp(-springs.posY.v * 0.035, -14, 16);
      springs.capeSway.target = clamp(-springs.posX.v * 0.05 + Math.sin(elapsed * 3.0) * 3, -28, 28);
      springs.footLY.target = clamp(springs.posY.x * 0.45 + footOffsetL, -24, 18);
      springs.footRY.target = clamp(springs.posY.x * 0.45 + footOffsetR, -24, 18);

      // Step all spring channels
      for (const key in springs) {
        springs[key].step(dt);
      }

      // Spin twirl decay
      if (state.spinAngle !== 0 || state.spinVel !== 0) {
        state.spinAngle += state.spinVel * dt;
        state.spinVel *= Math.pow(0.05, dt);
        if (state.spinAngle >= 360) {
          state.spinAngle %= 360;
        }
        if (Math.abs(state.spinVel) < 120 && state.spinAngle !== 0) {
          // Always finish the forward 360° spin smoothly instead of stalling at 90° or 180°
          state.spinAngle += (360 - state.spinAngle) * Math.min(1, dt * 10);
        }
        if (Math.abs(state.spinVel) < 40 && (state.spinAngle < 2 || state.spinAngle > 358)) {
          state.spinAngle = 0;
          state.spinVel = 0;
        }
      }

      // Apply transforms to rig & parts
      const px = round2(210 + springs.posX.x);
      const py = round2(250 + springs.posY.x);
      const rot = round2(springs.tilt.x + state.spinAngle);
      const sx = round2(clamp(springs.scaleX.x, 0.72, 1.32));
      const sy = round2(clamp(springs.scaleY.x, 0.72, 1.32));

      botRig.setAttribute(
        "transform",
        `translate(${px}, ${py}) rotate(${rot}) scale(${sx}, ${sy})`
      );

      // Ground shadow reacts smoothly to height
      const lift = clamp(-springs.posY.x, -40, 90);
      const shadowScale = clamp(1 - lift * 0.0045, 0.55, 1.12);
      const shadowOpacity = clamp(0.46 - lift * 0.0032, 0.14, 0.52);
      groundShadow.setAttribute("rx", String(round2(72 * shadowScale)));
      groundShadow.setAttribute("ry", String(round2(12 * shadowScale)));
      groundShadow.setAttribute("cx", String(round2(210 + springs.posX.x * 0.85)));
      groundShadow.setAttribute("fill", `rgba(2, 6, 23, ${round2(shadowOpacity)})`);

      // Feet follow
      feetGroup.setAttribute(
        "transform",
        `translate(${round2(210 + springs.posX.x * 0.75)}, 250)`
      );
      footLeft.setAttribute(
        "transform",
        `translate(-40, ${round2(92 + springs.footLY.x)}) rotate(${round2(springs.tilt.x * 0.35)})`
      );
      footRight.setAttribute(
        "transform",
        `translate(40, ${round2(92 + springs.footRY.x)}) rotate(${round2(springs.tilt.x * 0.35)})`
      );

      // Visor parallax & eye tracking + individual eye blink
      visorGroup.setAttribute(
        "transform",
        `translate(${round2(springs.lookX.x * 0.32)}, ${round2(springs.lookY.x * 0.32)})`
      );
      eyesRig.setAttribute(
        "transform",
        `translate(${round2(springs.lookX.x)}, ${round2(springs.lookY.x)})`
      );
      const blinkL = expr.allowBlink ? blinkScale : 1;
      const blinkR = expr.allowBlink === true ? blinkScale : 1;
      eyeLeft.setAttribute("transform", `translate(-26, -13) scale(1, ${round2(blinkL)})`);
      eyeRight.setAttribute("transform", `translate(26, -13) scale(1, ${round2(blinkR)})`);

      // Dizzy spirals continuous rotation
      if (expr.id === "dizzy") {
        const lSpin = eyeLeft.querySelector(".orbi-spin-left");
        const rSpin = eyeRight.querySelector(".orbi-spin-right");
        if (lSpin) lSpin.setAttribute("transform", `rotate(${round2(elapsed * 220)})`);
        if (rSpin) rSpin.setAttribute("transform", `rotate(${round2(-elapsed * 220)})`);
      }

      // Arms & Cape sway
      armLeft.setAttribute("transform", `translate(-88, 6) rotate(${round2(springs.armL.x)})`);
      armRight.setAttribute("transform", `translate(88, 6) rotate(${round2(springs.armR.x)})`);
      outfitBack.setAttribute(
        "transform",
        `skewX(${round2(springs.capeSway.x * 0.35)})`
      );

      // Flexible Spring Orange Antenna Stem & Glowing Bulb
      const baseY = state.antennaBaseY;
      const tipX = round2(springs.antennaX.x);
      const tipY = round2(baseY - 48 + springs.antennaY.x);
      const ctrlX = round2(tipX * 0.42);
      const ctrlY = round2(baseY - 24 + springs.antennaY.x * 0.35);
      antennaStem.setAttribute(
        "d",
        `M 0 ${baseY} Q ${ctrlX} ${ctrlY} ${tipX} ${tipY + 3}`
      );
      antennaBulbGroup.setAttribute("transform", `translate(${tipX}, ${tipY})`);

      // Orange antenna light glow animation
      let haloR = 24 + Math.sin(elapsed * 3.4) * 3.5;
      let haloOp = 0.78 + Math.sin(elapsed * 3.4) * 0.14;
      if (expr.antennaMode === "strobe") {
        haloR = 26 + Math.sin(elapsed * 14) * 6;
        haloOp = 0.7 + Math.sin(elapsed * 14) * 0.28;
      } else if (expr.antennaMode === "dim") {
        haloR = 17 + Math.sin(elapsed * 1.5) * 2;
        haloOp = 0.42;
      } else if (expr.antennaMode === "flare") {
        haloR = 32;
        haloOp = 0.96;
      }
      if (state.flareTimer > 0) {
        haloR += 11 * (state.flareTimer / 0.55);
        haloOp = 1;
      }
      antennaHaloEl.setAttribute("r", String(round2(haloR)));
      antennaHaloEl.setAttribute("opacity", String(round2(haloOp)));
      antennaCoreEl.setAttribute("r", String(state.flareTimer > 0 ? 11.8 : 10.5));

      // Floating FX animation
      if (fxState.nodes.length) {
        fxState.nodes.forEach((n) => {
          if (fxState.type === "zzz") {
            const cyc = (elapsed * 0.65 + n.phase) % 1;
            n.el.setAttribute("x", String(round2(n.baseX + Math.sin(elapsed * 2 + n.phase) * 5)));
            n.el.setAttribute("y", String(round2(n.baseY - cyc * 24)));
            n.el.setAttribute("opacity", String(round2(1 - cyc * 0.85)));
          } else if (fxState.type === "hearts" || fxState.type === "sparkles") {
            const bob = Math.sin(elapsed * 3.4 + n.phase) * 7;
            const sc = round2(0.85 + Math.sin(elapsed * 4.2 + n.phase) * 0.2);
            n.el.setAttribute(
              "transform",
              `translate(${n.baseX}, ${round2(n.baseY + bob)}) scale(${sc})`
            );
          } else if (fxState.type === "stars") {
            const ang = elapsed * 2.8 + n.phase;
            const ox = round2(Math.cos(ang) * 44);
            const oy = round2(-106 + Math.sin(ang) * 10);
            n.el.setAttribute("transform", `translate(${ox}, ${oy}) rotate(${round2(elapsed * 160)})`);
          } else if (fxState.type === "steam") {
            const cyc = (elapsed * 1.8 + n.phase) % 1;
            n.el.setAttribute("cy", String(round2(n.baseY - cyc * 28)));
            n.el.setAttribute("r", String(round2(4 + cyc * 6)));
            n.el.setAttribute("opacity", String(round2(0.85 * (1 - cyc))));
          } else if (fxState.type === "question" || fxState.type === "exclaim") {
            n.el.setAttribute("y", String(round2(n.baseY + Math.sin(elapsed * 4.5) * 5)));
          } else if (fxState.type === "aura") {
            n.el.setAttribute(
              "transform",
              `rotate(${round2(elapsed * 18)} 210 245)`
            );
            n.el.setAttribute("cy", String(round2(245 + springs.posY.x)));
          }
        });
      }

      rafId = global.requestAnimationFrame(tick);
    }

    // Initialize default expression & outfit, then start RAF loop
    applyOutfit(state.outfit, true);
    applyExpression(state.expression, true);
    if (typeof global.requestAnimationFrame === "function") {
      rafId = global.requestAnimationFrame(tick);
    }

    return {
      expressions: EXPRESSIONS.map(({ id, label, symbol, eyeColor }) => ({
        id,
        label,
        symbol,
        eyeColor,
      })),
      outfits: OUTFITS.map(({ id, label, accent }) => ({ id, label, accent })),
      setExpression: (id) => applyExpression(id, false),
      setOutfit: (id) => applyOutfit(id, false),
      jump,
      boop,
      pluckAntenna,
      spin,
      setDancing,
      setSpringPhysics,
      getState,
      onChange(cb) {
        if (typeof cb === "function") listeners.change.push(cb);
      },
      destroy() {
        state.destroyed = true;
        if (rafId && typeof global.cancelAnimationFrame === "function") {
          global.cancelAnimationFrame(rafId);
        }
        svg.removeEventListener("pointermove", onPointerMove);
        svg.removeEventListener("pointerleave", onPointerLeave);
        botRig.removeEventListener("pointerdown", onRigPointerDown);
        visorGroup.removeEventListener("click", onVisorClick);
        antennaHit.removeEventListener("pointerdown", onAntennaDown);
        global.removeEventListener("pointermove", onWindowPointerMove);
        global.removeEventListener("pointerup", onWindowPointerUp);
      },
      _debug: { superellipsePath },
    };
  }

  global.createRobotMascot = createRobotMascot;
  global.ORBI_META = {
    expressions: EXPRESSIONS.map(({ id, label, symbol, eyeColor }) => ({
      id,
      label,
      symbol,
      eyeColor,
    })),
    outfits: OUTFITS.map(({ id, label, accent }) => ({ id, label, accent })),
    superellipsePath,
  };
})(typeof window !== "undefined" ? window : globalThis);

/*!
 * mpi.fund - animated markets background for the landing page hero - v1.1.1
 *
 * Replaces the background video in the hero section with a backdrop drawn in code:
 * slowly scrolling price lines on the site's faint green grid, and ticker-style
 * numbers floating at different depths: small, soft and slow in the distance, larger,
 * sharp and faster up close, passing behind and in front of the chart. Two extras are
 * built in but switched off: HUF and EUR yield curves, and price tags at the highs and
 * lows of the green line with a last-price label (see OPTIONS to switch them on).
 * Plain JavaScript with no libraries, no network requests, no images and no video.
 *
 * All lines and numbers are invented and generated on the fly; they are not market
 * data, and no number is labelled with an instrument, so none can be read as a quote
 * or as fund performance.
 *
 * Written for mpi.fund (Marketprog Asset Management Zrt.), November 2026.
 * Contains no third-party code: free to use, change and host.
 *
 * -----------------------------------------------------------------------------------
 * HOW TO ADD IT
 * -----------------------------------------------------------------------------------
 *
 * 1. In the hero <section>, replace the <video> element and the dark overlay above it
 *    (the div with bg-black/45) with this one element:
 *
 *      <canvas data-mpi-hero-bg aria-hidden="true" class="absolute inset-0 h-full w-full"></canvas>
 *
 *    The section is already "relative overflow-hidden", so the canvas fills it, and the
 *    text container after it is "relative", so the text stays on top.
 *    Also add bg-neutral-950 to the section: the hero is then dark from the very first
 *    paint, and the text stays readable even if JavaScript is switched off.
 *
 * 2. Load this file once on the page:
 *
 *      <script src="/js/mpi-hero-background.js" defer></script>
 *
 *    Every <canvas data-mpi-hero-bg> then starts by itself, including one that a
 *    framework (React, Vue, Next.js, Nuxt and so on) renders later, and stops by itself
 *    when it is removed from the page.
 *
 * The script gives the canvas its own background (the dark base, the two soft green
 * glows of the site's mesh background, and a dark gradient behind the headline that
 * keeps the text readable) and draws the moving parts on top. No extra CSS is needed.
 *
 * -----------------------------------------------------------------------------------
 * OPTIONS (optional data attributes on the canvas)
 * -----------------------------------------------------------------------------------
 *
 *   Each line shows the default, so the canvas needs none of these attributes.
 *
 *   data-speed="1"       0 = still, 1 = normal, 2 = twice as fast (up to 3)
 *   data-lines="3"       number of price lines, 1 to 5
 *   data-numbers="true"  floating ticker-style numbers at different depths (3D effect)
 *   data-shade="true"    the dark gradient behind the headline
 *   data-curves="false"  "true" adds HUF and EUR yield curves at the top right, drawn
 *                        only when the hero is at least 1200 px wide, so they never sit
 *                        behind the headline
 *   data-labels="true"   "HUF", "EUR" and the 3M to 30Y labels on the curves
 *   data-tags="false"    "true" adds price tags at the highs and lows of the green line
 *                        (768 px and wider) and a last-price label at its right end
 *                        (1000 px and wider)
 *   data-fps="30"        frames per second; 30 looks smooth at this slow pace and is
 *                        kind to batteries, 60 is a little smoother
 *
 *   Example: <canvas data-mpi-hero-bg data-speed="0.8" data-lines="4" ...></canvas>
 *
 *   The numbers use a monospaced font, like a ticker. For exactly the look of the
 *   preview, load JetBrains Mono from Google Fonts on the page; otherwise the
 *   computer's own monospaced font is used (Consolas on Windows, Menlo on a Mac).
 *
 * -----------------------------------------------------------------------------------
 * JAVASCRIPT API (optional)
 * -----------------------------------------------------------------------------------
 *
 *   const bg = MPIHeroBackground.start(canvas, { speed: 0.8 }); // or the one already running
 *   bg.update({ lines: 4 });   // change options while it runs
 *   bg.stop();                 // stop and release everything
 *
 *   React, on a canvas without the data attribute:
 *
 *     const ref = useRef(null);
 *     useEffect(() => {
 *       const bg = window.MPIHeroBackground.start(ref.current);
 *       return () => bg.stop();
 *     }, []);
 *     return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
 *
 * -----------------------------------------------------------------------------------
 * BEHAVIOUR
 * -----------------------------------------------------------------------------------
 *
 *   - Light: the static backdrop is painted once by the browser; each frame redraws
 *     only the moving lines.
 *   - Pauses while the hero is out of view or the browser tab is in the background, so
 *     it uses no processor time when nobody is looking at it.
 *   - Visitors whose device is set to reduce motion see a still frame.
 *   - Sharp on high-resolution screens. Follows any change of size, including the
 *     address bar sliding in and out on phones, without restarting.
 *   - Works in all current browsers (Chrome, Edge, Firefox, Safari, iOS, Android).
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return; // server-side rendering
  if (window.MPIHeroBackground) return; // file loaded twice

  // ------------------------------------------------------------------- settings

  const SELECTOR = 'canvas[data-mpi-hero-bg]';
  const DEFAULTS = { speed: 1, lines: 3, curves: false, labels: true, shade: true, numbers: true, tags: false, fps: 30 };

  const STEP = 7;          // px between the points of a price line
  const PX_PER_SEC = 24;   // scrolling speed at speed 1
  const SEED = 20150703;   // fixed random seed: every visit starts from the same picture
  const FONT = 'Inter, ui-sans-serif, system-ui, sans-serif';
  const NUM_FONT = "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

  // Price tags on the green line: its height shown as an invented, bond-like price
  const PRICE_LOW = 98.5;
  const PRICE_SPAN = 6;
  const TAG_WINDOW = 7;      // a high or low must stand out against 7 points either side
  const TAG_GAP = 24;        // at least 24 points (about 170 px) between two tags
  const TAG_MIN_MOVE = 0.05; // and the line must move at least this much around it

  // Floating numbers: depth 0 is far (small, soft, slow), 1 is near (large, sharp, fast).
  // Far ones pass behind the chart, near ones in front of it.
  const NUM_AREA = 30000;    // one number per this many square px of hero
  const NUM_MIN = 8;
  const NUM_MAX = 34;

  // Site palette: Tailwind neutral-950, the accent greens and the grays
  const BASE = '#0a0a0a';        // neutral-950
  const GREEN = '34,197,94';     // accent-500
  const LEAD = '74,222,128';     // accent-400
  const MINT = '134,239,172';    // accent-300
  const PALE = '187,247,208';    // accent-200
  const GREY = '156,163,175';    // gray-400
  const SILVER = '209,213,219';  // gray-300
  const WHITE = '255,255,255';

  // The two glows of the site's mesh background: [x %, y %, strength, reach %]
  const GLOWS = [[30, 60, 0.08, 60], [80, 30, 0.05, 50]];
  // Dark gradient behind the headline: [position, darkness]
  const SHADE_WIDE = [[0, 0.92], [0.34, 0.78], [0.58, 0.3], [0.78, 0]]; // left to right, 768 px and wider
  const SHADE_NARROW = [[0, 0.55], [1, 0.78]];                          // top to bottom, phones

  // Price lines. The first is the lead line (glow, area fill, volume bars, live point);
  // the others are fainter and scroll at their own pace, which gives depth.
  //   top / bot  vertical band, as a share of the height
  //   par        scrolling speed relative to the grid
  //   vol / rev  how much the line wiggles, and how strongly it returns to the middle
  //   jit        fine noise on each point
  const LINES = [
    { top: 0.50, bot: 0.80, width: 2, par: 1, vol: 0.013, rev: 0.010, jit: 0.007, lead: true },
    { top: 0.30, bot: 0.62, width: 1.25, par: 0.6, vol: 0.011, rev: 0.008, jit: 0.005, rgb: MINT, alpha: 0.28 },
    { top: 0.60, bot: 0.92, width: 1, par: 0.8, vol: 0.012, rev: 0.009, jit: 0.005, rgb: GREY, alpha: 0.22 },
    { top: 0.16, bot: 0.44, width: 1, par: 0.45, vol: 0.010, rev: 0.008, jit: 0.005, rgb: MINT, alpha: 0.16 },
    { top: 0.70, bot: 0.97, width: 1, par: 0.9, vol: 0.012, rev: 0.009, jit: 0.005, rgb: GREY, alpha: 0.14 }
  ];
  // Soft glow around the lead line and the HUF curve: wider, faint strokes under them [width px, opacity]
  const LEAD_GLOW = [[14, 0.04], [6, 0.07]];
  const CURVE_GLOW = [[10, 0.04], [5, 0.06]];
  // The site's grid: [spacing px, opacity]
  const GRID = [[15, 0.03], [60, 0.07]];

  // Yield curve maturities in years, and the ones that get a tick and a label
  const TENORS = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30];
  const TICKS = [[0.25, '3M'], [1, '1Y'], [5, '5Y'], [10, '10Y'], [30, '30Y']];

  const instances = new Map(); // canvas -> running background

  // ------------------------------------------------------------------- helpers

  // Small seeded random number generator (mulberry32)
  function random(seed) {
    let s = seed | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Normally distributed random number (Box-Muller)
  function gauss(rand) {
    let u = 0;
    while (u === 0) u = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  }

  // One step of a smooth, mean-reverting random walk, kept between 0.05 and 0.95
  function walk(state, v, spec, rand) {
    state.vel = 0.86 * state.vel + spec.vol * gauss(rand) + spec.rev * (0.5 - v);
    let next = v + state.vel;
    if (next < 0.05) {
      next = 0.05;
      state.vel = Math.abs(state.vel) * 0.4;
    } else if (next > 0.95) {
      next = 0.95;
      state.vel = -Math.abs(state.vel) * 0.4;
    }
    return next;
  }

  function jitter(v, spec, rand) {
    return Math.min(0.98, Math.max(0.02, v + spec.jit * gauss(rand)));
  }

  // Floating numbers: invented, unlabelled values in a few familiar market formats,
  // each nudged a little at random every few seconds
  const NUM_KINDS = ['price', 'yield', 'pct', 'bp', 'move'];
  const NUM_RULES = {
    price: { start: (r) => 96 + 16 * r(), step: 0.06, lo: 90, hi: 120 },
    yield: { start: (r) => 1.5 + 7 * r(), step: 0.008, lo: 0.5, hi: 9.5 },
    pct: { start: (r) => (r() - 0.45) * 2.4, step: 0.05, lo: -2, hi: 2 },
    bp: { start: (r) => (r() - 0.5) * 30, step: 0.8, lo: -40, hi: 40 },
    move: { start: (r) => (r() - 0.45) * 1.8, step: 0.05, lo: -2, hi: 2 }
  };

  function numberText(kind, v) {
    const sign = v >= 0 ? '+' : '\u2212';
    if (kind === 'price') return v.toFixed(3);
    if (kind === 'yield') return v.toFixed(3) + '%';
    if (kind === 'pct') return sign + Math.abs(v).toFixed(2) + '%';
    if (kind === 'bp') return sign + Math.abs(v).toFixed(1) + 'bp';
    return (v >= 0 ? '\u25B2 ' : '\u25BC ') + Math.abs(v).toFixed(2);
  }

  function numberColour(kind, v) {
    if (kind === 'price' || kind === 'yield') return '229,231,235'; // gray-200
    return v >= 0 ? MINT : GREY;
  }

  let filterSupport = null;
  function canBlur() { // canvas filters (blur) are missing in some older browsers
    if (filterSupport === null) {
      filterSupport = typeof CanvasRenderingContext2D !== 'undefined' &&
        'filter' in CanvasRenderingContext2D.prototype;
    }
    return filterSupport;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Smooth curve through points (Catmull-Rom as cubic Bezier segments)
  function spline(pts) {
    const path = new Path2D();
    path.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      path.bezierCurveTo(
        p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
        p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
        p2[0], p2[1]
      );
    }
    return path;
  }

  function flag(v) {
    return !(v === false || /^(false|0|no|off)$/i.test(String(v).trim()));
  }

  function readData(canvas) {
    const d = canvas.dataset;
    const o = {};
    for (const key of Object.keys(DEFAULTS)) {
      if (d[key] !== undefined && d[key] !== '') o[key] = d[key];
    }
    return o;
  }

  function normalise(o) {
    const speed = Number(o.speed);
    const lines = Math.round(Number(o.lines));
    const fps = Math.round(Number(o.fps));
    return {
      speed: Number.isFinite(speed) ? Math.min(3, Math.max(0, speed)) : DEFAULTS.speed,
      lines: Number.isFinite(lines) ? Math.min(LINES.length, Math.max(1, lines)) : DEFAULTS.lines,
      curves: flag(o.curves),
      labels: flag(o.labels),
      shade: flag(o.shade),
      numbers: flag(o.numbers),
      tags: flag(o.tags),
      fps: Number.isFinite(fps) ? Math.min(120, Math.max(10, fps)) : DEFAULTS.fps
    };
  }

  // ------------------------------------------------------------------- background

  class HeroBackground {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.stopped = !this.ctx;
      if (this.stopped) return;

      this.opts = normalise(Object.assign({}, DEFAULTS, readData(canvas), options));
      this.rand = random(SEED);
      this.rand2 = random(SEED + 101); // for the floating numbers
      this.floaters = [];              // floating numbers, far to near
      this.measure = document.createElement('canvas').getContext('2d');
      this.styles = new Map(); // cached colours with the shade built in
      this.t = 0;              // animation clock in seconds (scaled by speed)
      this.scroll = 0;         // px scrolled so far
      this.raf = 0;
      this.last = 0;
      this.inView = true;
      this.w = 0;
      this.h = 0;
      this.dpr = 0;

      this.lines = LINES.map((spec) => {
        const L = Object.assign({ rgb: MINT, alpha: 0.2, lead: false }, spec,
          { fwd: { vel: 0 }, off: 0, pts: [], bars: [], tags: [], base: 0 }); // base: running number of pts[0]
        L.raw = 0.35 + 0.3 * this.rand();
        L.pts.push(jitter(L.raw, L, this.rand));
        L.bars.push(this._bar());
        L.nextRaw = walk(L.fwd, L.raw, L, this.rand);
        L.next = jitter(L.nextRaw, L, this.rand);
        return L;
      });

      this._tick = this._tick.bind(this);
      this._onVisibility = () => this._kick();
      this._onMotionPref = () => { this._draw(0); this._kick(); };
      this._onResize = () => { this._resize(); this._draw(0); };

      this._place();

      this.motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      if (this.motion) {
        if (this.motion.addEventListener) this.motion.addEventListener('change', this._onMotionPref);
        else if (this.motion.addListener) this.motion.addListener(this._onMotionPref);
      }
      document.addEventListener('visibilitychange', this._onVisibility);

      if (window.ResizeObserver) {
        this.ro = new ResizeObserver(this._onResize);
        this.ro.observe(canvas);
      } else {
        window.addEventListener('resize', this._onResize);
      }
      if (window.IntersectionObserver) {
        this.io = new IntersectionObserver((entries) => {
          this.inView = entries[entries.length - 1].isIntersecting;
          this._kick();
        });
        this.io.observe(canvas);
      }
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => this._refreshText(), () => {});
        if (document.fonts.load) document.fonts.load(`500 12px ${NUM_FONT}`).then(() => this._refreshText(), () => {});
      }

      this._resize();
      this._draw(0);
      this._kick();
    }

    // Change options while running, e.g. update({ speed: 0.5, curves: false })
    update(options) {
      if (this.stopped) return this;
      this.opts = normalise(Object.assign({}, this.opts, options));
      if (this.w) {
        this._prepare();
        this._syncNumbers();
      }
      this._draw(0);
      this._kick();
      return this;
    }

    // Stop the animation and release all observers and listeners
    stop() {
      if (this.stopped) return;
      this.stopped = true;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      if (this.ro) this.ro.disconnect();
      else window.removeEventListener('resize', this._onResize);
      if (this.io) this.io.disconnect();
      document.removeEventListener('visibilitychange', this._onVisibility);
      if (this.motion) {
        if (this.motion.removeEventListener) this.motion.removeEventListener('change', this._onMotionPref);
        else if (this.motion.removeListener) this.motion.removeListener(this._onMotionPref);
      }
      if (instances.get(this.canvas) === this) instances.delete(this.canvas);
    }

    // ---- set-up

    _place() {
      const c = this.canvas;
      const s = c.style;
      if (getComputedStyle(c).position === 'static') {
        s.position = 'absolute';
        s.top = '0';
        s.left = '0';
        s.width = '100%';
        s.height = '100%';
      }
      s.display = 'block';
      s.pointerEvents = 'none';
      if (!c.hasAttribute('aria-hidden')) c.setAttribute('aria-hidden', 'true');
    }

    _bar() {
      return 0.2 + 0.8 * this.rand();
    }

    _resize() {
      const c = this.canvas;
      this.deviceDpr = window.devicePixelRatio || 1;
      const dpr = Math.min(2, this.deviceDpr); // capped at 2x to keep it light
      // Hidden (display: none, e.g. another page of a single-page site is open): keep the
      // last size, so the picture carries on unchanged when the hero is shown again
      if (!c.clientWidth || !c.clientHeight) return;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (w === this.w && h === this.h && dpr === this.dpr) return;
      const newDpr = dpr !== this.dpr;
      if (this.w && this.h) { // the floating numbers keep their place relative to the hero
        for (const num of this.floaters) {
          num.x *= w / this.w;
          num.y *= h / this.h;
        }
      }
      this.w = w;
      this.h = h;
      this.dpr = dpr;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      this._prepare();
      this._fit();
      if (newDpr) for (const num of this.floaters) this._renderNumber(num); // keep them sharp
      this._syncNumbers();
    }

    // Redraw text once a web font has loaded
    _refreshText() {
      if (this.stopped) return;
      this.pillText = 0;
      for (const num of this.floaters) this._renderNumber(num);
      this._draw(0);
    }

    // Everything that depends on the size or the options. The static backdrop (base
    // colour, glows and the shade behind the headline) becomes the canvas's own CSS
    // background, which the browser paints once instead of on every frame; the moving
    // parts get the same shade built into their colours.
    _prepare() {
      const { w, h } = this;
      const wide = w >= 768;
      this.shadeAxis = wide ? [0, 0, w, 0] : [0, 0, 0, h];
      this.shadeStops = wide ? SHADE_WIDE : SHADE_NARROW;
      this.styles.clear();

      const layers = GLOWS.map(([x, y, a, reach]) =>
        `radial-gradient(at ${x}% ${y}%, rgba(${GREEN},${a}) 0%, rgba(${GREEN},0) ${reach}%)`);
      if (this.opts.shade) {
        const stops = this.shadeStops.map(([at, a]) => `rgba(10,10,10,${a}) ${Math.round(at * 100)}%`).join(', ');
        layers.unshift(`linear-gradient(${wide ? 90 : 180}deg, ${stops})`);
      }
      const css = layers.join(', ');
      if (css !== this.backdrop) {
        this.backdrop = css;
        this.canvas.style.backgroundColor = BASE;
        this.canvas.style.backgroundImage = css;
      }
      this._makeGrid();
      this._makeArea();
    }

    // A colour with the shade built in: a gradient that dims it exactly as the shade
    // over it would. Cached until the next resize or option change.
    _paint(rgb, alpha) {
      const key = rgb + '|' + alpha;
      let style = this.styles.get(key);
      if (!style) {
        style = this._shaded(this.ctx, rgb, alpha);
        this.styles.set(key, style);
      }
      return style;
    }

    _shaded(ctx, rgb, alpha) {
      if (!this.opts.shade) return `rgba(${rgb},${alpha})`;
      const [x0, y0, x1, y1] = this.shadeAxis;
      const style = ctx.createLinearGradient(x0, y0, x1, y1);
      for (const [at, s] of this.shadeStops) {
        style.addColorStop(at, `rgba(${rgb},${+(alpha * (1 - s)).toFixed(4)})`);
      }
      return style;
    }

    // The grid only ever slides sideways, so it is drawn once into an image 60 px wider
    // than the hero, which each frame copies in at the current offset
    _makeGrid() {
      const { w, h, dpr } = this;
      const img = this.gridImage || (this.gridImage = document.createElement('canvas'));
      const gw = w + 61;
      img.width = Math.round(gw * dpr);
      img.height = Math.round(h * dpr);
      const g = img.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.lineWidth = 1;
      for (const [size, alpha] of GRID) {
        g.strokeStyle = this._shaded(g, GREEN, alpha);
        g.beginPath();
        for (let x = 0; x < gw; x += size) {
          g.moveTo(x + 0.5, 0);
          g.lineTo(x + 0.5, h);
        }
        for (let y = 0; y < h; y += size) {
          g.moveTo(0, y + 0.5);
          g.lineTo(gw, y + 0.5);
        }
        g.stroke();
      }
    }

    // Fill under the lead line: fades downwards and is shaded on the left. Kept as a
    // small image (one pixel per 4 px); the change from pixel to pixel is far too small
    // to see, so it is drawn without smoothing, which is fastest.
    _makeArea() {
      const { w, h } = this;
      const S = 4;
      const img = this.areaImage || (this.areaImage = document.createElement('canvas'));
      img.width = Math.ceil(w / S) + 2;
      img.height = Math.ceil(h / S) + 2;
      const o = img.getContext('2d');
      o.setTransform(1 / S, 0, 0, 1 / S, 0, 0);
      const fade = o.createLinearGradient(0, h * LINES[0].top, 0, h);
      fade.addColorStop(0, `rgba(${GREEN},0.16)`);
      fade.addColorStop(1, `rgba(${GREEN},0)`);
      o.fillStyle = fade;
      o.fillRect(0, 0, w + 2 * S, h + 2 * S);
      if (this.opts.shade) {
        const [x0, y0, x1, y1] = this.shadeAxis;
        const dim = o.createLinearGradient(x0, y0, x1, y1);
        for (const [at, s] of this.shadeStops) dim.addColorStop(at, `rgba(0,0,0,${s})`);
        o.globalCompositeOperation = 'destination-out';
        o.fillStyle = dim;
        o.fillRect(0, 0, w + 2 * S, h + 2 * S);
        o.globalCompositeOperation = 'source-over';
      }
      const pattern = this.ctx.createPattern(img, 'no-repeat');
      if (pattern && pattern.setTransform && window.DOMMatrix) {
        pattern.setTransform(new DOMMatrix([S, 0, 0, S, 0, 0]));
        this.areaStyle = pattern;
      } else {
        this.areaStyle = this._paint(GREEN, 0.07); // older browsers: an even tint
      }
    }

    // Keep enough history on every line to span the width; extend it to the left when
    // the hero gets wider, so a resize never restarts the picture
    _fit() {
      const need = Math.ceil(this.w / STEP) + 8;
      for (const L of this.lines) {
        if (L.pts.length < need) {
          const back = { vel: 0 };
          let v = L.pts[0];
          while (L.pts.length < need) {
            v = walk(back, v, L, this.rand);
            L.pts.unshift(jitter(v, L, this.rand));
            L.bars.unshift(this._bar());
            L.base -= 1;
          }
        } else if (L.pts.length > need + 64) {
          const cut = L.pts.length - need;
          L.pts.splice(0, cut);
          L.bars.splice(0, cut);
          L.base += cut;
        }
        if (L.lead && !L.scanned) { // tags for the history already on screen at the start
          L.scanned = true;
          for (let c = 0; c < L.pts.length; c++) this._checkTag(L, c);
        }
        while (L.tags.length && L.tags[0].seq < L.base) L.tags.shift();
      }
    }

    // ---- animation loop

    _canRun() {
      return !this.stopped && this.opts.speed > 0 && this.inView && !document.hidden &&
        !(this.motion && this.motion.matches);
    }

    _kick() {
      if (this._canRun()) {
        if (!this.raf) {
          this.last = 0;
          this.raf = requestAnimationFrame(this._tick);
        }
      } else if (this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    _tick(now) {
      this.raf = 0;
      if (!this.canvas.isConnected) {
        this.stop();
        return;
      }
      if (!this._canRun()) return;
      this.raf = requestAnimationFrame(this._tick);
      if (this.last && now - this.last < 1000 / this.opts.fps - 2) return; // frame rate cap
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
      this.last = now;
      if ((window.devicePixelRatio || 1) !== this.deviceDpr) this._resize(); // moved to another screen
      this._draw(dt);
    }

    // ---- drawing

    _draw(dt) {
      if (this.stopped || !this.w) return;
      const { ctx, w, h, dpr, opts } = this;
      const move = dt * opts.speed;
      this.t += move;
      this.scroll += PX_PER_SEC * move;
      for (const L of this.lines) this._advance(L, PX_PER_SEC * move * L.par);
      this._moveNumbers(move);
      this._occlusion(move);

      // the grid, scrolled with the lead line; copying it in also clears the last frame
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(this.gridImage, -Math.round((this.scroll % 60) * dpr), 0);
      ctx.globalCompositeOperation = 'source-over';

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._numbers(ctx, false); // far numbers sit behind the chart
      if (opts.curves && w >= 1200) this._curves(ctx, w, h, opts.labels);
      for (let k = opts.lines - 1; k >= 0; k--) this._line(ctx, w, h, this.lines[k]);
      this._numbers(ctx, true);  // near numbers pass in front of it
    }

    _advance(L, dx) {
      L.off += dx;
      while (L.off >= STEP) {
        L.off -= STEP;
        L.pts.shift();
        L.pts.push(L.next);
        L.bars.shift();
        L.bars.push(this._bar());
        L.base += 1;
        L.raw = L.nextRaw;
        L.nextRaw = walk(L.fwd, L.raw, L, this.rand);
        L.next = jitter(L.nextRaw, L, this.rand);
        if (L.lead) {
          this._checkTag(L, L.pts.length - 1 - TAG_WINDOW);
          while (L.tags.length && L.tags[0].seq < L.base) L.tags.shift();
        }
      }
    }

    // A price tag goes on point c if it is the clear high or low of its neighbourhood
    _checkTag(L, c) {
      const pts = L.pts;
      if (c - TAG_WINDOW < 0 || c + TAG_WINDOW >= pts.length) return;
      const seq = L.base + c;
      const last = L.tags[L.tags.length - 1];
      if (last && seq - last.seq < TAG_GAP) return;
      let hi = true;
      let lo = true;
      let min = Infinity;
      let max = -Infinity;
      for (let i = c - TAG_WINDOW; i <= c + TAG_WINDOW; i++) {
        const v = pts[i];
        if (v < min) min = v;
        if (v > max) max = v;
        if (i === c) continue;
        if (v >= pts[c]) hi = false;
        if (v <= pts[c]) lo = false;
      }
      if ((!hi && !lo) || max - min < TAG_MIN_MOVE) return;
      L.tags.push({ seq, hi, text: (PRICE_LOW + PRICE_SPAN * pts[c]).toFixed(3) });
    }

    _drawTags(ctx, L, X, Y, first, n) {
      ctx.font = `500 11px ${NUM_FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 1;
      for (const tag of L.tags) {
        const i = tag.seq - L.base;
        if (i <= first || i >= n) continue;
        const x = X(i);
        const y = Y(i);
        const keep = this._keep(x, y);
        if (keep < 0.04) continue;
        const dir = tag.hi ? -1 : 1; // highs are labelled above the line, lows below
        const rgb = tag.hi ? MINT : SILVER;
        ctx.globalAlpha = keep;
        ctx.strokeStyle = `rgba(${rgb},0.5)`;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, y + dir * 5);
        ctx.lineTo(Math.round(x) + 0.5, y + dir * 13);
        ctx.stroke();
        ctx.fillStyle = `rgba(${PALE},0.95)`;
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = `rgba(${rgb},0.9)`;
        ctx.textBaseline = tag.hi ? 'bottom' : 'top';
        ctx.fillText(tag.text, x, y + dir * 15);
      }
      ctx.globalAlpha = 1;
    }

    // How much of something at (x, y) shows through the shade behind the headline
    _keep(x, y) {
      if (!this.opts.shade) return 1;
      const stops = this.shadeStops;
      const t = this.w >= 768 ? x / this.w : y / this.h;
      let s = stops[stops.length - 1][1];
      if (t <= stops[0][0]) {
        s = stops[0][1];
      } else {
        for (let i = 1; i < stops.length; i++) {
          if (t <= stops[i][0]) {
            const [a0, s0] = stops[i - 1];
            const [a1, s1] = stops[i];
            s = s0 + ((s1 - s0) * (t - a0)) / (a1 - a0);
            break;
          }
        }
      }
      return 1 - s;
    }

    // ---- floating numbers

    _syncNumbers() {
      const want = this.opts.numbers && this.w
        ? Math.round(Math.min(NUM_MAX, Math.max(NUM_MIN, (this.w * this.h) / NUM_AREA))) : 0;
      while (this.floaters.length < want) this.floaters.push(this._newNumber(true));
      while (this.floaters.length > want) { // drop numbers at random, so all depths stay
        this.floaters.splice(Math.floor(this.rand2() * this.floaters.length), 1);
      }
      this.floaters.sort((a, b) => a.z - b.z);
    }

    _numberY() {
      // keep clear of the yield-curve box at the top right when the curves are shown
      const bands = this.opts.curves && this.w >= 1200 ? [[0.04, 0.12], [0.47, 0.96]] : [[0.05, 0.95]];
      let u = this.rand2() * bands.reduce((s, b) => s + b[1] - b[0], 0);
      for (const [a, b] of bands) {
        if (u <= b - a) return this.h * (a + u);
        u -= b - a;
      }
      return this.h * 0.5;
    }

    _newNumber(anywhere) {
      const r = this.rand2;
      const z = r();
      const kind = NUM_KINDS[Math.floor(r() * NUM_KINDS.length)];
      const num = { z, kind, value: NUM_RULES[kind].start(r), size: 9 + 13 * z, speed: 6 + 34 * z,
        flash: 0, dim: 0, cover: false, sprite: null, sw: 0, sh: 0, tw: 0, pad: 0 };
      this._renderNumber(num);
      // find a place clear of the other numbers (a few tries is plenty)
      for (let tries = 0; tries < 10; tries++) {
        num.x = anywhere ? r() * (this.w + 120) - 60 : this.w + 10 + r() * 200;
        num.y = this._numberY();
        if (!this.floaters.some((o) => this._overlap(o, num, 10))) break;
      }
      num.nextTick = this.t + 0.8 + r() * 3.5;
      return num;
    }

    // Do the texts of two numbers touch (with some room to spare)?
    _overlap(a, b, room) {
      const ax = a.x + a.pad;
      const bx = b.x + b.pad;
      return ax < bx + b.tw + room && bx < ax + a.tw + room && Math.abs(a.y - b.y) < (a.size + b.size) * 0.6;
    }

    // Where a nearer number passes over a farther one, the farther one fades out for a
    // moment, as it would behind a real object. Near numbers also fade while they pass
    // the live point and the last-price label, so those always read cleanly.
    _occlusion(move) {
      const f = this.floaters; // sorted far to near
      const zone = this.zone;
      for (let i = 0; i < f.length; i++) {
        const num = f[i];
        num.cover = false;
        if (zone && num.z >= 0.5) {
          const x0 = num.x + num.pad;
          const half = num.size * 0.6;
          if (x0 < zone.x1 && x0 + num.tw > zone.x0 && num.y + half > zone.y0 && num.y - half < zone.y1) {
            num.cover = true;
            continue;
          }
        }
        for (let j = i + 1; j < f.length; j++) {
          if (this._overlap(num, f[j], 2)) {
            num.cover = true;
            break;
          }
        }
      }
      const k = move > 0 ? Math.min(1, move * 6) : 1;
      for (const num of f) num.dim += ((num.cover ? 1 : 0) - num.dim) * k;
    }

    // Each number is drawn once into its own small image (blurred if it is far away)
    // and only redrawn when its value changes, so moving it costs almost nothing
    _renderNumber(num) {
      const dpr = this.dpr || 1;
      num.text = numberText(num.kind, num.value);
      num.rgb = numberColour(num.kind, num.value);
      const blur = Math.pow(1 - num.z, 1.6) * 2.4; // px; far numbers are softer
      const font = `${num.z > 0.66 ? 500 : 400} ${num.size.toFixed(1)}px ${NUM_FONT}`;
      this.measure.font = font;
      const pad = Math.ceil(blur * 2.5) + 2;
      const w = Math.ceil(this.measure.measureText(num.text).width) + pad * 2;
      const h = Math.ceil(num.size * 1.4) + pad * 2;
      const c = num.sprite || document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w * dpr));
      c.height = Math.max(1, Math.ceil(h * dpr));
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.font = font;
      g.textBaseline = 'middle';
      g.fillStyle = `rgb(${num.rgb})`;
      if (blur > 0.25 && canBlur()) {
        g.filter = `blur(${(blur * dpr).toFixed(2)}px)`;
        g.fillText(num.text, pad, h / 2);
      } else if (blur > 0.25) { // older browsers: draw only the text's blurred shadow
        g.shadowColor = `rgb(${num.rgb})`;
        g.shadowBlur = blur * 2 * dpr;
        g.shadowOffsetX = 4000 * dpr;
        g.fillText(num.text, pad - 4000, h / 2);
      } else {
        g.fillText(num.text, pad, h / 2);
      }
      num.sprite = c;
      num.sw = w;
      num.sh = h;
      num.tw = w - pad * 2;
      num.pad = pad;
    }

    _moveNumbers(move) {
      if (!this.floaters.length || move <= 0) return;
      let respawned = false;
      for (let i = 0; i < this.floaters.length; i++) {
        const num = this.floaters[i];
        num.x -= num.speed * move;
        if (num.flash > 0) num.flash = Math.max(0, num.flash - move / 0.7);
        if (num.x + num.sw < -20) {
          this.floaters[i] = this._newNumber(false); // left the screen: a new one enters on the right
          respawned = true;
        } else if (this.t >= num.nextTick) {          // a new value, with a brief brightening
          const rule = NUM_RULES[num.kind];
          num.value = Math.min(rule.hi, Math.max(rule.lo, num.value + rule.step * gauss(this.rand2)));
          num.nextTick = this.t + 1 + this.rand2() * 3.5;
          num.flash = 1;
          this._renderNumber(num);
        }
      }
      if (respawned) this.floaters.sort((a, b) => a.z - b.z);
    }

    _numbers(ctx, near) {
      const dpr = this.dpr;
      for (const num of this.floaters) {
        if ((num.z >= 0.5) !== near || !num.sprite) continue;
        // the shade counts twice for the numbers, so the headline side stays calm and
        // they come forward mostly over the chart
        const keep = this._keep(num.x + num.sw / 2, num.y);
        const a = (0.15 + 0.45 * num.z) * (1 + 0.8 * num.flash) * (1 - 0.8 * num.dim) * keep * keep;
        if (a < 0.01) continue;
        ctx.globalAlpha = Math.min(1, a);
        // whole device pixels keep the near numbers crisp
        ctx.drawImage(num.sprite, Math.round(num.x * dpr) / dpr, Math.round((num.y - num.sh / 2) * dpr) / dpr,
          num.sw, num.sh);
      }
      ctx.globalAlpha = 1;
    }

    _line(ctx, w, h, L) {
      const pts = L.pts;
      const n = pts.length;
      const off = L.off;
      // the lead line ends at a live point inside the picture; the others run off the right edge
      const headX = L.lead ? w * (w >= 768 ? 0.86 : 0.92) : w + STEP;
      const bot = h * L.bot;
      const span = h * (L.bot - L.top);
      const headV = pts[n - 1] + (L.next - pts[n - 1]) * (off / STEP);
      const X = (i) => (i < n ? headX - (n - 1 - i) * STEP - off : headX); // i === n is the live point
      const Y = (i) => bot - (i < n ? pts[i] : headV) * span;
      const first = Math.max(0, Math.ceil(n - 1 - (headX - off + 2 * STEP) / STEP));
      if (n - first < 2) return;

      const path = new Path2D();
      path.moveTo(X(first), Y(first));
      for (let i = first + 1; i < n; i++) {
        path.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
      }
      path.lineTo(headX, Y(n));

      ctx.lineJoin = 'round';
      ctx.lineCap = 'butt';
      if (!L.lead) {
        ctx.strokeStyle = this._paint(L.rgb, L.alpha);
        ctx.lineWidth = L.width;
        ctx.stroke(path);
        return;
      }

      // volume bars along the bottom: green on up steps, grey on down steps
      const up = new Path2D();
      const down = new Path2D();
      const bw = Math.max(2, STEP * 0.55);
      const vh = h * 0.1;
      for (let i = first + 1; i < n; i++) {
        const bh = vh * L.bars[i];
        (pts[i] >= pts[i - 1] ? up : down).rect(X(i) - bw / 2, h - bh, bw, bh);
      }
      ctx.fillStyle = this._paint(LEAD, 0.14);
      ctx.fill(up);
      ctx.fillStyle = this._paint(GREY, 0.10);
      ctx.fill(down);

      // soft fill under the line
      const area = new Path2D(path);
      area.lineTo(headX, h);
      area.lineTo(X(first), h);
      area.closePath();
      ctx.fillStyle = this.areaStyle;
      ctx.imageSmoothingEnabled = false;
      ctx.fill(area);
      ctx.imageSmoothingEnabled = true;

      // the line itself, over a soft glow
      ctx.lineCap = 'round';
      for (const [width, alpha] of LEAD_GLOW) {
        ctx.strokeStyle = this._paint(LEAD, alpha);
        ctx.lineWidth = width;
        ctx.stroke(path);
      }
      ctx.strokeStyle = this._paint(LEAD, 1);
      ctx.lineWidth = L.width;
      ctx.stroke(path);
      ctx.lineCap = 'butt';

      // price tags at the line's recent highs and lows (not on phones, where the line
      // runs under the text)
      if (this.opts.tags && w >= 768) this._drawTags(ctx, L, X, Y, first, n);

      // last-price label at the right edge, as on a trading screen, and a dotted level
      // from the live point to it
      const hy = Y(n);
      const ly = Math.round(hy) + 0.5;
      this.zone = { x0: headX - 24, x1: w, y0: hy - 18, y1: hy + 18 };
      let levelEnd = w;
      if (this.opts.tags && w >= 1000) {
        const up = headV >= pts[Math.max(0, n - 8)];
        const label = (up ? '\u25B2 ' : '\u25BC ') + (PRICE_LOW + PRICE_SPAN * headV).toFixed(3);
        ctx.font = `600 11px ${NUM_FONT}`;
        if (!this.pillText) this.pillText = ctx.measureText('\u25B2 000.000').width;
        const pw = Math.ceil(this.pillText) + 16;
        const ph = 20;
        const px = Math.round(w - pw - 10);
        const py = Math.round(hy - ph / 2);
        levelEnd = px - 4;
        ctx.fillStyle = up ? 'rgba(22,163,74,0.92)' : 'rgba(55,65,81,0.92)';
        roundRect(ctx, px, py, pw, ph, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px + pw - 8, py + ph / 2 + 0.5);
      }
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = this._paint(LEAD, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(headX + 10, ly);
      ctx.lineTo(levelEnd, ly);
      ctx.stroke();
      ctx.setLineDash([]);

      // live point with a slow pulse
      const p = (this.t % 2.4) / 2.4;
      ctx.globalAlpha = 0.5 * (1 - p);
      ctx.strokeStyle = this._paint(LEAD, 1);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(headX, hy, 4 + 14 * p, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = this._paint(PALE, 1);
      ctx.beginPath();
      ctx.arc(headX, hy, 3.5, 0, 2 * Math.PI);
      ctx.fill();
    }

    // HUF (green) and EUR (grey) yield curves, Nelson-Siegel shaped, slowly changing:
    // the spread between them narrows and widens, and both bend and tilt a little
    _curves(ctx, w, h, labels) {
      const t = this.t;
      const x1 = w * 0.88;
      const x0 = Math.max(w * 0.6, x1 - 600);
      const y0 = h * 0.15;
      const y1 = y0 + Math.min(h * 0.27, 260);
      const s0 = Math.sqrt(TENORS[0]);
      const s1 = Math.sqrt(TENORS[TENORS.length - 1]);
      const X = (m) => x0 + ((Math.sqrt(m) - s0) / (s1 - s0)) * (x1 - x0);
      const Y = (v) => y1 - v * (y1 - y0);
      const ns = (m, c) => {
        const a = m / c.tau;
        const f = (1 - Math.exp(-a)) / a;
        return c.b0 + c.b1 * f + c.b2 * (f - Math.exp(-a));
      };
      const conv = 0.5 + 0.5 * Math.sin(t * 0.09);
      const eur = {
        b0: 0.32 + 0.03 * Math.sin(t * 0.07 + 1.3),
        b1: -0.17 + 0.04 * Math.sin(t * 0.05),
        b2: 0.06 * Math.sin(t * 0.08 + 0.4),
        tau: 2.2
      };
      const huf = {
        b0: eur.b0 + 0.34 - 0.2 * conv,
        b1: -0.04 + 0.08 * Math.sin(t * 0.06 + 2.1),
        b2: 0.1 * Math.sin(t * 0.07 + 0.9),
        tau: 1.8
      };

      // maturity axis with ticks
      const yb = Math.round(y1 + 18) + 0.5;
      ctx.strokeStyle = this._paint(WHITE, 0.10);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, yb);
      ctx.lineTo(x1, yb);
      for (const [m] of TICKS) {
        const x = Math.round(X(m)) + 0.5;
        ctx.moveTo(x, yb);
        ctx.lineTo(x, yb + 4);
      }
      ctx.stroke();

      const series = [
        { c: eur, rgb: GREY, alpha: 0.6, dot: SILVER, dotAlpha: 0.8, text: SILVER, textAlpha: 0.75, label: 'EUR', glow: false },
        { c: huf, rgb: LEAD, alpha: 0.9, dot: PALE, dotAlpha: 1, text: MINT, textAlpha: 0.9, label: 'HUF', glow: true }
      ];
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const s of series) {
        const pts = TENORS.map((m) => [X(m), Y(ns(m, s.c))]);
        const curve = spline(pts);
        if (s.glow) {
          for (const [width, alpha] of CURVE_GLOW) {
            ctx.strokeStyle = this._paint(s.rgb, alpha);
            ctx.lineWidth = width;
            ctx.stroke(curve);
          }
        }
        ctx.strokeStyle = this._paint(s.rgb, s.alpha);
        ctx.lineWidth = 1.75;
        ctx.stroke(curve);
        ctx.fillStyle = this._paint(s.dot, s.dotAlpha);
        ctx.beginPath();
        for (const q of pts) {
          ctx.moveTo(q[0] + 2.25, q[1]);
          ctx.arc(q[0], q[1], 2.25, 0, 2 * Math.PI);
        }
        ctx.fill();
        if (labels) {
          const end = pts[pts.length - 1];
          ctx.font = `600 11px ${FONT}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = this._paint(s.text, s.textAlpha);
          ctx.fillText(s.label, end[0] + 12, end[1]);
        }
      }
      ctx.lineCap = 'butt';

      if (labels) {
        ctx.font = `500 10px ${FONT}`;
        ctx.fillStyle = this._paint(GREY, 0.55);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (const [m, label] of TICKS) ctx.fillText(label, X(m), yb + 8);
      }
    }
  }

  // ------------------------------------------------------------------- public API, auto-start

  function start(canvas, options) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      throw new TypeError('MPIHeroBackground.start() needs a <canvas> element');
    }
    const running = instances.get(canvas);
    if (running) return options ? running.update(options) : running;
    const bg = new HeroBackground(canvas, options);
    if (!bg.stopped) instances.set(canvas, bg);
    return bg;
  }

  function stop(canvas) {
    const bg = instances.get(canvas);
    if (bg) bg.stop();
  }

  function scan(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.matches(SELECTOR)) start(node);
    else if (node.firstElementChild) node.querySelectorAll(SELECTOR).forEach((c) => start(c));
  }

  function boot() {
    scan(document.documentElement);
    if (!window.MutationObserver) return;
    // start canvases added later (e.g. by a framework) and stop ones that were removed
    new MutationObserver((records) => {
      let removed = false;
      for (const r of records) {
        r.addedNodes.forEach(scan);
        if (r.removedNodes.length) removed = true;
      }
      if (removed) {
        instances.forEach((bg, canvas) => { if (!canvas.isConnected) bg.stop(); });
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  window.MPIHeroBackground = { start, stop, version: '1.1.1' };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();

(() => {
  const TAU = Math.PI * 2;
  const cv = document.getElementById('gl');
  const gl = cv.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return;

  // Deterministic PRNG
  let _s = 20261128;
  function rand() { _s = (_s * 1664525 + 1013904223) >>> 0; return _s / 4294967296; }
  const rnd = (a, b) => a + rand() * (b - a);
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const mix = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

  const LIGHT = norm([-0.42, 0.76, 0.49]);
  const VIEW_DIR = norm([0.0, 0.22, 0.975]);

  const PTS = [], HAIR = [];
  function put(arr, p, c, v, seed, flag) {
    arr.push(p[0], p[1], p[2], c[0], c[1], c[2], v[0], v[1], v[2], seed, flag);
  }

  function frame(center, axis) {
    const Z = norm(axis);
    const ref = Math.abs(Z[2]) < 0.90 ? [0, 0, 1] : [0, 1, 0];
    const X = norm(cross(ref, Z));
    const Y = cross(Z, X);
    return {
      pt: p => [
        center[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
        center[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
        center[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
      ],
      dir: p => [
        X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
        X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
        X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
      ],
    };
  }

  // Luminous Lily Bouquet Palette
  const PAL = {
    // Shared botanical accents
    throatLime: [0.68, 0.86, 0.34],
    throatJade: [0.46, 0.72, 0.28],
    rimPearl:   [1.00, 0.96, 0.98],

    // Stamen & pistil colors
    filBase:    [0.64, 0.82, 0.42],
    filMid:     [0.98, 0.88, 0.86],
    filTip:     [0.97, 0.72, 0.78],
    pollenDark: [0.62, 0.20, 0.04],
    pollenRust: [0.88, 0.38, 0.06],
    pollenGold: [1.00, 0.68, 0.14],
    pistilJade: [0.46, 0.74, 0.28],
    pistilTip:  [0.78, 0.90, 0.56],
    stigmaRose: [0.88, 0.58, 0.68],

    // Foliage & stems
    leafDeep:   [0.05, 0.23, 0.11],
    leafMid:    [0.14, 0.43, 0.19],
    leafLight:  [0.32, 0.60, 0.25],
    leafVein:   [0.52, 0.76, 0.34],
    stemDark:   [0.08, 0.27, 0.13],
    stemLight:  [0.24, 0.50, 0.21],
    stemCut:    [0.68, 0.80, 0.48],

    // Bouquet wrap & satin ribbon
    wrapDark:   [0.50, 0.40, 0.48],
    wrapMid:    [0.72, 0.62, 0.70],
    wrapBlush:  [0.86, 0.76, 0.82],
    wrapPearl:  [0.95, 0.90, 0.93],
    tissueLav:  [0.84, 0.74, 0.90],
    tissueCream:[0.99, 0.93, 0.92],
    ribDeep:    [0.74, 0.34, 0.50],
    ribMid:     [0.94, 0.62, 0.76],
    ribHighlight:[1.0, 0.86, 0.91],
  };

  // Lily cultivar color definitions
  const LILY_KINDS = {
    stargazer: {
      base:   [0.99, 0.88, 0.92],
      stripe: [0.88, 0.18, 0.48],
      body:   [0.98, 0.52, 0.72],
      edge:   [1.00, 0.95, 0.97],
      back:   [0.93, 0.55, 0.72],
      vein:   [0.78, 0.16, 0.44],
      spot:   [0.44, 0.04, 0.18],
      spotAmt: 0.44,
      red: [0.70, 0.02, 0.12], redAmt: 1.0,
      hairBase: [1.00, 0.78, 0.88],
    },
    rosy: {
      base:   [1.00, 0.92, 0.94],
      stripe: [0.95, 0.48, 0.63],
      body:   [1.00, 0.76, 0.84],
      edge:   [1.00, 0.96, 0.97],
      back:   [0.96, 0.66, 0.76],
      vein:   [0.86, 0.32, 0.52],
      spot:   [0.56, 0.08, 0.24],
      spotAmt: 0.34,
      red: [0.78, 0.04, 0.15], redAmt: 1.0,
      hairBase: [1.00, 0.84, 0.90],
    },
    blush: {
      base:   [1.00, 0.94, 0.93],
      stripe: [0.97, 0.58, 0.74],
      body:   [1.00, 0.80, 0.88],
      edge:   [1.00, 0.97, 0.98],
      back:   [0.97, 0.75, 0.85],
      vein:   [0.90, 0.46, 0.64],
      spot:   [0.72, 0.18, 0.38],
      spotAmt: 0.30,
      red: [0.82, 0.08, 0.20], redAmt: 0.9,
      hairBase: [1.00, 0.88, 0.93],
    },
    casablanca: {
      base:   [0.98, 0.99, 0.92],
      stripe: [0.99, 0.96, 0.90],
      body:   [1.00, 0.98, 0.96],
      edge:   [1.00, 1.00, 0.99],
      back:   [0.95, 0.92, 0.94],
      vein:   [0.86, 0.88, 0.78],
      spot:   [0.84, 0.78, 0.62],
      spotAmt: 0.06,
      redAmt: 0,
      hairBase: [1.00, 0.97, 0.98],
    },
    champagne: {
      base:   [1.00, 0.92, 0.76],
      stripe: [0.99, 0.64, 0.52],
      body:   [1.00, 0.84, 0.78],
      edge:   [1.00, 0.95, 0.92],
      back:   [0.97, 0.74, 0.68],
      vein:   [0.90, 0.48, 0.42],
      spot:   [0.64, 0.16, 0.22],
      spotAmt: 0.26,
      redAmt: 0,
      hairBase: [1.00, 0.88, 0.84],
    },
  };

  function shadeAndSpecular(n, col, backCol, glowWarmth) {
    const d = dot3(n, LIGHT);
    const frontW = smooth(-0.22, 0.20, d);
    const wrap = clamp((d + 0.42) / 1.42, 0, 1);
    const halfV = norm([LIGHT[0] + VIEW_DIR[0], LIGHT[1] + VIEW_DIR[1], LIGHT[2] + VIEW_DIR[2]]);
    const spec = Math.pow(Math.max(0, dot3(n, halfV)), 20) * 0.22 * frontW;
    const fresnel = Math.pow(1.0 - Math.abs(dot3(n, VIEW_DIR)), 2.2) * 0.15;
    const frontLit = 0.48 + 0.68 * wrap + spec + fresnel;

    const trans = Math.pow(clamp(-d, 0, 1), 0.82) * 0.56;
    const backLit = 0.46 + trans + fresnel * 0.8;

    const lit = mix(backLit, frontLit, frontW);
    const transTint = mix3(backCol, [1.0, 0.82, 0.90], 0.28);
    const baseCol = mix3(transTint, col, frontW);
    const warmBounce = glowWarmth * 0.18;
    return [
      clamp(baseCol[0] * lit + warmBounce + 0.030, 0, 1),
      clamp(baseCol[1] * lit + warmBounce * 0.72 + 0.010, 0, 1),
      clamp(baseCol[2] * lit + warmBounce * 0.35 + 0.022, 0, 1),
    ];
  }

  // 3D parametric lily tepal surface: trumpet throat -> wide flare -> graceful recurved pointed tip
  function lilyTepalSurface(o) {
    const N = 84;
    const R = new Float32Array(N + 1);
    const Zt = new Float32Array(N + 1);
    const PH = new Float32Array(N + 1);
    let r = o.r0, z = o.z0;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      // Trumpet flare & strong recurve toward the tip
      const ph = o.phi0 + o.a1 * Math.pow(u, 0.95) + o.a2 * Math.pow(u, 2.35);
      R[i] = r; Zt[i] = z; PH[i] = ph;
      r += Math.sin(ph) * o.L / N;
      z += Math.cos(ph) * o.L / N;
    }
    const ca = Math.cos(o.az), sa = Math.sin(o.az);

    // Lanceolate lily tepal width: slender claw -> broad belly around u=0.38 -> pointed acuminate tip
    const width = u => {
      const uc = clamp(u, 0, 1);
      const belly = Math.sin(Math.PI * Math.pow(uc, 0.72));
      const base = 0.14 + 0.86 * Math.pow(Math.max(0, belly), 0.74);
      const tipTaper = 1.0 - 0.92 * Math.pow(smooth(0.60, 1.0, uc), 1.35);
      return o.W * Math.max(0.008, base * tipTaper * (1.0 - smooth(0.95, 1.0, uc) * 0.92));
    };

    function pos(u, v) {
      const uc = clamp(u, 0, 1);
      const f = uc * N, i = Math.min(N - 1, f | 0), t = f - i;
      const rr = R[i] + (R[i + 1] - R[i]) * t;
      const zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t;
      const ph = PH[i] + (PH[i + 1] - PH[i]) * t;
      const w = width(uc);
      const nr = -Math.cos(ph), nz = Math.sin(ph); // inward cup normal

      const av = Math.abs(v);
      const tw = o.tw * Math.pow(uc, 1.2);
      const ct = Math.cos(tw), st = Math.sin(tw);

      // Boat cup near throat, flattening and curling slightly convexly near margins/tip
      const throatCup = o.k * v * v * (1.0 - 0.85 * smooth(0.32, 0.90, uc));
      const marginCurl = -o.edgeCurl * Math.pow(av, 2.2) * smooth(0.35, 0.95, uc);
      // Central longitudinal nectar groove / dorsal keel
      const groove = -0.055 * Math.exp(-(v * v) / 0.022) * (1.0 - 0.45 * uc);
      // Subtle parallel striation veins
      const veinWave = 0.0032 * Math.cos(v * 12 * Math.PI) * smooth(0.08, 0.35, uc) * (1.0 - 0.7 * av * av);
      // Wavy crisped margin on inner petals
      const ruffle = o.ruf * Math.sin(uc * o.fr + o.ph) * Math.pow(av, 1.7) * smooth(0.16, 0.65, uc) * (1.0 - smooth(0.88, 1.0, uc));

      const off = w * (throatCup + marginCurl + groove + ruffle) + veinWave;
      const sv = v * w;
      const sideAmt = sv * ct - off * st;
      const nAmt = sv * st + off * ct;

      const rad = rr + nr * nAmt;
      const zloc = zz + nz * nAmt;
      const tang = sideAmt + o.bend * uc * uc * o.L;
      return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
    }

    function inner(u) {
      const i = Math.round(clamp(u, 0, 1) * N);
      const ph = PH[i];
      return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)];
    }

    return { pos, inner };
  }

  function spotAt(seed, u, vr, density) {
    if (u < 0.12 || u > 0.68 || Math.abs(vr) > 0.66 || density <= 0.01) return 0;
    const gu = u * 30.0, gv = vr * 16.0;
    const iu = Math.floor(gu), iv = Math.floor(gv);
    const fu = gu - iu - 0.5, fv = gv - iv - 0.5;
    let h = Math.imul(iu + 101, 374761393) ^ Math.imul(iv + 211, 668265263) ^ Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    const p = (h & 1023) / 1023;
    const zone = smooth(0.12, 0.25, u) * (1.0 - smooth(0.46, 0.68, u)) * (1.0 - smooth(0.28, 0.66, Math.abs(vr)));
    if (p > density * zone) return 0;
    const jx = (((h >>> 10) & 31) / 31 - 0.5) * 0.36;
    const jy = (((h >>> 15) & 31) / 31 - 0.5) * 0.36;
    const d = Math.hypot(fu - jx, fv - jy);
    return d < 0.36 ? 1.0 - smooth(0.14, 0.36, d) : 0;
  }

  function addLilyTepal(fr, o, kindCfg, petalSeed, isInner, nu, nv, nHair) {
    const S = lilyTepalSurface(o);
    const veinFreq = 14;

    for (let iu = 0; iu < nu; iu++) {
      for (let iv = 0; iv < nv; iv++) {
        const u = Math.pow((iu + rnd(0.08, 0.92)) / nu, 0.92);
        let vr = (iv + rnd(0.08, 0.92)) / nv * 2 - 1;
        vr = Math.sign(vr) * Math.pow(Math.abs(vr), 0.93);
        const av = Math.abs(vr);

        const P = S.pos(u, vr);
        const e = 0.004;
        const Pu = S.pos(Math.min(1, u + e), vr);
        const Pv = S.pos(u, clamp(vr + e, -1, 1));
        let nl = norm(cross(
          [Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]],
          [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]
        ));
        const ni = S.inner(u);
        if (dot3(nl, ni) < 0) nl = [-nl[0], -nl[1], -nl[2]];

        const n = fr.dir(nl);
        const W = fr.pt(P);
        const front = dot3(n, VIEW_DIR) >= -0.05;

        const veinVal = 0.5 + 0.5 * Math.cos(vr * veinFreq * Math.PI);
        const veinMask = Math.pow(veinVal, 2.2) * smooth(0.06, 0.30, u) * (1.0 - 0.4 * smooth(0.86, 1.0, u));
        const midribMask = Math.exp(-(vr * vr) / 0.038);

        // Lily color blending: lime-jade nectar throat -> bold central blush stripe -> luminous white/pearl border
        const throatW = 1.0 - smooth(0.03, 0.28, u);
        const stripeW = smooth(0.08, 0.25, u) * (1.0 - smooth(0.32, 0.80, av)) * (1.0 - smooth(0.76, 0.98, u));
        const edgeW = smooth(0.56, 0.94, av) + smooth(0.80, 0.99, u) * 0.65;

        let frontCol = mix3(kindCfg.base, kindCfg.body, smooth(0.10, 0.45, u));
        frontCol = mix3(frontCol, kindCfg.stripe, stripeW * (isInner ? 0.86 : 0.72));
        frontCol = mix3(frontCol, kindCfg.edge, clamp(edgeW, 0, 1) * 0.90);
        frontCol = mix3(frontCol, kindCfg.vein, veinMask * 0.28);
        // Deep red in the middle of the flower, fading out to pink toward the tips and edges
        const redCol = kindCfg.red || [0.80, 0.05, 0.20];
        const redAmt = kindCfg.redAmt === undefined ? 0.9 : kindCfg.redAmt;
        let redW = (1.0 - smooth(0.28, 0.92, u)) * (1.0 - 0.40 * smooth(0.50, 1.0, av));
        redW += 0.70 * midribMask * (1.0 - smooth(0.35, 0.95, u));
        redW = clamp(redW, 0, 1) * redAmt;
        const redTone = mix3(redCol, [0.96, 0.34, 0.52], smooth(0.22, 0.90, u));
        frontCol = mix3(frontCol, redTone, redW);
        // Only a tiny hint of green right at the very base
        const grooveGlow = (1.0 - smooth(0.0, 0.10, u)) * 0.35 * (0.45 + 0.55 * midribMask);
        frontCol = mix3(frontCol, mix3(PAL.throatJade, PAL.throatLime, u * 2.5), grooveGlow * 0.6);
        frontCol = mix3(frontCol, kindCfg.edge, smooth(0.62, 0.98, av) * 0.35);
        // Crisp pearl rim on margins
        frontCol = mix3(frontCol, PAL.rimPearl, smooth(0.84, 1.0, av) * 0.75);

        // Characteristic lily papillae freckles!
        const sp = spotAt(petalSeed, u, vr, kindCfg.spotAmt);
        if (sp > 0) {
          frontCol = mix3(frontCol, kindCfg.spot, sp * 0.92);
        }

        let backCol = mix3(PAL.throatJade, kindCfg.back, smooth(0.08, 0.36, u));
        backCol = mix3(backCol, kindCfg.edge, smooth(0.64, 1.0, av) * 0.70);
        backCol = mix3(backCol, kindCfg.vein, veinMask * 0.30);

        const cupAO = 0.68 + 0.32 * smooth(0.0, 0.26, u);
        const midShade = 1.0 - 0.05 * veinMask + 0.06 * midribMask * (1.0 - u);
        const grain = 0.94 + 0.12 * rand();
        const bounce = front ? (1.0 - smooth(0.06, 0.36, u)) * 0.65 : 0.0;

        let c = shadeAndSpecular(n, frontCol, backCol, bounce);
        const mult = cupAO * midShade * grain;
        c = [Math.min(1, c[0] * mult), Math.min(1, c[1] * mult), Math.min(1, c[2] * mult)];
        if (rand() < 0.025 && sp === 0) c = mix3(c, [1.0, 0.96, 0.98], 0.55);

        const ptScale = sp > 0.35 ? 0.62 : 0.52;
        put(PTS, W, c, [ptScale, 0, 0], rand(), 0);
      }
    }

    // Delicate translucent edge wisps along petal margins
    for (let i = 0; i < nHair; i++) {
      const u = 0.18 + 0.82 * Math.pow(rand(), 0.85);
      const v = rand() < 0.5 ? -0.99 : 0.99;
      const P = S.pos(u, v);
      const Q = S.pos(Math.min(1.0, u + 0.028), v);
      let d = norm([Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]);
      d = norm([d[0] + rnd(-0.24, 0.24), d[1] + rnd(-0.24, 0.24), d[2] + rnd(-0.24, 0.24)]);
      const len = o.L * rnd(0.018, 0.042);
      const W = fr.pt(P);
      const V = fr.dir(d).map(x => x * len);
      const seed = rand();
      put(HAIR, W, kindCfg.hairBase, V, seed, 0);
      put(HAIR, W, PAL.rimPearl, V, seed, 1);
    }
  }

  // 6 long curved lily stamens with versatile rust-orange/gold anthers + 1 central jade pistil
  function addLilyStamensAndPistil(fr, scale, openAmt) {
    const nStam = 6;
    for (let i = 0; i < nStam; i++) {
      const a = (i + 0.5) / nStam * TAU + rnd(-0.08, 0.08);
      const ca = Math.cos(a), sa = Math.sin(a);
      const len = scale * rnd(0.62, 0.72) * mix(0.72, 1.0, openAmt);
      const flare = scale * rnd(0.14, 0.20) * mix(0.55, 1.0, openAmt);
      const curveUp = scale * rnd(0.05, 0.11);

      const at = t => {
        const rr = 0.016 * scale + flare * Math.pow(t, 1.25);
        const z = 0.015 * scale + len * t;
        // Gentle graceful upward lift near tip (in flower local +Y)
        const lift = curveUp * Math.pow(t, 2.2);
        return [ca * rr, sa * rr + lift, z];
      };

      // Filament points
      const nPts = 48;
      for (let k = 0; k < nPts; k++) {
        const t = (k + rand()) / nPts;
        const p = at(t);
        const jit = 0.0028 * scale;
        const wp = fr.pt([p[0] + rnd(-jit, jit), p[1] + rnd(-jit, jit), p[2] + rnd(-jit, jit)]);
        let col = mix3(PAL.filBase, PAL.filMid, smooth(0.08, 0.55, t));
        col = mix3(col, PAL.filTip, smooth(0.65, 1.0, t));
        const n = fr.dir(norm([ca, sa, 0.4]));
        const sh = (0.55 + 0.62 * Math.max(0, dot3(n, LIGHT))) * rnd(0.92, 1.08);
        put(PTS, wp, col.map(v => clamp(v * sh)), [0.46, 0, 0], rand(), 0);
      }

      // Silky filament HAIR line
      const p0 = fr.pt(at(0.05)), p1 = fr.pt(at(0.98));
      const fv = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
      const fseed = rand();
      put(HAIR, p0, PAL.filBase, fv, fseed, 0);
      put(HAIR, p0, PAL.filTip, fv, fseed, 1);

      // Versatile T-shaped pollen-laden anther balanced crosswise at filament tip
      const tip = at(1.0), prev = at(0.86);
      const tang = norm([tip[0] - prev[0], tip[1] - prev[1], tip[2] - prev[2]]);
      const side = norm(cross(tang, [ca, sa, 0.25]));
      const anthDir = norm([
        side[0] * 0.76 + tang[0] * rnd(-0.45, 0.45),
        side[1] * 0.76 + tang[1] * rnd(-0.45, 0.45) + 0.35,
        side[2] * 0.76 + tang[2] * rnd(-0.45, 0.45),
      ]);
      const anthOrt = norm(cross(tang, anthDir));
      const anthLen = scale * rnd(0.090, 0.120);
      const anthRad = scale * rnd(0.017, 0.023);

      for (let k = 0; k < 72; k++) {
        const s = (k / 71) * 2 - 1;
        const th = rand() * TAU;
        const prof = Math.sqrt(Math.max(0.08, 1.0 - s * s * 0.85));
        const rad = anthRad * prof * rnd(0.65, 1.28);
        const ap = [
          tip[0] + anthDir[0] * (s * anthLen * 0.5) + (anthOrt[0] * Math.cos(th) + tang[0] * Math.sin(th)) * rad,
          tip[1] + anthDir[1] * (s * anthLen * 0.5) + (anthOrt[1] * Math.cos(th) + tang[1] * Math.sin(th)) * rad,
          tip[2] + anthDir[2] * (s * anthLen * 0.5) + (anthOrt[2] * Math.cos(th) + tang[2] * Math.sin(th)) * rad,
        ];
        const n = fr.dir(norm([anthOrt[0] * Math.cos(th) + tang[0] * Math.sin(th), anthOrt[1] * Math.cos(th) + tang[1] * Math.sin(th), anthOrt[2] * Math.cos(th) + tang[2] * Math.sin(th)]));
        const diff = Math.max(0, dot3(n, LIGHT));
        let col = mix3(PAL.pollenDark, PAL.pollenRust, smooth(-0.4, 0.5, diff));
        col = mix3(col, PAL.pollenGold, Math.pow(diff, 1.4) * 0.85);
        const sh = rnd(0.88, 1.15);
        put(PTS, fr.pt(ap), col.map(v => clamp(v * sh)), [0.52, 0, 0], rand(), 0);
      }

      // Fine golden pollen grain wisps around the anther
      for (let k = 0; k < 5; k++) {
        const s = rnd(-0.85, 0.85);
        const ap = fr.pt([
          tip[0] + anthDir[0] * (s * anthLen * 0.5),
          tip[1] + anthDir[1] * (s * anthLen * 0.5),
          tip[2] + anthDir[2] * (s * anthLen * 0.5),
        ]);
        const dir = norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]).map(x => x * scale * rnd(0.015, 0.032));
        const seed = rand();
        put(HAIR, ap, PAL.pollenRust, dir, seed, 0);
        put(HAIR, ap, PAL.pollenGold, dir, seed, 1);
      }
    }

    // Central jade-green pistil (longer than stamens, ending in 3-lobed bulbous stigma)
    const pLen = scale * rnd(0.74, 0.84) * mix(0.75, 1.0, openAmt);
    const pAt = t => [0.025 * scale * Math.sin(t * 2.1), 0.065 * scale * Math.pow(t, 2.1), 0.015 * scale + pLen * t];
    for (let k = 0; k < 44; k++) {
      const t = (k + rand()) / 44;
      const p = pAt(t);
      const r = scale * (0.018 - 0.008 * Math.sin(t * Math.PI * 0.7));
      const th = rand() * TAU;
      const wp = fr.pt([p[0] + r * Math.cos(th), p[1] + r * Math.sin(th), p[2]]);
      const col = mix3(PAL.pistilJade, PAL.pistilTip, smooth(0.3, 0.95, t));
      const n = fr.dir(norm([Math.cos(th), Math.sin(th), 0.25]));
      const sh = 0.52 + 0.65 * Math.max(0, dot3(n, LIGHT));
      put(PTS, wp, col.map(v => clamp(v * sh)), [0.46, 0, 0], rand(), 0);
    }

    // 3-lobed plump stigma crown at tip of pistil
    const pTip = pAt(1.0);
    for (let l = 0; l < 3; l++) {
      const a = l * TAU / 3 + 0.3;
      const lc = [pTip[0] + Math.cos(a) * 0.016 * scale, pTip[1] + Math.sin(a) * 0.016 * scale, pTip[2] + 0.012 * scale];
      for (let k = 0; k < 28; k++) {
        const u = Math.cbrt(rand()), th = rand() * TAU, ph = Math.acos(rnd(-1, 1));
        const r = 0.020 * scale * u;
        const sp = [lc[0] + r * Math.sin(ph) * Math.cos(th), lc[1] + r * Math.sin(ph) * Math.sin(th), lc[2] + r * Math.cos(ph)];
        const n = fr.dir(norm([sp[0] - lc[0], sp[1] - lc[1], sp[2] - lc[2]]));
        const diff = Math.max(0, dot3(n, LIGHT));
        const col = mix3(PAL.pistilTip, PAL.stigmaRose, 0.45 + 0.35 * rnd(0, 1));
        const sh = 0.55 + 0.60 * diff;
        put(PTS, fr.pt(sp), col.map(v => clamp(v * sh)), [0.48, 0, 0], rand(), 0);
      }
    }
  }

  // Assemble a complete 6-tepal open lily flower
  function addOpenLily(pos, axis, scale, kindName, openAmt = 1.0, seedBase = 100) {
    const fr = frame(pos, axis);
    const kindCfg = LILY_KINDS[kindName];
    const baseAz = rnd(0, TAU);

    // 3 outer sepals + 3 alternating wider ruffled inner petals
    for (let i = 0; i < 6; i++) {
      const isInner = (i % 2) === 1;
      const az = baseAz + (i / 6) * TAU + rnd(-0.04, 0.04);
      const flare = mix(0.68, 1.0, openAmt);
      addLilyTepal(fr, {
        az,
        r0: scale * (isInner ? 0.028 : 0.024),
        z0: isInner ? 0.008 * scale : 0.0,
        L: scale * (isInner ? rnd(0.88, 0.96) : rnd(0.84, 0.92)),
        W: scale * (isInner ? rnd(0.245, 0.275) : rnd(0.190, 0.215)),
        phi0: (isInner ? 0.24 : 0.30) + rnd(-0.04, 0.04),
        a1: (isInner ? 0.85 : 0.92) * flare + rnd(-0.06, 0.06),
        a2: (isInner ? 1.02 : 1.12) * flare + rnd(-0.08, 0.08),
        k: isInner ? 0.22 : 0.26,
        edgeCurl: isInner ? 0.14 : 0.11,
        ruf: isInner ? rnd(0.085, 0.125) : rnd(0.025, 0.045),
        fr: rnd(15, 20),
        ph: rnd(0, TAU),
        tw: rnd(-0.10, 0.10),
        bend: rnd(-0.04, 0.04),
      }, kindCfg, seedBase + i * 37, isInner, 46, 26, 14);
    }

    addLilyStamensAndPistil(fr, scale, openAmt);
  }

  // Closed elongated 3-ribbed lily bud
  function addLilyBud(pos, axis, len, rad, kindName) {
    const fr = frame(pos, axis);
    const kindCfg = LILY_KINDS[kindName];
    const nu = 52, nth = 46;
    const rotPh = rnd(0, TAU);

    for (let iu = 0; iu < nu; iu++) {
      const u = (iu + rnd(0.1, 0.9)) / nu;
      // Fusiform bud profile: narrow base -> swell around u=0.35 -> pointed tip
      const prof = Math.sin(Math.PI * Math.pow(u, 0.66));
      const rBase = rad * Math.max(0.04, Math.pow(prof, 0.78)) * (1.0 - 0.85 * Math.pow(smooth(0.75, 1.0, u), 1.5));
      const z = u * len;

      for (let j = 0; j < nth; j++) {
        const th = (j + rnd(0.1, 0.9)) / nth * TAU;
        // Iconic 3-ribbed triangular lily bud cross-section
        const rib = 1.0 + 0.11 * Math.cos(3 * th + rotPh) * Math.sin(Math.PI * u);
        const r = rBase * rib;
        const x = r * Math.cos(th), y = r * Math.sin(th);
        const nLocal = norm([Math.cos(th), Math.sin(th), 0.35 * (0.4 - u)]);
        const n = fr.dir(nLocal);

        const seam = Math.pow(Math.max(0, Math.cos(3 * th + rotPh)), 6);
        let col = mix3(PAL.stemLight, PAL.throatLime, smooth(0.05, 0.42, u));
        col = mix3(col, kindCfg.base, smooth(0.32, 0.70, u));
        col = mix3(col, kindCfg.body, smooth(0.55, 0.96, u) * 0.85);
        col = mix3(col, PAL.throatJade, seam * (1.0 - smooth(0.55, 1.0, u)) * 0.55);

        const diff = Math.max(0, dot3(n, LIGHT));
        const wrap = clamp((diff + 0.35) / 1.35, 0, 1);
        const sh = (0.42 + 0.72 * wrap) * rnd(0.92, 1.08);
        const wp = fr.pt([x, y, z]);
        put(PTS, wp, col.map(v => clamp(v * sh)), [0.46, 0, 0], rand(), 0);
      }
    }
  }

  // Slender arching lanceolate lily leaf
  function addLilyLeaf(basePos, dir, upHint, len, width, droop = 0.16) {
    const d = norm(dir);
    const side = norm(cross(upHint, d));
    const nUp = norm(cross(d, side));
    const nu = 36, nv = 17;

    for (let iu = 0; iu < nu; iu++) {
      const u = (iu + rnd(0.1, 0.9)) / nu;
      const w = width * Math.sin(Math.PI * Math.pow(u, 0.72)) * (1.0 - 0.5 * smooth(0.8, 1.0, u));
      const spine = [
        basePos[0] + d[0] * len * u - nUp[0] * droop * len * u * u,
        basePos[1] + d[1] * len * u - nUp[1] * droop * len * u * u,
        basePos[2] + d[2] * len * u - nUp[2] * droop * len * u * u,
      ];
      const tang = norm([
        d[0] - nUp[0] * 2 * droop * u,
        d[1] - nUp[1] * 2 * droop * u,
        d[2] - nUp[2] * 2 * droop * u,
      ]);
      const lUp = norm(cross(tang, side));

      for (let iv = 0; iv < nv; iv++) {
        const v = (iv + rnd(0.1, 0.9)) / nv * 2 - 1;
        const av = Math.abs(v);
        const cup = 0.025 * len * v * v - 0.012 * len * Math.exp(-(v * v) / 0.03);
        const p = [
          spine[0] + side[0] * w * v + lUp[0] * cup,
          spine[1] + side[1] * w * v + lUp[1] * cup,
          spine[2] + side[2] * w * v + lUp[2] * cup,
        ];
        const isMid = av < 0.12;
        const vein = Math.pow(0.5 + 0.5 * Math.cos(v * 8 * Math.PI), 3) * (1.0 - av * 0.5);
        let col = mix3(PAL.leafDeep, PAL.leafMid, 0.25 + 0.65 * u);
        col = mix3(col, PAL.leafLight, smooth(0.35, 0.95, u) * 0.55);
        if (isMid) col = mix3(col, PAL.leafVein, 0.65);
        else if (vein > 0.5) col = mix3(col, PAL.leafVein, 0.22);

        const diff = Math.max(0, dot3(lUp, LIGHT));
        const back = Math.max(0, -dot3(lUp, LIGHT)) * 0.45;
        const sh = (0.36 + 0.72 * Math.max(diff, back)) * rnd(0.90, 1.10);
        put(PTS, p, col.map(v2 => clamp(v2 * sh)), [0.44, 0, 0], rand(), 0);
      }
    }
  }

  // Curved cylindrical stem
  function addStem(a, ctrl, b, r0, r1, nPts, cutFace = false) {
    for (let i = 0; i < nPts; i++) {
      const t = (i + rand()) / nPts;
      const m = 1 - t, th = rand() * TAU;
      const rad = mix(r0, r1, t);
      const c = [
        m * m * a[0] + 2 * m * t * ctrl[0] + t * t * b[0],
        m * m * a[1] + 2 * m * t * ctrl[1] + t * t * b[1],
        m * m * a[2] + 2 * m * t * ctrl[2] + t * t * b[2],
      ];
      const tang = norm([
        2 * m * (ctrl[0] - a[0]) + 2 * t * (b[0] - ctrl[0]),
        2 * m * (ctrl[1] - a[1]) + 2 * t * (b[1] - ctrl[1]),
        2 * m * (ctrl[2] - a[2]) + 2 * t * (b[2] - ctrl[2]),
      ]);
      const stFr = frame(c, tang);
      const nLocal = [Math.cos(th), Math.sin(th), 0];
      const n = stFr.dir(nLocal);
      const p = stFr.pt([nLocal[0] * rad, nLocal[1] * rad, 0]);
      const diff = Math.max(0, dot3(n, LIGHT));
      const col = mix3(PAL.stemDark, PAL.stemLight, diff);
      const sh = (0.36 + 0.74 * diff) * rnd(0.90, 1.10);
      put(PTS, p, col.map(v => clamp(v * sh)), [0.46, 0, 0], rand(), 0);
    }

    if (cutFace) {
      const endTang = norm([b[0] - ctrl[0], b[1] - ctrl[1], b[2] - ctrl[2]]);
      const endFr = frame(b, endTang);
      for (let k = 0; k < 38; k++) {
        const s = Math.sqrt(rand()) * r1 * 0.92, th = rand() * TAU;
        const p = endFr.pt([s * Math.cos(th), s * Math.sin(th), 0]);
        const col = mix3(PAL.stemLight, PAL.stemCut, 0.55 + 0.45 * (1 - s / r1));
        put(PTS, p, col, [0.46, 0, 0], rand(), 0);
      }
    }
  }

  // ---- Bouquet wrap: ruffled pink paper collar, gathered mauve skirt, satin tie ----
  const WAIST_Y = -0.52, WAIST_R = 0.14, HEM_Y = -1.05, SKIRT_R = 0.80;

  function skirtRadius(t, ph) {
    const base = WAIST_R + (SKIRT_R - WAIST_R) * Math.pow(t, 0.82);
    const pleat = Math.sin(9 * ph + 1.3 * t) + 0.45 * Math.sin(17 * ph - 0.9 * t);
    return base * (1.0 + 0.075 * Math.pow(t, 0.7) * pleat);
  }

  function addSkirt() {
    const rows = 96;
    for (let ir = 0; ir < rows; ir++) {
      const t = (ir + rnd(0.1, 0.9)) / rows;
      const baseR = WAIST_R + (SKIRT_R - WAIST_R) * Math.pow(t, 0.82);
      const cnt = Math.max(50, Math.round(480 * baseR + 50));
      for (let j = 0; j < cnt; j++) {
        const ph = (j + rnd(0.1, 0.9)) / cnt * TAU;
        const c = Math.cos(ph), s = Math.sin(ph);
        const r = skirtRadius(t, ph);
        const hem = 0.05 * Math.pow(t, 3) * (Math.abs(Math.sin(4.5 * ph + 0.6)) - 0.5);
        const y = mix(WAIST_Y - 0.02, HEM_Y, t) + hem;
        const pl = Math.cos(9 * ph + 1.3 * t);
        const n = norm([c - 0.30 * pl * s, 0.42, s + 0.30 * pl * c]);
        const diff = dot3(n, LIGHT);
        const lit = 0.46 + 0.62 * clamp((diff + 0.35) / 1.35, 0, 1);
        const fold = 0.80 + 0.20 * Math.sin(9 * ph + 1.3 * t);
        let col = mix3(PAL.wrapDark, PAL.wrapMid, smooth(0.0, 0.5, t));
        col = mix3(col, PAL.wrapBlush, smooth(0.45, 1.0, t) * 0.6);
        col = mix3(col, PAL.wrapPearl, smooth(0.95, 1.0, t) * 0.7);
        const sh = lit * fold * rnd(0.93, 1.07);
        put(PTS, [r * c, y, r * s], col.map(v => clamp(v * sh)), [0.86, 0, 0], rand(), 0);
      }
    }
  }

  // One wavy, ruffled paper layer shaped like an inverted cone under the flower dome
  function addCollar(o) {
    for (let ir = 0; ir < o.rows; ir++) {
      const t = (ir + rnd(0.1, 0.9)) / o.rows;
      const baseR = WAIST_R + (o.topR - WAIST_R) * Math.pow(t, o.curve);
      const cnt = Math.round(o.dens * baseR) + 36;
      for (let j = 0; j < cnt; j++) {
        const ph = (j + rnd(0.1, 0.9)) / cnt * TAU;
        const c = Math.cos(ph), s = Math.sin(ph);
        const wave = Math.sin(o.fr * ph + o.ph0 + 2.0 * t) + 0.5 * Math.sin(2.3 * o.fr * ph - 1.1 + 3.0 * t);
        const dW = Math.cos(o.fr * ph + o.ph0 + 2.0 * t);
        const k = Math.pow(t, 1.4);
        const r = baseR * (1.0 + o.amp * k * wave);
        const lip = o.lip * Math.pow(t, 3) * (Math.abs(Math.sin(0.5 * o.fr * ph + o.ph0)) - 0.4);
        const dip = -o.dip * Math.max(0, s) * Math.pow(t, 1.5);
        const y = mix(WAIST_Y + 0.03, o.topY, Math.pow(t, 0.9)) + lip + dip;
        const n = norm([-c * 0.55 - s * dW * 0.45, 0.85, -s * 0.55 + c * dW * 0.45]);
        const lit = 0.52 + 0.58 * clamp((dot3(n, LIGHT) + 0.35) / 1.35, 0, 1);
        const fold = 0.80 + 0.20 * clamp(0.5 + 0.35 * wave, 0, 1);
        let col = mix3(o.cBot, o.cTop, smooth(0.0, 0.7, t));
        col = mix3(col, o.rim, smooth(0.86, 1.0, t) * 0.8);
        const sh = lit * fold * rnd(0.94, 1.06);
        put(PTS, [r * c, y, r * s], col.map(v => clamp(v * sh)), [0.80, 0, 0], rand(), 0);
        if (o.gold && t > 0.975 && j % 3 === 0) {
          put(PTS, [r * c, y + 0.004, r * s], [0.99, 0.82, 0.58], [0.55, 0, 0], rand(), 0);
        }
      }
    }
  }

  function addBouquetWrapAndRibbon() {
    addSkirt();

    addCollar({ rows: 100, dens: 520, topY: -0.03, topR: 1.06, curve: 0.9, fr: 15, ph0: 0.4,
                amp: 0.07, lip: 0.07, dip: 0.10, gold: true,
                cBot: [0.82, 0.62, 0.72], cTop: [0.95, 0.78, 0.85], rim: [0.99, 0.90, 0.88] });
    addCollar({ rows: 100, dens: 500, topY: 0.01, topR: 0.93, curve: 0.9, fr: 11, ph0: 2.1,
                amp: 0.10, lip: 0.09, dip: 0.08, gold: false,
                cBot: [0.93, 0.78, 0.85], cTop: [0.995, 0.92, 0.95], rim: [1.0, 0.98, 0.98] });
    addCollar({ rows: 70, dens: 420, topY: -0.12, topR: 0.74, curve: 0.85, fr: 7, ph0: 4.0,
                amp: 0.14, lip: 0.10, dip: 0.12, gold: false,
                cBot: [0.90, 0.74, 0.82], cTop: [1.0, 0.95, 0.96], rim: [1.0, 0.98, 0.98] });

    // Satin band around the waist
    const bandR = WAIST_R + 0.022;
    const nBand = 220;
    for (let j = 0; j < nBand; j++) {
      const ph = (j + rnd(0.1, 0.9)) / nBand * TAU;
      const c = Math.cos(ph), s = Math.sin(ph);
      for (let k = 0; k < 14; k++) {
        const dy = ((k + rnd(0.1, 0.9)) / 14 - 0.5) * 0.044;
        const r = bandR + 0.008 * Math.sin(9 * ph);
        const n = norm([c, dy * 6, s]);
        const diff = Math.max(0, dot3(n, LIGHT));
        const spec = Math.pow(Math.max(0, dot3(n, norm([LIGHT[0] + VIEW_DIR[0], LIGHT[1] + VIEW_DIR[1], LIGHT[2] + VIEW_DIR[2]]))), 16);
        let col = mix3(PAL.ribDeep, PAL.ribMid, 0.35 + 0.65 * diff);
        col = mix3(col, PAL.ribHighlight, spec * 0.75 + (Math.abs(dy) > 0.018 ? 0.25 : 0));
        put(PTS, [r * c, WAIST_Y + dy, r * s], col, [0.50, 0, 0], rand(), 0);
      }
    }

    // Knot and small bow loops on the front
    const knotPos = [0.0, WAIST_Y, bandR + 0.018];
    for (let k = 0; k < 220; k++) {
      const u = rnd(-1, 1), v = rnd(-1, 1);
      const x = knotPos[0] + u * 0.032, y = knotPos[1] + v * 0.028;
      const z = knotPos[2] + 0.020 * Math.sqrt(Math.max(0, 1 - 0.7 * (u * u + v * v)));
      const n = norm([u * 0.6, v * 0.6, 1]);
      const diff = Math.max(0, dot3(n, LIGHT));
      put(PTS, [x, y, z], mix3(PAL.ribMid, PAL.ribHighlight, diff * 0.7), [0.50, 0, 0], rand(), 0);
    }
    for (const side of [-1, 1]) {
      const nu = 44, nv = 22;
      for (let iu = 0; iu < nu; iu++) {
        const u = (iu + rnd(0.1, 0.9)) / nu;
        const ang = u * TAU;
        const lx = side * (0.02 + 0.125 * Math.sin(u * Math.PI));
        const ly = 0.035 * Math.sin(ang) + 0.022 * Math.sin(u * Math.PI);
        const lz = 0.042 * Math.sin(u * Math.PI) + 0.018 * Math.cos(ang);
        const w = 0.034 * (0.35 + 0.65 * Math.sin(u * Math.PI));
        for (let iv = 0; iv < nv; iv++) {
          const v = (iv + rnd(0.1, 0.9)) / nv * 2 - 1;
          const n = norm([side * 0.35 * Math.cos(u * Math.PI), v * 0.45, Math.sin(u * Math.PI) + 0.3]);
          const diff = Math.max(0, dot3(n, LIGHT));
          let col = mix3(PAL.ribDeep, PAL.ribMid, 0.30 + 0.65 * diff);
          col = mix3(col, PAL.ribHighlight, Math.pow(diff, 8) * 0.55 + (Math.abs(v) > 0.8 ? 0.25 : 0));
          put(PTS, [knotPos[0] + lx, knotPos[1] + ly + v * w, knotPos[2] + lz], col, [0.50, 0, 0], rand(), 0);
        }
      }
    }

    // Two satin tails that follow the skirt's surface down the front
    for (const side of [-1, 1]) {
      const nu = 64, nv = 16;
      const tailLen = side < 0 ? 0.40 : 0.34;
      for (let iu = 0; iu < nu; iu++) {
        const u = (iu + rnd(0.1, 0.9)) / nu;
        const y = WAIST_Y - 0.03 - tailLen * u;
        const tt = clamp((WAIST_Y - 0.02 - y) / (WAIST_Y - 0.02 - HEM_Y), 0, 1);
        const cx = side * (0.03 + 0.11 * Math.pow(u, 0.85)) + 0.015 * Math.sin(u * 5.2 + side);
        const r0 = skirtRadius(tt, Math.PI / 2);
        const phi = Math.acos(clamp(cx / r0, -1, 1));
        const surfZ = skirtRadius(tt, phi) * Math.sin(phi) + 0.02;
        const w = 0.026 * (1.0 + 0.25 * u);
        for (let iv = 0; iv < nv; iv++) {
          const v = (iv + rnd(0.1, 0.9)) / nv * 2 - 1;
          if (u > 0.90 && Math.abs(v) < (u - 0.90) / 0.10 * 0.85) continue;
          const n = norm([side * 0.2, 0.15, 0.95]);
          const diff = Math.max(0, dot3(n, LIGHT));
          let col = mix3(PAL.ribDeep, PAL.ribMid, 0.32 + 0.65 * diff);
          col = mix3(col, PAL.ribHighlight, Math.pow(diff, 10) * 0.45 + (Math.abs(v) > 0.82 ? 0.22 : 0));
          put(PTS, [cx + v * w, y, surfZ + 0.006 * Math.cos(u * 6.0) * v], col, [0.50, 0, 0], rand(), 0);
        }
      }
    }
  }

  // ---- Dome of lilies ----
  const DOME_C = [0.0, 0.02, 0.0];
  const DOME_RX = 0.84, DOME_RY = 0.74;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  function domePoint(cth, ph, k) {
    const sth = Math.sqrt(Math.max(0, 1 - cth * cth));
    const d = [sth * Math.cos(ph), cth, sth * Math.sin(ph)];
    const p = [DOME_C[0] + DOME_RX * k * d[0], DOME_C[1] + DOME_RY * k * d[1], DOME_C[2] + DOME_RX * k * d[2]];
    // outward normal of the ellipsoid, tilted slightly upward like a hand-tied bouquet
    const ax = norm([d[0] / DOME_RX, d[1] / DOME_RY + 0.20 * sth, d[2] / DOME_RX]);
    return { p, ax, sth };
  }

  function buildBouquetOfLilies() {
    const neck = [0.0, WAIST_Y, 0.0];

    // 1. Foliage filler shell so there is never a see-through hole between blooms
    for (let i = 0; i < 17000; i++) {
      const cth = rnd(-0.60, 1.0), ph = rand() * TAU;
      const sth = Math.sqrt(1 - cth * cth);
      const k = 0.64;
      const p = [DOME_RX * k * sth * Math.cos(ph), DOME_C[1] + DOME_RY * k * cth, DOME_RX * k * sth * Math.sin(ph)];
      let col = mix3(PAL.leafMid, PAL.leafLight, rand() * 0.9);
      if (rand() < 0.18) col = mix3(col, [0.86, 0.42, 0.58], 0.45);
      const sh = rnd(0.50, 0.95);
      put(PTS, p, col.map(v => clamp(v * sh)), [0.58, 0, 0], rand(), 0);
    }

    // 2. Lily blooms spread evenly over the dome (golden-angle spiral)
    const KINDS = ['rosy', 'rosy', 'blush', 'stargazer', 'rosy', 'blush', 'rosy', 'rosy'];
    const NB = 50;
    const cosMax = Math.cos(1.50);
    for (let i = 0; i < NB; i++) {
      const f = (i + 0.5) / NB;
      const cth = 1 - (1 - cosMax) * f;
      const ph = i * GOLDEN + rnd(-0.07, 0.07);
      const k = 0.95 + 0.10 * rand();
      const { p, ax } = domePoint(cth, ph, k);
      const kind = KINDS[(rand() * KINDS.length) | 0];
      const scale = rnd(0.29, 0.35);
      addOpenLily(p, ax, scale, kind, rnd(0.80, 1.0), 100 + i * 211);

      const base = add3(p, ax, -0.04);
      const ctrl = [base[0] * 0.4, mix(base[1], neck[1], 0.5), base[2] * 0.4];
      addStem(base, ctrl, [neck[0] + rnd(-0.03, 0.03), neck[1], neck[2] + rnd(-0.03, 0.03)], 0.018, 0.016, 200, false);
    }

    // 3. Pointed lily buds poking out between the blooms
    const NBUD = 28;
    for (let i = 0; i < NBUD; i++) {
      const cth = rnd(0.04, 0.95);
      const ph = i * GOLDEN * 1.7 + rnd(-0.2, 0.2);
      const { p, ax } = domePoint(cth, ph, 0.80);
      const kind = ['stargazer', 'rosy', 'blush'][(rand() * 3) | 0];
      addLilyBud(p, ax, rnd(0.24, 0.34), rnd(0.040, 0.052), kind);
    }

    // 4. A few dark leaves peeking out around the rim and between blooms
    for (let i = 0; i < 18; i++) {
      const rim = i < 12;
      const cth = rim ? rnd(0.0, 0.10) : rnd(0.35, 0.80);
      const ph = i * GOLDEN * 2.3 + rnd(-0.2, 0.2);
      const { p } = domePoint(cth, ph, 0.80);
      const c = Math.cos(ph), s = Math.sin(ph);
      const dir = rim ? [c, rnd(0.30, 0.60), s] : [c * 0.6, rnd(0.8, 1.1), s * 0.6];
      addLilyLeaf(p, dir, [0, 1, 0], rnd(0.26, 0.38), rnd(0.045, 0.062), rnd(0.14, 0.24));
    }

    // 5. Wrap, collar and satin ribbon
    addBouquetWrapAndRibbon();

    // 5b. Every stem fanning out below the wrap, with fresh-cut ends
    const NS = 44;
    for (let i = 0; i < NS; i++) {
      const a = i * GOLDEN + rnd(-0.1, 0.1);
      const frac = Math.sqrt((i + 0.5) / NS);
      const rBot = 0.04 + 0.20 * frac;
      const rTop = 0.012 + 0.05 * frac;
      const ey = -1.68 - rnd(0.0, 0.04);
      const pTop = [rTop * Math.cos(a), WAIST_Y + 0.05, rTop * Math.sin(a)];
      const pMid = [mix(rTop, rBot, 0.45) * Math.cos(a), mix(WAIST_Y, ey, 0.5), mix(rTop, rBot, 0.45) * Math.sin(a)];
      const pBot = [rBot * Math.cos(a), ey, rBot * Math.sin(a)];
      addStem(pTop, pMid, pBot, 0.020, 0.019, 700, true);
    }

    // 6. A few floating pollen and petal motes
    for (let i = 0; i < 220; i++) {
      const r = rnd(0.7, 1.75), th = rand() * TAU;
      const y = rnd(-0.9, 1.3);
      const kind = rand();
      const col = kind < 0.45 ? [1.0, 0.86, 0.93] : (kind < 0.82 ? [1.0, 0.88, 0.54] : [0.98, 0.62, 0.78]);
      const sh = rnd(0.55, 1.0);
      put(PTS, [r * Math.cos(th), y, r * Math.sin(th)], col.map(v => v * sh), [0.55, 0, 0], rand(), 0);
    }
  }

  buildBouquetOfLilies();

  // ---- WebGL Shaders & Rendering Pipeline ----
  const VS = `
  attribute vec3 aPos, aCol, aVec;
  attribute vec2 aSF;
  uniform mat3 uR;
  uniform float uT, uF, uAsp, uPs, uAlpha, uBias, uHair, uCamDist, uPtMode;
  varying vec4 vC;

  vec3 flow(vec3 p, float t){
    return vec3(
      sin(p.y*1.7 + t*0.48) + 0.55*sin(p.z*2.8 + p.x*1.2 + t*0.33),
      sin(p.x*1.9 + t*0.42 + 1.5) + 0.55*sin(p.z*2.4 - t*0.37 + p.y*0.8),
      sin(p.x*2.5 + p.y*1.0 + t*0.39) + 0.55*sin(p.y*2.2 - t*0.46));
  }

  void main(){
    float s = aSF.x, tip = aSF.y;
    vec3 p = aPos;
    // Anchor gently near the ribbon waist (0, -0.34, 0) while outer blooms, buds, leaves & ribbon tails breathe
    float distTie = length(p - vec3(0.0, -0.52, 0.0));
    float swayMask = smoothstep(0.18, 1.15, distTie);
    p += (0.004 + 0.018 * swayMask) * flow(p, uT);
    p += (0.002 + 0.006 * swayMask) * flow(p*3.5 + 3.0, uT*1.7);
    p += 0.0016 * vec3(sin(uT*2.1 + s*85.0), cos(uT*2.5 + s*67.0), sin(uT*1.6 + s*49.0));

    vec3 hv = aVec * uHair * (0.75 + 0.35*sin(uT*1.3 + s*37.0));
    hv += length(aVec) * 0.22 * vec3(sin(uT*1.9 + s*59.0), cos(uT*1.6 + s*43.0), sin(uT*1.2 + s*31.0));
    p += tip * (1.0 - uPtMode) * hv;

    vec3 q = uR * p;
    float w = uCamDist - q.z;
    float ptScale = (uPtMode > 0.5 && aVec.x > 0.0) ? aVec.x : 1.0;
    gl_Position = vec4(q.x*uF/uAsp, (q.y + 0.34)*uF, (-q.z*0.14 - uBias)*w, w);
    gl_PointSize = uPs * ptScale * uCamDist / w;
    vC = vec4(aCol, uAlpha * (1.0 - 0.38*tip));
  }`;

  const FS = `
  precision mediump float;
  uniform float uCircle;
  varying vec4 vC;
  void main(){
    if (uCircle > 0.5) {
      vec2 pc = gl_PointCoord - 0.5;
      float r2 = dot(pc, pc);
      if (r2 > 0.25) discard;
      float rim = 1.0 - 0.16 * smoothstep(0.08, 0.25, r2);
      gl_FragColor = vec4(vC.rgb * rim, vC.a);
    } else {
      gl_FragColor = vC;
    }
  }`;

  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  const loc = {};
  for (const n of ['aPos', 'aCol', 'aVec', 'aSF']) loc[n] = gl.getAttribLocation(prog, n);
  const U = {};
  for (const n of ['uR', 'uT', 'uF', 'uAsp', 'uPs', 'uAlpha', 'uBias', 'uHair', 'uCamDist', 'uPtMode', 'uCircle']) {
    U[n] = gl.getUniformLocation(prog, n);
  }

  function buf(arr) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    return { b, n: arr.length / 11 };
  }
  const B = { pts: buf(PTS), hair: buf(HAIR) };

  function bind(o) {
    gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
    const S = 44;
    gl.enableVertexAttribArray(loc.aPos); gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, S, 0);
    gl.enableVertexAttribArray(loc.aCol); gl.vertexAttribPointer(loc.aCol, 3, gl.FLOAT, false, S, 12);
    gl.enableVertexAttribArray(loc.aVec); gl.vertexAttribPointer(loc.aVec, 3, gl.FLOAT, false, S, 24);
    gl.enableVertexAttribArray(loc.aSF);  gl.vertexAttribPointer(loc.aSF, 2, gl.FLOAT, false, S, 36);
  }

  let W, H, DPR;
  function resize() {
    const isMobile = window.matchMedia('(max-width: 600px)').matches;
    DPR = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    gl.viewport(0, 0, cv.width, cv.height);
  }
  addEventListener('resize', resize);
  resize();

  // Smooth hover parallax + drag-to-orbit 360° & scroll-to-zoom
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const cam = { yaw: -0.14, pitch: 0.50, zoom: 1.0, tYaw: -0.14, tPitch: 0.50, tZoom: 1.0, drag: false, lx: 0, ly: 0 };
  addEventListener('pointerdown', e => { cam.drag = true; cam.lx = e.clientX; cam.ly = e.clientY; });
  addEventListener('pointerup', () => { cam.drag = false; });
  addEventListener('pointercancel', () => { cam.drag = false; });
  addEventListener('pointermove', e => {
    mouse.tx = e.clientX / W * 2 - 1;
    mouse.ty = e.clientY / H * 2 - 1;
    if (cam.drag) {
      cam.tYaw += (e.clientX - cam.lx) * 0.007;
      cam.tPitch = clamp(cam.tPitch + (e.clientY - cam.ly) * 0.007, -0.50, 1.48);
      cam.lx = e.clientX; cam.ly = e.clientY;
    }
  });
  addEventListener('wheel', e => {
    e.preventDefault();
    cam.tZoom = clamp(cam.tZoom * (1 - e.deltaY * 0.001), 0.55, 2.4);
  }, { passive: false });

  const ambient = document.getElementById('ambient');
  const moteCount = window.matchMedia('(max-width: 600px)').matches ? 12 : 18;
  for (let i = 0; i < moteCount; i++) {
    const mote = document.createElement('i');
    mote.className = 'mote';
    mote.style.setProperty('--x', `${rnd(8, 92).toFixed(1)}%`);
    mote.style.setProperty('--y', `${rnd(12, 88).toFixed(1)}%`);
    mote.style.setProperty('--size', `${rnd(1, 3).toFixed(1)}px`);
    mote.style.setProperty('--opacity', rnd(0.12, 0.42).toFixed(2));
    mote.style.setProperty('--duration', `${rnd(7, 16).toFixed(1)}s`);
    mote.style.setProperty('--delay', `${rnd(-16, 0).toFixed(1)}s`);
    ambient.appendChild(mote);
  }
  addEventListener('pointermove', e => {
    ambient.style.setProperty('--mx', `${e.clientX / W * 100}%`);
    ambient.style.setProperty('--my', `${e.clientY / H * 100}%`);
  });

  let paused = false, t = 0, last = performance.now();
  addEventListener('keydown', e => {
    if (e.key === ' ') { paused = !paused; e.preventDefault(); }
    if (e.key === 'r' || e.key === 'R') { cam.tYaw = -0.14; cam.tPitch = 0.50; cam.tZoom = 1.0; }
  });

  function frameLoop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) t += dt;

    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    cam.yaw += (cam.tYaw - cam.yaw) * 0.08;
    cam.pitch += (cam.tPitch - cam.pitch) * 0.08;
    cam.zoom += (cam.tZoom - cam.zoom) * 0.10;

    const ay = cam.yaw + Math.sin(t * 0.22) * 0.08 + mouse.x * 0.22;
    const ax = cam.pitch + Math.sin(t * 0.17 + 1.0) * 0.03 + mouse.y * 0.14;
    const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
    // R = Rx(ax) * Ry(ay) in column-major order
    const R = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
    const asp = cv.width / cv.height;
    const camDist = 6.2;

    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.uniformMatrix3fv(U.uR, false, R);
    gl.uniform1f(U.uT, t);
    gl.uniform1f(U.uAsp, asp);
    gl.uniform1f(U.uCamDist, camDist);
    gl.uniform1f(U.uF, cam.zoom * Math.min(camDist / 1.72, camDist * asp / 1.25));
    gl.uniform1f(U.uPs, Math.max(2.6, Math.min(cv.height, cv.width * 1.2) / 900 * 4.9 * Math.pow(cam.zoom, 0.45)));
    gl.uniform1f(U.uHair, 1.0 + 0.25 * Math.sin(t * 0.55));

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.uniform1f(U.uPtMode, 1.0);
    gl.uniform1f(U.uCircle, 1.0);
    gl.uniform1f(U.uAlpha, 1.0);
    gl.uniform1f(U.uBias, 0.0);
    bind(B.pts);
    gl.drawArrays(gl.POINTS, 0, B.pts.n);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(U.uPtMode, 0.0);
    gl.uniform1f(U.uCircle, 0.0);
    gl.uniform1f(U.uAlpha, 0.55);
    gl.uniform1f(U.uBias, 0.003);
    bind(B.hair);
    gl.drawArrays(gl.LINES, 0, B.hair.n);

    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);

  // Dedication (supports ?to=Name in URL)
  const TO_NAME = new URLSearchParams(location.search).get('to') || '';
  const dedEl = document.getElementById('dedication');
  dedEl.textContent = TO_NAME ? `for ${TO_NAME}` : 'for yumi';
})();
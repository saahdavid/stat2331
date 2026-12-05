/* Power calculator (power.html), STAT 2331: a one-sample t test for a mean (s is a planning value) or a z test for a proportion.
   Top curve: sampling distribution of the statistic when H₀ is true, α shaded.
   Bottom curve: the same statistic when the chosen alternative is true, power shaded, β outlined.
   Every number can be reproduced on a TI-84 (invT, tcdf, invNorm, normalcdf) or in Excel (T.INV, T.DIST, NORM.S.INV, NORM.DIST).
   Mean: the classroom method. Cutoff x̄* = μ₀ ± t*·s/√n, then P(x̄ beyond x̄* | μₐ) with the same t distribution (df = n − 1).
   The exact noncentral-t power is also computed, only for a note.
   Pure part (Power.compute) also runs in Node for tests. */
(function (root) {
  'use strict';
  const S = root.Stats || {};
  // Φ and Φ⁻¹ (fallbacks when stats.js is absent, e.g. in Node tests)
  const erf = x => { const t = 1 / (1 + 0.5 * Math.abs(x)); const y = 1 - t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? y : -y; };
  const Phi = z => S.normalCDF ? S.normalCDF(z) : (z === Infinity ? 1 : z === -Infinity ? 0 : 0.5 * (1 + erf(z / Math.SQRT2)));
  const PhiInv = p => { if (S.normalInv) return S.normalInv(p); let lo = -10, hi = 10; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
  const r = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
  /* ---------- the t distribution and the noncentral t (power of a t test) ----------
     T' = (Z + δ)/√(V/ν) with V ~ χ²(ν). Writing V = x² gives smooth integrals over x, done by Simpson's rule. */
  const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  const lgam = x => { if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgam(1 - x); x -= 1; let a = LG[0]; const t = x + 7.5; for (let i = 1; i < 9; i++) a += LG[i] / (x + i); return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a); };
  const PhiQ = z => 0.5 * (1 + erf(z / Math.SQRT2)); // fast Φ (error about 1e-7), used inside the integrals only
  const phi = z => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  function nctInt(nu, g, N) {
    const a = Math.max(0, Math.sqrt(nu) - 9), b = Math.sqrt(nu) + 9, h = (b - a) / N, lc = Math.LN2 - (nu / 2) * Math.LN2 - lgam(nu / 2);
    const w = x => x > 0 ? Math.exp(lc + (nu - 1) * Math.log(x) - x * x / 2) : (nu === 1 ? Math.exp(lc) : 0);
    let s = 0; for (let i = 0; i <= N; i++) { const x = a + i * h; s += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * w(x) * g(x); }
    return s * h / 3;
  }
  const nctCDF = (t, nu, d) => nctInt(nu, x => PhiQ(t * x / Math.sqrt(nu) - d), 2000);
  const nctPDF = (t, nu, d) => nctInt(nu, x => (x / Math.sqrt(nu)) * phi(t * x / Math.sqrt(nu) - d), 800);
  const tPDF = (t, nu) => Math.exp(lgam((nu + 1) / 2) - lgam(nu / 2) - 0.5 * Math.log(nu * Math.PI) - (nu + 1) / 2 * Math.log(1 + t * t / nu));
  const tCDF = (t, nu) => S.tCDF ? S.tCDF(t, nu) : nctCDF(t, nu, 0);
  const tInv = (p, nu) => { if (S.tInv) return S.tInv(p, nu); let lo = -200, hi = 200; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (tCDF(m, nu) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
  const sideOf = o => o.alt === o.h0 ? 'equal' : (o.dir === 'gt' && o.alt < o.h0) || (o.dir === 'lt' && o.alt > o.h0) ? 'opposite' : '';

  /* o: { mode:'mean'|'prop', h0, dir:'gt'|'lt'|'ne', sigma (= planning s), n, alpha, alt } */
  function compute(o) {
    const n = o.n, dir = o.dir, tail = dir === 'ne' ? o.alpha / 2 : o.alpha;
    if (o.mode !== 'prop') {
      const nu = n - 1, se = o.sigma / Math.sqrt(n);
      const tc = r(tInv(1 - tail, nu), 3);
      const cuts = dir === 'gt' ? [o.h0 + tc * se] : dir === 'lt' ? [o.h0 - tc * se] : [o.h0 - tc * se, o.h0 + tc * se];
      const tA = cuts.map(v => (v - o.alt) / se);
      const power = dir === 'gt' ? 1 - tCDF(tA[0], nu) : dir === 'lt' ? tCDF(tA[0], nu) : tCDF(tA[0], nu) + 1 - tCDF(tA[1], nu);
      const delta = (o.alt - o.h0) / se, tx = tInv(1 - tail, nu);
      const exact = dir === 'gt' ? 1 - nctCDF(tx, nu, delta) : dir === 'lt' ? nctCDF(-tx, nu, delta) : nctCDF(-tx, nu, delta) + 1 - nctCDF(tx, nu, delta);
      return { t: true, nu, se0: se, seA: se, tc, cuts, tA, power, beta: 1 - power, exact, cond: [], wrongSide: sideOf(o) };
    }
    const se0 = Math.sqrt(o.h0 * (1 - o.h0) / n), seA = Math.sqrt(o.alt * (1 - o.alt) / n);
    const zs = r(PhiInv(1 - tail), 3);
    const cuts = dir === 'gt' ? [o.h0 + zs * se0] : dir === 'lt' ? [o.h0 - zs * se0] : [o.h0 - zs * se0, o.h0 + zs * se0];
    const zA = cuts.map(v => (v - o.alt) / seA);
    const T = z => r(Phi(r(z, 2)), 4);   // table: z to 2 decimals, 4-decimal areas
    const tablePower = dir === 'gt' ? r(1 - T(zA[0]), 4) : dir === 'lt' ? T(zA[0]) : r(T(zA[0]) + 1 - T(zA[1]), 4);
    const zx = PhiInv(1 - tail), cx = dir === 'gt' ? [o.h0 + zx * se0] : dir === 'lt' ? [o.h0 - zx * se0] : [o.h0 - zx * se0, o.h0 + zx * se0];
    const zAx = cx.map(v => (v - o.alt) / seA);
    const power = dir === 'gt' ? 1 - Phi(zAx[0]) : dir === 'lt' ? Phi(zAx[0]) : Phi(zAx[0]) + 1 - Phi(zAx[1]);
    const cond = [['p_0', o.h0], ['p_a', o.alt]].filter(([, p]) => n * p < 10 || n * (1 - p) < 10).map(([k, p]) => ({ k, p, np: n * p, nq: n * (1 - p) }));
    return { se0, seA, zs, cuts, zA, power, beta: 1 - power, tablePower, cond, wrongSide: sideOf(o) };
  }

  const api = { compute, nctCDF, Phi, PhiInv };
  root.Power = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root.document) return;

  /* ---------------- browser ---------------- */
  const DEF = { mean: { h0: 0, dir: 'gt', sigma: 1, n: 10, alpha: 0.05, alt: 0.8 }, prop: { h0: 0.5, dir: 'gt', n: 100, alpha: 0.05, alt: 0.6 } };
  const $ = id => document.getElementById(id);
  const fmt = (x, d = 4) => { if (!isFinite(x)) return String(x); const s = r(x, d).toFixed(d).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
  const fa = x => String(r(x, 3)), f3 = x => r(x, 3).toFixed(3), f4 = x => r(x, 4).toFixed(4), f2 = x => r(x, 2).toFixed(2);
  const neg = s => String(s).replace(/^-/, '−');
  const tex = (el, s, display) => { if (!el) return; if (root.katex) { try { root.katex.render(s, el, { throwOnError: false, displayMode: !!display }); return; } catch (e) { /* fall through */ } } el.textContent = s; };
  let state = null, app = null;

  function init() {
    app = $('power-app'); if (!app) return;
    state = readURL() || Object.assign({ mode: 'mean' }, DEF.mean);
    // static math in labels
    app.querySelectorAll('.math').forEach(el => { if (!el.dataset.rendered) { tex(el, el.textContent); el.dataset.rendered = '1'; } });
    app.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
    ['pw-null', 'pw-sigma', 'pw-n', 'pw-alt'].forEach(id => $(id).addEventListener('input', fromInputs));
    $('pw-alpha').addEventListener('input', fromInputs);
    app.querySelectorAll('input[name=pw-dir]').forEach(x => x.addEventListener('change', fromInputs));
    $('pw-reset').addEventListener('click', () => { state = Object.assign({ mode: state.mode }, DEF[state.mode]); $('pw-raise-msg').textContent = ''; toInputs(); update(); });
    $('pw-copy').addEventListener('click', copyLink);
    app.querySelectorAll('[data-raise]').forEach(b => b.addEventListener('click', () => raise(b.dataset.raise)));
    toInputs(); update();
    let rt; root.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const c = compute(state); draw(state, c); }, 120); });
  }

  function readURL() {
    const q = new URLSearchParams(location.search); if (!q.has('mode')) return null;
    const mode = q.get('mode') === 'prop' ? 'prop' : 'mean', d = DEF[mode], num = (k, v) => { const x = parseFloat(q.get(k)); return isFinite(x) ? x : v; };
    return { mode, h0: num('h0', d.h0), dir: ['gt', 'lt', 'ne'].includes(q.get('dir')) ? q.get('dir') : d.dir, sigma: num('sigma', d.sigma || 1), n: Math.round(num('n', d.n)), alpha: Math.min(0.2, Math.max(0.01, num('alpha', d.alpha))), alt: num('alt', d.alt) };
  }
  function linkFor(s) {
    const q = new URLSearchParams({ mode: s.mode, h0: s.h0, dir: s.dir, n: s.n, alpha: s.alpha, alt: s.alt }); if (s.mode !== 'prop') q.set('sigma', s.sigma);
    return location.origin + location.pathname + '?' + q.toString();
  }
  function copyLink() {
    const url = linkFor(state), msg = $('pw-copied');
    const done = ok => { msg.textContent = ok ? 'Link copied. Anyone who opens it sees this exact setup.' : url; };
    try { navigator.clipboard.writeText(url).then(() => done(true), () => done(false)); } catch (e) { done(false); }
  }

  function setMode(mode) {
    if (mode === state.mode) return;
    state = Object.assign({ mode }, DEF[mode]); $('pw-raise-msg').textContent = ''; toInputs(); update();
  }
  function toInputs() {
    app.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
    app.querySelectorAll('[data-only]').forEach(el => { el.hidden = !el.dataset.only.split(' ').includes(state.mode); });
    $('pw-null').value = state.h0; $('pw-sigma').value = state.sigma ?? 1; $('pw-n').value = state.n; $('pw-alt').value = state.alt;
    $('pw-alpha').value = state.alpha; $('pw-alpha-out').textContent = fa(state.alpha);
    app.querySelectorAll('input[name=pw-dir]').forEach(x => { x.checked = x.value === state.dir; });
    labels();
  }
  function labels() {
    const P = state.mode === 'prop' ? 'p' : '\\mu', v = fmt(state.h0);
    const set = (k, s) => app.querySelectorAll(`[data-sym="${k}"]`).forEach(el => tex(el, s));
    set('h0', `H_0\\!:\\ ${P} =`); set('ha', `H_a\\!:`);
    set('gt', `${P} > ${v}`); set('lt', `${P} < ${v}`); set('ne', `${P} \\ne ${v}`);
    set('alt', `\\text{alternative } ${P}_a =`);
  }
  function fromInputs() {
    const num = id => parseFloat(String($(id).value).replace('−', '-'));
    const s = { mode: state.mode, h0: num('pw-null'), dir: (app.querySelector('input[name=pw-dir]:checked') || {}).value || 'gt', sigma: num('pw-sigma'), n: num('pw-n'), alpha: parseFloat($('pw-alpha').value), alt: num('pw-alt') };
    $('pw-alpha-out').textContent = fa(s.alpha);
    const err = validate(s), box = $('pw-error');
    if (err) { box.textContent = err; box.hidden = false; return; }
    box.hidden = true; state = s; labels(); update();
  }
  function validate(s) {
    if (!isFinite(s.h0)) return 'Enter a number for the null value.';
    if (!isFinite(s.alt)) return 'Enter a number for the alternative.';
    if (!isFinite(s.n) || s.n < 2 || Math.round(s.n) !== s.n) return 'n must be a whole number, at least 2.';
    if (s.n > 100000) return 'Use n of 100,000 or less.';
    if (s.mode !== 'prop' && !(s.sigma > 0)) return 's must be greater than 0.';
    if (s.mode === 'prop' && !(s.h0 > 0 && s.h0 < 1)) return 'p₀ must be between 0 and 1.';
    if (s.mode === 'prop' && !(s.alt > 0 && s.alt < 1)) return 'The alternative p must be between 0 and 1.';
    return '';
  }

  function raise(kind) {
    const before = compute(state).power, s = Object.assign({}, state); let what = '';
    if (kind === 'n') { s.n = Math.min(100000, s.n * 2); what = `n: ${state.n} → ${s.n}`; }
    else if (kind === 'alpha') { s.alpha = state.alpha >= 0.1 ? Math.min(0.2, r(state.alpha + 0.05, 2)) : 0.1; what = `α: ${fa(state.alpha)} → ${fa(s.alpha)}`; }
    else if (kind === 'sigma') { s.sigma = r(state.sigma / 2, 6); what = `s: ${fmt(state.sigma)} → ${fmt(s.sigma)}`; }
    else if (kind === 'effect') {
      const sign = s.dir === 'lt' ? -1 : s.dir === 'gt' ? 1 : (state.alt >= state.h0 ? 1 : -1);
      const gap = Math.abs(state.alt - state.h0) || (s.mode !== 'prop' ? s.sigma / Math.sqrt(s.n) : 0.05);
      s.alt = r(state.h0 + sign * gap * 1.5, 4);
      if (s.mode === 'prop') s.alt = Math.min(0.99, Math.max(0.01, s.alt));
      what = `alternative: ${fmt(state.alt)} → ${fmt(s.alt)}`;
    }
    state = s; toInputs(); update();
    const after = compute(state).power;
    $('pw-raise-msg').innerHTML = `<strong>${what}.</strong> Power ${f3(before)} → ${f3(after)}.` + (kind === 'alpha' ? ' The cost: H₀ is now wrongly rejected more often.' : '');
  }

  /* ---------- drawing ---------- */
  let W = 760, PH = 200; const GAP = 40, ML = 22, MR = 22, AX = 28;
  function niceTicks(lo, hi, k = 7) {
    const span = hi - lo, step0 = span / k, mag = 10 ** Math.floor(Math.log10(step0)), err = step0 / mag;
    const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag, out = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(r(t, 10));
    return out;
  }
  function draw(o, c) {
    const box = $('pw-svg'), cw = Math.round(box.clientWidth || 760);
    W = Math.max(300, Math.min(cw, 900)); PH = W < 560 ? 170 : 200;
    const mean = o.mode !== 'prop', k = mean ? 4.5 : 4;
    let lo = Math.min(o.h0 - k * c.se0, o.alt - k * c.seA), hi = Math.max(o.h0 + k * c.se0, o.alt + k * c.seA);
    if (!mean) { lo = Math.max(lo, 0); hi = Math.min(hi, 1); }
    // mean: x̄ = μ + t·s/√n with t ~ t(df); proportion: normal
    const dens = (v, m, s) => mean ? tPDF((v - m) / s, c.nu) / s : Math.exp(-0.5 * ((v - m) / s) ** 2) / s;
    const fA = v => dens(v, o.h0, c.se0), fB = v => dens(v, o.alt, c.seA);
    const X = v => ML + (v - lo) / (hi - lo) * (W - ML - MR);
    const N = 240, xs = Array.from({ length: N + 1 }, (_, i) => lo + (hi - lo) * i / N);
    const yA = xs.map(fA), yB = xs.map(fB), peak = Math.max(...yA, ...yB);
    const Y = (d, top) => top + PH - 12 - d / peak * (PH - 50);
    const curve = (ys, top) => xs.map((v, i) => `${i ? 'L' : 'M'}${X(v).toFixed(1)},${Y(ys[i], top).toFixed(1)}`).join('');
    const area = (f, top, a, b) => { a = Math.max(a, lo); b = Math.min(b, hi); if (b <= a) return ''; const m = 70, pts = []; for (let i = 0; i <= m; i++) { const v = a + (b - a) * i / m; pts.push(`L${X(v).toFixed(1)},${Y(f(v), top).toFixed(1)}`); } return `M${X(a).toFixed(1)},${Y(0, top).toFixed(1)}${pts.join('')}L${X(b).toFixed(1)},${Y(0, top).toFixed(1)}Z`; };
    const rej = o.dir === 'gt' ? [[c.cuts[0], Infinity]] : o.dir === 'lt' ? [[-Infinity, c.cuts[0]]] : [[-Infinity, c.cuts[0]], [c.cuts[1], Infinity]];
    const acc = o.dir === 'gt' ? [[-Infinity, c.cuts[0]]] : o.dir === 'lt' ? [[c.cuts[0], Infinity]] : [[c.cuts[0], c.cuts[1]]];
    const top1 = 0, top2 = PH + GAP, H = 2 * PH + GAP + AX + 8;
    const ticks = niceTicks(lo, hi, W < 560 ? 4 : 7);
    const axis = top => `<line class="pw-axis" x1="${ML}" x2="${W - MR}" y1="${Y(0, top)}" y2="${Y(0, top)}"/>` + ticks.map(t => `<line class="pw-axis" x1="${X(t)}" x2="${X(t)}" y1="${Y(0, top)}" y2="${Y(0, top) + 5}"/><text class="pw-tick" x="${X(t)}" y="${Y(0, top) + 19}" text-anchor="middle">${neg(fmt(t, 4))}</text>`).join('');
    const stat = mean ? 'x̄' : 'p̂', P = mean ? 'μ' : 'p';
    const cutLines = c.cuts.map(v => v > lo && v < hi ? `<line class="pw-cut" x1="${X(v)}" x2="${X(v)}" y1="${top1 + 26}" y2="${Y(0, top1)}"/><line class="pw-cut" x1="${X(v)}" x2="${X(v)}" y1="${top2 + 24}" y2="${Y(0, top2)}"/><text class="pw-cut-label" x="${X(v) + (X(v) > W * 0.7 ? -5 : 5)}" y="${top1 + 40}" text-anchor="${X(v) > W * 0.7 ? 'end' : 'start'}">${stat} = ${neg(f3(v))}</text>` : '').join('');
    const shape = mean ? `, t distribution with df = ${c.nu}` : '';
    $('pw-svg').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Top: the sampling distribution of ${stat} when H0 is true, with alpha = ${o.alpha} shaded. Bottom: the sampling distribution when the alternative ${P} = ${o.alt} is true, with power ${f3(c.power)} shaded." preserveAspectRatio="xMidYMid meet">
      <text class="pw-panel" x="${ML}" y="${top1 + 14}">If H₀ is true: ${P} = ${neg(fmt(o.h0))}${shape}</text>
      ${rej.map(([a, b]) => `<path class="pw-alpha" d="${area(fA, top1, a, b)}"/>`).join('')}
      <path class="pw-curve" d="${curve(yA, top1)}"/>${axis(top1)}
      <text class="pw-panel" x="${ML}" y="${top2 + 14}">If the alternative is true: ${P} = ${neg(fmt(o.alt))}</text>
      ${acc.map(([a, b]) => `<path class="pw-beta" d="${area(fB, top2, a, b)}"/>`).join('')}
      ${rej.map(([a, b]) => `<path class="pw-power" d="${area(fB, top2, a, b)}"/>`).join('')}
      <path class="pw-curve" d="${curve(yB, top2)}"/>${axis(top2)}
      ${cutLines}
      <text class="pw-axis-title" x="${W / 2}" y="${H - 2}" text-anchor="middle">sample ${mean ? 'mean' : 'proportion'} ${stat}</text>
    </svg>`;
  }

  /* ---------- the steps ---------- */
  const show = out => {
    $('pw-steps').innerHTML = out.map(() => '<li><span class="pw-step-label"></span><span class="pw-step-math"></span></li>').join('');
    [...$('pw-steps').children].forEach((li, i) => { li.firstChild.textContent = out[i][0] + ':'; tex(li.lastChild, out[i][1], true); });
  };
  const paren = v => v < 0 ? `(${fmt(v)})` : fmt(v);
  function stepsMean(o, c) {
    const h0 = fmt(o.h0), alt = fmt(o.alt), se = f4(c.se0), tc = f3(c.tc), tA = c.tA.map(f3), out = [];
    const tailWords = o.dir === 'ne' ? `\\text{area } ${fmt(o.alpha / 2)} \\text{ in each tail}` : `\\text{upper-tail area } ${fmt(o.alpha)}`;
    out.push(['Standard error, using the planning value s', `\\text{SE} = \\dfrac{s}{\\sqrt{n}} = \\dfrac{${fmt(o.sigma)}}{\\sqrt{${o.n}}} = ${se}`]);
    out.push(['Critical value from the t table', `t^* = ${tc}\\quad (\\text{df} = ${o.n} - 1 = ${c.nu},\\ ${tailWords})`]);
    if (o.dir === 'gt') out.push(['Reject H₀ when the sample mean is at least', `\\bar x^* = ${h0} + ${tc}(${se}) = ${f4(c.cuts[0])}`]);
    else if (o.dir === 'lt') out.push(['Reject H₀ when the sample mean is at most', `\\bar x^* = ${h0} - ${tc}(${se}) = ${f4(c.cuts[0])}`]);
    else out.push(['Reject H₀ outside the two cutoffs', `\\begin{aligned} \\bar x &\\le ${h0} - ${tc}(${se}) = ${f4(c.cuts[0])} \\\\ \\text{or }\\ \\bar x &\\ge ${h0} + ${tc}(${se}) = ${f4(c.cuts[1])} \\end{aligned}`]);
    if (o.dir === 'ne') out.push([`If μ = ${alt}, standardize both cutoffs`, `\\begin{aligned} t_1 &= \\dfrac{${f4(c.cuts[0])} - ${paren(o.alt)}}{${se}} = ${tA[0]} \\\\[4pt] t_2 &= \\dfrac{${f4(c.cuts[1])} - ${paren(o.alt)}}{${se}} = ${tA[1]} \\end{aligned}`]);
    else out.push([`If μ = ${alt}, standardize the cutoff`, `t = \\dfrac{${f4(c.cuts[0])} - ${paren(o.alt)}}{${se}} = ${tA[0]}`]);
    if (o.dir === 'gt') out.push([`Power: the area above it, df = ${c.nu}`, `\\text{Power} = P(T \\ge ${tA[0]}) = ${f4(c.power)}`]);
    else if (o.dir === 'lt') out.push([`Power: the area below it, df = ${c.nu}`, `\\text{Power} = P(T \\le ${tA[0]}) = ${f4(c.power)}`]);
    else out.push([`Power: the area in both tails, df = ${c.nu}`, `\\text{Power} = P(T \\le ${tA[0]}) + P(T \\ge ${tA[1]}) = ${f4(c.power)}`]);
    out.push(['Type II error', `\\beta = 1 - \\text{Power} = ${f4(c.beta)}`]);
    show(out);
    $('pw-table-note').textContent = `A t table only brackets the area in step 5, so use the TI-84 or Excel for it. Statistical software that uses the noncentral t distribution gives ${f3(c.exact)}, close to this classroom answer.`;
  }
  function stepsProp(o, c) {
    const h0 = fmt(o.h0), alt = fmt(o.alt), se = f4(c.se0), sa = f4(c.seA), zs = f3(c.zs), zA = c.zA.map(z => f2(z)), out = [];
    const T = z => f4(Phi(r(z, 2)));
    out.push(['Spread of p̂ when H₀ is true', `\\sigma_{\\hat p} = \\sqrt{\\dfrac{p_0(1-p_0)}{n}} = \\sqrt{\\dfrac{${h0}(${fmt(1 - o.h0)})}{${o.n}}} = ${se}`]);
    out.push(['Critical value from the z table', o.dir === 'ne' ? `z^* = ${zs}\\quad (\\text{area } ${fmt(o.alpha / 2)} \\text{ in each tail})` : `z^* = ${zs}\\quad (\\text{upper-tail area } ${fmt(o.alpha)})`]);
    if (o.dir === 'gt') out.push(['Reject H₀ when the sample proportion is at least', `\\hat p^* = ${h0} + ${zs}(${se}) = ${f4(c.cuts[0])}`]);
    else if (o.dir === 'lt') out.push(['Reject H₀ when the sample proportion is at most', `\\hat p^* = ${h0} - ${zs}(${se}) = ${f4(c.cuts[0])}`]);
    else out.push(['Reject H₀ outside the two cutoffs', `\\begin{aligned} \\hat p &\\le ${h0} - ${zs}(${se}) = ${f4(c.cuts[0])} \\\\ \\text{or }\\ \\hat p &\\ge ${h0} + ${zs}(${se}) = ${f4(c.cuts[1])} \\end{aligned}`]);
    out.push(['Spread when the alternative is true (it uses pₐ)', `\\sigma_{\\hat p} = \\sqrt{\\dfrac{${alt}(${fmt(1 - o.alt)})}{${o.n}}} = ${sa}`]);
    if (o.dir === 'ne') out.push([`If p = ${alt}, standardize both cutoffs`, `\\begin{aligned} z_1 &= \\dfrac{${f4(c.cuts[0])} - ${alt}}{${sa}} = ${zA[0]} \\\\[4pt] z_2 &= \\dfrac{${f4(c.cuts[1])} - ${alt}}{${sa}} = ${zA[1]} \\end{aligned}`]);
    else out.push([`If p = ${alt}, standardize the cutoff`, `z = \\dfrac{${f4(c.cuts[0])} - ${alt}}{${sa}} = ${zA[0]}`]);
    if (o.dir === 'gt') out.push(['Power is the area beyond the cutoff', `\\begin{aligned} \\text{Power} &= P(Z \\ge ${zA[0]}) \\\\ &= 1 - ${T(c.zA[0])} = ${f4(c.tablePower)} \\end{aligned}`]);
    else if (o.dir === 'lt') out.push(['Power is the area beyond the cutoff', `\\text{Power} = P(Z \\le ${zA[0]}) = ${f4(c.tablePower)}`]);
    else out.push(['Power is the area in both rejection tails', `\\begin{aligned} \\text{Power} &= P(Z \\le ${zA[0]}) + P(Z \\ge ${zA[1]}) \\\\ &= ${T(c.zA[0])} + (1 - ${T(c.zA[1])}) = ${f4(c.tablePower)} \\end{aligned}`]);
    out.push(['Type II error', `\\beta = 1 - \\text{Power} = ${f4(1 - c.tablePower)}`]);
    show(out);
    const diff = Math.abs(c.tablePower - c.power) >= 0.0005;
    $('pw-table-note').textContent = diff ? `With unrounded z, the TI-84 and Excel give power = ${f4(c.power)}. The table rounds each z to two decimals.` : 'The table answer matches the TI-84 and Excel to four decimals.';
  }

  /* ---------- TI-84 and Excel checks ---------- */
  function checks(o, c) {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const box = (title, lines) => `<div class="check"><strong>${title}</strong>${lines.map(l => `<code>${esc(l)}</code>`).join('<br>')}</div>`;
    const tail = o.dir === 'ne' ? o.alpha / 2 : o.alpha, q = fmt(1 - tail, 4), d4 = x => fmt(x, 4);
    let ti = [], xl = [];
    if (o.mode !== 'prop') {
      const se = `${fmt(o.sigma)}/√(${o.n})`, seX = `${fmt(o.sigma)}/SQRT(${o.n})`, df = c.nu;
      ti.push(`invT(${q},${df})  → t* = ${f3(c.tc)}`);
      xl.push(`=T.INV(${q},${df})  → t* = ${f3(c.tc)}`);
      if (o.dir === 'gt') { ti.push(`(${d4(c.cuts[0])}−${fmt(o.alt)})/(${se})  → t = ${f3(c.tA[0])}`, `tcdf(${f3(c.tA[0])},1E99,${df})  → power = ${f4(c.power)}`); xl.push(`=1-T.DIST((${d4(c.cuts[0])}-${fmt(o.alt)})/(${seX}),${df},TRUE)  → ${f4(c.power)}`); }
      else if (o.dir === 'lt') { ti.push(`(${d4(c.cuts[0])}−${fmt(o.alt)})/(${se})  → t = ${f3(c.tA[0])}`, `tcdf(−1E99,${f3(c.tA[0])},${df})  → power = ${f4(c.power)}`); xl.push(`=T.DIST((${d4(c.cuts[0])}-${fmt(o.alt)})/(${seX}),${df},TRUE)  → ${f4(c.power)}`); }
      else { ti.push(`tcdf(−1E99,${f3(c.tA[0])},${df})+tcdf(${f3(c.tA[1])},1E99,${df})  → power = ${f4(c.power)}`); xl.push(`=T.DIST(${f3(c.tA[0])},${df},TRUE)+1-T.DIST(${f3(c.tA[1])},${df},TRUE)  → ${f4(c.power)}`); }
    } else {
      const sa = `√(${fmt(o.alt)}*${fmt(1 - o.alt)}/${o.n})`, saX = `SQRT(${fmt(o.alt)}*${fmt(1 - o.alt)}/${o.n})`;
      ti.push(`invNorm(${q})  → z* = ${f3(c.zs)}`); xl.push(`=NORM.S.INV(${q})  → z* = ${f3(c.zs)}`);
      if (o.dir === 'gt') { ti.push(`normalcdf(${d4(c.cuts[0])},1E99,${fmt(o.alt)},${sa})  → power = ${f4(c.power)}`); xl.push(`=1-NORM.DIST(${d4(c.cuts[0])},${fmt(o.alt)},${saX},TRUE)  → ${f4(c.power)}`); }
      else if (o.dir === 'lt') { ti.push(`normalcdf(−1E99,${d4(c.cuts[0])},${fmt(o.alt)},${sa})  → power = ${f4(c.power)}`); xl.push(`=NORM.DIST(${d4(c.cuts[0])},${fmt(o.alt)},${saX},TRUE)  → ${f4(c.power)}`); }
      else { ti.push(`normalcdf(−1E99,${d4(c.cuts[0])},${fmt(o.alt)},${sa})`, `  +normalcdf(${d4(c.cuts[1])},1E99,${fmt(o.alt)},${sa})  → power = ${f4(c.power)}`); xl.push(`=NORM.DIST(${d4(c.cuts[0])},${fmt(o.alt)},${saX},TRUE)`, `  +1-NORM.DIST(${d4(c.cuts[1])},${fmt(o.alt)},${saX},TRUE)  → ${f4(c.power)}`); }
    }
    $('pw-checks').innerHTML = box('TI-84', ti) + box('Excel', xl);
  }

  function update() {
    const o = state, c = compute(o);
    $('pw-power').textContent = `Power = ${f3(c.power)}`;
    $('pw-beta').textContent = `β = ${f3(c.beta)}`;
    $('pw-alpha-label').textContent = `α = ${fa(o.alpha)}`;
    draw(o, c);
    if (o.mode === 'prop') stepsProp(o, c); else stepsMean(o, c);
    checks(o, c);
    const note = $('pw-note'), msgs = [];
    if (c.wrongSide === 'equal') msgs.push('The alternative equals the null value, so “power” is just α: rejecting here is a Type I error.');
    else if (c.wrongSide === 'opposite') msgs.push('The alternative is on the other side of H₀ from Hₐ, so this test almost never rejects. Power is below α.');
    if (o.mode !== 'prop' && o.n < 15) msgs.push(`With n = ${o.n}, the t test assumes the population is roughly normal (no strong skew or outliers).`);
    for (const k of c.cond) msgs.push(`Check the condition for ${k.k === 'p_0' ? 'p₀' : 'pₐ'} = ${fmt(k.p)}: n·p = ${fmt(k.np, 1)} and n(1 − p) = ${fmt(k.nq, 1)}. Both should be at least 10, so the normal model may not be reliable here.`);
    note.innerHTML = msgs.join('<br>'); note.hidden = !msgs.length;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);

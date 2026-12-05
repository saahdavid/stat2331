/* Power calculator (power.html): a one-sample test for a mean (z when σ is known, t when it is not) or a proportion (z).
   Top curve: sampling distribution of the statistic when H₀ is true, α shaded.
   Bottom curve: the same statistic when the chosen alternative is true, power shaded, β outlined.
   Power comes from software; the steps explain what it does. The t test uses the noncentral t distribution.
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
  function computeT(o) {
    const n = o.n, nu = n - 1, se0 = o.sigma / Math.sqrt(n), delta = (o.alt - o.h0) / se0;
    const tc = tInv(1 - (o.dir === 'ne' ? o.alpha / 2 : o.alpha), nu);
    const cuts = o.dir === 'gt' ? [tc] : o.dir === 'lt' ? [-tc] : [-tc, tc];
    const power = o.dir === 'gt' ? 1 - nctCDF(tc, nu, delta) : o.dir === 'lt' ? nctCDF(-tc, nu, delta) : nctCDF(-tc, nu, delta) + 1 - nctCDF(tc, nu, delta);
    return { t: true, nu, se0, seA: se0, delta, tc, cuts, power, beta: 1 - power, cond: [], wrongSide: sideOf(o) };
  }

  /* o: { mode:'mean'|'tmean'|'prop', h0, dir:'gt'|'lt'|'ne', sigma, n, alpha, alt } ('tmean' = t test, σ unknown, sigma is the planning value of s) */
  function compute(o) {
    if (o.mode === 'tmean') return computeT(o);
    const n = o.n, mean = o.mode === 'mean';
    const se0 = mean ? o.sigma / Math.sqrt(n) : Math.sqrt(o.h0 * (1 - o.h0) / n);
    const seA = mean ? se0 : Math.sqrt(o.alt * (1 - o.alt) / n);
    const zs = r(PhiInv(1 - (o.dir === 'ne' ? o.alpha / 2 : o.alpha)), 3);
    const cuts = o.dir === 'gt' ? [o.h0 + zs * se0] : o.dir === 'lt' ? [o.h0 - zs * se0] : [o.h0 - zs * se0, o.h0 + zs * se0];
    let power, zA;
    if (o.dir === 'gt') { zA = [(cuts[0] - o.alt) / seA]; power = 1 - Phi(zA[0]); }
    else if (o.dir === 'lt') { zA = [(cuts[0] - o.alt) / seA]; power = Phi(zA[0]); }
    else { zA = [(cuts[0] - o.alt) / seA, (cuts[1] - o.alt) / seA]; power = Phi(zA[0]) + 1 - Phi(zA[1]); }
    // the hand/table version: z rounded to 2 decimals, 4-decimal table areas
    const T = z => r(Phi(r(z, 2)), 4);
    const tablePower = o.dir === 'gt' ? r(1 - T(zA[0]), 4) : o.dir === 'lt' ? T(zA[0]) : r(T(zA[0]) + 1 - T(zA[1]), 4);
    // exact power (unrounded z): the number software reports; the table steps above use the rounded values
    const zx = PhiInv(1 - (o.dir === 'ne' ? o.alpha / 2 : o.alpha)), cx = o.dir === 'gt' ? [o.h0 + zx * se0] : o.dir === 'lt' ? [o.h0 - zx * se0] : [o.h0 - zx * se0, o.h0 + zx * se0];
    const zAx = cx.map(v => (v - o.alt) / seA);
    const powerX = o.dir === 'gt' ? 1 - Phi(zAx[0]) : o.dir === 'lt' ? Phi(zAx[0]) : Phi(zAx[0]) + 1 - Phi(zAx[1]);
    const cond = mean ? [] : [['p_0', o.h0], ['p_a', o.alt]].filter(([, p]) => n * p < 10 || n * (1 - p) < 10).map(([k, p]) => ({ k, p, np: n * p, nq: n * (1 - p) }));
    return { se0, seA, zs, cuts, zA, power: powerX, beta: 1 - powerX, tablePower, cond, wrongSide: sideOf(o) };
  }

  const api = { compute, nctCDF, nctPDF, Phi, PhiInv };
  root.Power = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root.document) return;

  /* ---------------- browser ---------------- */
  const DEF = { mean: { h0: 0, dir: 'gt', sigma: 1, n: 10, alpha: 0.05, alt: 0.8 }, tmean: { h0: 0, dir: 'gt', sigma: 1, n: 15, alpha: 0.05, alt: 0.8 }, prop: { h0: 0.5, dir: 'gt', n: 100, alpha: 0.05, alt: 0.6 } };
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
    const mode = ['prop', 'tmean'].includes(q.get('mode')) ? q.get('mode') : 'mean', d = DEF[mode], num = (k, v) => { const x = parseFloat(q.get(k)); return isFinite(x) ? x : v; };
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
    set('alt', `\\text{alternative } ${P}_a =`); set('sigma', state.mode === 'tmean' ? 's =' : '\\sigma =');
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
    if (s.mode !== 'prop' && !(s.sigma > 0)) return (s.mode === 'tmean' ? 's' : 'σ') + ' must be greater than 0.';
    if (s.mode === 'prop' && !(s.h0 > 0 && s.h0 < 1)) return 'p₀ must be between 0 and 1.';
    if (s.mode === 'prop' && !(s.alt > 0 && s.alt < 1)) return 'The alternative p must be between 0 and 1.';
    return '';
  }

  function raise(kind) {
    const before = compute(state).power, s = Object.assign({}, state); let what = '';
    if (kind === 'n') { s.n = Math.min(100000, s.n * 2); what = `n: ${state.n} → ${s.n}`; }
    else if (kind === 'alpha') { s.alpha = state.alpha >= 0.1 ? Math.min(0.2, r(state.alpha + 0.05, 2)) : 0.1; what = `α: ${fa(state.alpha)} → ${fa(s.alpha)}`; }
    else if (kind === 'sigma') { s.sigma = r(state.sigma / 2, 6); what = `${s.mode === 'tmean' ? 's' : 'σ'}: ${fmt(state.sigma)} → ${fmt(s.sigma)}`; }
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
    const isT = o.mode === 'tmean', mean = o.mode === 'mean';
    let lo, hi, fA, fB;
    if (isT) {
      lo = Math.min(-4, c.delta - 4, -c.tc - 1); hi = Math.max(4, c.delta + 4, c.tc + 1);
      fA = x => tPDF(x, c.nu); fB = x => nctPDF(x, c.nu, c.delta);
    } else {
      lo = Math.min(o.h0 - 4 * c.se0, o.alt - 4 * c.seA); hi = Math.max(o.h0 + 4 * c.se0, o.alt + 4 * c.seA);
      if (!mean) { lo = Math.max(lo, 0); hi = Math.min(hi, 1); }
      fA = x => Math.exp(-0.5 * ((x - o.h0) / c.se0) ** 2) / c.se0; fB = x => Math.exp(-0.5 * ((x - o.alt) / c.seA) ** 2) / c.seA;
    }
    const X = v => ML + (v - lo) / (hi - lo) * (W - ML - MR);
    const N = 240, xs = Array.from({ length: N + 1 }, (_, i) => lo + (hi - lo) * i / N);
    const yA = xs.map(fA), yB = xs.map(fB), peak = Math.max(...yA, ...yB);
    const Y = (d, top) => top + PH - 12 - d / peak * (PH - 50);
    const curve = (ys, top) => xs.map((v, i) => `${i ? 'L' : 'M'}${X(v).toFixed(1)},${Y(ys[i], top).toFixed(1)}`).join('');
    const area = (f, top, a, b) => { a = Math.max(a, lo); b = Math.min(b, hi); if (b <= a) return ''; const k = 60, pts = []; for (let i = 0; i <= k; i++) { const v = a + (b - a) * i / k; pts.push(`L${X(v).toFixed(1)},${Y(f(v), top).toFixed(1)}`); } return `M${X(a).toFixed(1)},${Y(0, top).toFixed(1)}${pts.join('')}L${X(b).toFixed(1)},${Y(0, top).toFixed(1)}Z`; };
    const rej = o.dir === 'gt' ? [[c.cuts[0], Infinity]] : o.dir === 'lt' ? [[-Infinity, c.cuts[0]]] : [[-Infinity, c.cuts[0]], [c.cuts[1], Infinity]];
    const acc = o.dir === 'gt' ? [[-Infinity, c.cuts[0]]] : o.dir === 'lt' ? [[c.cuts[0], Infinity]] : [[c.cuts[0], c.cuts[1]]];
    const top1 = 0, top2 = PH + GAP, H = 2 * PH + GAP + AX + 8;
    const ticks = niceTicks(lo, hi, W < 560 ? 4 : 7);
    const axis = top => `<line class="pw-axis" x1="${ML}" x2="${W - MR}" y1="${Y(0, top)}" y2="${Y(0, top)}"/>` + ticks.map(t => `<line class="pw-axis" x1="${X(t)}" x2="${X(t)}" y1="${Y(0, top)}" y2="${Y(0, top) + 5}"/><text class="pw-tick" x="${X(t)}" y="${Y(0, top) + 19}" text-anchor="middle">${neg(fmt(t, 4))}</text>`).join('');
    const stat = isT ? 't' : mean ? 'x̄' : 'p̂', P = mean || isT ? 'μ' : 'p';
    const cutLines = c.cuts.map(v => v > lo && v < hi ? `<line class="pw-cut" x1="${X(v)}" x2="${X(v)}" y1="${top1 + 26}" y2="${Y(0, top1)}"/><line class="pw-cut" x1="${X(v)}" x2="${X(v)}" y1="${top2 + 24}" y2="${Y(0, top2)}"/><text class="pw-cut-label" x="${X(v) + (X(v) > W * 0.7 ? -5 : 5)}" y="${top1 + 40}" text-anchor="${X(v) > W * 0.7 ? 'end' : 'start'}">${stat} = ${neg(f3(v))}</text>` : '').join('');
    const what = isT ? 'the t statistic' : `the sampling distribution of ${stat}`;
    const topLabel = isT ? `If H₀ is true: t has the t distribution, df = ${c.nu}` : `If H₀ is true: ${P} = ${neg(fmt(o.h0))}`;
    const botLabel = isT ? `If the alternative is true: μ = ${neg(fmt(o.alt))} (noncentral t, δ = ${neg(f2(c.delta))})` : `If the alternative is true: ${P} = ${neg(fmt(o.alt))}`;
    const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Top: ${what} when H0 is true, with alpha = ${o.alpha} shaded. Bottom: ${what} when the alternative ${P} = ${o.alt} is true, with power ${f3(c.power)} shaded." preserveAspectRatio="xMidYMid meet">
      <text class="pw-panel" x="${ML}" y="${top1 + 14}">${topLabel}</text>
      ${rej.map(([a, b]) => `<path class="pw-alpha" d="${area(fA, top1, a, b)}"/>`).join('')}
      <path class="pw-curve" d="${curve(yA, top1)}"/>${axis(top1)}
      <text class="pw-panel" x="${ML}" y="${top2 + 14}">${botLabel}</text>
      ${acc.map(([a, b]) => `<path class="pw-beta" d="${area(fB, top2, a, b)}"/>`).join('')}
      ${rej.map(([a, b]) => `<path class="pw-power" d="${area(fB, top2, a, b)}"/>`).join('')}
      <path class="pw-curve" d="${curve(yB, top2)}"/>${axis(top2)}
      ${cutLines}
      <text class="pw-axis-title" x="${(W) / 2}" y="${H - 2}" text-anchor="middle">${isT ? 'test statistic t' : 'sample ' + (mean ? 'mean' : 'proportion') + ' ' + stat}</text>
    </svg>`;
    $('pw-svg').innerHTML = svg;
  }

  /* ---------- hand calculation ---------- */
  function stepsT(o, c) {
    const alt = fmt(o.alt), h0 = fmt(o.h0), out = [];
    out.push(['Degrees of freedom', `\\nu = n - 1 = ${o.n} - 1 = ${c.nu}`]);
    out.push(['Critical value from the t table', `t^* = ${f3(c.tc)}\\ (\\nu = ${c.nu},\\ \\text{upper-tail area } ${o.dir === 'ne' ? fmt(o.alpha / 2) : fmt(o.alpha)})`]);
    out.push(['Reject H₀ when the t statistic is', o.dir === 'gt' ? `t \\ge ${f3(c.tc)}` : o.dir === 'lt' ? `t \\le ${(f3(-c.tc))}` : `t \\le ${(f3(-c.tc))}\\ \\text{ or }\\ t \\ge ${f3(c.tc)}`]);
    out.push(['How far the alternative sits from H₀, in standard errors (noncentrality)', `\\delta = \\dfrac{\\mu_a - \\mu_0}{s/\\sqrt{n}} = \\dfrac{${alt} - ${o.h0 < 0 ? '(' + h0 + ')' : h0}}{${fmt(o.sigma)}/\\sqrt{${o.n}}} = ${f3(c.delta)}`]);
    out.push(['Power (software, noncentral t with ν degrees of freedom and δ)', o.dir === 'gt' ? `\\text{Power} = P(T' \\ge ${f3(c.tc)}) = ${f4(c.power)}` : o.dir === 'lt' ? `\\text{Power} = P(T' \\le ${(f3(-c.tc))}) = ${f4(c.power)}` : `\\text{Power} = P(T' \\le ${(f3(-c.tc))}) + P(T' \\ge ${f3(c.tc)}) = ${f4(c.power)}`]);
    out.push(['Type II error', `\\beta = 1 - \\text{Power} = ${f4(1 - c.power)}`]);
    $('pw-steps').innerHTML = out.map(() => '<li><span class="pw-step-label"></span><span class="pw-step-math"></span></li>').join('');
    [...$('pw-steps').children].forEach((li, i) => { li.firstChild.textContent = out[i][0] + ':'; tex(li.lastChild, out[i][1], true); });
    $('pw-table-note').textContent = 'A t table cannot give this answer: power for a t test needs the noncentral t distribution, so it comes from software. The planning value s stands in for the unknown σ.';
  }
  function steps(o, c) {
    if (o.mode === 'tmean') return stepsT(o, c);
    const mean = o.mode === 'mean', P = mean ? '\\mu' : 'p', st = mean ? '\\bar x' : '\\hat p', out = [];
    const se0 = mean ? `\\sigma_{\\bar x} = \\dfrac{\\sigma}{\\sqrt{n}} = \\dfrac{${fmt(o.sigma)}}{\\sqrt{${o.n}}} = ${f4(c.se0)}`
      : `\\sigma_{\\hat p} = \\sqrt{\\dfrac{p_0(1-p_0)}{n}} = \\sqrt{\\dfrac{${fmt(o.h0)}(${fmt(1 - o.h0)})}{${o.n}}} = ${f4(c.se0)}`;
    out.push(['Spread of the statistic when H₀ is true', se0]);
    const zl = o.dir === 'ne' ? `z^* = ${f3(c.zs)}\\ (\\alpha/2 = ${fmt(o.alpha / 2)}\\text{ in each tail})` : `z^* = ${f3(c.zs)}\\ (\\text{upper-tail area } ${fmt(o.alpha)})`;
    out.push(['Critical value from the table', zl]);
    const h0 = fmt(o.h0), se = f4(c.se0), zs = f3(c.zs);
    if (o.dir === 'gt') out.push(['Reject H₀ when the statistic is at least the cutoff', `${st} \\ge ${h0} + ${zs}(${se}) = ${f4(c.cuts[0])}`]);
    else if (o.dir === 'lt') out.push(['Reject H₀ when the statistic is at most the cutoff', `${st} \\le ${h0} - ${zs}(${se}) = ${f4(c.cuts[0])}`]);
    else out.push(['Reject H₀ outside the two cutoffs', `\\begin{aligned} ${st} &\\le ${h0} - ${zs}(${se}) = ${f4(c.cuts[0])} \\\\ \\text{or }\\ ${st} &\\ge ${h0} + ${zs}(${se}) = ${f4(c.cuts[1])} \\end{aligned}`]);
    if (!mean) out.push(['Spread when the alternative is true (it uses pₐ)', `\\sigma_{\\hat p} = \\sqrt{\\dfrac{${fmt(o.alt)}(${fmt(1 - o.alt)})}{${o.n}}} = ${f4(c.seA)}`]);
    const sa = f4(c.seA), alt = fmt(o.alt);
    const zA = c.zA.map(z => f2(z));
    if (o.dir === 'ne') out.push([`Standardize both cutoffs under ${P}ₐ = ${alt}`.replace('\\mu', 'μ'), `\\begin{aligned} z_1 &= \\dfrac{${f4(c.cuts[0])} - ${alt}}{${sa}} = ${zA[0]} \\\\[4pt] z_2 &= \\dfrac{${f4(c.cuts[1])} - ${alt}}{${sa}} = ${zA[1]} \\end{aligned}`]);
    else out.push([`Standardize the cutoff under the alternative`, `z = \\dfrac{${f4(c.cuts[0])} - ${alt}}{${sa}} = ${zA[0]}`]);
    const T = z => f4(Phi(r(z, 2)));
    if (o.dir === 'gt') out.push(['Power is the area beyond the cutoff', `\\begin{aligned} \\text{Power} &= P(Z \\ge ${zA[0]}) \\\\ &= 1 - ${T(c.zA[0])} = ${f4(c.tablePower)} \\end{aligned}`]);
    else if (o.dir === 'lt') out.push(['Power is the area beyond the cutoff', `\\text{Power} = P(Z \\le ${zA[0]}) = ${f4(c.tablePower)}`]);
    else out.push(['Power is the area in both rejection tails', `\\begin{aligned} \\text{Power} &= P(Z \\le ${zA[0]}) + P(Z \\ge ${zA[1]}) \\\\ &= ${T(c.zA[0])} + (1 - ${T(c.zA[1])}) = ${f4(c.tablePower)} \\end{aligned}`]);
    out.push(['Type II error', `\\beta = 1 - \\text{Power} = ${f4(1 - c.tablePower)}`]);
    $('pw-steps').innerHTML = out.map(() => '<li><span class="pw-step-label"></span><span class="pw-step-math"></span></li>').join('');
    [...$('pw-steps').children].forEach((li, i) => { li.firstChild.textContent = out[i][0] + ':'; tex(li.lastChild, out[i][1], true); });
    const diff = Math.abs(c.tablePower - c.power) >= 0.0005;
    $('pw-table-note').textContent = diff ? `With unrounded z, software gives power = ${f4(c.power)}. The table rounds each z to two decimals.` : 'The table answer matches software to four decimals.';
  }

  /* R and Python lines for the current setup (software gives the exact power, unrounded z) */
  function checkLines(o) {
    const n = o.n, a = o.alpha, two = o.dir === 'ne', ta = two ? a / 2 : a, ql = fmt(1 - ta, 6), g = x => fmt(x, 6);
    const rows = { power: { R: [], py: [] } };
    if (o.mode === 'tmean') {
      const gap = Math.abs(o.alt - o.h0), alt = two ? 'two.sided' : 'one.sided';
      rows.power.R = [`power.t.test(n = ${n}, delta = ${g(gap)}, sd = ${g(o.sigma)}, sig.level = ${a}, type = "one.sample", alternative = "${alt}")$power`];
      rows.power.py = ['from statsmodels.stats.power import TTestPower', `TTestPower().power(effect_size = ${g(gap / o.sigma)}, nobs = ${n}, alpha = ${a}, alternative = "${two ? 'two-sided' : 'larger'}")`];
      rows.note = 'The effect size is |μₐ − μ₀|/s, and software gives a lower-tailed test the same power by symmetry.';
      return rows;
    }
    const mean = o.mode === 'mean', se0 = mean ? `${g(o.sigma)} / sqrt(${n})` : `sqrt(${fmt(o.h0)} * ${fmt(1 - o.h0)} / ${n})`, seA = mean ? se0 : `sqrt(${fmt(o.alt)} * ${fmt(1 - o.alt)} / ${n})`;
    const cut = sgn => `${fmt(o.h0)} ${sgn} qnorm(${ql}) * ${se0}`, cutP = sgn => `${fmt(o.h0)} ${sgn} norm.ppf(${ql}) * (${se0})`;
    if (o.dir === 'gt') { rows.power.R = [`pnorm(${cut('+')}, mean = ${fmt(o.alt)}, sd = ${seA}, lower.tail = FALSE)`]; rows.power.py = ['from scipy.stats import norm', 'from math import sqrt', `norm.sf(${cutP('+')}, loc = ${fmt(o.alt)}, scale = ${seA})`]; }
    else if (o.dir === 'lt') { rows.power.R = [`pnorm(${cut('-')}, mean = ${fmt(o.alt)}, sd = ${seA})`]; rows.power.py = ['from scipy.stats import norm', 'from math import sqrt', `norm.cdf(${cutP('-')}, loc = ${fmt(o.alt)}, scale = ${seA})`]; }
    else { rows.power.R = [`pnorm(${cut('-')}, mean = ${fmt(o.alt)}, sd = ${seA}) + pnorm(${cut('+')}, mean = ${fmt(o.alt)}, sd = ${seA}, lower.tail = FALSE)`]; rows.power.py = ['from scipy.stats import norm', 'from math import sqrt', `norm.cdf(${cutP('-')}, loc = ${fmt(o.alt)}, scale = ${seA}) + norm.sf(${cutP('+')}, loc = ${fmt(o.alt)}, scale = ${seA})`]; }
    rows.note = 'Software uses unrounded z values, so its power can differ from the table steps in the third or fourth decimal.';
    return rows;
  }
  function renderChecks(o) {
    const rows = checkLines(o);
    const box = (id, R, py) => { const el = $(id); if (!el) return; el.innerHTML = ''; for (const [name, lines] of [['R', R], ['Python', py]]) { const d = document.createElement('div'); d.className = 'check'; const st = document.createElement('strong'); st.textContent = name; const code = document.createElement('code'); code.dataset.lines = '1'; code.textContent = lines.join('\n'); d.append(st, code); el.append(d); } };
    box('pw-checks', rows.power.R, rows.power.py);
    $('pw-check-note').textContent = rows.note;
  }

  function update() {
    const o = state, c = compute(o);
    $('pw-power').textContent = `Power = ${f3(c.power)}`;
    $('pw-beta').textContent = `β = ${f3(c.beta)}`;
    $('pw-alpha-label').textContent = `α = ${fa(o.alpha)}`;
    draw(o, c); steps(o, c); renderChecks(o);
    const note = $('pw-note'), msgs = [];
    if (c.wrongSide === 'equal') msgs.push('The alternative equals the null value, so “power” is just α: rejecting here is a Type I error.');
    else if (c.wrongSide === 'opposite') msgs.push('The alternative is on the other side of H₀ from Hₐ, so this test almost never rejects. Power is below α.');
    for (const k of c.cond) msgs.push(`Check the condition for ${k.k === 'p_0' ? 'p₀' : 'pₐ'} = ${fmt(k.p)}: n·p = ${fmt(k.np, 1)} and n(1 − p) = ${fmt(k.nq, 1)}. Both should be at least 10, so the normal model may not be reliable here.`);
    note.innerHTML = msgs.join('<br>'); note.hidden = !msgs.length;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);

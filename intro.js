// Intro film: globe -> Portugal -> Setúbal peninsula -> the plot -> the area -> the house -> inside.
(function () {
  const film = document.getElementById('film');
  if (!film || !window.d3) return;
  const cv = film.querySelector('canvas'), ctx = cv.getContext('2d');
  const scenes = Array.from(film.querySelectorAll('.scene'));
  const ttl = film.querySelector('.ttl'), sub = film.querySelector('.sub');
  const bar = film.querySelector('.prog i');
  const playBtn = film.querySelector('[data-play]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PLOT = [-9.0215, 38.513];
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  const lerpLog = (a, b, k) => Math.exp(lerp(Math.log(a), Math.log(b), k));

  // ---- timeline built from the scenes in the page ----
  // each .scene has data-in (start, s), data-len (s), data-move (kenburns|orbit|dive|arrive)
  const MAP_END = 12.2;
  let T = MAP_END;
  scenes.forEach(s => { s._in = +s.dataset.in; s._len = +s.dataset.len; T = Math.max(T, s._in + s._len); });
  T += 0.4;
  const beats = JSON.parse(film.dataset.beats); // [[start, end, title, sub], ...]
  const chapters = Array.from(film.querySelectorAll('[data-at]'));

  // ---- map ----
  let world = null, iberia = null;
  Promise.all([fetch('data/countries-110m.json').then(r => r.json()), fetch('data/iberia10.json').then(r => r.json())])
    .then(([w, ib]) => {
      world = topojson.feature(w, w.objects.countries).features;
      iberia = ib.features;
      draw(now);
    }).catch(() => {});
  const proj = d3.geoOrthographic().clipAngle(90).precision(0.2);
  const path = d3.geoPath(proj, ctx);
  const grat = d3.geoGraticule10();
  let W = 0, H = 0, dpr = 1;
  const size = () => {
    const r = film.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  };
  const LABELS = [
    // [lon, lat, text, minScale/H, maxScale/H, kind]
    [-8.1, 39.7, 'PORTUGAL', 1.8, 30, 'country'],
    [-3.8, 40.2, 'SPAIN', 1.8, 14, 'country'],
    [-13.5, 39.2, 'Atlantic Ocean', 3, 30, 'sea'],
    [-9.14, 38.72, 'Lisbon', 4, 900, 'city'],
    [-8.61, 41.15, 'Porto', 4, 30, 'city'],
    [-8.89, 38.524, 'Setúbal', 25, 900, 'city'],
    [-9.10, 38.44, 'Sesimbra', 40, 900, 'city'],
    [-8.97, 38.47, 'Serra da Arrábida', 45, 900, 'hill'],
    [-8.82, 38.43, 'Sado estuary', 45, 900, 'sea'],
    [-9.33, 38.55, 'Atlantic Ocean', 45, 900, 'sea'],
    [-9.02, 38.68, 'Tagus', 60, 900, 'sea'],
  ];
  const view = t => {
    // returns {lon, lat, k} where k = scale / H
    const R0 = 0.4 * Math.min(W, H) / H;
    if (t < 3) { const e = ease(seg(t, 0, 3)); return { lon: lerp(-75, -8.2, e), lat: lerp(18, 39.6, e), k: R0 }; }
    if (t < 6.5) { const e = ease(seg(t, 3, 6.5)); return { lon: -8.2, lat: 39.6, k: lerpLog(R0, 9, e) }; }
    if (t < 10) { const e = ease(seg(t, 6.5, 10)); return { lon: lerp(-8.2, PLOT[0], e), lat: lerp(39.6, PLOT[1], e), k: lerpLog(9, 110, e) }; }
    const e = ease(seg(t, 10, MAP_END)); return { lon: PLOT[0], lat: PLOT[1], k: lerpLog(110, 900, e) };
  };
  function drawMap(t) {
    const v = view(t);
    const k = v.k * H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1E1C19'; ctx.fillRect(0, 0, W, H);
    proj.scale(k).translate([W / 2, H / 2]).rotate([-v.lon, -v.lat]);
    ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = '#41504F'; ctx.fill();
    ctx.beginPath(); path(grat); ctx.strokeStyle = 'rgba(244,239,231,.07)'; ctx.lineWidth = 1; ctx.stroke();
    if (!world) return;
    const detail = v.k > 2.5;
    world.forEach(f => {
      if (detail && (f.id === '620' || f.id === '724')) return;
      ctx.beginPath(); path(f);
      ctx.fillStyle = f.id === '620' ? '#C9915F' : '#E6DCCB'; ctx.fill();
      ctx.strokeStyle = 'rgba(36,33,29,.25)'; ctx.lineWidth = .6; ctx.stroke();
    });
    if (detail && iberia) iberia.forEach(f => {
      ctx.beginPath(); path(f);
      ctx.fillStyle = f.properties.id === '620' ? (v.k > 20 ? '#E9DECB' : '#C9915F') : '#E6DCCB'; ctx.fill();
      ctx.strokeStyle = 'rgba(36,33,29,.3)'; ctx.lineWidth = .8; ctx.stroke();
    });
    // labels
    const c = [v.lon, v.lat];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    LABELS.forEach(([lo, la, txt, mn, mx, kind]) => {
      if (v.k < mn || v.k > mx || d3.geoDistance([lo, la], c) > 1.2) return;
      const a = Math.min(1, Math.log(v.k / mn) / .5, Math.log(mx / v.k) / .5);
      const p = proj([lo, la]); if (!p) return;
      ctx.globalAlpha = clamp(a, 0, 1);
      if (kind === 'city') { ctx.fillStyle = '#24211D'; ctx.beginPath(); ctx.arc(p[0], p[1], 3.5, 0, 7); ctx.fill(); }
      ctx.font = kind === 'country' ? '500 15px "Instrument Sans",sans-serif' : kind === 'sea' ? 'italic 400 15px "Instrument Sans",sans-serif' : '500 14px "Instrument Sans",sans-serif';
      ctx.fillStyle = kind === 'sea' ? 'rgba(244,239,231,.75)' : kind === 'hill' ? '#6B4A2E' : '#24211D';
      if (kind === 'country') { ctx.save(); ctx.letterSpacing = '4px'; }
      ctx.fillText(txt, p[0], p[1] + (kind === 'city' ? -14 : 0));
      if (kind === 'country') ctx.restore();
      ctx.globalAlpha = 1;
    });
    // the plot
    if (v.k > 6) {
      const p = proj(PLOT), a = clamp(Math.log(v.k / 6) / .7, 0, 1);
      const pulse = (t * 1.2) % 1;
      ctx.globalAlpha = a * (1 - pulse); ctx.strokeStyle = '#8A4B24'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p[0], p[1], 8 + pulse * 26, 0, 7); ctx.stroke();
      ctx.globalAlpha = a; ctx.fillStyle = '#8A4B24'; ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, 7); ctx.fill();
      ctx.strokeStyle = '#F4EFE7'; ctx.lineWidth = 2; ctx.stroke();
      if (v.k > 30) { ctx.font = '600 15px "Instrument Sans",sans-serif'; ctx.fillStyle = '#24211D'; ctx.textAlign = 'right'; ctx.fillText('Casa Branquinho', p[0] - 16, p[1]); }
      ctx.globalAlpha = 1;
    }
  }

  // ---- scenes ----
  function drawScenes(t) {
    scenes.forEach(s => {
      const a = s._in, b = s._in + s._len;
      const fade = +s.dataset.fade || 0.9;
      let op = 0;
      if (t >= a - fade && t <= b + fade) op = Math.min(seg(t, a - fade, a), 1 - seg(t, b, b + fade));
      if (s.dataset.last && t > b) op = 1;
      s.style.opacity = op;
      s.style.visibility = op > 0.001 ? 'visible' : 'hidden';
      if (op <= 0.001) return;
      const k = seg(t, a - fade, b + fade);
      const img = s.querySelector('img');
      const m = s.dataset.move || 'kenburns';
      let tf = '';
      if (m === 'arrive') tf = `scale(${lerp(1.35, 1.02, ease(k))})`;
      else if (m === 'orbit') tf = `perspective(1400px) rotateX(${lerp(10, 2, k)}deg) rotateZ(${lerp(-2.5, 2.5, k)}deg) scale(${lerp(1.22, 1.12, k)})`;
      else if (m === 'dive') { const ox = s.dataset.ox || '50%', oy = s.dataset.oy || '50%'; img.style.transformOrigin = ox + ' ' + oy; tf = `scale(${lerp(1, 2.6, Math.pow(k, 1.6))})`; }
      else tf = `scale(${lerp(1.04, 1.16, k)}) translate(${lerp(-1.5, 1.5, k)}%, ${lerp(1, -1, k)}%)`;
      img.style.transform = tf;
    });
  }
  function drawText(t) {
    let cur = null;
    beats.forEach(b => { if (t >= b[0] && t < b[1]) cur = b; });
    const key = cur ? cur[2] : '';
    if (ttl.dataset.cur !== key) {
      ttl.dataset.cur = key;
      ttl.classList.remove('in'); void ttl.offsetWidth;
      ttl.textContent = cur ? cur[2] : ''; sub.textContent = cur ? (cur[3] || '') : '';
      if (cur) ttl.classList.add('in');
      sub.classList.toggle('in', !!cur);
    }
    let ch = 0; chapters.forEach((c, i) => { if (t >= +c.dataset.at) ch = i; });
    chapters.forEach((c, i) => c.setAttribute('aria-current', i === ch ? 'step' : 'false'));
  }
  let now = 0, playing = !reduce, last = null;
  function draw(t) {
    if (t < MAP_END + 1.2) drawMap(Math.min(t, MAP_END));
    cv.style.opacity = t < MAP_END ? 1 : Math.max(0, 1 - (t - MAP_END) / 1.2);
    drawScenes(t); drawText(t);
    bar.style.width = (100 * t / T) + '%';
  }
  function tick(ts) {
    if (!playing) { last = null; return; }
    if (last != null) now += Math.min(0.1, (ts - last) / 1000);
    last = ts;
    if (now >= T) { now = T; playing = false; film.classList.add('done'); setBtn(); draw(now); return; }
    draw(now);
    requestAnimationFrame(tick);
  }
  const setBtn = () => { playBtn.textContent = playing ? 'Pause' : (now >= T ? 'Watch again' : 'Play'); playBtn.setAttribute('aria-label', playBtn.textContent + ' intro film'); };
  const play = () => { if (now >= T) now = 0; film.classList.remove('done'); playing = true; setBtn(); requestAnimationFrame(tick); };
  playBtn.addEventListener('click', () => { if (playing) { playing = false; setBtn(); } else play(); });
  chapters.forEach(c => c.addEventListener('click', () => { now = +c.dataset.at; film.classList.remove('done'); draw(now); if (!playing) play(); }));
  // pause when scrolled away
  new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting && playing) { playing = false; film.dataset.auto = '1'; setBtn(); }
    else if (e.isIntersecting && film.dataset.auto === '1') { film.dataset.auto = ''; play(); }
  }), { threshold: 0.25 }).observe(film);
  size();
  addEventListener('resize', () => { size(); draw(now); });
  if (reduce) { now = T; film.classList.add('done'); }
  const qt = new URLSearchParams(location.search).get('t');
  if (qt) { now = +qt; playing = false; }
  draw(now); setBtn();
  if (playing) requestAnimationFrame(tick);
})();

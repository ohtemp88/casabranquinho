// Intro film (~26 s): globe -> Portugal -> Azeitão -> panorama of the area -> accelerating dive onto the plot -> drone aerials -> arrival.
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
  const MAP_END = 17.0;
  // map visible 0-5.6 (fading out from 5.2) and again 13.8-17.0 for the dive (fading out from 16.6)
  const mapAlpha = t => t < 5.2 ? 1 : t < 13.8 ? 1 - seg(t, 5.2, 5.6) : t < 16.6 ? seg(t, 13.8, 14.2) : 1 - seg(t, 16.6, 17.0);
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
  const AZ = [-8.95, 38.5];
  const view = t => {
    // returns {lon, lat, k} where k = scale / H
    const R0 = 0.4 * Math.min(W, H) / H;
    if (t < 1.2) { const e = ease(seg(t, 0, 1.2)); return { lon: lerp(-60, -8.2, e), lat: lerp(25, 39.6, e), k: R0 }; }
    if (t < 2.8) { const e = ease(seg(t, 1.2, 2.8)); return { lon: -8.2, lat: 39.6, k: lerpLog(R0, 9, e) }; }
    if (t < 4.6) { const e = ease(seg(t, 2.8, 4.6)); return { lon: lerp(-8.2, AZ[0], e), lat: lerp(39.6, AZ[1], e), k: lerpLog(9, 55, e) }; }
    if (t < 14.0) return { lon: AZ[0], lat: AZ[1], k: 55 };
    // accelerating dive: from satellite height straight down onto the plot
    const u = seg(t, 14.0, 17.0), e = 1 - Math.pow(1 - u, 2), z = Math.pow(u, 1.6);
    return { lon: lerp(AZ[0], PLOT[0], e), lat: lerp(AZ[1], PLOT[1], e), k: lerpLog(55, 6000, z) };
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
      const fade = +s.dataset.fade || 0.4;
      let op = 0;
      if (t >= a - fade && t <= b + fade) op = Math.min(seg(t, a - fade, a), 1 - seg(t, b, b + fade));
      if (s.dataset.last && t > b) op = 1;
      s.style.opacity = op;
      s.style.visibility = op > 0.001 ? 'visible' : 'hidden';
      if (op <= 0.001) return;
      const k = seg(t, a - fade, b + fade);
      const m = s.dataset.move || 'zoom';
      if (m === 'strip') {
        // panorama: a row of photos sliding past, edge to edge
        const st = s.querySelector('.strip'), n = st.children.length, pw = +s.dataset.pw || 70;
        const u = seg(t, a, b), e = 0.3 * u + 0.7 * Math.pow(u, 2.4); // pan that keeps speeding up
        const x0 = +(s.dataset.x0 || 0), x1 = s.dataset.x1 != null ? +s.dataset.x1 : n * pw - 100;
        st.style.transform = `translateX(${-lerp(x0, x1, e) / (n * pw) * 100}%)`;
        return;
      }
      const img = s.querySelector('img');
      const s0 = +(s.dataset.s0 || 1), s1 = +(s.dataset.s1 || 1.2);
      let kk = k;
      if (s.dataset.last) kk = seg(t, a - fade, b);
      img.style.transform = `scale(${lerp(s0, s1, kk)})`;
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
    const end = beats[beats.length - 1][0], v = film.querySelector('[data-visit]');
    if (v) { const on = t >= end + 0.6; v.classList.toggle('on', on); v.tabIndex = on ? 0 : -1; }
    let ch = 0; chapters.forEach((c, i) => { if (t >= +c.dataset.at) ch = i; });
    chapters.forEach((c, i) => c.setAttribute('aria-current', i === ch ? 'step' : 'false'));
  }
  let now = 0, playing = !reduce, last = null;
  function draw(t) {
    const ma = mapAlpha(t);
    if (ma > 0) drawMap(t);
    cv.style.opacity = ma;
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

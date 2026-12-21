// Floor plan: labels open a pop-up with a zoomable, label-free close-up of the plan and a gallery of that area's renders.
// A full-screen viewer shows the whole plan at high resolution. Pinch, ctrl/cmd + scroll, double-click or the +/- buttons zoom; drag or scroll to move.
(function () {
  const HI = 'img/plan.svg', IW = 5316, IH = 4527; // vector drawing: stays sharp at any zoom
  const plan = document.querySelector('.plan');
  const data = JSON.parse(document.getElementById('plandata').textContent);

  // ---------- pan / zoom engine ----------
  function Zoomer(box) {
    box.classList.add('zm');
    box.innerHTML = '<img alt="" draggable="false"><div class="zbar"><button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">−</button><button type="button" data-z="fit" aria-label="Show the whole plan">Fit</button></div>';
    const img = box.querySelector('img');
    img.src = HI;
    let s = 1, tx = 0, ty = 0, fp = null; // fp: the spot to keep centred until the visitor moves the plan
    const W = () => box.clientWidth, H = () => box.clientHeight;
    const fitS = () => Math.min(W() / IW, H() / IH);
    const minS = () => fitS() * 0.9, maxS = () => 3;
    const clamp = () => {
      s = Math.max(minS(), Math.min(maxS(), s));
      const w = IW * s, h = IH * s;
      tx = w <= W() ? (W() - w) / 2 : Math.min(0, Math.max(W() - w, tx));
      ty = h <= H() ? (H() - h) / 2 : Math.min(0, Math.max(H() - h, ty));
    };
    // The plan is laid out at its real on-screen size (so the browser redraws the vector crisply);
    // while a pinch is under way a quick CSS scale is used, then the size is committed a moment later.
    let s0 = 0, tm = 0;
    const commit = () => { s0 = s; img.style.width = IW * s + 'px'; img.style.height = IH * s + 'px'; img.style.transform = 'translate(' + tx + 'px,' + ty + 'px)'; };
    const draw = () => {
      clamp();
      if (!s0) return commit();
      img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + (s / s0) + ')';
      clearTimeout(tm); tm = setTimeout(commit, s === s0 ? 0 : 180);
    };
    const zoomAt = (k, cx, cy) => { fp = null; const ns = Math.max(minS(), Math.min(maxS(), s * k)); tx = cx - (cx - tx) * ns / s; ty = cy - (cy - ty) * ns / s; s = ns; draw(); };
    const api = {
      fit() { fp = null; s = fitS(); draw(); },
      focus(xp, yp, k) { fp = [xp, yp, k]; s = Math.max(W() / IW, H() / IH) * (k || 1); tx = W() / 2 - xp / 100 * IW * s; ty = H() / 2 - yp / 100 * IH * s; draw(); },
      redraw: draw
    };
    box.querySelector('[data-z=in]').addEventListener('click', () => zoomAt(1.5, W() / 2, H() / 2));
    box.querySelector('[data-z=out]').addEventListener('click', () => zoomAt(1 / 1.5, W() / 2, H() / 2));
    box.querySelector('[data-z=fit]').addEventListener('click', () => api.fit());
    const local = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    box.addEventListener('wheel', e => {
      e.preventDefault();
      const [x, y] = local(e);
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.01)), x, y);   // trackpad pinch arrives as ctrl + wheel
      else { fp = null; tx -= e.deltaX; ty -= e.deltaY; draw(); }
    }, { passive: false });
    box.addEventListener('dblclick', e => { if (e.target.closest('.zbar')) return; const [x, y] = local(e); zoomAt(e.shiftKey ? 0.5 : 2, x, y); });
    // Safari trackpad pinch
    let gs0 = 1;
    box.addEventListener('gesturestart', e => { e.preventDefault(); gs0 = 1; });
    box.addEventListener('gesturechange', e => { e.preventDefault(); const [x, y] = local(e); zoomAt(e.scale / gs0, x, y); gs0 = e.scale; });
    // touch pinch and mouse / finger drag
    const pts = new Map(); let last = null;
    const mid = () => { const a = [...pts.values()]; return a.length > 1 ? [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2, Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1])] : [a[0][0], a[0][1], 0]; };
    box.addEventListener('pointerdown', e => { if (e.target.closest('.zbar')) return; fp = null; box.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); last = mid(); box.classList.add('drag'); });
    box.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, local(e));
      const m = mid();
      if (last) { tx += m[0] - last[0]; ty += m[1] - last[1]; if (m[2] && last[2]) zoomAt(m[2] / last[2], m[0], m[1]); else draw(); }
      last = m;
    });
    const up = e => { pts.delete(e.pointerId); last = pts.size ? mid() : null; if (!pts.size) box.classList.remove('drag'); };
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    // the pop-up settles its size after the photos load: keep the chosen room centred while it does
    new ResizeObserver(() => { if (fp) api.focus(fp[0], fp[1], fp[2]); else draw(); }).observe(box);
    addEventListener('resize', draw);
    return api;
  }

  // ---------- labels on / off ----------
  const tog = document.querySelector('[data-pins]');
  tog.addEventListener('click', () => {
    const off = plan.classList.toggle('nopins');
    tog.textContent = off ? 'Show labels' : 'Hide labels';
    tog.setAttribute('aria-pressed', String(!off));
  });

  // ---------- full-screen plan ----------
  const fv = document.createElement('div');
  fv.className = 'pfull'; fv.setAttribute('role', 'dialog'); fv.setAttribute('aria-modal', 'true'); fv.setAttribute('aria-label', 'Ground floor plan, full screen');
  fv.innerHTML = '<div class="zwrap"></div><div class="phint">Pinch or ⌘/Ctrl + scroll to zoom · drag to move · double-click to zoom in</div><button class="x" aria-label="Close">×</button>';
  document.body.appendChild(fv);
  let fz = null, fvLast = null;
  const openFull = (xp, yp) => {
    fvLast = document.activeElement;
    fv.classList.add('on'); document.body.style.overflow = 'hidden';
    if (!fz) fz = Zoomer(fv.querySelector('.zwrap'));
    if (xp != null) fz.focus(xp, yp, 1.6); else fz.fit();
    fv.querySelector('.x').focus();
  };
  const closeFull = () => { fv.classList.remove('on'); if (!pp.classList.contains('on')) document.body.style.overflow = ''; if (fvLast) fvLast.focus(); };
  fv.querySelector('.x').addEventListener('click', closeFull);
  document.querySelectorAll('[data-fullplan]').forEach(b => b.addEventListener('click', () => openFull()));
  plan.querySelector('img').addEventListener('click', e => { const r = e.target.getBoundingClientRect(); openFull((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); });

  // ---------- room pop-up ----------
  const pp = document.createElement('div');
  pp.className = 'pp';
  pp.setAttribute('role', 'dialog'); pp.setAttribute('aria-modal', 'true');
  pp.innerHTML = '<div class="box"><div class="zoom"></div><div class="side"><div class="lbl oak" style="margin-bottom:14px">On the plan</div><h3></h3><p></p><div class="gal" tabindex="0"></div><div class="nav2"><span class="n"></span><button class="wbtn pv" aria-label="Previous photo">←</button><button class="wbtn nx" aria-label="Next photo">→</button></div><div class="row" style="gap:10px;margin-top:20px"><button type="button" class="btn" data-big>Open the large plan</button><a class="btn" href="#">See it on the Design page <span aria-hidden="true">→</span></a></div></div><button class="x" aria-label="Close">×</button></div>';
  document.body.appendChild(pp);
  const zbox = pp.querySelector('.zoom'), gal = pp.querySelector('.gal'), n = pp.querySelector('.n'), nav = pp.querySelector('.nav2');
  const zp = Zoomer(zbox);
  let last = null, cur = null;
  const count = () => {
    const i = Math.round(gal.scrollLeft / Math.max(1, gal.clientWidth));
    const t = gal.children.length; n.textContent = t > 1 ? (i + 1) + ' of ' + t : '';
  };
  gal.addEventListener('scroll', () => requestAnimationFrame(count));
  const step = d => {
    const t = gal.children.length, i = Math.round(gal.scrollLeft / gal.clientWidth);
    gal.scrollTo({ left: ((i + d + t) % t) * gal.clientWidth, behavior: 'smooth' });
  };
  pp.querySelector('.pv').addEventListener('click', () => step(-1));
  pp.querySelector('.nx').addEventListener('click', () => step(1));
  pp.querySelector('[data-big]').addEventListener('click', () => openFull(cur && cur[0], cur && cur[1]));
  const close = () => { pp.classList.remove('on'); document.body.style.overflow = ''; if (last) last.focus(); };
  pp.querySelector('.x').addEventListener('click', close);
  pp.addEventListener('click', e => { if (e.target === pp) close(); });
  document.addEventListener('keydown', e => {
    if (fv.classList.contains('on')) { if (e.key === 'Escape') closeFull(); return; }
    if (!pp.classList.contains('on')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });
  plan.querySelectorAll('.pin').forEach(b => b.addEventListener('click', () => {
    const a = data[b.dataset.area]; if (!a) return;
    last = b; cur = [+b.dataset.x, +b.dataset.y];
    zbox.setAttribute('aria-label', 'Floor plan, zoomed in on the ' + b.dataset.name.toLowerCase());
    pp.querySelector('h3').textContent = b.dataset.name;
    pp.querySelector('.side>p').textContent = a.text;
    gal.innerHTML = a.imgs.map(i => '<figure><img src="' + i[0] + '" alt="' + i[1].replace(/"/g, '&quot;') + '"><figcaption>' + i[1] + '</figcaption></figure>').join('');
    nav.style.display = a.imgs.length > 1 ? '' : 'none';
    pp.querySelector('a.btn').href = 'design.html#' + b.dataset.area;
    gal.scrollLeft = 0; count();
    pp.classList.add('on'); document.body.style.overflow = 'hidden';
    zp.focus(cur[0], cur[1], 2.2);
    pp.querySelector('.x').focus();
  }));

  // deep links: #room-<area> opens that area's pop-up, #plan opens the large plan
  const m = location.hash.match(/^#room-(.+)$/);
  if (m) { const b = document.querySelector('.pin[data-area="' + m[1] + '"]'); if (b) b.click(); }
  if (location.hash === '#plan') openFull();
})();

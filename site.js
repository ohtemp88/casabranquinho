// Shared behaviour: gallery wheel, lightbox, and direct text editing saved for everyone.
(function () {
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  // ---------- gallery wheel ----------
  $$('[data-wheel]').forEach(box => {
    const w = box.querySelector('.wheel');
    const step = dir => {
      const max = w.scrollWidth - w.clientWidth;
      const fig = w.querySelector('figure');
      const d = (fig ? fig.getBoundingClientRect().width + 16 : w.clientWidth * 0.8) * dir;
      let to = w.scrollLeft + d;
      if (dir > 0 && w.scrollLeft >= max - 8) to = 0;          // past the end: wheel round to the start
      if (dir < 0 && w.scrollLeft <= 8) to = max;
      w.scrollTo({ left: to, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    box.querySelector('[data-prev]').addEventListener('click', () => step(-1));
    box.querySelector('[data-next]').addEventListener('click', () => step(1));
    w.addEventListener('keydown', e => {
      if (e.target.isContentEditable) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });
  });

  // ---------- lightbox ----------
  const pics = $$('.pic[data-full]');
  if (pics.length) {
    const lb = document.createElement('div');
    lb.className = 'lb';
    lb.innerHTML = '<button class="x" aria-label="Close">×</button><button class="pv" aria-label="Previous image">←</button><img alt=""><button class="nx" aria-label="Next image">→</button><div class="cap"></div>';
    document.body.appendChild(lb);
    const img = lb.querySelector('img'), cap = lb.querySelector('.cap');
    let i = 0;
    const show = n => {
      i = (n + pics.length) % pics.length;
      img.src = pics[i].dataset.full;
      img.alt = pics[i].dataset.cap || '';
      cap.textContent = pics[i].dataset.cap || '';
    };
    pics.forEach((p, n) => p.addEventListener('click', e => {
      if (document.body.classList.contains('editing') && e.target.closest('[data-k]')) return;
      if (e.target.closest('.tag,.pop')) return;
      show(n); lb.classList.add('on');
    }));
    const close = () => lb.classList.remove('on');
    lb.querySelector('.x').addEventListener('click', close);
    lb.querySelector('.pv').addEventListener('click', () => show(i - 1));
    lb.querySelector('.nx').addEventListener('click', () => show(i + 1));
    lb.addEventListener('click', e => { if (e.target === lb) close(); });
    document.addEventListener('keydown', e => {
      if (!lb.classList.contains('on')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') show(i + 1);
      if (e.key === 'ArrowLeft') show(i - 1);
    });
  }

  // ---------- direct text editing (only inside the Claude artifact, never on the public site) ----------
  if (document.body.dataset.public) return;
  const page = document.body.dataset.page || 'page';
  const KEY = 'site-text-' + page;
  const els = $$('[data-k]');
  const def = {};
  els.forEach(e => { def[e.dataset.k] = e.innerText; });
  let st = {}, lastAt = 0, DB = null, ready = false, timer = null;
  try { st = JSON.parse(localStorage.getItem(KEY) || '{}'); lastAt = +(localStorage.getItem(KEY + '-at') || 0); } catch (_) {}
  const paint = () => els.forEach(e => {
    const v = st[e.dataset.k] != null ? st[e.dataset.k] : def[e.dataset.k];
    if (document.activeElement !== e && e.innerText !== v) e.innerText = v;
  });
  paint();
  const status = t => { const n = document.querySelector('.edbar .note'); if (n) n.textContent = t; };
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); localStorage.setItem(KEY + '-at', lastAt); } catch (_) {} };
  const push = () => {
    lastAt = Date.now(); keep();
    if (!DB || !ready) { status('Saved on this device. It will sync when the page is connected.'); return; }
    clearTimeout(timer);
    status('Saving…');
    timer = setTimeout(() => {
      DB.doc('edits/' + page).set({ st: st, at: lastAt })
        .then(() => status('Saved. Click any outlined text to edit it.'))
        .catch(() => status('Could not save to the shared copy. Your edit is kept on this device.'));
    }, 700);
  };
  els.forEach(e => {
    e.addEventListener('input', () => { st[e.dataset.k] = e.innerText; push(); });
    e.addEventListener('paste', ev => {
      ev.preventDefault();
      const t = (ev.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, t);
    });
    e.addEventListener('click', ev => { if (document.body.classList.contains('editing')) { ev.preventDefault(); ev.stopPropagation(); } });
  });

  const bar = document.createElement('div');
  bar.className = 'edbar';
  bar.innerHTML = '<button type="button" aria-pressed="false">Edit text</button><span class="note">Click any outlined text to edit it. Edits save automatically.</span>';
  document.body.appendChild(bar);
  const btn = bar.querySelector('button');
  const setEdit = on => {
    document.body.classList.toggle('editing', on);
    btn.setAttribute('aria-pressed', on);
    btn.textContent = on ? 'Done editing' : 'Edit text';
    els.forEach(e => { if (on) e.setAttribute('contenteditable', 'plaintext-only'); else e.removeAttribute('contenteditable'); });
    if (on && els[0] && els[0].contentEditable !== 'plaintext-only') els.forEach(e => e.setAttribute('contenteditable', 'true'));
  };
  btn.addEventListener('click', () => setEdit(!document.body.classList.contains('editing')));

  (async () => {
    try {
      DB = await (window.claude && claude.use ? claude.use('db') : null);
      if (!DB) return;
      DB.doc('edits/' + page).onSnapshot(snap => {
        if (snap.metadata && snap.metadata.fromCache) return;
        const d = snap.exists ? snap.data() : null;
        const first = !ready; ready = true;
        if (d && (d.at || 0) > lastAt) { lastAt = d.at; st = Object.assign({}, d.st || {}); keep(); paint(); }
        else if (first && Object.keys(st).length && (!d || (d.at || 0) < lastAt)) push();
      }, () => {});
    } catch (_) {}
  })();
})();

(async () => {
const $ = i => document.getElementById(i);
const [L, H, plan] = await Promise.all(['lieux.json', 'horaires.json', 'plan.json'].map(u => fetch(u, { cache: 'no-cache' }).then(r => r.json())));

/* ── données ── */
const B = L.b.map(([id, n, a, ad, la, lo, i, u]) => ({ id, n, a, ad, la, lo, i, u, t: 'b' }));
const M = L.m.map(([id, n, ad, v, la, lo, mq, u, j]) => ({ id, n, ad, v, la, lo, mq, u, j, t: 'm' }));
const bib = Object.fromEntries(B.map(b => [b.id, b])), mos = Object.fromEntries(M.map(m => [m.id, m]));
const R = L.r.map(([b, m, d, g]) => ({ b: bib[b], m: mos[m], d, g, min: Math.max(1, Math.round(d / 80)) })).sort((x, y) => x.d - y.d);
for (const b of B) b.r = R.filter(r => r.b === b);
for (const m of M) m.r = R.filter(r => r.m === m);

const ord = a => a === 1 ? '1er' : a + 'e';
const hm = t => Math.floor(t / 60) + 'h' + (t % 60 ? String(t % 60).padStart(2, '0') : '');
const loin = d => d < 995 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km';
const plat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ville = m => m.v.startsWith('75') ? ord(+m.v.slice(3, 5)) : m.v.slice(6);
const jourPlus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const jourSem = d => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;

const paques = y => { // calendrier grégorien
  const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, k = h + l - 7 * m + 114;
  return `${y}-${String(k / 31 | 0).padStart(2, '0')}-${String(k % 31 + 1).padStart(2, '0')}`;
};
const ferie = d => ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].includes(d.slice(5)) || [1, 39, 50].some(n => jourPlus(paques(+d.slice(0, 4)), n) === d);

/* plages du jour : [[début, fin], …], [] = fermée, null = horaire non publié */
const memo = {};
const plages = (b, d) => memo[b.id + d] !== undefined ? memo[b.id + d] : memo[b.id + d] = (() => {
  const x = H.b[b.id]; if (!x) return null;
  const j = jourSem(d), long = e => Date.parse(e[1].slice(0, 4) > '2090' ? '2090-01-01' : e[1]) - Date.parse(e[0]);
  const e = x.e.filter(e => e[0] <= d && d <= e[1] && j in e[2]).sort((p, q) => long(p) - long(q))[0];
  let h = e ? e[2][j] : ferie(d) ? x.f || [] : (x.p.find(p => p[0] <= d && d <= p[1]) || [, , []])[2][j] ?? null;
  if (h === null && ferie(d)) h = [];
  const max = x.max && x.max[d];
  return h && max ? h.filter(p => p[0] < max).map(p => [p[0], Math.min(p[1], max)]) : h;
})();

/* ── état ── */
const paris = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(o => [o.type, o.value])); return { d: `${p.year}-${p.month}-${p.day}`, t: +p.hour * 60 + +p.minute }; };
let J, t, live = true, q = '', sel = null; // sel : { b, m } · { m }
const maintenant = () => { const p = paris(); J = p.d; t = Math.max(540, p.t); live = true; if (p.t >= 1320) { J = jourPlus(p.d, 1); t = 600; live = false; } };
maintenant();

const etat = b => {
  const h = plages(b, J);
  if (h === null) return { k: 'nc', s: 'horaire inconnu', o: 3 };
  const o = h.find(p => t >= p[0] && t < p[1]); if (o) return { k: 'on', s: 'jusqu’à ' + hm(o[1]), o: 0 };
  const n = h.find(p => t < p[0]); if (n) return { k: 'off', s: 'ouvre à ' + hm(n[0]), o: 1 };
  return { k: 'off', s: h.length ? 'fermée depuis ' + hm(h[h.length - 1][1]) : 'fermée', o: 2 };
};
const NOMS = { dohr: 'Dohr', asr: 'Asr', maghreb: 'Maghreb', icha: 'Icha' };
const salat = d => { const p = Prieres.du(d), v = jourSem(d) === 4; return Object.keys(NOMS).map(k => ({ k, n: k === 'dohr' && v ? 'Joumou’a' : NOMS[k], t: p[k], s: (p.sur && !(k === 'dohr' && v) ? '' : '~') + hm(p[k]) })); };

/* ── en-tête : jours, frise ── */
const D0 = 540, D1 = 1320, pos = x => (x - D0) / (D1 - D0) * 100;
const jours = () => {
  const auj = paris().d, f = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  $('jours').innerHTML = `<button data-d="" aria-pressed="${live}">Maintenant</button>` + Array.from({ length: 14 }, (_, i) => jourPlus(auj, i)).map(d => `<button data-d="${d}" aria-pressed="${!live && d === J}">${f.format(new Date(d + 'T12:00:00Z'))}</button>`).join('');
};
const tete = () => {
  $('heure').textContent = hm(t); $('curseur').value = t; $('curseur').setAttribute('aria-valuetext', hm(t));
  const ps = salat(J).filter(p => p.t <= D1), px = $('prieres').offsetWidth / 100, dx = ps.map(() => 0);
  ps.forEach((p, i) => { const m = i && (ps[i - 1].n.length + p.n.length) * 3.7 + 6 - (pos(p.t) - pos(ps[i - 1].t)) * px; if (m > 0) { dx[i - 1] -= m * .5; dx[i] += m * .5; } });
  $('prieres').innerHTML = ps.map((p, i) => `<button data-t="${p.t}" style="left:${pos(p.t)}%;--dx:${dx[i]}px"><span>${p.n}<b>${p.s}</b></span></button>`).join('');
};

/* ── liste ── */
const barre = b => {
  const h = plages(b, J);
  return `<div class="barre">${(h || []).map(([x, y]) => `<i style="left:${Math.max(0, pos(x))}%;right:${Math.max(0, 100 - pos(y))}%"></i>`).join('')}${salat(J).filter(p => p.t <= D1).map(p => `<u class="${(h || []).some(([x, y]) => p.t >= x && p.t < y) ? '' : 'non'}" style="left:${pos(p.t)}%"></u>`).join('')}<s style="left:${pos(t)}%"></s></div>`;
};
let vus = [];
const liste = () => {
  const f = plat(q.trim()), num = /^(\d{1,2})\s*(e|er|eme)?$/.exec(f);
  vus = B.flatMap(b => {
    let r = b.r[0];
    if (num ? b.a !== +num[1] : f && !plat(b.n + ' ' + b.ad).includes(f)) { r = !num && b.r.find(r => plat(r.m.n + ' ' + r.m.ad + ' ' + r.m.v).includes(f)); if (!r) return []; }
    return [{ ...r, e: etat(b) }];
  }).sort((x, y) => x.e.o - y.e.o || x.d - y.d);
  $('vide').hidden = !!vus.length;
  $('duos').innerHTML = vus.map(({ b, m, d, min, e }) => `<li class="${e.k === 'on' ? 'on' : 'off'}"><button class="duo" data-b="${b.id}" data-m="${m.id}"><span class="lien"><i></i><i></i></span><b>${b.n} <small>${ord(b.a)}</small></b><span class="d">${min} min</span><span class="m">${m.n}</span><span class="d2">${loin(d)}</span><span class="jour">${barre(b)}<span>${e.s}</span></span></button></li>`).join('');
};

/* ── fiche ── */
const maps = (dest, mode, dep) => `https://www.google.com/maps/dir/?api=1&travelmode=${mode}&destination=${encodeURIComponent(dest)}` + (dep ? `&origin=${encodeURIComponent(dep)}` : '');
const adB = b => `${b.ad}, ${75000 + b.a} Paris`, adM = m => `${m.ad}, ${m.v}`;
const lien = (u, x, c = '') => `<a class="${c}" href="${u}" target="_blank" rel="noopener">${x}</a>`;
const RET = '<button id="retour" aria-label="Fermer"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
const joum = m => jourSem(J) === 4 && m.j.length ? `<p class="o">Joumou’a : ${m.j.join(' et ')}</p>` : '';
const liensM = m => (m.mq ? lien('https://mawaqit.net/fr/' + m.mq, 'Iqama') : '') + (m.u ? lien(m.u, 'Site de la mosquée') : '');
const texte = (b, h = plages(b, J)) => h === null ? 'Horaire pas encore publié' : h.length ? h.map(p => hm(p[0]) + '-' + hm(p[1])).join(', ') : 'Fermée';
const fiche = () => {
  $('liste').hidden = !!sel; $('fiche').hidden = !sel; if (!sel) return;
  const { b, m } = sel;
  if (b) {
    const r = b.r.find(r => r.m === m), h = plages(b, J) || [];
    $('fiche').innerHTML = `${RET}<div class="lieu"><i></i><div><h2>${b.n}</h2><p class="o">${texte(b)}</p><p>${b.ad}, ${ord(b.a)}</p><p>${b.i}</p></div></div>
      <div class="pas">${r.min} min à pied<small>${loin(r.d)}</small></div>
      <div class="lieu mosq"><i></i><div><h2>${m.n}</h2>${joum(m)}<p>${m.ad}, ${ville(m)}</p></div></div>
      <div id="sal">${salat(J).map(p => { const ok = h.some(([x, y]) => p.t >= x && p.t < y); return `<div class="${ok ? '' : 'non'}"><span>${p.n}</span><b>${p.s}</b><em>${ok ? 'pars à ' + hm(p.t - r.min) : ''}</em></div>`; }).join('')}</div>
      <div class="act">${lien(maps(adM(m), 'walking', adB(b)), 'Trajet à pied', 'v')}${lien(maps(adB(b), 'transit'), 'Aller à la bibliothèque', 'p')}${lien(b.u, 'Page officielle')}${liensM(m)}</div>
      <div class="pres">${b.r.filter(x => x !== r).slice(0, 3).map(x => `<button class="r" data-b="${b.id}" data-m="${x.m.id}"><i></i><span>${x.m.n}</span><em>${x.min} min</em></button>`).join('')}</div>`;
  } else {
    $('fiche').innerHTML = `${RET}<div class="lieu mosq"><i></i><div><h2>${m.n}</h2>${joum(m)}<p>${m.ad}, ${ville(m)}</p></div></div>
      <div id="sal">${salat(J).map(p => `<div><span>${p.n}</span><b>${p.s}</b></div>`).join('')}</div>
      <div class="act">${lien(maps(adM(m), 'transit'), 'Itinéraire', 'v')}${liensM(m)}</div>
      <div class="pres">${m.r.map(r => ({ r, e: etat(r.b) })).map(({ r, e }) => `<button class="${e.k === 'on' ? '' : 'ferme'}" data-b="${r.b.id}" data-m="${m.id}"><i></i><span>${r.b.n}<small>${e.s}</small></span><em>${r.min} min</em></button>`).join('')}</div>`;
  }
};
const ouvrir = (s, zoom = true) => {
  if (s && !sel) history.pushState({ f: 1 }, '');
  sel = s; fiche(); $('corps').scrollTop = s ? 0 : defil; dessin();
  if (s) { if (snap !== 1) caler(1); if (zoom) cadrer(); }
};
let defil = 0;
addEventListener('popstate', () => { if (sel) ouvrir(null); });
$('corps').addEventListener('click', e => {
  if (e.target.closest('#retour')) return history.back();
  const x = e.target.closest('[data-m]'); if (!x) return;
  if (!sel) defil = $('corps').scrollTop;
  ouvrir({ b: bib[x.dataset.b], m: mos[x.dataset.m] });
});

/* ── feuille glissante ── */
const F = $('feuille'), large = matchMedia('(min-width:760px)');
let snap = 1, y = 0;
const crans = () => { const h = F.offsetHeight, bas = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0; return [0, Math.max(0, h - innerHeight * .6), h - $('tete').offsetHeight - 6 - bas]; };
const mettre = v => { y = v; F.style.setProperty('--y', v + 'px'); $('corps').style.setProperty('--cache', v + 'px'); };
const caler = i => { snap = i; mettre(crans()[i]); };
let g = null;
$('tete').addEventListener('pointerdown', e => { if (large.matches || e.target.closest('#curseur,#jours')) return; g = { y0: e.clientY, d: y, v: 0, l: e.clientY, t: e.timeStamp, id: e.pointerId, b: false }; });
addEventListener('pointermove', e => { if (!g || e.pointerId !== g.id) return; const d = e.clientY - g.y0; if (!g.b && Math.abs(d) < 7) return; if (!g.b) { g.b = true; F.classList.add('tire'); } g.v = (e.clientY - g.l) / Math.max(1, e.timeStamp - g.t); g.l = e.clientY; g.t = e.timeStamp; const c = crans(); mettre(Math.max(0, Math.min(c[2], g.d + d))); });
const lacher = e => {
  if (!g || e.pointerId !== g.id) return; const a = g; g = null; F.classList.remove('tire');
  if (!a.b) { if (e.type === 'pointerup' && e.target.closest('#poignee')) caler(snap === 1 ? 0 : 1); return; }
  const stop = x => { x.stopPropagation(); x.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 60); 
  const c = crans(), but = y + a.v * 180; caler(c.map((v, i) => [Math.abs(v - but), i]).sort((p, q) => p[0] - q[0])[0][1]);
};
addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
$('q').addEventListener('focus', () => !large.matches && caler(0));
addEventListener('resize', () => { if (document.activeElement !== $('q')) caler(snap); });

/* ── commandes ── */
const tout = () => { tete(); jours(); liste(); fiche(); dessin(); };
$('curseur').addEventListener('input', e => { t = +e.target.value; if (live) { live = false; jours(); } tete(); liste(); fiche(); dessin(); });
$('prieres').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { t = +b.dataset.t; live = false; tout(); } });
$('jours').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.d) { J = b.dataset.d; live = false; } else maintenant(); const s = $('jours').scrollLeft; tout(); $('jours').scrollLeft = b.dataset.d ? s : 0; });
$('q').addEventListener('input', e => { q = e.target.value; liste(); dessin(); });
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
setInterval(() => { if (live && !g) { const a = J + t; maintenant(); if (a !== J + t) tout(); } }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && live) { maintenant(); tout(); } });

/* ── carte ── */
const sombre = matchMedia('(prefers-color-scheme:dark)');
const style = () => {
  const c = sombre.matches ? { f: '#141d31', e: '#1c3f7a', p: '#16302f', b: '#1a253d', r: '#2a3755', R: '#34446a', x: '#8f9dbd', h: '#141d31' } : { f: '#f1f3f8', e: '#b5cdf3', p: '#d5e8da', b: '#e6e9f1', r: '#ffffff', R: '#ffffff', x: '#5f6b87', h: '#ffffff' };
  const s = structuredClone(plan);
  for (const l of s.layers) {
    const p = l.paint ??= {}, i = l.id;
    if (l.type === 'background') p['background-color'] = c.f;
    else if (l.type === 'fill') { p['fill-color'] = i === 'water' ? c.e : i === 'park' ? c.p : i === 'building' ? c.b : c.f; delete p['fill-outline-color']; delete p['fill-pattern']; if (i === 'building') p['fill-outline-color'] = c.b; }
    else if (l.type === 'line') p['line-color'] = i.startsWith('waterway') ? c.e : /casing/.test(i) ? c.f : /major|motorway/.test(i) ? c.R : /railway/.test(i) ? c.b : c.r;
    else if (l.type === 'symbol') { p['text-color'] = c.x; p['text-halo-color'] = c.h; }
  }
  return s;
};
const icone = (t, on, gros) => {
  const n = gros ? 40 : 28, k = 3, c = document.createElement('canvas'); c.width = c.height = n * k; const x = c.getContext('2d'); x.scale(n * k / 28, n * k / 28);
  const n2 = sombre.matches && !on, col = n2 ? '#7f9be0' : t === 'b' ? '#1746a2' : '#0b7350';
  x.beginPath(); t === 'b' ? x.roundRect(3, 3, 22, 22, 6) : x.arc(14, 14, 11, 0, 7);
  x.fillStyle = on ? col : n2 ? '#141d31' : '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = on ? '#fff' : col; x.stroke();
  x.fillStyle = x.strokeStyle = on ? '#fff' : col;
  if (t === 'b') { x.lineWidth = 1.7; x.lineJoin = 'round'; x.stroke(new Path2D('M14 10.2c-1.6-1.2-3.6-1.5-6-1.4v9c2.400-.1 4.400.2 6 1.400 1.600-1.200 3.600-1.500 6-1.400v-9c-2.400-.1-4.400.2-6 1.400zv8.800')); }
  else { x.beginPath(); x.arc(13.3, 14, 6.2, 0, 7); x.arc(15.8, 14, 5, 0, 7, true); x.fill('evenodd'); x.fillStyle = col; x.beginPath(); x.arc(16.300, 14, 5, 0, 7); x.fill(); }
  return x.getImageData(0, 0, n * k, n * k);
};
const trace = s => { const o = []; let i = 0, a = 0, b = 0; while (i < s.length) for (const w of [0, 1]) { let r = 0, h = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << h; h += 5; } while (c >= 32); r = r & 1 ? ~(r >> 1) : r >> 1; if (w) { b += r; o.push([b / 1e5, a / 1e5]); } else a += r; } return o; };
const chemin = r => r.c ??= [[r.b.lo, r.b.la], ...trace(r.g), [r.m.lo, r.m.la]];
const fc = f => ({ type: 'FeatureCollection', features: f });
const PARIS = [[2.262, 48.818], [2.418, 48.902]];
let map = null, pret = false;
const marge = () => large.matches ? { left: 440, top: 60, right: 40, bottom: 40 } : { left: 34, right: 34, top: 74, bottom: Math.min(innerHeight * .64, F.offsetHeight - y + 26) };
const dessin = () => {
  if (!pret) return;
  const rs = sel?.b ? [sel.b.r.find(r => r.m === sel.m)] : sel ? sel.m.r.filter(r => etat(r.b).k === 'on') : vus.filter(v => v.e.k === 'on' && v.d <= 1300);
  map.getSource('trajets').setData(fc(rs.map(r => ({ type: 'Feature', properties: { s: sel?.b ? 1 : 0 }, geometry: { type: 'LineString', coordinates: chemin(r) } }))));
  const f = q && !sel ? new Set(vus.flatMap(v => [v.b.id, v.m.id])) : null;
  const pt = (o, on) => { const s = sel && (sel.b === o || sel.m === o) ? 1 : 0; return { type: 'Feature', properties: { id: o.id, t: o.t, n: o.n.replace(/^Mosquée /, ''), i: `${o.t}${on ? 1 : 0}${s}`, s, on: on ? 1 : 0, k: s ? 3 : o.t === 'm' ? 1 : on ? 2 : 0, a: (sel?.b && !s) || (f && !f.has(o.id)) ? .3 : 1 }, geometry: { type: 'Point', coordinates: [o.lo, o.la] } }; };
  map.getSource('lieux').setData(fc([...B.map(b => pt(b, etat(b).k === 'on')), ...M.map(m => pt(m, true))]));
};
const cadrer = () => {
  if (!map || !sel) return;
  const c = sel.b ? chemin(sel.b.r.find(r => r.m === sel.m)) : [[sel.m.lo, sel.m.la], ...sel.m.r.slice(0, 3).map(r => [r.b.lo, r.b.la])];
  const b = new maplibregl.LngLatBounds(c[0], c[0]); c.forEach(p => b.extend(p));
  map.fitBounds(b, { padding: marge(), maxZoom: 16.2, duration: 700 });
};
const couches = () => {
  for (const t of ['b', 'm']) for (const o of [0, 1]) for (const s of [0, 1]) if (map.hasImage(`${t}${o}${s}`)) map.updateImage(`${t}${o}${s}`, icone(t, o, s)); else map.addImage(`${t}${o}${s}`, icone(t, o, s), { pixelRatio: 3 });
  const n = sombre.matches;
  map.addSource('trajets', { type: 'geojson', data: fc([]) }); map.addSource('lieux', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'trajets', type: 'line', source: 'trajets', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': n ? '#e8edfa' : '#12203d', 'line-width': ['case', ['==', ['get', 's'], 1], 4.5, 2.2], 'line-opacity': ['case', ['==', ['get', 's'], 1], 1, .6], 'line-dasharray': [.1, 1.9] } });
  map.addLayer({ id: 'lieux', type: 'symbol', source: 'lieux', layout: { 'icon-image': ['get', 'i'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 10.5, .6, 13, .85, 15, 1.1], 'icon-allow-overlap': true, 'icon-ignore-placement': false, 'symbol-sort-key': ['get', 'k'], 'symbol-z-order': 'auto', 'text-field': ['step', ['zoom'], ['case', ['==', ['get', 's'], 1], ['get', 'n'], ''], 13.2, ['get', 'n']], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-optional': true, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.25, 'text-justify': 'auto', 'text-max-width': 9 }, paint: { 'icon-opacity': ['get', 'a'], 'text-opacity': ['get', 'a'], 'text-color': ['match', ['get', 't'], 'b', n ? '#a9c3ff' : '#1746a2', n ? '#6be0b5' : '#0b7350'], 'text-halo-color': n ? '#141d31' : '#fff', 'text-halo-width': 1.8 } });
  pret = true; dessin();
};
const carte = () => {
  try {
    map = new maplibregl.Map({ container: 'carte', style: style(), bounds: PARIS, fitBoundsOptions: { padding: { ...marge(), left: large.matches ? 440 : 12, right: 12 } }, maxBounds: [[1.9, 48.6], [2.8, 49.1]], minZoom: 9.5, dragRotate: false, pitchWithRotate: false, attributionControl: false });
  } catch { map = null; return; }
  window.__carte = map;
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-left');
  map.touchZoomRotate.disableRotation();
  map.on('style.load', couches);
  map.once('load', () => { const a = document.querySelector('.maplibregl-ctrl-attrib'); a?.removeAttribute('open'); a?.classList.remove('maplibregl-compact-show'); });
  map.on('click', e => {
    if (!pret) return; const z = 14, f = map.queryRenderedFeatures([[e.point.x - z, e.point.y - z], [e.point.x + z, e.point.y + z]], { layers: ['lieux'] });
    const p = f.map(x => { const o = x.properties.t === 'b' ? bib[x.properties.id] : mos[x.properties.id], c = map.project([o.lo, o.la]); return { o, d: Math.hypot(c.x - e.point.x, c.y - e.point.y) }; }).sort((a, b) => a.d - b.d)[0];
    if (!p) { if (sel) history.back(); return; }
    ouvrir(p.o.t === 'b' ? { b: p.o, m: p.o.r[0].m } : { m: p.o });
  });
  sombre.addEventListener('change', () => { pret = false; map.setStyle(style(), { diff: false }); });
};

/* ── position ── */
let moi = null, suivi = null;
$('moi').addEventListener('click', () => {
  if (!map || !navigator.geolocation) return;
  if (moi) return map.easeTo({ center: moi.getLngLat(), zoom: Math.max(map.getZoom(), 14), padding: marge() });
  suivi ??= navigator.geolocation.watchPosition(p => {
    const c = [p.coords.longitude, p.coords.latitude];
    if (!moi) { const d = document.createElement('div'); d.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#e0402a;border:3px solid #fff;box-shadow:0 1px 6px #0008'; moi = new maplibregl.Marker({ element: d }).setLngLat(c).addTo(map); $('moi').classList.add('on'); map.easeTo({ center: c, zoom: 14, padding: marge() }); } else moi.setLngLat(c);
  }, () => { navigator.geolocation.clearWatch(suivi); suivi = null; }, { enableHighAccuracy: true });
});

/* ── départ ── */
if (history.state?.f) history.replaceState(null, '');
tete(); jours(); liste();
const age = (Date.parse(paris().d) - Date.parse(H.maj)) / 864e5;
if (age > 4) $('liste').insertAdjacentHTML('beforeend', `<p style="color:var(--mut);font-size:14px">Horaires relus le ${new Date(H.maj + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</p>`);
F.classList.add('tire'); caler(1); requestAnimationFrame(() => F.classList.remove('tire'));
carte();
})();

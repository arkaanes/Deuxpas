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
let J, t, live = true, q = '', sel = null, semaine = false; // sel : { b, m } · { m }
const D1 = 1320, maintenant = () => { const p = paris(); J = p.d; t = Math.max(540, p.t); live = true; if (p.t >= D1) { J = jourPlus(p.d, 1); t = 600; live = false; } };
maintenant();
const etat = b => {
  const h = plages(b, J);
  if (h === null) return { s: '<span>Horaire inconnu</span>', o: 3 };
  const o = h.find(p => t >= p[0] && t < p[1]); if (o) return { on: 1, s: `<span class="ok">Ouverte</span>, ferme à ${hm(o[1])}`, o: 0 };
  const n = h.find(p => t < p[0]); if (n) return { s: `<span class="ko">Fermée</span>, ouvre à ${hm(n[0])}`, o: 1 };
  return { s: '<span class="ko">Fermée</span>', o: 2 };
};
const NOMS = { dohr: 'Dohr', asr: 'Asr', maghreb: 'Maghreb', icha: 'Icha' };
const salat = d => { const p = Prieres.du(d), v = jourSem(d) === 4; return Object.keys(NOMS).map(k => ({ k, n: k === 'dohr' && v ? 'Joumou’a' : NOMS[k], t: p[k], s: (p.sur && !(k === 'dohr' && v) ? '' : '~') + hm(p[k]) })); };
const jourCourt = d => new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));

/* ── icônes ── */
const S = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  aller: S('<path d="M12 2.800 21.200 12 12 21.200 2.800 12z"/><path d="M9 14.500v-3h5.500M12.300 9l2.400 2.500-2.400 2.500"/>'),
  pied: S('<circle cx="13" cy="4.300" r="1.700"/><path d="M9 21l2.300-6.200L9.500 12l1-4.700 3 .2 1.700 3 2.800 1M10.500 7.300 7.300 9.200 6.600 12.500M11.300 14.800l3 2.200 1.200 4"/>'),
  web: S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5.500 5 12.500 0 18M12 3c-5 5.500-5 12.500 0 18"/>'),
  heure: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5.300l3.300 2"/>'),
  lieu: S('<path d="M12 21.500s7-6.600 7-12a7 7 0 1 0-14 0c0 5.400 7 12 7 12z"/><circle cx="12" cy="9.500" r="2.400"/>'),
  info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/>'),
  bas: S('<path d="m6 9.500 6 6 6-6"/>'), x: S('<path d="M6 6l12 12M18 6 6 18"/>'),
  moi: S('<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3.500M12 18.500V22M2 12h3.500M18.500 12H22"/>')
};
$('vider').innerHTML = I.x; $('moi').innerHTML = I.moi;

/* ── puces et choix de l'heure ── */
const puces = () => {
  const s = $('puces').scrollLeft, ps = salat(J).filter(p => p.t <= D1), pri = !live && ps.some(p => p.t === t);
  const auj = J === paris().d;
  $('puces').innerHTML = `<button class="h" id="p-heure" aria-expanded="${!$('quand').hidden}" aria-pressed="${!live && !pri}">${I.heure}${live ? 'Maintenant' : (auj ? '' : jourCourt(J) + (pri ? '' : ', ')) + (pri ? (auj ? 'Aujourd’hui' : '') : hm(t))}${I.bas}</button>` + ps.map(p => `<button data-t="${p.t}" aria-pressed="${!live && p.t === t}" class="${live && p.t < t ? 'fini' : ''}">${p.n} <span>${p.s}</span></button>`).join('');
  $('puces').scrollLeft = s;
};
const quand = () => {
  const s = $('jours').scrollLeft, auj = paris().d;
  $('jours').innerHTML = `<button data-d="" aria-pressed="${live}">Maintenant</button>` + Array.from({ length: 14 }, (_, i) => jourPlus(auj, i)).map(d => `<button data-d="${d}" aria-pressed="${!live && d === J}">${jourCourt(d)}</button>`).join('');
  $('jours').scrollLeft = s; $('heure').textContent = hm(t); $('curseur').value = t; $('curseur').setAttribute('aria-valuetext', hm(t));
};
const fermerQuand = () => { if (!$('quand').hidden) { $('quand').hidden = true; puces(); } };

/* ── liens ── */
const maps = (dest, mode, dep) => `https://www.google.com/maps/dir/?api=1&travelmode=${mode}&destination=${encodeURIComponent(dest)}` + (dep ? `&origin=${encodeURIComponent(dep)}` : '');
const adB = b => `${b.ad}, ${75000 + b.a} Paris`, adM = m => `${m.ad}, ${m.v}`;
const lien = (u, x, c = '', l = '') => `<a class="${c}" href="${u}" target="_blank" rel="noopener"${l ? ` aria-label="${l}"` : ''}>${x}</a>`;

/* ── liste ── */
let vus = [], vusM = [];
const liste = () => {
  const f = plat(q.trim()), num = /^(\d{1,2})\s*(e|er|eme)?$/.exec(f), va = s => plat(s).includes(f);
  vus = B.filter(b => !f || (num ? b.a === +num[1] : va(b.n + ' ' + b.ad))).map(b => ({ ...b.r[0], e: etat(b) })).sort((x, y) => x.e.o - y.e.o || x.d - y.d);
  vusM = !f ? [] : M.filter(m => num ? ville(m) === ord(+num[1]) : va(m.n + ' ' + m.ad + ' ' + m.v));
  const res = f ? vus : vus.filter(v => v.e.o < 2), ouv = vus.filter(v => v.e.on).length;
  $('liste').innerHTML = (f ? '' : `<h2>${ouv ? ouv + (ouv > 1 ? ' bibliothèques ouvertes' : ' bibliothèque ouverte') : 'Aucune bibliothèque ouverte'}</h2>`) +
    vusM.map(m => `<div class="res mo"><button data-m="${m.id}"><b>${m.n}</b><p>${m.ad}, ${ville(m)}</p></button>${lien(maps(adM(m), 'transit'), I.aller, 'rond', 'Itinéraire vers ' + m.n)}</div>`).join('') +
    res.map(({ b, m, min, e }) => `<div class="res"><button data-b="${b.id}" data-m="${m.id}"><b>${b.n} <small>${ord(b.a)}</small></b><p>${e.s}</p><p class="pied">${I.pied}<strong>${min} min</strong><span>${m.n}</span></p></button>${lien(maps(adB(b), 'transit'), I.aller, 'rond', 'Itinéraire vers ' + b.n)}</div>`).join('') +
    (f && !res.length && !vusM.length ? '<p id="vide">Aucun lieu à ce nom. Essaie un arrondissement, par exemple 11e.</p>' : '');
};

/* ── fiche ── */
const texte = h => h === null ? 'Pas encore publié' : h.length ? h.map(p => hm(p[0]) + '-' + hm(p[1])).join(', ') : 'Fermée';
const FERMER = `<button id="fermer" aria-label="Fermer">${I.x}</button>`;
const joum = m => jourSem(J) === 4 && m.j.length ? `<p>Joumou’a à ${m.j.join(' et ')}</p>` : '';
const fiche = () => {
  $('liste').hidden = !!sel; $('fiche').hidden = !sel; if (!sel) return;
  const { b, m } = sel; $('fiche').className = b ? '' : 'mos';
  if (b) {
    const h = plages(b, J) || [], nom = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' });
    $('fiche').innerHTML = `${FERMER}<div class="t"><h2>${b.n}</h2><p>Bibliothèque, ${ord(b.a)}</p><p>${etat(b).s}</p></div>
    ${H.b[b.id]?.a ? `<p class="avis">${H.b[b.id].a.replace(/[<>&]/g, '')}</p>` : ''}
    <div class="act">${lien(maps(adB(b), 'transit'), I.aller + 'Itinéraire', 'p')}${lien(b.u, I.web + 'Site')}</div>
    <h3>Mosquées à pied</h3>${b.r.slice(0, 4).map(r => `<button class="ch" data-b="${b.id}" data-m="${r.m.id}" aria-pressed="${r.m === m}"><i></i><span>${r.m.n}<small>${r.m.ad}, ${ville(r.m)}</small></span><em>${r.min} min</em></button>` + (r.m !== m ? '' :
      `<div class="sal">${salat(J).map(p => { const ok = h.some(([x, y]) => p.t >= x && p.t < y); return `<div class="${ok ? '' : 'non'}">${p.n}<b>${p.s}</b>${ok ? `<em>pars ${hm(p.t - r.min)}</em>` : ''}</div>`; }).join('')}</div>
      <div class="sous">${lien(maps(adM(m), 'walking', adB(b)), I.pied + 'Y aller à pied')}<button data-m="${m.id}">Voir la mosquée</button></div>`)).join('')}
    <div class="inf"><div>${I.lieu}<span>${b.ad}, ${75000 + b.a} Paris</span></div><button id="b-sem" aria-expanded="${semaine}">${I.heure}<span>${texte(plages(b, J))}</span>${I.bas}</button>${semaine ? `<div id="sem">${Array.from({ length: 7 }, (_, i) => jourPlus(J, i)).map(d => `<div><span>${nom.format(new Date(d + 'T12:00:00Z'))}</span><span>${texte(plages(b, d))}</span></div>`).join('')}</div>` : ''}<div>${I.info}<span>${b.i}</span></div></div>`;
  } else {
    $('fiche').innerHTML = `${FERMER}<div class="t"><h2>${m.n}</h2><p>Mosquée, ${ville(m)}</p>${joum(m)}</div>
    <div class="act">${lien(maps(adM(m), 'transit'), I.aller + 'Itinéraire', 'p')}${m.mq ? lien('https://mawaqit.net/fr/' + m.mq, I.heure + 'Iqama') : ''}${m.u ? lien(m.u, I.web + 'Site') : ''}</div>
    <div class="sal">${salat(J).map(p => `<div>${p.n}<b>${p.s}</b></div>`).join('')}</div>
    <h3>Bibliothèques à pied</h3>${m.r.map(r => ({ r, e: etat(r.b) })).sort((x, y) => x.e.o - y.e.o || x.r.d - y.r.d).slice(0, 7).map(({ r, e }) => `<div class="res"><button data-b="${r.b.id}" data-m="${m.id}"><b>${r.b.n} <small>${ord(r.b.a)}</small></b><p>${e.s}</p></button><strong>${r.min} min</strong></div>`).join('')}
    <div class="inf"><div>${I.lieu}<span>${adM(m)}</span></div></div>`;
  }
};
let defil = 0;
const ouvrir = s => {
  if (s && !sel) { history.pushState({ f: 1 }, ''); defil = $('corps').scrollTop; }
  const meme = s && sel && s.b && s.b === sel.b; sel = s; if (!meme) semaine = false;
  fermerQuand(); fiche(); if (!meme) $('corps').scrollTop = s ? 0 : defil;
  caler(s ? (meme ? cran : 1) : q ? 1 : 0); dessin(); if (s) cadrer();
};
addEventListener('popstate', () => { if (sel) ouvrir(null); });
$('corps').addEventListener('click', e => {
  if (e.target.closest('#fermer')) return history.back();
  if (e.target.closest('#b-sem')) { semaine = !semaine; return fiche(); }
  const x = e.target.closest('button[data-m]'); if (!x) return;
  $('q').blur(); ouvrir(x.dataset.b ? { b: bib[x.dataset.b], m: mos[x.dataset.m] } : { m: mos[x.dataset.m] });
});

/* ── feuille : 0 = réduite, 1 = moitié, 2 = pleine ── */
const F = $('feuille'), large = matchMedia('(min-width:760px)');
let cran = 0, y = 0;
const sab = () => parseFloat(getComputedStyle($('corps')).paddingBottom) - 28;
const crans = () => { const h = F.offsetHeight; return [h - 158 - sab(), Math.max(0, h - innerHeight * .54), 0]; };
const mettre = v => { y = v; F.style.setProperty('--y', v + 'px'); F.classList.toggle('plein', !large.matches && v < 60); };
const caler = i => { cran = i; mettre(large.matches ? 0 : crans()[i]); if (i < 2 && !large.matches) $('corps').scrollTop = 0; };
let g = null;
F.addEventListener('touchstart', e => { g = large.matches || e.touches.length > 1 ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, d: y, l: e.touches[0].clientY, t: e.timeStamp, v: 0, m: 0, corps: !!e.target.closest('#corps') }; }, { passive: true });
F.addEventListener('touchmove', e => {
  if (!g || g.m < 0) return; const p = e.touches[0], dx = p.clientX - g.x, dy = p.clientY - g.y;
  if (!g.m) { if (Math.hypot(dx, dy) < 5) return; if (Math.abs(dx) > Math.abs(dy) || (g.corps && y === 0 && (dy < 0 || $('corps').scrollTop > 0))) { g.m = -1; return; } g.m = 1; F.classList.add('tire'); $('q').blur(); }
  e.preventDefault(); g.v = (p.clientY - g.l) / Math.max(1, e.timeStamp - g.t); g.l = p.clientY; g.t = e.timeStamp; mettre(Math.max(0, Math.min(crans()[0], g.d + dy)));
}, { passive: false });
const lacher = () => { const a = g; g = null; if (!a || a.m !== 1) return; F.classList.remove('tire'); const c = crans(), pres = c.map((v, i) => [Math.abs(v - y), i]).sort((p, q) => p[0] - q[0])[0][1];
  if (Math.abs(a.v) > .35) { const n = Math.max(0, Math.min(2, cran - Math.sign(a.v))); cran = a.v < 0 ? (y < c[n] - 90 ? 2 : n) : (y > c[n] + 90 ? 0 : n); } else cran = pres;
  mettre(crans()[cran]); };
F.addEventListener('touchend', lacher); F.addEventListener('touchcancel', lacher);
$('poignee').addEventListener('click', () => caler(cran === 2 ? (sel ? 1 : 0) : cran + 1));
addEventListener('resize', () => { if (document.activeElement !== $('q')) caler(cran); });

/* ── commandes ── */
const tout = () => { puces(); quand(); liste(); fiche(); dessin(); };
$('puces').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'p-heure') { $('quand').hidden = !$('quand').hidden; return puces(); }
  if (b.getAttribute('aria-pressed') === 'true') maintenant(); else { t = +b.dataset.t; live = false; }
  fermerQuand(); tout();
});
$('jours').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.d) { J = b.dataset.d; live = false; } else maintenant(); tout(); });
$('ok').addEventListener('click', fermerQuand);
F.addEventListener('pointerdown', fermerQuand);
$('curseur').addEventListener('input', e => { t = +e.target.value; live = false; tout(); });
$('q').addEventListener('focus', () => { fermerQuand(); if (sel) history.back(); caler(2); });
$('q').addEventListener('input', e => { q = e.target.value; $('vider').hidden = !q; liste(); $('corps').scrollTop = 0; dessin(); });
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); caler(1); montrer(); } });
$('vider').addEventListener('click', () => { q = $('q').value = ''; $('vider').hidden = true; liste(); dessin(); if (document.activeElement !== $('q')) caler(0); });
setInterval(() => { if (live && !g) { const a = J + t; maintenant(); if (a !== J + t) tout(); } }, 15000);
const relire = () => fetch('horaires.json', { cache: 'no-cache' }).then(r => r.json()).then(n => { if (JSON.stringify(n.b) !== JSON.stringify(H.b)) { H.b = n.b; for (const k in memo) delete memo[k]; tout(); } }).catch(() => {});
setInterval(() => { if (!document.hidden) relire(); }, 600000);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (live) { maintenant(); tout(); } relire(); });

/* ── carte ── */
const sombre = matchMedia('(prefers-color-scheme:dark)');
const style = () => {
  const c = sombre.matches ? { f: '#1c2530', e: '#123a55', p: '#1c3d35', b: '#26313e', r: '#3a4756', k: '#2a3542', R: '#46556a', a: '#5d5945', x: '#a8b3c1', X: '#dfe5ec', h: '#1c2530', o: '#6fa3c4', s: '#3a4654' }
    : { f: '#f3f4f5', e: '#9ad6f0', p: '#c9ecce', b: '#e7e9ed', r: '#ffffff', k: '#dfe3e8', R: '#ffffff', a: '#fbe2a0', x: '#626c79', X: '#2c343e', h: '#ffffff', o: '#3a86ad', s: '#cfd4db' };
  const s = structuredClone(plan);
  for (const l of s.layers) {
    const p = l.paint ??= {}, i = l.id;
    if (l.type === 'background') p['background-color'] = c.f;
    else if (l.type === 'fill') { delete p['fill-pattern']; delete p['fill-outline-color']; p['fill-color'] = i === 'water' ? c.e : /building/.test(i) ? c.b : /park|landcover|cemetery|pitch/.test(i) ? c.p : c.f; if (/landcover|cemetery|pitch/.test(i)) p['fill-opacity'] = .75; if (/^park/.test(i)) p['fill-opacity'] = 1; }
    else if (l.type === 'line') p['line-color'] = /waterway/.test(i) ? c.e : /rail/.test(i) ? c.s : /casing/.test(i) ? (/motorway/.test(i) ? c.k : c.k) : /motorway/.test(i) ? c.a : /primary|secondary/.test(i) ? c.R : c.r;
    else if (l.type === 'symbol') { p['text-color'] = /water/.test(i) ? c.o : /label_(city|town)/.test(i) ? c.X : c.x; p['text-halo-color'] = /water/.test(i) ? c.e : c.h; p['text-halo-width'] = 1.3; p['text-halo-blur'] = 0; }
  }
  return s;
};
const COUL = { b: '#1a62d6', m: '#0c7a56', f: '#7d8896' };
const epingle = (t, gros) => {
  const k = 3, z = gros ? 1.5 : 1, w = 32 * z, h = 40 * z, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.scale(k * z, k * z);
  const p = new Path2D('M16 38.500C14.800 34 4 26.500 4 15a12 12 0 0 1 24 0c0 11.500-10.800 19-12 23.500z');
  x.shadowColor = '#0b182655'; x.shadowBlur = 5 * z; x.shadowOffsetY = 2; x.fillStyle = COUL[t]; x.fill(p); x.shadowColor = 'transparent'; x.lineWidth = 1.6; x.strokeStyle = '#fff'; x.stroke(p);
  x.strokeStyle = x.fillStyle = '#fff'; x.lineJoin = 'round';
  if (t === 'm') { x.beginPath(); x.arc(15.300, 15, 6.200, 0, 7); x.fill(); x.fillStyle = COUL.m; x.beginPath(); x.arc(18, 15, 5, 0, 7); x.fill(); }
  else { x.lineWidth = 1.700; x.stroke(new Path2D('M16 11.200c-1.600-1.200-3.800-1.500-6.300-1.400v9.200c2.500-.1 4.700.2 6.300 1.400 1.600-1.200 3.800-1.500 6.300-1.400V9.800c-2.500-.1-4.700.2-6.300 1.400zv9')); }
  return x.getImageData(0, 0, c.width, c.height);
};
const trace = s => { const o = []; let i = 0, a = 0, b = 0; while (i < s.length) for (const w of [0, 1]) { let r = 0, h = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << h; h += 5; } while (c >= 32); r = r & 1 ? ~(r >> 1) : r >> 1; if (w) { b += r; o.push([b / 1e5, a / 1e5]); } else a += r; } return o; };
const chemin = r => r.c ??= [[r.b.lo, r.b.la], ...trace(r.g), [r.m.lo, r.m.la]];
const fc = f => ({ type: 'FeatureCollection', features: f });
let map = null, pret = false;
const vis = () => large.matches ? 0 : F.offsetHeight - y;
const marge = () => large.matches ? { left: 460, top: 60, right: 60, bottom: 50 } : { left: 48, right: 56, top: 158, bottom: Math.min(innerHeight - 260, vis() + 30) };
const pt = (o, x) => ({ type: 'Feature', properties: { id: o.id, t: o.t, n: o.n.replace(/^Mosquée (?=[A-Z])/, ''), ...x }, geometry: { type: 'Point', coordinates: [o.lo, o.la] } });
const dessin = () => {
  if (!pret) return;
  const s = sel ? [sel.b, sel.m].filter(Boolean) : [], f = q && !sel;
  const lib = (f ? vus : B.map(b => ({ b, e: etat(b), ...b.r[0] }))).filter(v => !s.includes(v.b)), mo = (f ? vusM : M).filter(m => !s.includes(m));
  map.getSource('lieux').setData(fc([...lib.map(v => pt(v.b, { i: v.e.on ? 'b' : 'f', on: v.e.on || f ? 1 : 0, k: (v.e.on ? 0 : 4000) + v.d })), ...mo.map(m => pt(m, { i: 'm', on: 1, k: 500 + (m.r[0]?.d ?? 9999) * .6 }))]));
  map.getSource('choix').setData(fc(s.map(o => pt(o, { i: (o.t === 'm' ? 'm' : etat(o).on ? 'b' : 'f') + 'G' }))));
  map.getSource('trajet').setData(fc(sel?.b ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: chemin(sel.b.r.find(r => r.m === sel.m)) } }] : []));
};
const bornes = c => { const b = new maplibregl.LngLatBounds(c[0], c[0]); c.forEach(p => b.extend(p)); return b; };
const cadrer = () => { if (map && sel) map.fitBounds(bornes(sel.b ? chemin(sel.b.r.find(r => r.m === sel.m)) : [[sel.m.lo, sel.m.la]]), { padding: marge(), maxZoom: 16, duration: 700 }); };
const montrer = () => { const c = [...vus.map(v => [v.b.lo, v.b.la]), ...vusM.map(m => [m.lo, m.la])]; if (map && q && c.length) map.fitBounds(bornes(c), { padding: marge(), maxZoom: 15, duration: 700 }); };
const couches = () => {
  const n = sombre.matches;
  for (const k of ['b', 'm', 'f']) for (const G of ['', 'G']) if (!map.hasImage(k + G)) map.addImage(k + G, epingle(k, G), { pixelRatio: 3 });
  for (const s of ['trajet', 'lieux', 'choix']) map.addSource(s, { type: 'geojson', data: fc([]), promoteId: 'id' });
  const coul = ['match', ['get', 'i'], 'm', n ? '#74dcb5' : '#0a6648', 'mG', n ? '#74dcb5' : '#0a6648', 'f', n ? '#a8b3c1' : '#5d6672', 'fG', n ? '#a8b3c1' : '#5d6672', n ? '#a3c6ff' : '#154fb0'];
  const cache = ['case', ['boolean', ['feature-state', 'e'], false], 0, 1];
  const txt = { 'text-color': coul, 'text-halo-color': n ? '#1c2530' : '#fff', 'text-halo-width': 1.6 };
  map.addLayer({ id: 'trajet-fond', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 10 } });
  map.addLayer({ id: 'trajet', type: 'line', source: 'trajet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': n ? '#6ea6ff' : '#1a62d6', 'line-width': 6 } });
  map.addLayer({ id: 'points', type: 'circle', source: 'lieux', filter: ['any', ['==', ['get', 'on'], 1], ['>=', ['zoom'], 13]], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3.2, 14, 5], 'circle-color': ['match', ['get', 'i'], 'm', COUL.m, 'f', COUL.f, COUL.b], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.3, 'circle-opacity': cache, 'circle-stroke-opacity': cache } });
  map.addLayer({ id: 'lieux', type: 'symbol', source: 'lieux', filter: ['any', ['==', ['get', 'on'], 1], ['>=', ['zoom'], 13.5]], layout: { 'icon-image': ['get', 'i'], 'icon-anchor': 'bottom', 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, .82, 14, 1], 'icon-padding': 3, 'symbol-sort-key': ['get', 'k'], 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-optional': true, 'text-variable-anchor-offset': ['left', [1.150, -1.500], 'right', [-1.150, -1.500], 'top', [0, .2]], 'text-justify': 'auto', 'text-max-width': 8, 'text-line-height': 1.1 }, paint: txt });
  map.addLayer({ id: 'choix', type: 'symbol', source: 'choix', layout: { 'icon-image': ['get', 'i'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 15, 'text-variable-anchor-offset': ['left', [1.450, -1.900], 'right', [-1.450, -1.900], 'top', [0, .3]], 'text-justify': 'auto', 'text-max-width': 8, 'text-allow-overlap': false, 'text-optional': true }, paint: { ...txt, 'text-halo-width': 2 } });
  pret = true; dessin();
};
const carte = () => {
  try { map = new maplibregl.Map({ container: 'carte', style: style(), bounds: [[2.284, 48.833], [2.406, 48.893]], fitBoundsOptions: { padding: { left: large.matches ? 420 : 4, right: 4, top: large.matches ? 20 : 110, bottom: vis() } }, maxBounds: [[1.9, 48.6], [2.8, 49.1]], minZoom: 9.5, dragRotate: false, pitchWithRotate: false, attributionControl: false }); } catch { map = null; return; }
  window.__carte = map; map.touchZoomRotate.disableRotation(); map.on('style.load', couches);
  let epingles = new Set(); // le point s'efface quand l'épingle du même lieu est affichée
  map.on('idle', () => {
    if (!pret) return; const n = new Set(map.queryRenderedFeatures({ layers: ['lieux'] }).map(f => f.id));
    for (const i of epingles) if (!n.has(i)) map.setFeatureState({ source: 'lieux', id: i }, { e: false });
    for (const i of n) if (!epingles.has(i)) map.setFeatureState({ source: 'lieux', id: i }, { e: true });
    epingles = n;
  });
  map.on('dragstart', () => { fermerQuand(); $('q').blur(); if (!sel && cran) caler(0); });
  map.on('click', e => {
    if (!pret) return; if (!$('quand').hidden) return fermerQuand();
    const P = e.point, dist = f => { const o = f.properties.t === 'b' ? bib[f.properties.id] : mos[f.properties.id], c = map.project([o.lo, o.la]); return { o, d: Math.min(Math.hypot(c.x - P.x, c.y - 22 - P.y), Math.hypot(c.x - P.x, c.y - P.y)) }; };
    const x = map.queryRenderedFeatures([[P.x - 10, P.y - 10], [P.x + 10, P.y + 10]], { layers: ['choix', 'lieux', 'points'] }).map(dist).sort((a, b) => a.d - b.d)[0];
    if (!x) { if (sel) history.back(); return; }
    ouvrir(x.o.t === 'b' ? { b: x.o, m: x.o.r[0].m } : { m: x.o });
  });
  sombre.addEventListener('change', () => { pret = false; epingles = new Set(); map.setStyle(style(), { diff: false }); });
};

/* ── position ── */
let moi = null, suivi = null;
$('moi').addEventListener('click', () => {
  if (!map || !navigator.geolocation) return;
  if (moi) return map.easeTo({ center: moi.getLngLat(), zoom: Math.max(map.getZoom(), 14.5), padding: marge() });
  suivi ??= navigator.geolocation.watchPosition(p => {
    const c = [p.coords.longitude, p.coords.latitude];
    if (moi) return moi.setLngLat(c);
    const d = document.createElement('div'); d.style.cssText = 'width:20px;height:20px;border-radius:50%;background:#1a62d6;border:3.5px solid #fff;box-shadow:0 0 0 12px #1a62d62e,0 1px 5px #0007';
    moi = new maplibregl.Marker({ element: d }).setLngLat(c).addTo(map); $('moi').classList.add('on'); map.easeTo({ center: c, zoom: 14.5, padding: marge() });
  }, () => { navigator.geolocation.clearWatch(suivi); suivi = null; }, { enableHighAccuracy: true });
});

/* ── départ ── */
if (history.state?.f) history.replaceState(null, '');
F.classList.add('tire'); caler(0); requestAnimationFrame(() => F.classList.remove('tire'));
tout(); carte();
})();

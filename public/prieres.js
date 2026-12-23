/* Heures de prière à Paris, en minutes depuis minuit : { dohr, asr, maghreb, icha, sur }.
   Décembre : affiche officielle de la Grande Mosquée de Paris (2026), identique à la minute près chaque année.
   Autres mois : position du soleil, avec les mêmes écarts que l'affiche (dohr +5 min, maghreb +3 min, icha à 14° sous l'horizon). */
const Prieres = (() => {
  const h = s => s.split(' ').map(x => +x.slice(0, 2) * 60 + +x.slice(2));
  const DEC = {
    dohr: h('1245 1245 1245 1246 1246 1247 1247 1247 1248 1248 1249 1249 1250 1250 1251 1251 1252 1252 1253 1253 1254 1254 1255 1255 1256 1256 1257 1257 1258 1258 1259'),
    asr: h('1437 1437 1437 1436 1436 1436 1436 1436 1436 1436 1436 1436 1436 1437 1437 1437 1438 1438 1438 1439 1439 1440 1440 1441 1442 1442 1443 1444 1445 1446 1446'),
    maghreb: h('1659 1659 1658 1658 1658 1657 1657 1657 1657 1657 1657 1657 1657 1657 1657 1657 1658 1658 1658 1659 1659 1700 1700 1701 1701 1702 1703 1704 1705 1705 1706')
  };
  const rad = Math.PI / 180, LAT = 48.8421 * rad, LON = 2.3551;
  const decalage = d => { // minutes d'avance de Paris sur UTC ce jour-là à midi
    const x = new Date(d + 'T12:00:00Z');
    return (+new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(x) - 12) * 60;
  };
  const calcul = d => {
    const n = Date.parse(d + 'T12:00:00Z') / 864e5 - 10957.5;
    const g = (357.529 + .98560028 * n) * rad, q = 280.459 + .98564736 * n;
    const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = 23.439 * rad;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad, dec = Math.asin(Math.sin(e) * Math.sin(L));
    const eq = ((q - ra) % 360 + 540) % 360 - 180, midi = 720 - 4 * LON - 4 * eq + decalage(d);
    const a = x => Math.acos(Math.max(-1, Math.min(1, (Math.sin(x * rad) - Math.sin(LAT) * Math.sin(dec)) / (Math.cos(LAT) * Math.cos(dec))))) / rad * 4;
    return { dohr: Math.round(midi + 5), asr: Math.round(midi + a(Math.atan(1 / (1 + Math.tan(LAT - dec))) / rad)), maghreb: Math.round(midi + a(-.833) + 3), icha: Math.round(midi + a(-14)), sur: false };
  };
  const du = d => {
    if (d.slice(5, 7) !== '12') return calcul(d);
    const j = +d.slice(8) - 1, m = DEC.maghreb[j];
    return { dohr: DEC.dohr[j], asr: DEC.asr[j], maghreb: m, icha: m + 87, sur: true };
  };
  return { du, calcul };
})();
if (typeof module !== 'undefined') module.exports = Prieres;

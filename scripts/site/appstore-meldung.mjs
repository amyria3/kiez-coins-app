// Meldung „Im Apple Store“ auf der Startseite (Daria, 09.12.2026).
// Klein, feierlich, ein kleines Lebewesen: Die Karte hat die Handform der Knöpfe, nur rechteckiger (Ecken statt runder
// Enden). Jeder Klick auf die Karte pappt einen Sticker drauf, dann hüpft sie ein Stück weiter. Beim Scrollen schwimmt sie
// an den Rand, danach in kleinen Zügen zur Maus und bleibt höflich neben ihr stehen. Ohne Maus (Handy) schwimmt sie
// zurück an ihren Platz. Mit „Bewegung reduzieren“ steht sie still, die Sticker kommen trotzdem.
// Sichtbar nur in Ländern, in denen KiezCoins im App Store steht: `data-appstore hidden`, aufgedeckt von appStoreSkript
// (scripts/build-download-site.mjs). Schließen merkt sich die Seite in localStorage.
// Die Sticker zeichnet die Seite selbst (Sterne, Herzen, Zacken mit Wort), keine fremden Bilder: frei verwendbares
// Material in dieser Qualität war nicht zu finden.

export const appStoreMeldung = (t, url) => `<!-- Meldung „Im Apple Store“: scripts/site/appstore-meldung.mjs -->
<div class="as-meldung" id="as-meldung" data-appstore hidden>
  <p class="as-zeile">${t('KiezCoins fürs iPhone', 'KiezCoins for iPhone')}</p>
  <p class="as-titel">${t('Im Apple Store', 'On the App Store')}</p>
  <a class="as-knopf" href="${url}" rel="noopener">${t('Jetzt laden', 'Get it now')}</a>
  <button type="button" class="as-zu" aria-label="${t('Meldung schließen', 'Close message')}">×</button>
  <div class="as-sticker" aria-hidden="true"></div>
</div>
<script>
(function () {
  var m = document.getElementById('as-meldung');
  if (!m) return;
  try { if (localStorage.getItem('kc_as_meldung_zu')) { m.remove(); return; } } catch (e) {}
  var worte = ${JSON.stringify([t('Juhu!', 'Yay!'), t('Hurra!', 'Hooray!'), t('Neu!', 'New!'), t('Endlich!', 'Finally!'), 'Yay!'])};
  // Senf fehlt mit Absicht: Die Karte ist senf
  var farben = ['#F7B5D6', '#BBBCFF', '#C0DE71', '#F9A782', '#FCFBF8', '#F7B5D6', '#C0DE71'];
  var ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  var rtl = document.documentElement.dir === 'rtl';
  var bahn = m.querySelector('.as-sticker');

  // ---------- Sticker: gefüllte Formen mit kleinen Handfehlern, Druckschatten und Papierrand ----------
  var saat = 7;
  function zufall() { saat = (saat * 16807) % 2147483647; return (saat - 1) / 2147483646; }
  function z(a, b) { return a + (b - a) * zufall(); }
  function zacken(n, innen, breit) {
    breit = breit || 1;
    var d = '';
    for (var i = 0; i < n * 2; i++) {
      var w = (i / (n * 2)) * Math.PI * 2 + z(-0.06, 0.06);
      var r = i % 2 ? innen * z(0.92, 1.06) : z(0.8, 1);
      d += (i ? 'L' : 'M') + (Math.cos(w) * 44 * r * breit).toFixed(1) + ' ' + (Math.sin(w) * 44 * r).toFixed(1);
    }
    return d + 'Z';
  }
  function stern() { return zacken(5, 0.5); }
  function welle() {
    var n = 14, d = '';
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2, b = ((i + 0.5) / n) * Math.PI * 2, c = ((i + 1) / n) * Math.PI * 2;
      var r = z(39, 41), q = z(47, 49);
      if (!i) d = 'M' + (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1);
      d += 'Q' + (Math.cos(b) * q).toFixed(1) + ' ' + (Math.sin(b) * q).toFixed(1) + ' ' + (Math.cos(c) * r).toFixed(1) + ' ' + (Math.sin(c) * r).toFixed(1);
    }
    return d + 'Z';
  }
  var herz = 'M0 38C-10 30-41 12-41-11C-41-27-29-37-17-37C-8-37-3-31 0-25C3-31 9-37 18-36C30-36 41-27 40-11C40 12 9 31 0 38Z';
  var formen = [
    function () { return { d: zacken(11, 0.68, 1.22), wort: true }; },
    function () { return { d: stern(), wort: false }; },
    function () { return { d: welle(), wort: true }; },
    function () { return { d: herz, wort: false }; },
    function () { return { d: zacken(13, 0.74, 1.18), wort: true }; },
  ];
  var zaehler = 0, wortZaehler = 0;
  function sticker() {
    var f = formen[zaehler % formen.length](), farbe = farben[zaehler % farben.length];
    var wort = f.wort ? worte[wortZaehler++ % worte.length] : '';
    var gross = wort.length > 6 ? 19 : wort.length > 4 ? 22 : 25;
    zaehler++;
    return '<svg viewBox="-62 -62 124 124" width="100%" height="100%">' +
      '<g fill="#FCFBF8" stroke="#FCFBF8" stroke-width="12" stroke-linejoin="round"><path d="' + f.d + '"/><path d="' + f.d + '" transform="translate(4 4)"/></g>' +
      '<path d="' + f.d + '" transform="translate(4 4)" fill="#0D0E19"/>' +
      '<path d="' + f.d + '" fill="' + farbe + '" stroke="#0D0E19" stroke-width="2.2" stroke-linejoin="round"/>' +
      (wort ? '<text x="0" y="' + (gross * 0.36).toFixed(1) + '" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-weight="500" font-size="' + gross + '" fill="#0D0E19" stroke="#FCFBF8" stroke-width="3" paint-order="stroke" stroke-linejoin="round" transform="rotate(-8)">' + wort + '</text>' : '') +
      '</svg>';
  }
  function pappen(x, y) {
    var s = document.createElement('span');
    s.className = 'as-pappe';
    s.innerHTML = sticker();
    s.style.left = x + 'px'; s.style.top = y + 'px';
    s.style.setProperty('--dreh', z(-24, 24).toFixed(0) + 'deg');
    bahn.appendChild(s);
    // Höchstens 14 Sticker; der älteste fällt ab
    if (bahn.children.length > 14) bahn.removeChild(bahn.firstChild);
  }

  // ---------- Bewegung: Feder mit Dämpfung, Neigung aus der Geschwindigkeit, Schwimmzüge beim Kommen ----------
  var altY = null, px = 0, py = 0, vx = 0, vy = 0, zx = 0, zy = 0, maus = null, modus = 'ruhe', scrollZeit = 0, laeuft = false, letzte = 0;
  var B = 0, H = 0, RAND = 16, OBEN = 96;
  function masse() { var r = m.getBoundingClientRect(); B = r.width; H = r.height; }
  // Am Handy wartet sie halb hinter dem rechten Rand, damit sie nicht über der Überschrift liegt; ein Tipp holt sie heraus
  function klein() { return innerWidth <= 640; }
  function heim() {
    if (klein()) return [rtl ? -B * 0.38 : innerWidth - B * 0.62, Math.round(innerHeight * 0.42)];
    return [rtl ? 40 : innerWidth - B - 40, Math.round(innerHeight * 0.22)];
  }
  function guckt() { return klein() && (rtl ? px < 0 : px + B > innerWidth); }
  function klemmen(x, y) {
    return [Math.max(RAND, Math.min(innerWidth - B - RAND, x)), Math.max(klein() ? 84 : OBEN, Math.min(innerHeight - H - RAND, y))];
  }
  function setzen() {
    var dreh = Math.max(-9, Math.min(9, vx * 0.018));
    m.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) rotate(' + dreh.toFixed(2) + 'deg)';
  }
  function zielFrei(x, y) { zx = x; zy = Math.max(RAND, Math.min(innerHeight - H - RAND, y)); los(); }
  function ziel(x, y) { var k = klemmen(x, y); zx = k[0]; zy = k[1]; los(); }
  function los() { if (!laeuft && !ruhig.matches) { laeuft = true; letzte = performance.now(); requestAnimationFrame(schritt); } }
  function schritt(jetzt) {
    var dt = Math.min(0.033, (jetzt - letzte) / 1000); letzte = jetzt;
    if (modus === 'rand' && jetzt - scrollZeit > 650) {
      // Scrollen vorbei: zur Maus (neben sie, nicht drunter), sonst nach Hause
      if (maus) { modus = 'kommen'; var lx = maus[0] + 28, ly = maus[1] + 20; if (lx + B > innerWidth - RAND) lx = maus[0] - B - 28; ziel(lx, ly); }
      else { modus = 'heim'; var h = heim(); ziel(h[0], h[1]); }
    }
    // Beim Kommen in Zügen: die Federkraft schwillt an und ab wie Paddelschläge
    var k = modus === 'rand' ? 40 : modus === 'kommen' ? 5 + 11 * Math.max(0, Math.sin(jetzt / 190)) : 34;
    var d = modus === 'kommen' ? 7 : 8.5;
    vx += ((zx - px) * k - vx * d) * dt; vy += ((zy - py) * k - vy * d) * dt;
    px += vx * dt; py += vy * dt;
    setzen();
    if (modus !== 'rand' && Math.abs(zx - px) < 0.4 && Math.abs(zy - py) < 0.4 && Math.abs(vx) + Math.abs(vy) < 4) {
      px = zx; py = zy; vx = vy = 0; setzen(); laeuft = false; modus = 'ruhe'; m.classList.remove('is-unterwegs'); return;
    }
    m.classList.add('is-unterwegs');
    requestAnimationFrame(schritt);
  }

  function start() {
    masse();
    var h = heim(); px = zx = h[0]; py = zy = h[1]; setzen();
    if (ruhig.matches && klein()) { px = zx = rtl ? RAND : innerWidth - B - RAND; setzen(); }
    m.classList.add('is-da');
    addEventListener('scroll', function () {
      if (ruhig.matches) return;
      var jetzt = performance.now();
      // Zum Rand: rechts (bei Schrift von rechts nach links: links) und halb dahinter, wie ein Tierchen, das sich
      // versteckt, solange es wackelt. Die Höhe treibt ein wenig gegen die Scrollrichtung.
      var y = scrollY, dy = altY == null ? 0 : y - altY; altY = y;
      modus = 'rand'; scrollZeit = jetzt;
      var x = rtl ? -B * 0.45 : innerWidth - B * 0.55;
      zielFrei(x, zy - Math.max(-14, Math.min(14, dy * 0.25)));
    }, { passive: true });
    addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') maus = [e.clientX, e.clientY]; }, { passive: true });
    document.addEventListener('mouseleave', function () { maus = null; });
    addEventListener('resize', function () { masse(); var k = guckt() ? heim() : klemmen(px, py); px = zx = k[0]; py = zy = k[1]; setzen(); });
    m.addEventListener('click', function (e) {
      if (e.target.closest('a, button')) return;
      var r = m.getBoundingClientRect();
      // Die Karte ist geneigt; für die Stelle des Stickers genügt die ungedrehte Lage
      if (guckt()) { modus = 'hupf'; ziel(rtl ? RAND : innerWidth - B - RAND, py); return; }
      pappen(e.clientX - r.left, e.clientY - r.top);
      if (ruhig.matches) return;
      // Weiterwandern: ein Hüpfer von 150 bis 260 Pixeln in eine Richtung, in der Platz ist
      var w = z(0, Math.PI * 2), s = z(150, 260), nx = px + Math.cos(w) * s, ny = py + Math.sin(w) * s;
      var k = klemmen(nx, ny);
      if (Math.hypot(k[0] - px, k[1] - py) < 100) { nx = px - Math.cos(w) * s; ny = py - Math.sin(w) * s; }
      modus = 'hupf';
      setTimeout(function () { ziel(nx, ny); }, 220);
    });
    m.querySelector('.as-zu').addEventListener('click', function () {
      try { localStorage.setItem('kc_as_meldung_zu', '1'); } catch (e) {}
      m.classList.add('is-weg');
      setTimeout(function () { m.remove(); }, 260);
    });
  }
  // appStoreSkript deckt die Meldung erst auf, wenn das Land passt
  new MutationObserver(function (_, o) { if (!m.hidden) { o.disconnect(); start(); } }).observe(m, { attributes: true, attributeFilter: ['hidden'] });
})();
</script>`;

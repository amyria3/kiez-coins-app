// Meldung „Im Browser ausprobieren“ auf der Startseite (Daria, 09.12.2026 als „Im Apple Store“; seit 27.12.2026 mit
// dem Browser als Hauptweg, etwas größer und am Desktop genauso wie am Handy: „wie diese Karte hier, nur halt 'n bisschen
// größer. Und dann mit Desktop-Version. Ausprobieren.“). Der App Store steht klein darunter.
// Klein, feierlich, ein kleines Lebewesen: Die Karte hat die Handform der Knöpfe, nur rechteckiger (Ecken statt runder
// Enden). Jeder Klick auf die Karte pappt einen Sticker drauf, und sie wackelt kurz. Beim Scrollen schwimmt sie
// an den Rand, danach in kleinen Zügen zur Maus und bleibt höflich neben ihr stehen. Ohne Maus (Handy) schwimmt sie
// zurück an ihren Platz. Mit „Bewegung reduzieren“ steht sie still, die Sticker kommen trotzdem.
// Die Meldung selbst gibt es überall, den Link zum App Store nur in Ländern, in denen KiezCoins dort steht
// (`data-appstore hidden`, aufgedeckt von appStoreSkript in scripts/build-download-site.mjs). Schließen gilt bis zum
// nächsten Besuch (sessionStorage).
// Auf der Weiterposten-Seite (Maria Arkadieff, 27.12.2026) mit `opts`: eigener Text unter dem Titel, die Karte steht im
// HTML an ihrem Platz am Seitenende (`.as-platz`, ohne JavaScript bleibt sie einfach dort), taucht schwimmend auf, wenn
// man die Mitte der Fragen erreicht (`opts.erscheinen`), und ordnet sich unten in ihren Platz ein, sobald er ins Bild
// kommt; scrollt man wieder hoch, löst sie sich und schwimmt weiter. Maria: „erscheint, wenn man irgendwo in der Mitte
// der FAQ Liste ist … und sich unten einordnet, wenn man nach unten gescrollt hat“. Der Platz steht darum ganz unten, direkt über dem Fuß.
// Die Sticker zeichnet die Seite selbst (Sterne, Herzen, Zacken mit Wort), keine fremden Bilder: frei verwendbares
// Material in dieser Qualität war nicht zu finden.

export const appStoreMeldung = (t, browserUrl, storeUrl, opts = {}) => `<!-- Meldung „Im Browser ausprobieren“: scripts/site/appstore-meldung.mjs -->
<div class="as-meldung${opts.andocken ? ' mit-platz' : ''}" id="as-meldung"${opts.andocken ? '' : ' hidden'}>
  <p class="as-zeile">${t('KiezCoins ohne Installation', 'KiezCoins, no install needed')}</p>
  <p class="as-titel">${opts.titel ?? t('Im Browser ausprobieren', 'Try it in your browser')}</p>${opts.text ? `
  <p class="as-text">${opts.text}</p>` : ''}
  <a class="as-knopf" href="${browserUrl}" data-klick="browser-meldung">${t('Jetzt ausprobieren', 'Try it now')}</a>${storeUrl ? `
  <a class="as-store" href="${storeUrl}" rel="noopener"${opts.andocken ? '' : ' data-appstore hidden'} data-klick="app-store-meldung">${t('Fürs iPhone im App Store laden', 'Get it for iPhone on the App Store')}</a>` : ''}
  <button type="button" class="as-zu" aria-label="${t('Meldung schließen', 'Close message')}">×</button>
  <div class="as-sticker" aria-hidden="true"></div>
</div>
<script>
(function () {
  var m = document.getElementById('as-meldung');
  if (!m || !window.KcSticker) return;
  // Platz am Seitenende, in den sie sich einordnet (nur mit opts.andocken)
  var platz = m.parentElement.classList.contains('as-platz') ? m.parentElement : null;
  var erscheinen = ${JSON.stringify(opts.erscheinen ?? '')};
  var angedockt = false, zu = false;
  if (platz) {
    // Platz behält die Höhe der Karte, damit die Seite nicht springt; die Karte schwimmt ab jetzt über der Seite
    platz.style.minHeight = m.offsetHeight + 'px';
    document.body.appendChild(m);
  } else
  // × blendet sie nur bis zum nächsten Besuch aus (Daria, 09.12.2026: „nach dem Neustart wieder zeigen“), deshalb
  // sessionStorage. Der alte dauerhafte Eintrag in localStorage wird aufgeräumt.
  try { localStorage.removeItem('kc_as_meldung_zu'); if (sessionStorage.getItem('kc_as_meldung_zu')) { m.remove(); return; } } catch (e) {}
  // Senf fehlt mit Absicht: Die Karte ist senf
  var farben = ['#F7B5D6', '#BBBCFF', '#C0DE71', '#F9A782', '#FCFBF8'];
  var ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  var rtl = document.documentElement.dir === 'rtl';
  var bahn = m.querySelector('.as-sticker');

  // Jeder Klick pappt einen Sticker an die Stelle, auf die man klickt; er darf über den Rand ragen wie ein echter
  function pappen(x, y) {
    var el = document.createElement('span');
    el.className = 'as-pappe';
    el.innerHTML = KcSticker.zeichnen(farben);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.setProperty('--dreh', KcSticker.z(-24, 24).toFixed(0) + 'deg');
    bahn.appendChild(el);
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
    // Einordnen: Das Ziel ist der Platz, der beim Scrollen mitwandert
    if (modus === 'andocken') { var pr = platz.getBoundingClientRect(); zx = pr.left; zy = pr.top; }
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
      px = zx; py = zy; vx = vy = 0; setzen(); laeuft = false; m.classList.remove('is-unterwegs');
      if (modus === 'andocken') andocken(); else modus = 'ruhe';
      return;
    }
    m.classList.add('is-unterwegs');
    requestAnimationFrame(schritt);
  }

  // In den Platz einordnen: von da an ist sie Teil der Seite, ohne × und ohne Schweben
  function andocken() {
    laeuft = false; modus = 'ruhe'; vx = vy = 0; angedockt = true;
    m.classList.remove('is-unterwegs', 'is-weg'); m.style.visibility = '';
    m.style.transform = ''; m.classList.add('is-da', 'is-angedockt');
    platz.appendChild(m); platz.style.minHeight = '';
  }
  // Wieder hochgescrollt: lösen, wo sie gerade steht, und nach Hause schwimmen (nicht, wenn sie geschlossen wurde)
  function abdocken() {
    var r = m.getBoundingClientRect();
    platz.style.minHeight = r.height + 'px';
    document.body.appendChild(m); m.classList.remove('is-angedockt'); angedockt = false;
    px = r.left; py = r.top; setzen();
    if (zu) { m.style.visibility = 'hidden'; return; }
    modus = 'heim'; var h = heim(); ziel(h[0], h[1]);
    if (ruhig.matches) { px = zx; py = zy; setzen(); }
  }
  function beobachtePlatz() {
    new IntersectionObserver(function (e) {
      var r = e[0].boundingClientRect;
      if (e[0].isIntersecting && !angedockt && modus !== 'andocken') {
        // Geschlossen, noch nicht aufgetaucht oder Bewegung reduziert: gleich an den Platz
        if (zu || !m.classList.contains('is-da') || ruhig.matches) { andocken(); return; }
        modus = 'andocken'; los();
      } else if (!e[0].isIntersecting && r.top > 0 && (angedockt || modus === 'andocken')) {
        if (angedockt) abdocken(); else { modus = 'heim'; var h = heim(); ziel(h[0], h[1]); }
      }
    }, { rootMargin: '0px 0px -15% 0px' }).observe(platz);
  }

  function start() {
    masse();
    var h = heim(); px = zx = h[0]; py = zy = h[1]; setzen();
    if (ruhig.matches && klein()) { px = zx = rtl ? RAND : innerWidth - B - RAND; setzen(); }
    if (!erscheinen) m.classList.add('is-da');
    addEventListener('scroll', function () {
      if (ruhig.matches || angedockt || modus === 'andocken' || zu || !m.classList.contains('is-da')) return;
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
    addEventListener('resize', function () { if (angedockt) return; masse(); var k = guckt() ? heim() : klemmen(px, py); px = zx = k[0]; py = zy = k[1]; setzen(); });
    m.addEventListener('animationend', function (e) { if (e.animationName === 'as-wackeln') m.classList.remove('is-wackeln'); });
    m.addEventListener('click', function (e) {
      if (e.target.closest('a, button')) return;
      var r = m.getBoundingClientRect();
      // Die Karte ist geneigt; für die Stelle des Stickers genügt die ungedrehte Lage
      if (guckt()) { modus = 'hupf'; ziel(rtl ? RAND : innerWidth - B - RAND, py); return; }
      pappen(e.clientX - r.left, e.clientY - r.top);
      if (ruhig.matches) return;
      // Kein Wegfliegen, nur ein kurzes Wackeln an Ort und Stelle; am Handy dazu ein kleines Zucken, wo es das gibt
      m.classList.remove('is-wackeln'); void m.offsetWidth; m.classList.add('is-wackeln');
      if (e.pointerType !== 'mouse' && navigator.vibrate) navigator.vibrate(12);
    });
    m.querySelector('.as-zu').addEventListener('click', function () {
      // Mit Platz am Seitenende: nur das Schwimmen endet, unten steht sie trotzdem
      if (platz) { zu = true; laeuft = false; m.classList.add('is-weg'); setTimeout(function () { if (!angedockt) m.style.visibility = 'hidden'; }, 260); return; }
      try { sessionStorage.setItem('kc_as_meldung_zu', '1'); } catch (e) {}
      m.classList.add('is-weg');
      setTimeout(function () { m.remove(); }, 260);
    });
  }
  // Erst mit JavaScript sichtbar: Ohne Skript könnte sie weder schwimmen noch sich schließen lassen
  m.hidden = false;
  start();
  if (platz) beobachtePlatz();
  // Auftauchen erst an dieser Stelle der Seite (Mitte der Fragen); wer schon unten ist, hat sie bereits im Platz.
  // Scrollt man wieder darüber hinaus nach oben, taucht sie ab, und solange der Kopf der Seite (opts.frei: Text,
  // Telefon, Sprachmenü) zu sehen ist, bleibt sie weg. Sonst lag sie auf der Kalender-Seite über dem Telefon mit der
  // App (Maria Arkadieff, 30.12.2026: „Ungünstig, dass die Karte über dem Telefon liegt“).
  var stelle = erscheinen && document.querySelector(erscheinen);
  var frei = ${JSON.stringify(opts.frei ?? '')}, freiEl = frei && document.querySelector(frei);
  var erreicht = false, freiSichtbar = false;
  function zeigen() {
    if (angedockt || modus === 'andocken') return;
    var soll = erreicht && !freiSichtbar && !zu;
    if (soll && !m.classList.contains('is-da')) { var h = heim(); px = zx = h[0]; py = zy = h[1]; vx = vy = 0; setzen(); m.classList.add('is-da'); }
    else if (!soll && m.classList.contains('is-da')) { laeuft = false; modus = 'ruhe'; m.classList.remove('is-da', 'is-unterwegs'); }
  }
  // Startseite: ohne Stelle gilt sie als erreicht, es bleibt nur der freie Kopf (Telefon des Prototyps)
  if (!stelle && freiEl) { erreicht = true; m.classList.remove('is-da'); }
  if (stelle) {
    new IntersectionObserver(function (e) {
      var r = e[0].boundingClientRect;
      if (e[0].isIntersecting || r.top < 0) erreicht = true; else erreicht = false;
      zeigen();
    }, { rootMargin: '0px 0px -40% 0px' }).observe(stelle);
  } else if (erscheinen) m.classList.add('is-da');
  // Sichtbar heißt: im Fenster und nicht von späteren Abschnitten überdeckt (die Startseite stapelt sie per sticky
  // über den Kopf, der dabei im Fenster bleibt). Geprüft an fünf Punkten des sichtbaren Teils.
  function freiPruefen() {
    var r = freiEl.getBoundingClientRect(), t = Math.max(0, r.top), b = Math.min(innerHeight, r.bottom);
    var l = Math.max(0, r.left), rr = Math.min(innerWidth, r.right), da = false;
    if (b - t > 24 && rr - l > 24) {
      [[.5, .5], [.2, .2], [.8, .2], [.2, .8], [.8, .8]].some(function (q) {
        var x = l + (rr - l) * q[0], y = t + (b - t) * q[1];
        var hit = document.elementsFromPoint(x, y).filter(function (el) { return !m.contains(el); })[0];
        return (da = !!hit && freiEl.contains(hit));
      });
    }
    if (da !== freiSichtbar) { freiSichtbar = da; zeigen(); }
  }
  if (freiEl) {
    var freiWartet = false;
    addEventListener('scroll', function () { if (freiWartet) return; freiWartet = true; requestAnimationFrame(function () { freiWartet = false; freiPruefen(); }); }, { passive: true });
    addEventListener('resize', freiPruefen);
    freiSichtbar = true; freiPruefen();
  }
})();
</script>`;

// Sticker für Meldung und iPhone-Karte, einmal je Seite: window.KcSticker.
export const stickerSkript = (t) => `<script>
window.KcSticker = (function () {
  var worte = ${JSON.stringify([t('Juhu!', 'Yay!'), t('Hurra!', 'Hooray!'), t('Neu!', 'New!'), t('Endlich!', 'Finally!'), 'Yay!'])};
  var ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  // ---------- Sticker: gefüllte Formen mit kleinen Handfehlern, Druckschatten und Papierrand ----------
  var saat = 1 + Math.floor(Math.random() * 2147483645);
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
    function () { return { d: zacken(11, 0.68, 1.22), wort: true, art: 'zacken' }; },
    function () { return { d: stern(), wort: false, art: 'stern' }; },
    function () { return { d: welle(), wort: true, art: 'welle' }; },
    function () { return { d: herz, wort: false, art: 'herz' }; },
    function () { return { d: zacken(13, 0.74, 1.18), wort: true, art: 'zacken' }; },
  ];
  var zaehler = 0, wortZaehler = 0;
  function zeichnen(farben) {
    var f = formen[zaehler % formen.length](), farbe = farben[Math.floor(zufall() * farben.length)];
    // Merkmale des zuletzt gezeichneten Stickers, für das Explodieren in der iPhone-Karte
    zeichnen.art = f.art; zeichnen.farbe = farbe;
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
  // Sticker fallen wie bei Tetris (Daria, 09.12.2026, für die große iPhone-Karte): von oben in die Karte, unregelmäßig,
  // und bleiben auf dem Boden oder auf den schon gelandeten liegen. Die Karte schneidet ab, nichts ragt über den Rand.
  // Reicht der Stapel bis oben(), rutscht alles nach unten hinaus und es geht von vorn los.
  function stapeln(bahn, farben, oben, landen) {
  var stapel = [], teile = [];
  function groesse() { return parseFloat(getComputedStyle(bahn).getPropertyValue('--s')) || 72; }
  function abraeumen() {
    stapel = []; teile = [];
    Array.prototype.slice.call(bahn.children).forEach(function (el) {
      if (ruhig.matches || !el.animate) { el.remove(); return; }
      var t = el.style.transform;
      el.animate([{ transform: t, opacity: 1 }, { transform: t + ' translateY(' + (bahn.clientHeight + 40) + 'px)', opacity: 1 }],
        { duration: z(380, 620), delay: z(0, 160), easing: 'cubic-bezier(.5,0,1,.6)', fill: 'forwards' }).onfinish = function () { el.remove(); };
    });
  }
  function fallen(x) {
    var W = bahn.clientWidth, Hb = bahn.clientHeight, S = groesse(), platz = S * 0.74, i;
    x = Math.max(S * 0.42, Math.min(W - S * 0.42, x + z(-8, 8)));
    // Aufsetzen auf der schmalen Mitte, damit Sticker in Lücken rutschen; belegt wird die breitere Fläche
    var a = Math.max(0, Math.floor((x - S * 0.25) / 4)), b = Math.ceil((x + S * 0.25) / 4), h = 0;
    for (i = a; i < b; i++) h = Math.max(h, stapel[i] || 0);
    a = Math.max(0, Math.floor((x - platz / 2) / 4)); b = Math.ceil((x + platz / 2) / 4);
    var y = Hb - h - S / 2 + z(-3, 2);
    var voll = y - S * 0.2 < oben();
    if (voll) { abraeumen(); h = 0; y = Hb - S / 2 + z(-3, 2); }
    for (i = a; i < b; i++) stapel[i] = Math.max(stapel[i] || 0, h + platz * z(0.58, 0.74));
    var dreh = z(-28, 28);
    var el = document.createElement('span');
    el.className = 'kc-sticker';
    el.innerHTML = zeichnen(farben);
    el.style.transform = 'translate(' + (x - S / 2).toFixed(1) + 'px,' + (y - S / 2).toFixed(1) + 'px) rotate(' + dreh.toFixed(1) + 'deg)';
    bahn.appendChild(el);
    var teil = { el: el, x: x, y: y, dreh: dreh, art: zeichnen.art, farbe: zeichnen.farbe, hoch: z(0.58, 0.74) };
    el._teil = teil; teile.push(teil);
    if (ruhig.matches || !el.animate) return;
    // Unregelmäßig: eigene Fallzeit, seitliches Driften, Drehung im Fallen, ein oder zwei kleine Hüpfer beim Aufsetzen
    var ende = el.style.transform, start = y + S, dx = z(-16, 16), r0 = dreh + z(-50, 50), hupf = z(3, 10);
    var lage = function (oy, ox, r) { return 'translate(' + (x - S / 2 + ox).toFixed(1) + 'px,' + (y - S / 2 - oy).toFixed(1) + 'px) rotate(' + r.toFixed(1) + 'deg)'; };
    var bilder = [
      { transform: lage(start, dx, r0), easing: 'cubic-bezier(.45,0,.95,.55)' },
      { offset: 0.74, transform: lage(0, 0, dreh), easing: 'cubic-bezier(.2,.6,.4,1)' },
      { offset: 0.86, transform: lage(hupf, 0, dreh + z(-6, 6)), easing: 'cubic-bezier(.5,0,1,.5)' },
    ];
    if (zufall() < 0.4) bilder.push({ offset: 0.93, transform: ende, easing: 'ease-out' }, { offset: 0.96, transform: lage(hupf * 0.3, 0, dreh), easing: 'ease-in' });
    bilder.push({ transform: ende });
    var dauer = z(560, 980) + start * 1.2, verzug = z(0, 90);
    el.animate(bilder, { duration: dauer, delay: verzug, easing: 'linear', fill: 'backwards' });
    // Wer will, erfährt den Moment des Aufsetzens (bei 74 % der Fallzeit)
    if (landen) setTimeout(landen, verzug + dauer * 0.74);
    return !voll;
  }
  // Ist der Stapel so hoch, dass der nächste nicht mehr passt?
  function fast() { var S = groesse(), h = 0; for (var i = 0; i < stapel.length; i++) h = Math.max(h, stapel[i] || 0); return bahn.clientHeight - h - S < oben(); }
  function hoehe(x) { var S = groesse(), h = 0; for (var i = Math.max(0, Math.floor((x - S * 0.25) / 4)); i < Math.ceil((x + S * 0.25) / 4); i++) h = Math.max(h, stapel[i] || 0); return h; }
  // Explodieren (Daria, 09.12.2026): Ein Klick auf einen Sticker sprengt ihn mit allen, die ihn berühren und Farbe oder
  // Form mit ihm teilen. Berühren heißt: Mittelpunkte näher als 0,8 Stickerbreiten. Ohne Partner schüttelt er nur
  // kurz den Kopf. Danach rutscht alles, was darüber lag, nach unten nach.
  function sprengen(el) {
    var t = el._teil; if (!t || teile.indexOf(t) < 0) return false;
    var S = groesse();
    var mit = teile.filter(function (o) { return o !== t && Math.hypot(o.x - t.x, o.y - t.y) < S * 0.8 && (o.farbe === t.farbe || o.art === t.art); });
    if (!mit.length) {
      if (!ruhig.matches && el.animate) el.animate([{ translate: '0 0' }, { translate: '-4px 0' }, { translate: '4px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], { duration: 320, easing: 'ease-out' });
      return false;
    }
    var weg = [t].concat(mit);
    teile = teile.filter(function (o) { return weg.indexOf(o) < 0; });
    weg.forEach(function (o, i) { platzen(o, S, i * 70); });
    setTimeout(nachrutschen, ruhig.matches ? 0 : 260 + weg.length * 70);
    return true;
  }
  var bunt = ['#F7B5D6', '#BBBCFF', '#C0DE71', '#F9A782', '#F0D266'];
  function platzen(o, S, verzug) {
    if (ruhig.matches || !o.el.animate) { o.el.remove(); return; }
    var t0 = o.el.style.transform;
    o.el.animate([{ transform: t0, opacity: 1 }, { transform: t0 + ' scale(1.3)', opacity: 1, offset: 0.35 }, { transform: t0 + ' scale(.2)', opacity: 0 }],
      { duration: 300, delay: verzug, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' }).onfinish = function () { o.el.remove(); };
    // Konfetti: eigene Farbe und die anderen bunten, kleine Kreise, Streifen und Sternchen in alle Richtungen
    for (var i = 0; i < 16; i++) {
      var k = document.createElement('i');
      k.className = 'kc-konfetti' + (i % 3 === 1 ? ' is-streifen' : i % 5 === 2 ? ' is-stern' : '');
      var farbe = i % 3 ? bunt[Math.floor(zufall() * bunt.length)] : o.farbe;
      k.style.background = farbe; k.style.color = farbe;
      k.style.left = o.x + 'px'; k.style.top = o.y + 'px';
      bahn.appendChild(k);
      var w = (i / 16) * Math.PI * 2 + z(-0.3, 0.3), d = z(S * 0.5, S * 1.4), r = z(-260, 260);
      k.animate([
        { transform: 'translate(-50%,-50%) scale(.4) rotate(0deg)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + (Math.cos(w) * d).toFixed(0) + 'px), calc(-50% + ' + (Math.sin(w) * d).toFixed(0) + 'px)) scale(1) rotate(' + (r * 0.7).toFixed(0) + 'deg)', opacity: 1, offset: 0.6 },
        { transform: 'translate(calc(-50% + ' + (Math.cos(w) * d * 1.15).toFixed(0) + 'px), calc(-50% + ' + (Math.sin(w) * d * 1.15 + S * 0.5).toFixed(0) + 'px)) scale(.8) rotate(' + r.toFixed(0) + 'deg)', opacity: 0 },
      ], { duration: z(620, 900), delay: verzug + 60, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'backwards' }).onfinish = (function (k) { return function () { k.remove(); }; })(k);
    }
  }
  // Alle übrigen neu absetzen, von unten nach oben, und die, die tiefer landen, fallen lassen
  function nachrutschen() {
    var S = groesse(), Hb = bahn.clientHeight, platz = S * 0.74;
    stapel = [];
    teile.slice().sort(function (a, b) { return b.y - a.y; }).forEach(function (o) {
      var a = Math.max(0, Math.floor((o.x - S * 0.25) / 4)), b = Math.ceil((o.x + S * 0.25) / 4), h = 0, i;
      for (i = a; i < b; i++) h = Math.max(h, stapel[i] || 0);
      var y = Math.max(o.y, Hb - h - S / 2);
      a = Math.max(0, Math.floor((o.x - platz / 2) / 4)); b = Math.ceil((o.x + platz / 2) / 4);
      for (i = a; i < b; i++) stapel[i] = Math.max(stapel[i] || 0, (Hb - y - S / 2) + platz * o.hoch);
      if (y - o.y < 1) return;
      var alt = o.el.style.transform;
      o.y = y;
      o.el.style.transform = 'translate(' + (o.x - S / 2).toFixed(1) + 'px,' + (y - S / 2).toFixed(1) + 'px) rotate(' + o.dreh.toFixed(1) + 'deg)';
      if (!ruhig.matches && o.el.animate) o.el.animate([{ transform: alt, easing: 'cubic-bezier(.45,0,.95,.55)' }, { transform: o.el.style.transform, offset: 0.8, easing: 'ease-out' }, { transform: o.el.style.transform.split('px) rotate').join('px) translateY(-3px) rotate'), offset: 0.9 }, { transform: o.el.style.transform }], { duration: 300 + (y - parseFloat(alt.split(',')[1])) * 1.4 });
    });
    if (landen) setTimeout(landen, 300);
  }
  return { fallen: fallen, abraeumen: abraeumen, fast: fast, hoehe: hoehe, sprengen: sprengen };
  }


  return { zeichnen: zeichnen, stapeln: stapeln, z: z, ruhig: ruhig };
})();
</script>`;

// Große iPhone-Karte im Download-Bereich (Daria, 09.12.2026): Sobald sie zu sehen ist, fallen Sticker unregelmäßig in
// den freien Platz unter dem Knopf und stapeln sich dort; ein Klick auf die Karte lässt einen weiteren fallen.
// Der Stapel reicht höchstens bis knapp unter den Knopf, dann rutscht er hinaus und füllt sich neu.
export const appStoreKarte = (t, url) => `<div class="card as-karte" data-appstore hidden>
  <h3>iPhone</h3>
  <p>${t('KiezCoins gibt es für das iPhone im App Store.', 'KiezCoins for the iPhone is on the App Store.')}</p>
  <a class="button" href="${url}">${t('Im App Store laden', 'Get it on the App Store')}</a>
  <div class="as-karte-sticker" aria-hidden="true"></div>
</div>
<script>
(function () {
  var karte = document.currentScript.previousElementSibling;
  if (!karte || !window.KcSticker || !('IntersectionObserver' in window)) return;
  var bahn = karte.querySelector('.as-karte-sticker'), knopf = karte.querySelector('.button');
  var S = KcSticker, z = S.z, laeuft = null;
  var st = S.stapeln(bahn, ['#F7B5D6', '#BBBCFF', '#C0DE71', '#F9A782', '#F0D266', '#FCFBF8'], function () {
    return knopf.getBoundingClientRect().bottom - bahn.getBoundingClientRect().top + 8;
  }, wackeln);
  // Landet ein Sticker, wackelt die Karte kurz wie die kleine Meldung beim Klick (Daria, 09.12.2026)
  function wackeln() {
    if (S.ruhig.matches) return;
    karte.classList.remove('is-wackeln'); void karte.offsetWidth; karte.classList.add('is-wackeln');
  }
  karte.addEventListener('animationend', function (e) { if (e.animationName === 'as-karte-wackeln') karte.classList.remove('is-wackeln'); });
  // Jede Explosion lässt „Im App Store laden“ ein Stück wachsen, federnd (Daria, 09.12.2026): 6 px höher und 1 px
  // größere Schrift je Mal, höchstens achtmal. Die Breite bleibt die der Karte.
  var stufe = 0;
  function wachsen() {
    if (stufe >= 8) { if (!S.ruhig.matches) knopf.animate([{ scale: 1 }, { scale: 1.06 }, { scale: .98 }, { scale: 1 }], { duration: 420, easing: 'ease-out' }); return; }
    stufe++;
    knopf.style.minHeight = (48 + stufe * 6) + 'px';
    knopf.style.fontSize = (16 + stufe) + 'px';
    // Die runden Enden wachsen mit der Höhe (Vorlage 46 hoch, Enden 30 breit)
    knopf.style.setProperty('--ende', Math.round((48 + stufe * 6) * 0.65) + 'px');
    if (!S.ruhig.matches) knopf.animate([{ scale: 1 }, { scale: 1.09, offset: .35 }, { scale: .96, offset: .62 }, { scale: 1.02, offset: .82 }, { scale: 1 }], { duration: 560, easing: 'ease-out' });
  }
  // Wie bei Tetris eher dahin, wo noch Platz ist: von drei zufälligen Stellen die mit dem niedrigsten Stapel
  function irgendwo() {
    var W = bahn.clientWidth, beste = 0, tief = Infinity;
    for (var i = 0; i < 3; i++) { var x = (0.1 + Math.random() * 0.8) * W, h = st.hoehe(x); if (h < tief) { tief = h; beste = x; } }
    return beste;
  }
  // Von selbst füllen, solange die Karte zu sehen ist: unregelmäßige Pausen, ab und zu zwei kurz hintereinander
  function weiter() {
    if (st.fast()) { laeuft = null; return; }
    st.fallen(irgendwo());
    laeuft = setTimeout(weiter, zufallPause());
  }
  function zufallPause() { return Math.random() < 0.25 ? z(90, 180) : z(320, 900); }
  new IntersectionObserver(function (e) {
    if (e[0].isIntersecting) { if (!laeuft) laeuft = setTimeout(weiter, z(200, 500)); }
    else if (laeuft) { clearTimeout(laeuft); laeuft = null; }
  }, { threshold: 0.35 }).observe(karte);
  karte.addEventListener('click', function (e) {
    if (e.target.closest('a, button')) return;
    var sticker = e.target.closest('.kc-sticker');
    if (sticker) {
      // Nach einer Explosion füllt sich die Karte von selbst wieder auf
      if (st.sprengen(sticker)) { wachsen(); if (!laeuft) laeuft = setTimeout(weiter, z(1400, 2200)); }
      return;
    }
    var r = bahn.getBoundingClientRect();
    st.fallen(e.clientX - r.left);
  });
})();
</script>`;

// Seite /betriebe (Daria, 18.11.2026): Wer eine Funktion wählt, sieht im Telefon ihren Ablauf Schritt für Schritt.
// Ein pulsierender lila Ring zeigt, wo man drückt (wie die Tour der App). Ein Tipp darauf führt zum nächsten Schritt.
// Die Schritte stehen je Funktion in <template id="ablauf-<id>"> (gebaut aus scripts/site/betriebe.mjs).
(function () {
  var liste = document.getElementById('b-liste');
  var bild = document.getElementById('b-bild');
  var hinweis = document.getElementById('b-hinweis');
  var zaehler = document.getElementById('b-zaehler');
  var nochmal = document.getElementById('b-nochmal');
  var telefon = document.getElementById('b-telefon');
  var themen = document.getElementById('b-themen');
  if (!liste || !bild) return;
  var texte = JSON.parse(document.getElementById('b-texte').textContent);
  var schritte = [];
  var jetzt = 0;

  // Echte App im Telefon (Vorführmodus, Maria Arkadieff, 26.12.2026): iframe mit app.kiezcoins.de/vorfuehrung. Die App
  // meldet sich mit „bereit“, nimmt „gehe“ (Pfad) und „ring“ (Beschriftung der Stelle) und meldet „getippt“.
  var appBox = document.getElementById('b-app');
  var appFrame = null, appBereit = false, warten = [];
  var appUrsprung = appBox ? new URL(appBox.dataset.src).origin : '';
  function appSenden(msg) {
    if (!appFrame) {
      appFrame = document.createElement('iframe');
      appFrame.src = appBox.dataset.src + '&ziel=' + encodeURIComponent(msg.kc === 'gehe' ? msg.pfad : '/schaufenster');
      appFrame.title = texte.appTitel;
      appFrame.setAttribute('loading', 'lazy');
      appBox.appendChild(appFrame);
      if (msg.kc === 'gehe') return;
    }
    if (appBereit) appFrame.contentWindow.postMessage(msg, appUrsprung);
    else warten.push(msg);
  }
  window.addEventListener('message', function (e) {
    if (!appFrame || e.source !== appFrame.contentWindow || e.origin !== appUrsprung || !e.data) return;
    if (e.data.kc === 'bereit') {
      appBereit = true;
      warten.splice(0).forEach(function (m) { appFrame.contentWindow.postMessage(m, appUrsprung); });
    } else if (e.data.kc === 'getippt') {
      var s = schritte[jetzt], a = s && s.dataset.app ? JSON.parse(s.dataset.app) : null;
      if (a && a.ziel === e.data.ziel && !a.zeigen) zeigen(jetzt + 1);
    } else if (e.data.kc === 'fehlt') {
      // Die App findet die Stelle nicht (z. B. andere Sprache): weiter per Knopf statt hängen zu bleiben
      var s2 = schritte[jetzt], a2 = s2 && s2.dataset.app ? JSON.parse(s2.dataset.app) : null;
      if (a2 && a2.ziel === e.data.ziel && jetzt < schritte.length - 1) weiterKnopf.hidden = false;
    }
  });
  var weiterKnopf = document.getElementById('b-weiter');

  function zeigen(i) {
    jetzt = i;
    var s = schritte[i];
    nochmal.hidden = true;
    if (weiterKnopf) weiterKnopf.hidden = true;
    if (!s) {
      bild.innerHTML = '<div class="b-screen b-bald"><p>' + texte.bald + '</p></div>';
      bild.hidden = false;
      hinweis.textContent = texte.baldHinweis;
      zaehler.textContent = '';
      return;
    }
    // Erster Schritt: sagen, dass man im Telefon tippen kann (Maria Arkadieff, 26.12.2026)
    hinweis.textContent = i === 0 ? texte.interaktiv + ' ' + s.dataset.hinweis : s.dataset.hinweis;
    zaehler.textContent = texte.schritt.replace('{n}', i + 1).replace('{m}', schritte.length);
    var letzter = i === schritte.length - 1;
    if (s.dataset.app) {
      var a = JSON.parse(s.dataset.app);
      bild.hidden = true;
      bild.innerHTML = '';
      if (a.pfad) appSenden({ kc: 'gehe', pfad: a.pfad });
      appSenden({ kc: 'ring', ziel: a.ziel || null, fangen: !!a.fangen });
      if (a.weiter && !letzter) weiterKnopf.hidden = false;
      else if (letzter) nochmal.hidden = false;
      return;
    }
    // Nachgebauter Bildschirm (fremde Seiten, Sicht der Kundschaft) über der App
    appSenden({ kc: 'ring', ziel: null });
    bild.hidden = false;
    bild.innerHTML = s.innerHTML;
    var ziel = s.dataset.ziel && bild.querySelector('[data-tap="' + s.dataset.ziel + '"]');
    if (ziel) {
      ziel.classList.add('p-ring');
      ziel.setAttribute('role', 'button');
      ziel.setAttribute('tabindex', '0');
      ziel.setAttribute('aria-label', s.dataset.hinweis);
    } else {
      nochmal.hidden = false;
    }
  }
  if (weiterKnopf) weiterKnopf.addEventListener('click', function () { zeigen(jetzt + 1); });

  // Themen-Umschalter (Daria, 2026-11-29): zeigt nur die Funktionen des gewählten Themas. Ohne JavaScript stehen alle da.
  function thema(id) {
    if (!themen) return;
    themen.querySelectorAll('[data-thema]').forEach(function (b) {
      var an = b.dataset.thema === id;
      b.setAttribute('aria-selected', String(an));
      b.tabIndex = an ? 0 : -1;
      if (an) {
        liste.setAttribute('aria-labelledby', b.id);
        // Auf schmalen Bildschirmen scrollt die Leiste; das gewählte Thema bleibt sichtbar
        var r = themen.getBoundingClientRect(), k = b.getBoundingClientRect();
        if (k.left < r.left || k.right > r.right) themen.scrollLeft += k.left - r.left - 16;
      }
    });
    liste.querySelectorAll('li[data-thema]').forEach(function (li) { li.hidden = li.dataset.thema !== id; });
  }

  function waehlen(id, scrollen) {
    var knopf = liste.querySelector('[data-funktion="' + id + '"]');
    if (!knopf) return;
    thema(knopf.closest('li').dataset.thema);
    liste.querySelectorAll('[data-funktion]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === knopf)); });
    var vorlage = document.getElementById('ablauf-' + id);
    schritte = vorlage ? Array.prototype.slice.call(vorlage.content.children) : [];
    zeigen(0);
    // Auf dem Telefon steht das Beispiel unter der Liste: dorthin scrollen, wenn es nicht zu sehen ist
    if (scrollen) {
      var r = telefon.getBoundingClientRect();
      if (r.top < 0 || r.top > innerHeight * 0.5) {
        var ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
        telefon.scrollIntoView({ behavior: ruhig ? 'auto' : 'smooth', block: 'start' });
      }
    }
  }

  liste.addEventListener('click', function (e) {
    var b = e.target.closest('[data-funktion]');
    if (!b) return;
    waehlen(b.dataset.funktion, true);
    if (history.replaceState) history.replaceState(null, '', '#' + b.dataset.funktion);
  });
  function weiter(e) {
    var ziel = e.target.closest('.p-ring');
    if (ziel) { zeigen(jetzt + 1); return; }
    // Daneben getippt: Der Ring blinkt kurz auf, damit klar ist, wohin es geht
    var ring = bild.querySelector('.p-ring');
    if (ring) { ring.classList.remove('b-wink'); void ring.offsetWidth; ring.classList.add('b-wink'); }
  }
  bild.addEventListener('click', weiter);
  bild.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('p-ring')) {
      e.preventDefault();
      zeigen(jetzt + 1);
      // Mit der Tastatur geht es am nächsten Ring weiter, am Ende bei „Noch einmal ansehen“
      (bild.querySelector('.p-ring') || nochmal).focus();
    }
  });
  nochmal.addEventListener('click', function () { zeigen(0); });
  if (themen) {
    var themaWaehlen = function (b) {
      var erste = liste.querySelector('li[data-thema="' + b.dataset.thema + '"] [data-funktion]');
      if (!erste) return;
      waehlen(erste.dataset.funktion, false);
      if (history.replaceState) history.replaceState(null, '', '#' + erste.dataset.funktion);
    };
    themen.addEventListener('click', function (e) {
      var b = e.target.closest('[data-thema]');
      if (b) themaWaehlen(b);
    });
    // Pfeiltasten wechseln das Thema wie bei Reitern üblich
    themen.addEventListener('keydown', function (e) {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) < 0) return;
      var alle = Array.prototype.slice.call(themen.querySelectorAll('[data-thema]'));
      var i = alle.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var rtl = document.dir === 'rtl';
      var vor = (e.key === 'ArrowRight') !== rtl;
      var n = e.key === 'Home' ? 0 : e.key === 'End' ? alle.length - 1 : (i + (vor ? 1 : -1) + alle.length) % alle.length;
      alle[n].focus();
      themaWaehlen(alle[n]);
    });
  }

  var start = location.hash.slice(1);
  waehlen(liste.querySelector('[data-funktion="' + start + '"]') ? start : liste.querySelector('[data-funktion]').dataset.funktion, false);
})();

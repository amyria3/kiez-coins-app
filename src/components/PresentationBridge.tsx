import { useEffect, useRef } from 'react';
import { usePathname, useRouter, type Href } from 'expo-router';

import { t } from '@kiezcoins/sprache/texts';
import { color } from '@kiezcoins/ui/theme/tokens';

/**
 * Verbindung zur Webseite im Vorführmodus (src/lib/presentation.ts, Maria Arkadieff, 26.12.2026): kiezcoins.de/betriebe
 * zeigt neben dem Telefon, was man tun soll, und legt einen pulsierenden Ring auf die Stelle zum Antippen (wie vorher
 * auf den Bildern). Nachrichten per postMessage:
 * - von der Webseite: `{ kc: 'ring', ziel, fangen }` Ring auf das Element mit dieser Beschriftung (oder keinen); mit
 *   `fangen` wirkt der Tipp nicht in der App (Speichern, Links zu fremden Seiten), er führt nur weiter,
 *   `{ kc: 'gehe', pfad }` zu einem Pfad der App
 * - an die Webseite: `{ kc: 'bereit' }`, `{ kc: 'pfad', pfad }` bei jedem Wechsel, `{ kc: 'getippt', ziel }` nach dem
 *   Tippen auf die Stelle mit dem Ring, `{ kc: 'fehlt', ziel }`, wenn es die Stelle nach gut 2 s nicht gibt
 * Nur Webseiten von KiezCoins (und lokal zum Testen) dürfen die App steuern; sie kann dort nur zeigen und blättern.
 */
const ALLOWED = /^(https:\/\/(www\.)?kiezcoins\.de|http:\/\/localhost(:\d+)?|http:\/\/127\.0\.0\.1(:\d+)?)$/;
const RING_CLASS = 'kc-ring';

const clean = (s: string | null | undefined) => (s ?? '').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();

/** Kleinstes bedienbares Element, dessen Beschriftung oder Text `target` ist (oder damit beginnt, z. B. „Adresse …, kiezcoins.de/…“) */
function findTarget(target: string): HTMLElement | null {
  // Die Webseite nennt die Stelle auf Deutsch; in anderen Sprachen steht dort die Übersetzung
  const wants = [...new Set([clean(target), clean(t(target))])];
  const is = (s: string) => wants.some((w) => s === w || s.startsWith(`${w},`));
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('[aria-label], [role="button"], [role="switch"], [role="tab"], a, button, input, textarea, [tabindex]'));
  const hits = nodes.filter((n) => {
    if (!n.offsetParent && n.getClientRects().length === 0) return false;
    const label = clean(n.getAttribute('aria-label'));
    const text = clean(n.innerText);
    const placeholder = clean(n.getAttribute('placeholder'));
    return is(label) || is(text) || is(placeholder);
  });
  hits.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height);
  return hits[0] ?? null;
}

function ensureStyle() {
  if (document.getElementById('kc-ring-style')) return;
  const style = document.createElement('style');
  style.id = 'kc-ring-style';
  style.textContent = `.${RING_CLASS}{outline:2px solid ${color.text.primary}!important;outline-offset:3px;animation:kc-ring-puls 1.6s ease-in-out infinite}
@keyframes kc-ring-puls{50%{outline-color:transparent}}
@media (prefers-reduced-motion:reduce){.${RING_CLASS}{animation:none}}`;
  document.head.appendChild(style);
}

// Nur den eigenen Scrollbereich bewegen: scrollIntoView würde auch die einbettende Webseite verschieben.
// Gibt false zurück, solange die Stelle noch nicht ganz zu sehen ist.
function centerInScroller(el: HTMLElement): boolean {
  for (let box = el.parentElement; box; box = box.parentElement) {
    const { overflowY } = getComputedStyle(box);
    if ((overflowY === 'auto' || overflowY === 'scroll') && box.scrollHeight > box.clientHeight) {
      const r = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      if (r.top >= b.top && r.bottom <= b.bottom) return true;
      box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
      return false;
    }
  }
  return true;
}

export function PresentationBridge() {
  const pathname = usePathname();
  const router = useRouter();
  const target = useRef<string | null>(null);
  const swallow = useRef(false);
  const parentOrigin = useRef<string>('*');

  const send = (msg: Record<string, unknown>) => window.parent?.postMessage(msg, parentOrigin.current);

  useEffect(() => {
    ensureStyle();
    const ringed = () => document.querySelector<HTMLElement>(`.${RING_CLASS}`);
    let scrollTries = 0;
    let userScrolled = false;
    let missing = 0;
    // Ring halten: React tauscht Elemente beim Neuzeichnen aus, darum regelmäßig nachsehen
    const timer = setInterval(() => {
      const want = target.current;
      const now = ringed();
      if (!want) {
        now?.classList.remove(RING_CLASS);
        return;
      }
      const el = findTarget(want);
      if (el && el !== now) {
        now?.classList.remove(RING_CLASS);
        el.classList.add(RING_CLASS);
      }
      // Die Seite baut sich nach dem Wechsel noch auf, darum ein paar Mal nachsehen
      // Gut 3 s nach dem Wechsel die Stelle ins Bild holen (die Seite baut sich noch auf), aber nie mehr, sobald die
      // Person selbst scrollt: sonst zieht es sie zurück und die Seite springt (Maria Arkadieff, 26.12.2026)
      if (el && !userScrolled && scrollTries < 11) {
        scrollTries += 1;
        centerInScroller(el);
      }
      if (want && !el) {
        missing += 1;
        // Stelle gibt es nicht (andere Sprache, anderer Stand): Die Webseite zeigt dann „Weiter“
        if (missing === 8) send({ kc: 'fehlt', ziel: want });
      } else missing = 0;
    }, 300);
    const onMessage = (e: MessageEvent) => {
      if (!ALLOWED.test(e.origin) || !e.data || typeof e.data !== 'object') return;
      parentOrigin.current = e.origin;
      const data = e.data as { kc?: string; ziel?: string | null; pfad?: string; fangen?: boolean };
      if (data.kc === 'ring') {
        target.current = typeof data.ziel === 'string' && data.ziel ? data.ziel : null;
        swallow.current = !!data.fangen;
        scrollTries = 0;
        userScrolled = false;
        missing = 0;
      } else if (data.kc === 'gehe' && typeof data.pfad === 'string' && data.pfad.startsWith('/') && !data.pfad.startsWith('//')) {
        target.current = null;
        router.replace(data.pfad as Href);
      }
    };
    // Über die Fläche statt über das Element: Ein gesperrter Knopf („Posten“ ohne Foto) bekommt selbst keinen Tipp
    const onRinged = (e: Event) => {
      const el = ringed();
      if (!el || !target.current) return false;
      if (e.target instanceof Node && el.contains(e.target)) return true;
      const point = 'touches' in e ? (e as TouchEvent).changedTouches[0] : (e as MouseEvent);
      if (!point || typeof point.clientX !== 'number') return false;
      const r = el.getBoundingClientRect();
      return point.clientX >= r.left && point.clientX <= r.right && point.clientY >= r.top && point.clientY <= r.bottom;
    };
    // Vor React Native Web (das am document horcht): beim Fangen kommt der Tipp in der App nicht an
    const block = (e: Event) => {
      if (swallow.current && onRinged(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    // Tipp über pointerup statt click: Ein gesperrter <button> bekommt im Browser kein click
    let downOnRing = false;
    const onDown = (e: Event) => {
      downOnRing = onRinged(e);
    };
    const onUp = (e: Event) => {
      const hit = downOnRing && onRinged(e);
      downOnRing = false;
      if (hit) send({ kc: 'getippt', ziel: target.current });
    };
    const onClick = (e: MouseEvent) => block(e);
    const blocked = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend'] as const;
    const onUserScroll = () => {
      userScrolled = true;
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('wheel', onUserScroll, { capture: true, passive: true });
    window.addEventListener('touchmove', onUserScroll, { capture: true, passive: true });
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    for (const type of blocked) window.addEventListener(type, block, true);
    window.addEventListener('click', onClick, true);
    send({ kc: 'bereit' });
    return () => {
      clearInterval(timer);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('wheel', onUserScroll, true);
      window.removeEventListener('touchmove', onUserScroll, true);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      for (const type of blocked) window.removeEventListener(type, block, true);
      window.removeEventListener('click', onClick, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    send({ kc: 'pfad', pfad: pathname });
  }, [pathname]);

  return null;
}

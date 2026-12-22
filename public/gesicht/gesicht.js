// Stimmungsknopf „Schau mich an“ (Maria Arkadieff, 2026-12-22): Frontkamera etwa zwei Sekunden an, MediaPipe Face
// Landmarker misst auf dem Gerät, wie stark das Gesicht lächelt, die Augen schließt, die Stirn hebt usw.
// (Blendshapes). Die Seite schickt der App nur diese gemittelten Zahlen, kein Bild. Danach geht die Kamera aus.
// Was die Zahlen bedeuten, entscheidet die App (src/data/faceExpression.ts, Namen in BLENDSHAPES dort).
//
// Alle Dateien kommen von unserem eigenen Server: das Modell liegt hier, MediaPipe kopiert scripts/gesicht-dateien.mjs
// beim Bauen aus node_modules nach ./mediapipe/. Kein Aufruf an Google oder ein CDN.
//
// Nachrichten an die App: { kiezGesicht: 'kamera' } sobald das Bild läuft,
// { kiezGesicht: 'fertig', messung: { frames, faceFrames, scores } } oder { kiezGesicht: 'fehler', grund }.
import { FaceLandmarker, FilesetResolver } from './mediapipe/vision_bundle.mjs';

const BLENDSHAPES = [
  'mouthSmileLeft', 'mouthSmileRight', 'eyeBlinkLeft', 'eyeBlinkRight', 'jawOpen', 'browInnerUp',
  'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight', 'tongueOut', 'cheekPuff', 'mouthPucker',
];
/** So lange misst die Seite, sobald Kamera und Modell bereit sind */
const MESSEN_MS = 1800;
/** Höchstens so oft je Sekunde ein Bild auswerten (schont ältere Handys) */
const ABSTAND_MS = 90;
/** Länger als das zum Laden: Fehler statt Warten */
const LADEN_MAX_MS = 30000;

const video = document.getElementById('bild');
let stream = null;

function melden(nachricht) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(nachricht));
  else if (window.parent !== window) window.parent.postMessage(nachricht, location.origin);
}
function kameraAus() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  video.classList.remove('an');
}
// Verlässt die Person die Seite, geht die Kamera sofort aus
addEventListener('pagehide', kameraAus);

async function kamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('kamera'), { grund: 'kamera' });
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
      audio: false,
    });
  } catch (e) {
    const grund = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'erlaubnis' : 'kamera';
    throw Object.assign(new Error(grund), { grund });
  }
  video.srcObject = stream;
  await video.play().catch(() => {});
  await new Promise((ok) => (video.readyState >= 2 ? ok() : video.addEventListener('loadeddata', ok, { once: true })));
  video.classList.add('an');
  melden({ kiezGesicht: 'kamera' });
}

async function modell() {
  const basis = new URL('./mediapipe', import.meta.url).href;
  const dateien = await FilesetResolver.forVisionTasks(basis);
  const optionen = (delegate) => ({
    baseOptions: { modelAssetPath: new URL('./face_landmarker.task', import.meta.url).href, delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
  });
  // GPU, wo es geht; manche WebViews können kein WebGL2, dann rechnet der Prozessor
  return FaceLandmarker.createFromOptions(dateien, optionen('GPU')).catch(() =>
    FaceLandmarker.createFromOptions(dateien, optionen('CPU')),
  );
}

function messen(landmarker) {
  // Das erste Bild dauert lange (Grafikkarte und Modell wärmen sich auf); es zählt nicht zur Messzeit
  landmarker.detectForVideo(video, performance.now());
  return new Promise((fertig) => {
    const summe = Object.fromEntries(BLENDSHAPES.map((k) => [k, 0]));
    let frames = 0;
    let faceFrames = 0;
    let zuletzt = -Infinity;
    const start = performance.now();
    const schritt = () => {
      const jetzt = performance.now();
      if (jetzt - start >= MESSEN_MS) {
        const scores = Object.fromEntries(BLENDSHAPES.map((k) => [k, faceFrames ? summe[k] / faceFrames : 0]));
        fertig({ frames, faceFrames, scores });
        return;
      }
      if (jetzt - zuletzt >= ABSTAND_MS && video.readyState >= 2) {
        zuletzt = jetzt;
        frames++;
        const ergebnis = landmarker.detectForVideo(video, jetzt);
        const formen = ergebnis.faceBlendshapes?.[0]?.categories;
        if (formen?.length) {
          faceFrames++;
          for (const f of formen) if (f.categoryName in summe) summe[f.categoryName] += f.score;
        }
      }
      requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
  });
}

async function los() {
  const zeit = setTimeout(() => {
    kameraAus();
    melden({ kiezGesicht: 'fehler', grund: 'laden' });
  }, LADEN_MAX_MS);
  try {
    // Kamera und Modell gleichzeitig; das Modell kommt nach dem ersten Mal aus dem Zwischenspeicher
    const [landmarker] = await Promise.all([modell(), kamera()]);
    const messung = await messen(landmarker);
    clearTimeout(zeit);
    kameraAus();
    landmarker.close();
    melden({ kiezGesicht: 'fertig', messung });
  } catch (e) {
    clearTimeout(zeit);
    kameraAus();
    melden({ kiezGesicht: 'fehler', grund: e && e.grund ? e.grund : 'laden' });
  }
}
los();

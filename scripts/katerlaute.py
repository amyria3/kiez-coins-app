#!/usr/bin/env python3
"""
Baut die Katerlaute aus Darias drei Aufnahmen vom 11.11.2026 (assets/kater/laute/aufnahmen/).

Maria, 21.12.2026: „insgesamt mehr Geräusch nutzen, 1 Miau ist ein wenig dünn“. Darum ist jeder Laut eine kleine
Phrase aus zwei bis vier Silben, und jede Bedeutung hat ihre eigene Melodie, damit man sie nach ein paar Mal am Ohr
erkennt (lib/katerSound.ts):
  erinnerung   Miau – mrrp↑         leise, fragend: Da ist was für heute.
  aerger       grrr grrr grrr…      nur Knurren, fünfmal, unregelmäßig, Abstände eher kürzer: Es eilt.
  begruessung  mrrp-mrrp↑           Antwort aufs Antippen und Hallo-Sagen.
  geschafft    tr-tr-trrr, miau↑    steigend: Alles für heute geschafft.
Jede Phrase gibt es in drei Stimmlagen (a: wie aufgenommen, b: 1,5 Halbtöne tiefer, c: 1,5 höher). Die App wählt
zufällig, so bleibt die Melodie gleich und klingt trotzdem nicht nach Maschine.

kater_erinnerung.wav ist der Ton der Push-Mitteilung: die Erinnerung, laut, mit 0,75 s Stille davor. So erscheint
zuerst die Mitteilung, dann miaut der Kater (Maria, 21.12.2026). Die Datei geht mit `expo-notifications` ins App-Bündel
(app.json, `sounds`) und gilt erst mit dem nächsten Store-Build.

Aufruf im Repo-Ordner: python3 scripts/katerlaute.py   (braucht ffmpeg mit rubberband)
"""
import os
import subprocess

SRC = 'assets/kater/laute/aufnahmen/'
OUT = 'assets/kater/laute/'
E = SRC + 'kater-erinnerung.m4a'
B = SRC + 'kater-begruessung.m4a'
A = SRC + 'kater-aerger.m4a'

# Silbe: (Aufnahme, Halbtöne, Tempo, Lautstärke in dB, Pause danach in s)
PHRASES = {
    'erinnerung': [(E, 0, 1.0, 0, 0.10), (B, 3, 1.1, -3, 0)],
    # Maria, 21.12.2026: „nur die tiefen, … insgesamt 5, aber mit zunehmend kleinen Abständen“, dann „variierend und
    # nicht so schnell, die Version aus Ärger-3 als base“: das Knurren aus Fassung 3 (Tempo um 1,3), jedes etwas anders
    # 22.12.: „Abstände insgesamt länger, und alles noch etwas unregelmäßiger (außer Tonhöhe die ist so ok)“
    'aerger': [(A, 1, 1.15, -1, 0.55), (A, 0, 1.6, -5, 0.32), (A, 2, 1.3, 0, 0.41), (A, -1, 1.75, -3, 0.18), (A, 1.5, 1.2, -0.5, 0)],
    'begruessung': [(B, 0, 1.0, 0, 0.07), (B, 4, 1.15, -2, 0)],
    'geschafft': [(B, 2, 1.15, 0, 0.05), (B, 5, 1.25, -1, 0.05), (B, 9, 1.3, -2, 0.09), (E, 5, 1.5, -6, 0)],
}
VOICES = {'a': 0, 'b': -1.5, 'c': 1.5}


def peak_db(path):
    err = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'volumedetect', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    return float(err.split('max_volume:')[1].split('dB')[0])


def build(parts, shift, path, lead=0.0, peak=-6.0):
    inputs, chains = [], []
    for i, (src, semitones, tempo, db, gap) in enumerate(parts):
        inputs += ['-i', src]
        pitch = 2 ** ((semitones + shift) / 12)
        # Kurze Blenden an beiden Enden, damit nichts knackt
        chains.append(f'[{i}:a]aresample=44100,rubberband=pitch={pitch:.4f}:tempo={tempo}:pitchq=quality,'
                      f'volume={db}dB,afade=t=in:d=0.01,areverse,afade=t=in:d=0.03,areverse,apad=pad_dur={gap}[s{i}]')
    n = len(parts)
    chains.append(''.join(f'[s{i}]' for i in range(n)) + f'concat=n={n}:v=0:a=1,adelay={int(lead * 1000)}:all=1[c]')
    tmp = path + '.tmp.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', ';'.join(chains), '-map', '[c]',
                    '-ac', '1', tmp], check=True)
    codec = ['-c:a', 'pcm_s16le'] if path.endswith('.wav') else ['-c:a', 'aac', '-b:a', '64k']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', f'volume={peak - peak_db(tmp)}dB', *codec, path],
                   check=True)
    os.remove(tmp)


for name, parts in PHRASES.items():
    for voice, shift in VOICES.items():
        build(parts, shift, f'{OUT}kater-{name}-{voice}.m4a')
build(PHRASES['erinnerung'], 0, f'{OUT}kater_erinnerung.wav', lead=0.75, peak=-1.0)

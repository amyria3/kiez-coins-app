// Erzeugt Sources/DetoxMac/Theme.generated.swift aus packages/ui (Farben, Schrift, Abstände), damit der Mac
// dieselben Werte nutzt wie iPhone und Kalender, statt sie abzuschreiben. Aufruf: node apps/detox-mac/scripts/theme.mjs
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = new URL('.', import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), 'detox-mac-theme-'));
try {
  await build({
    entryPoints: [join(here, 'theme-entry.ts')],
    outfile: join(out, 'theme.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    logLevel: 'error',
    alias: { 'react-native': join(here, 'stub-rn.js'), 'expo-secure-store': join(here, 'stub-secure-store.js'), react: join(here, 'stub-react.js') },
  });
  const t = JSON.parse(execFileSync(process.execPath, [join(out, 'theme.mjs')]).toString());
  const rgba = (v) => {
    const m = v.match(/^#([0-9a-f]{6})$/i);
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).concat(1);
    const r = v.match(/rgba?\(([^)]+)\)/);
    const p = r[1].split(',').map((x) => parseFloat(x));
    return [p[0] / 255, p[1] / 255, p[2] / 255, p[3] ?? 1];
  };
  const f = (n) => Number(n.toFixed(4));
  const swiftColor = (name) => {
    const [l, d] = [rgba(t.light.color[name]), rgba(t.dark.color[name])];
    return `  static let ${name} = dynamic(light: (${l.map(f).join(', ')}), dark: (${d.map(f).join(', ')}))`;
  };
  // Schriftnamen von Expo („SpaceGrotesk_500Medium“) → PostScript-Namen der TTF („SpaceGrotesk-Medium“)
  const ps = (fam) => {
    const [base, w] = fam.split('_');
    const weight = w.replace(/^\d+/, '').replace('Regular', 'Regular');
    return `${base}-${weight}`;
  };
  const styles = Object.entries(t.light.text)
    .map(([k, s]) => `  static let ${k} = TextStyle(font: "${ps(s.fontFamily)}", size: ${s.fontSize}, lineHeight: ${s.lineHeight}, tracking: ${s.letterSpacing ?? 0})`)
    .join('\n');
  const swift = `// Erzeugt von scripts/theme.mjs aus packages/ui/theme/tokens.ts (Look Kiez, hell und dunkel). Nicht von Hand ändern.
import SwiftUI

enum Palette {
${Object.keys(t.light.color).map(swiftColor).join('\n')}
}

enum TextStyles {
${styles}
}

enum Space {
${Object.entries(t.space).map(([k, v]) => `  static let s${k}: CGFloat = ${v}`).join('\n')}
}

enum Radius {
${Object.entries(t.radius).filter(([k]) => k !== 'full').map(([k, v]) => `  static let ${k}: CGFloat = ${v}`).join('\n')}
}
`;
  writeFileSync(join(here, '..', 'Sources', 'DetoxMac', 'Theme.generated.swift'), swift);
  // Schriften (SIL Open Font License) aus den Paketen, die auch die Apps nutzen
  const fonts = join(here, '..', 'Sources', 'DetoxMac', 'Resources', 'Fonts');
  mkdirSync(fonts, { recursive: true });
  const gf = join(here, '..', '..', '..', 'node_modules', '@expo-google-fonts');
  for (const w of ['300Light', '400Regular', '500Medium', '600SemiBold']) copyFileSync(join(gf, 'space-grotesk', w, `SpaceGrotesk_${w}.ttf`), join(fonts, `SpaceGrotesk_${w}.ttf`));
  copyFileSync(join(gf, 'space-mono', '400Regular', 'SpaceMono_400Regular.ttf'), join(fonts, 'SpaceMono_400Regular.ttf'));
  console.log('Theme.generated.swift und Schriften geschrieben');
} finally {
  rmSync(out, { recursive: true, force: true });
}

// Edenstein als Linie für den Kiez-Look Klartext (Daria, 2026-12-01: „schwarzer Hintergrund und weiche Linie drum rum
// wie bei anderen Icons“). Drei Steine nach den Figma-Diamanten 1–3: Außenkante eine geschlossene Linie, zwei
// Facettenlinien, die mit Luft vor der Außenkante enden. Ungleiche Griffe, je Seite eine Abweichung, Ecken eng
// gerundet (Icons_zeichnen.md). Zeichenfläche 20 × 35, Strich in jeder Größe 1,5 pt (Brand.tsx rechnet ihn um).
// Generator: scripts/icons-kiez/kristall.mjs (schreibt kristall_new.txt und kristall.png).

import type { DiamondVariant } from './diamondSvgs';

type LineIcon = { width: number; height: number; svg: (color: string, stroke: number, pad?: number) => string };

const make = (viewBox: string, paths: string): LineIcon => {
  const [x, y, width, height] = viewBox.split(' ').map(Number);
  return {
    width,
    height,
    svg: (color, stroke, pad = 0) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - pad} ${y - pad} ${width + 2 * pad} ${height + 2 * pad}" fill="none"><g stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`,
  };
};

export const edensteinLine: Record<DiamondVariant, LineIcon> = {
  1: make('0 0 20 35', '<path d="M8.49 0.83C10.24 2.95 10.37 3.36 12.01 5.35C13.35 6.97 12.73 5.97 15.11 8.85C15.27 9.04 15.43 9.4 15.47 9.64C16.5 15.78 17.01 18.84 17.52 21.91C17.56 22.18 17.5 22.6 17.38 22.85C16.18 25.37 15.38 27.05 13.37 31.24C13.28 31.44 13.05 31.69 12.86 31.81C11.83 32.45 12.06 32.49 11.34 32.94C10.46 33.48 10.24 33.43 9.3 34.02C9.13 34.12 8.89 34.09 8.75 33.95C7.47 32.67 6.62 31.82 4.48 29.68C4.33 29.53 4.16 29.23 4.1 29.01C3.3 25.87 3.34 25.37 2.59 22.42C2.09 20.45 2.21 21.58 1.32 18.08C1.26 17.82 1.25 17.38 1.32 17.11C2.41 12.78 2.95 10.61 3.49 8.44C3.55 8.2 3.71 7.83 3.84 7.62C5.13 5.59 5.99 4.24 8.14 0.85C8.23 0.71 8.39 0.7 8.49 0.83Z"/><path d="M7.9 3.2C7.31 5.32 7.05 6.76 6.6 10.4C5.75 11.94 5.31 13.02 4.4 15.8"/><path d="M4 20.8C7.09 20.35 8.64 20.2 10.2 20.2C12.67 19.6 13.92 19.38 15.2 19.3"/>'),
  2: make('0 0 20 35', '<path d="M10.74 0.86C12.32 3.79 13.36 5.73 15.99 10.6C16.1 10.82 16.21 11.2 16.23 11.45C16.46 15.31 16.55 14.09 16.68 16.26C16.88 19.51 16.79 20.61 16.97 23.5C16.99 23.78 16.9 24.2 16.77 24.44C15.51 26.84 14.68 28.44 12.59 32.45C12.48 32.64 12.23 32.87 12.03 32.95C10.38 33.61 9.55 33.94 8.72 34.27C8.55 34.34 8.31 34.27 8.2 34.11C7.21 32.64 7.19 32.33 6.26 30.95C5.33 29.57 5.71 30.43 4.05 27.97C3.91 27.77 3.78 27.4 3.75 27.15C3.36 23.48 3.1 21.02 2.45 14.9C2.42 14.62 2.47 14.19 2.57 13.93C3.67 10.78 3.47 11.82 4.09 10.05C4.6 8.6 4.53 8.32 5.07 6.78C5.14 6.57 5.32 6.27 5.47 6.11C7.93 3.46 9.16 2.14 10.4 0.82C10.51 0.7 10.66 0.72 10.74 0.86Z"/><path d="M11.2 3.4C12.05 5.19 12.49 6.43 13.4 9.6C13.36 11.78 13.2 13.22 12.6 16.8"/><path d="M4.8 21.2C8.66 20.87 11.54 20.51 14.4 20"/><path d="M9.4 22.6C9.13 25.05 9.05 26.69 9 30.8"/>'),
  3: make('0 0 20 35', '<path d="M9.79 0.83C12.32 3.88 11.41 3.03 12.83 4.74C14.25 6.46 14.85 6.93 16.11 8.45C16.27 8.64 16.43 9 16.46 9.25C16.9 12.62 17.2 14.88 17.93 20.5C17.97 20.78 17.93 21.21 17.84 21.47C17.17 23.45 17.22 23.79 16.59 25.64C15.82 27.91 16.1 26.6 14.73 30.62C14.66 30.83 14.45 31.1 14.27 31.22C11.98 32.71 10.84 33.46 9.69 34.21C9.53 34.31 9.27 34.3 9.12 34.19C7.8 33.18 6.92 32.52 4.72 30.84C4.54 30.71 4.36 30.43 4.3 30.21C3.48 26.97 3.75 27.39 3.17 25.11C2.59 22.83 2.34 22.52 1.72 20.08C1.66 19.82 1.63 19.38 1.66 19.1C2.05 16.09 2.3 14.08 2.94 9.05C2.97 8.8 3.13 8.44 3.29 8.25C6.35 4.54 7.88 2.69 9.41 0.83C9.51 0.7 9.69 0.7 9.79 0.83Z"/><path d="M9.4 3.2C8.96 5.46 8.8 6.98 8.6 10.8C8.76 12.7 9 13.94 9.8 17"/><path d="M4.2 24.4C6.83 22.87 8.18 22.17 9.6 21.6C12.52 21.75 13.97 21.9 15.4 22.2"/>'),
};

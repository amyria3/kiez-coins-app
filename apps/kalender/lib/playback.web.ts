// Im Browser gibt es das Anhören der Aufnahme nicht (Messwerkzeug nur für das iPhone, siehe playback.ts)
export const canPlayBack = false;
export async function playBack(_audio: Float32Array): Promise<void> {}
export async function forgetRecording(): Promise<void> {}

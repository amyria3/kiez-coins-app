// Mikrofon im Browser für „Sprechen“ (Maria Arkadieff, 2026-12-29): gibt die Stücke roh an die Seite weiter.
// Erkannt wird im Worker daneben (worker.js), auf dem Gerät.
class Microphone extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel?.length) this.port.postMessage(channel.slice());
    return true;
  }
}
registerProcessor('kalender-mikrofon', Microphone);

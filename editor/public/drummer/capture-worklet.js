// Vangt de microfoon voor de meespelende drummer (src/drummer/FeelItApp.tsx):
// stuurt het eerste kanaal in stukjes van 256 samples naar de pagina, met de
// contexttijd van het eerste sample erbij. Geen bewerking, geen uitvoer.
class DrummerCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(256);
    this.n = 0;
    this.t = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      if (this.n === 0) this.t = currentTime + i / sampleRate;
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) {
        const out = this.buf;
        this.port.postMessage({ t: this.t, s: out }, [out.buffer]);
        this.buf = new Float32Array(256);
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor('drummer-capture', DrummerCapture);

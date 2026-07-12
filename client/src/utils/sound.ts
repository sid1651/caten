// Centralized sound manager. All effects are synthesized with WebAudio so the
// game ships without audio assets; everything routes through one gain node
// with a persisted mute switch.

type SoundName =
  | 'dice'
  | 'card'
  | 'road'
  | 'settlement'
  | 'city'
  | 'trade'
  | 'turn'
  | 'victory'
  | 'error'
  | 'robber';

const MUTE_KEY = 'settlers3d.muted';

class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = localStorage.getItem(MUTE_KEY) === '1';

  private ensure(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  }

  private tone(freq: number, dur: number, delay = 0, type: OscillatorType = 'sine', gain = 1): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, delay = 0, gain = 0.5): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.master);
    src.start(t0);
  }

  play(name: SoundName): void {
    if (this.muted) return;
    switch (name) {
      case 'dice':
        this.noise(0.08, 0, 0.5);
        this.noise(0.06, 0.09, 0.4);
        this.noise(0.1, 0.19, 0.35);
        break;
      case 'card':
        this.tone(520, 0.08, 0, 'triangle', 0.6);
        this.tone(720, 0.1, 0.05, 'triangle', 0.5);
        break;
      case 'road':
        this.tone(220, 0.12, 0, 'square', 0.35);
        this.tone(300, 0.1, 0.08, 'square', 0.3);
        break;
      case 'settlement':
        this.tone(392, 0.12, 0, 'triangle', 0.6);
        this.tone(523, 0.16, 0.08, 'triangle', 0.6);
        break;
      case 'city':
        this.tone(392, 0.12, 0, 'triangle', 0.6);
        this.tone(494, 0.12, 0.08, 'triangle', 0.6);
        this.tone(659, 0.2, 0.16, 'triangle', 0.6);
        break;
      case 'trade':
        this.tone(600, 0.09, 0, 'sine', 0.6);
        this.tone(800, 0.12, 0.07, 'sine', 0.6);
        break;
      case 'turn':
        this.tone(660, 0.14, 0, 'sine', 0.7);
        break;
      case 'robber':
        this.tone(180, 0.3, 0, 'sawtooth', 0.25);
        this.tone(140, 0.35, 0.12, 'sawtooth', 0.25);
        break;
      case 'victory':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, i * 0.13, 'triangle', 0.7));
        break;
      case 'error':
        this.tone(200, 0.15, 0, 'square', 0.25);
        break;
    }
  }
}

export const sound = new SoundManager();

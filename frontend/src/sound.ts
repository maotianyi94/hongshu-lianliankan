/**
 * Web Audio API 怀旧街机连连看音效合成器（无外部音频依赖）
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(m: boolean) {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  startEngine() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const motor = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    motor.type = 'sawtooth';
    filter.frequency.value = 260;
    gain.gain.value = 0;
    motor.connect(filter).connect(gain).connect(ctx.destination);
    motor.start();
    return {
      drive: (speed: number, sliding: boolean) => {
        const rpm = 40 + speed * 1.45 + (speed % 16) * 2;
        motor.frequency.setTargetAtTime(rpm, ctx.currentTime, .065);
        filter.frequency.setTargetAtTime(sliding ? 1000 : 260 + speed * 3, ctx.currentTime, .05);
        gain.gain.setTargetAtTime(this.muted ? 0 : .024 + speed * .00025, ctx.currentTime, .03);
      },
      stop: () => {
        gain.gain.setTargetAtTime(0, ctx.currentTime, .01);
        motor.stop(ctx.currentTime + .05);
      },
    };
  }

  playSelect() {
    this.playTone(660, 0.07, 'triangle', 0.12);
  }

  playMismatch() {
    this.playTone(210, 0.09, 'sawtooth', 0.08);
    this.playTone(170, 0.11, 'sawtooth', 0.07, 0.06);
  }

  playMatch(combo = 1) {
    const step = Math.min(10, Math.max(0, combo - 1));
    const base = 523.25 * Math.pow(1.059463, step); // 半音阶随连击抬升
    this.playTone(base, 0.14, 'triangle', 0.16, 0);
    this.playTone(base * 1.25, 0.18, 'sine', 0.16, 0.055);
    if (combo >= 3) {
      this.playTone(base * 1.5, 0.22, 'sine', 0.13, 0.11);
    }
  }

  playBomb() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.32);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);

    this.playTone(880, 0.14, 'triangle', 0.12, 0.08);
  }

  playShuffle() {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.11, 'triangle', 0.12, idx * 0.045);
    });
  }

  playTickWarning() {
    this.playTone(980, 0.045, 'square', 0.07);
  }

  playReady() {
    this.playTone(587.33, 0.1, 'triangle', 0.13, 0);
    this.playTone(880, 0.16, 'triangle', 0.14, 0.07);
  }

  playChat() {
    this.playTone(784, 0.07, 'sine', 0.12, 0);
    this.playTone(1046.5, 0.11, 'sine', 0.13, 0.065);
  }

  playGameStart() {
    const melody = [523.25, 659.25, 783.99, 1046.5];
    melody.forEach((f, idx) => {
      this.playTone(f, 0.16, 'triangle', 0.15, idx * 0.08);
    });
  }

  playVictory() {
    const melody = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    melody.forEach((f, idx) => {
      this.playTone(f, 0.24, 'triangle', 0.17, idx * 0.095);
    });
  }

  playLevelUp() {
    const melody = [587.33, 739.99, 880, 1174.66, 1479.98];
    melody.forEach((f, idx) => {
      this.playTone(f, 0.28, 'sine', 0.18, idx * 0.085);
    });
  }

  playDefeat() {
    const melody = [392, 349.23, 311.13, 261.63];
    melody.forEach((f, idx) => {
      this.playTone(f, 0.24, 'sawtooth', 0.09, idx * 0.12);
    });
  }

  /* ==================== 红薯堂（QQ堂风格）专属合成音效 ==================== */
  playPlaceBubble() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playBubbleExplode() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.24);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
    this.playTone(520, 0.09, 'sine', 0.1, 0.02);
  }

  playPickupItem() {
    this.playTone(659.25, 0.08, 'sine', 0.14, 0);
    this.playTone(880, 0.09, 'sine', 0.14, 0.05);
    this.playTone(1174.66, 0.12, 'triangle', 0.13, 0.1);
  }

  playTrapped() {
    this.playTone(440, 0.11, 'sine', 0.15, 0);
    this.playTone(330, 0.16, 'sine', 0.14, 0.08);
  }

  playPopKo() {
    this.playTone(587.33, 0.08, 'triangle', 0.16, 0);
    this.playTone(880, 0.11, 'triangle', 0.17, 0.05);
    this.playTone(1318.5, 0.18, 'sine', 0.16, 0.1);
  }
}

export const sound = new SoundEngine();

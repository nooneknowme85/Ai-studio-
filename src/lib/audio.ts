// Procedural Web Audio API synthesizer for responsive RPG feedback without external audio files.

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(value: boolean) {
    this.muted = value;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private playNoiseBurst(duration: number, cutoffHz: number, volume: number, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, ctx.currentTime + delay);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(ctx.currentTime + delay);
  }

  public playSelect() {
    this.playTone(520, 620, 0.065, 'triangle', 0.05);
  }

  public playStrike() {
    this.playNoiseBurst(0.14, 1800, 0.14);
    this.playTone(320, 95, 0.18, 'sawtooth', 0.1);
    this.playTone(760, 1080, 0.14, 'triangle', 0.05, 0.06);
  }

  public playSpecial() {
    this.playNoiseBurst(0.26, 2600, 0.18);
    this.playTone(196, 65, 0.34, 'sawtooth', 0.12);
    this.playTone(440, 880, 0.22, 'triangle', 0.09, 0.04);
    this.playTone(660, 1320, 0.28, 'sine', 0.08, 0.1);
  }

  public playShield() {
    this.playTone(260, 390, 0.16, 'triangle', 0.09);
    this.playTone(520, 780, 0.22, 'sine', 0.06, 0.05);
  }

  public playHeal() {
    const notes = [392, 494, 587, 784];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.24, 'sine', 0.07, idx * 0.065);
    });
  }

  public playBossHit(blocked = false) {
    if (blocked) {
      this.playTone(440, 260, 0.14, 'triangle', 0.09);
      this.playNoiseBurst(0.08, 1200, 0.08);
      return;
    }
    this.playNoiseBurst(0.22, 950, 0.17);
    this.playTone(150, 48, 0.26, 'sawtooth', 0.14);
    this.playTone(110, 42, 0.3, 'square', 0.06, 0.03);
  }

  public playDragonBreath() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = 0.56;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + duration);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);

    this.playTone(128, 48, 0.45, 'sawtooth', 0.11);
    this.playTone(210, 72, 0.35, 'triangle', 0.07, 0.05);
  }

  public playBossAttackCue(element: 'fire' | 'earth' | 'astral' | 'storm' | 'obsidian') {
    if (element === 'fire') {
      this.playDragonBreath();
    } else if (element === 'astral') {
      this.playTone(880, 320, 0.34, 'sine', 0.09);
      this.playTone(1320, 620, 0.28, 'triangle', 0.07, 0.03);
    } else if (element === 'storm') {
      this.playNoiseBurst(0.24, 3400, 0.15);
      this.playTone(480, 120, 0.26, 'sawtooth', 0.1);
    } else if (element === 'obsidian') {
      this.playTone(95, 38, 0.42, 'sawtooth', 0.13);
      this.playTone(310, 110, 0.3, 'triangle', 0.08, 0.04);
    } else {
      this.playNoiseBurst(0.2, 700, 0.16);
      this.playTone(115, 42, 0.32, 'sawtooth', 0.13);
    }
  }

  public playVictory() {
    const fanfare = [392, 494, 587, 784];
    fanfare.forEach((n, i) => {
      this.playTone(n, n, 0.32, 'triangle', 0.09, i * 0.11);
    });
    this.playTone(1046.5, 1046.5, 0.55, 'sine', 0.08, 0.44);
  }

  public playLaunch() {
    this.playTone(170, 420, 0.14, 'triangle', 0.1);
    this.playNoiseBurst(0.11, 1400, 0.08);
  }

  public playBounce() {
    this.playTone(220, 140, 0.08, 'sine', 0.06);
    this.playNoiseBurst(0.05, 800, 0.05);
  }

  public playTargetShatter(correct: boolean) {
    if (correct) {
      this.playNoiseBurst(0.2, 2400, 0.16);
      this.playTone(523.25, 783.99, 0.2, 'triangle', 0.1);
      this.playTone(1046.5, 1318.5, 0.24, 'sine', 0.08, 0.05);
    } else {
      this.playNoiseBurst(0.24, 720, 0.18);
      this.playTone(185, 82, 0.28, 'sawtooth', 0.12);
    }
  }

  public playLockCrack() {
    this.playNoiseBurst(0.11, 2200, 0.14);
    this.playTone(190, 110, 0.09, 'square', 0.08);
    this.playTone(587.33, 880, 0.18, 'triangle', 0.1, 0.06);
    this.playTone(1174.66, 1396.91, 0.22, 'sine', 0.07, 0.11);
  }

  public playAlarmBuzz() {
    this.playNoiseBurst(0.26, 1300, 0.16);
    this.playTone(165, 110, 0.18, 'sawtooth', 0.12);
    this.playTone(155, 92, 0.22, 'sawtooth', 0.1, 0.14);
  }

  public playVaultOpen() {
    this.playNoiseBurst(0.32, 900, 0.14);
    const chord = [293.66, 369.99, 440, 587.33, 880];
    chord.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.52, 'triangle', 0.085, 0.08 + i * 0.09);
    });
  }

  public playWireSnip() {
    this.playNoiseBurst(0.06, 3600, 0.16);
    this.playTone(980, 420, 0.075, 'triangle', 0.1);
    this.playTone(659.25, 987.77, 0.19, 'sine', 0.08, 0.05);
  }

  public playWireSpark() {
    this.playNoiseBurst(0.24, 2400, 0.18);
    this.playTone(180, 62, 0.24, 'sawtooth', 0.13);
    this.playTone(820, 140, 0.12, 'square', 0.07, 0.04);
    this.playTone(640, 95, 0.16, 'sawtooth', 0.08, 0.12);
  }

  public playChargeDefused() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, n, 0.36, 'sine', 0.08, i * 0.08);
    });
  }

  public playAnvilStrike() {
    this.playNoiseBurst(0.08, 3400, 0.16);
    this.playTone(1046.5, 1020, 0.36, 'triangle', 0.11);
    this.playTone(1567.98, 1540, 0.42, 'sine', 0.08, 0.015);
    this.playTone(220, 95, 0.14, 'sawtooth', 0.09);
  }

  public playForgeCrack() {
    this.playNoiseBurst(0.28, 1600, 0.18);
    this.playTone(140, 58, 0.26, 'sawtooth', 0.14);
    this.playTone(420, 120, 0.18, 'square', 0.07, 0.04);
  }

  public playRelicForged() {
    const fanfare = [329.63, 440, 554.37, 659.25, 880];
    fanfare.forEach((n, i) => {
      this.playTone(n, n * 1.005, 0.48, 'triangle', 0.085, i * 0.08);
    });
  }

  public playDiceRoll() {
    const ticks = [0, 0.06, 0.13, 0.21, 0.3];
    ticks.forEach((delay, idx) => {
      this.playNoiseBurst(0.035, 2200, 0.085, delay);
      this.playTone(320 + idx * 45, 240, 0.045, 'triangle', 0.055, delay);
    });
  }

  public playTokenHop() {
    this.playTone(460, 620, 0.065, 'triangle', 0.065);
  }

  public playLadderClimb() {
    const rungs = [392, 493.88, 587.33, 783.99];
    rungs.forEach((n, i) => {
      this.playTone(n, n * 1.03, 0.16, 'triangle', 0.08, i * 0.07);
    });
  }

  public playSnakeSlide() {
    this.playNoiseBurst(0.28, 1750, 0.13);
    this.playTone(440, 118, 0.36, 'sawtooth', 0.1);
    this.playTone(260, 88, 0.38, 'triangle', 0.08, 0.05);
  }

  public playSurpriseGate() {
    this.playTone(523.25, 659.25, 0.2, 'sine', 0.08);
    this.playTone(659.25, 987.77, 0.24, 'triangle', 0.07, 0.08);
  }

  public playPotionPour() {
    this.playNoiseBurst(0.14, 1600, 0.08);
    const bubbles = [392, 523.25, 659.25, 880];
    bubbles.forEach((n, idx) => {
      this.playTone(n, n * 1.12, 0.14, 'sine', 0.075, idx * 0.055);
    });
  }

  public playPotionBoilover() {
    this.playNoiseBurst(0.3, 2400, 0.17);
    this.playTone(210, 74, 0.28, 'sawtooth', 0.12);
    this.playTone(720, 180, 0.14, 'triangle', 0.08, 0.03);
  }

  public playElixirDistilled() {
    const chord = [440, 554.37, 659.25, 880, 1108.73];
    chord.forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.45, 'sine', 0.08, i * 0.075);
    });
  }

  public playBladeSlice() {
    this.playNoiseBurst(0.08, 4200, 0.14);
    this.playTone(920, 260, 0.11, 'triangle', 0.09);
  }

  public playFruitSplash(correct: boolean) {
    if (correct) {
      this.playNoiseBurst(0.14, 2400, 0.13);
      this.playTone(587.33, 880, 0.18, 'sine', 0.09);
      this.playTone(1046.5, 1318.5, 0.22, 'triangle', 0.07, 0.045);
    } else {
      this.playNoiseBurst(0.24, 1100, 0.17);
      this.playTone(190, 72, 0.24, 'sawtooth', 0.12);
    }
  }

  public playRailSwitch() {
    this.playNoiseBurst(0.045, 2600, 0.08);
    this.playTone(340, 520, 0.07, 'triangle', 0.06);
  }

  public playRailGate(correct: boolean) {
    if (correct) {
      this.playTone(330, 660, 0.14, 'triangle', 0.09);
      this.playTone(783.99, 1174.66, 0.2, 'sine', 0.08, 0.05);
      this.playNoiseBurst(0.1, 2800, 0.1);
    } else {
      this.playNoiseBurst(0.26, 900, 0.18);
      this.playTone(165, 58, 0.28, 'sawtooth', 0.13);
    }
  }

  public playTurretBlast(correct: boolean) {
    if (correct) {
      this.playNoiseBurst(0.15, 2900, 0.14);
      this.playTone(620, 210, 0.16, 'sawtooth', 0.09);
      this.playTone(880, 1320, 0.2, 'sine', 0.07, 0.06);
    } else {
      this.playNoiseBurst(0.28, 750, 0.18);
      this.playTone(135, 45, 0.3, 'sawtooth', 0.14);
    }
  }

  public playDefeat() {
    const notes = [293.66, 261.63, 220, 174.61];
    notes.forEach((n, i) => {
      this.playTone(n, n * 0.96, 0.34, 'triangle', 0.08, i * 0.14);
    });
  }
}

export const soundEngine = new SoundEngine();

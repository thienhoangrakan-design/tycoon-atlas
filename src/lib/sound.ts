'use client';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private volume = 0.7;
  private enabled = true;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.enabled || this.volume <= 0) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
  }

  setEnabled(on: boolean) {
    this.enabled = on;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.16, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak * this.volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playDiceRoll() {
    for (let i = 0; i < 6; i++) {
      this.playTone(220 + Math.random() * 240, 0.045, 'triangle', 0.12, i * 0.055);
    }
    this.playTone(160, 0.09, 'sine', 0.18, 0.36);
  }

  playBuy() {
    this.playTone(523.25, 0.11, 'triangle', 0.16, 0);
    this.playTone(659.25, 0.11, 'triangle', 0.16, 0.07);
    this.playTone(783.99, 0.22, 'triangle', 0.2, 0.14);
  }

  playCoin() {
    this.playTone(987.77, 0.08, 'sine', 0.14, 0);
    this.playTone(1318.51, 0.2, 'sine', 0.16, 0.06);
  }

  playBuild() {
    this.playTone(180, 0.09, 'square', 0.1, 0);
    this.playTone(360, 0.14, 'triangle', 0.16, 0.08);
  }

  playJail() {
    this.playTone(440, 0.22, 'sawtooth', 0.09, 0);
    this.playTone(330, 0.28, 'sawtooth', 0.11, 0.18);
  }

  playAuctionBid() {
    this.playTone(620, 0.09, 'triangle', 0.14, 0);
    this.playTone(840, 0.12, 'sine', 0.12, 0.05);
  }

  playCardFlip() {
    this.playTone(380, 0.08, 'sine', 0.1, 0);
    this.playTone(720, 0.14, 'triangle', 0.12, 0.06);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 0.35, 'triangle', 0.18, i * 0.11));
  }
}

export const soundEngine = new SoundEngine();

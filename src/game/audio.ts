class ToyAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        now + duration,
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPickup(): void {
    // Gentle wooden toy tap
    this.playTone(320, 460, 0.09, 'triangle', 0.15);
  }

  public playSnap(stepIndex = 0): void {
    // Warm pentatonic marimba clack + chime rising with each piece
    const notes = [523.25, 587.33, 659.25, 783.99];
    const base = notes[stepIndex % notes.length];
    this.playTone(220, 140, 0.06, 'triangle', 0.16, 0);
    this.playTone(base, base * 1.02, 0.22, 'sine', 0.16, 0.02);
    this.playTone(base * 1.5, base * 1.5, 0.2, 'sine', 0.08, 0.06);
  }

  public playReturn(): void {
    // Soft gentle downward slide (never harsh)
    this.playTone(340, 220, 0.16, 'sine', 0.09);
  }

  public playRaftComplete(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      this.playTone(freq, freq, 0.3, 'triangle', 0.11, i * 0.075);
    });
  }

  public playLaunchSplash(): void {
    // Cheerful water plop + upward whoosh
    this.playTone(240, 520, 0.24, 'sine', 0.14, 0);
    this.playTone(420, 240, 0.18, 'triangle', 0.1, 0.14);
  }

  public playObstacleBump(): void {
    // Playful rubbery boing (no punishment sound)
    this.playTone(220, 390, 0.14, 'sine', 0.13, 0);
    this.playTone(390, 260, 0.16, 'sine', 0.09, 0.08);
  }

  public playAreaUnlock(): void {
    // Gentle rising harp-like chime when Civ-style fog parts
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      this.playTone(freq, freq * 1.02, 0.35, 'sine', 0.11, i * 0.08);
    });
  }

  public playBotTalk(): void {
    // Friendly toy robot bleep-boop melody
    const seq = [
      { f1: 520, f2: 740, d: 0.09, t: 0 },
      { f1: 660, f2: 540, d: 0.09, t: 0.1 },
      { f1: 780, f2: 980, d: 0.13, t: 0.2 },
    ];
    seq.forEach((n) => {
      this.playTone(n.f1, n.f2, n.d, 'triangle', 0.12, n.t);
    });
  }

  public playPropBounce(): void {
    // Cheerful berry bush / flower marimba pop
    this.playTone(440, 660, 0.12, 'sine', 0.12, 0);
    this.playTone(660, 880, 0.14, 'triangle', 0.08, 0.05);
  }

  public playFishSplash(): void {
    // Playful fish jump plop + water sparkle
    this.playTone(280, 620, 0.16, 'sine', 0.14, 0);
    this.playTone(720, 420, 0.18, 'sine', 0.1, 0.12);
    this.playTone(880, 960, 0.16, 'triangle', 0.07, 0.18);
  }

  public playMagnetAttract(): void {
    // Gentle rising magnetic hum + metallic cling
    this.playTone(340, 680, 0.14, 'sine', 0.12, 0);
    this.playTone(1046.5, 1318.5, 0.11, 'triangle', 0.09, 0.08);
  }

  public playMagnetClink(stepIndex = 0): void {
    // Crisp bell-like metallic ding when a metal toy docks
    const notes = [659.25, 783.99, 987.77, 1174.66];
    const base = notes[stepIndex % notes.length];
    this.playTone(base, base * 1.01, 0.24, 'triangle', 0.13, 0);
    this.playTone(base * 2, base * 2, 0.18, 'sine', 0.07, 0.03);
  }

  public playVictory(): void {
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
    melody.forEach((freq, idx) => {
      this.playTone(
        freq,
        freq,
        idx === melody.length - 1 ? 0.55 : 0.24,
        'triangle',
        0.13,
        times[idx],
      );
    });
  }
}

export const toyAudio = new ToyAudioEngine();

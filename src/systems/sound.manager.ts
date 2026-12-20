import { STORAGE_KEYS } from "../constants";

export type MusicMode = "none" | "menu" | "combat" | "boss";

const NOTE = {
  D2: 73.42,
  E2: 82.41,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  C3: 130.81,
  Cs3: 138.59,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  C4: 261.63,
  Cs4: 277.18,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  C5: 523.25,
  Cs5: 554.37,
  D5: 587.33,
};

const MENU_ARP: (number | null)[] = [
  NOTE.D3, null, NOTE.A3, null, NOTE.F4, null, NOTE.E4, null,
  NOTE.D3, null, NOTE.Bb3, null, NOTE.D4, null, NOTE.A3, null,
  NOTE.G3, null, NOTE.D4, null, NOTE.F4, null, NOTE.E4, null,
  NOTE.A3, null, NOTE.Cs4, null, NOTE.E4, null, NOTE.A4, null,
];

const COMBAT_BASS: number[] = [
  NOTE.D2, NOTE.D2, NOTE.D2, NOTE.A2, NOTE.Bb2, NOTE.Bb2, NOTE.A2, NOTE.G2,
  NOTE.F2, NOTE.F2, NOTE.G2, NOTE.G2, NOTE.A2, NOTE.A2, NOTE.Cs3, NOTE.A2,
];

const COMBAT_LEAD: (number | null)[] = [
  NOTE.D4, null, NOTE.F4, NOTE.E4, NOTE.D4, null, NOTE.A3, null,
  NOTE.Bb3, null, NOTE.D4, NOTE.C4, NOTE.A3, null, null, null,
  NOTE.F4, null, NOTE.E4, NOTE.D4, NOTE.G4, null, NOTE.F4, NOTE.E4,
  NOTE.E4, null, NOTE.Cs4, NOTE.E4, NOTE.A4, null, NOTE.G4, NOTE.E4,
];

const BOSS_BASS: number[] = [
  NOTE.D2, NOTE.D2, NOTE.F2, NOTE.D2, NOTE.G2, NOTE.D2, NOTE.Bb2, NOTE.A2,
  NOTE.D2, NOTE.D2, NOTE.E2, NOTE.F2, NOTE.G2, NOTE.A2, NOTE.Cs3, NOTE.A2,
];

const BOSS_LEAD: (number | null)[] = [
  NOTE.D5, null, NOTE.A4, NOTE.Bb4, NOTE.A4, NOTE.G4, NOTE.F4, NOTE.E4,
  NOTE.D4, NOTE.F4, NOTE.A4, null, NOTE.G4, null, NOTE.F4, NOTE.E4,
  NOTE.D5, NOTE.Cs5, NOTE.D5, null, NOTE.Bb4, NOTE.A4, NOTE.G4, NOTE.F4,
  NOTE.E4, NOTE.G4, NOTE.Bb4, NOTE.A4, NOTE.Cs5, null, NOTE.A4, null,
];

export class SoundManager {
  private static instance: SoundManager | null = null;

  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private muted: boolean = false;
  private bgmMuted: boolean = false;
  private noiseBuffer: AudioBuffer | null = null;

  private musicMode: MusicMode = "none";
  private musicPaused: boolean = false;
  private musicTimerId: number | null = null;
  private musicStep: number = 0;
  private nextNoteTime: number = 0;

  private constructor() {
    this.muted = localStorage.getItem(STORAGE_KEYS.SFX_MUTED) === "1";
    this.bgmMuted = localStorage.getItem(STORAGE_KEYS.BGM_MUTED) === "1";
  }

  public static getInstance(): SoundManager {
    if (!SoundManager.instance) {
      SoundManager.instance = new SoundManager();
    }
    return SoundManager.instance;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(STORAGE_KEYS.SFX_MUTED, this.muted ? "1" : "0");
    if (!this.muted) {
      this.ensureContext(true);
      this.uiClick();
    }
    return this.muted;
  }

  public toggleBgmMute(): boolean {
    this.bgmMuted = !this.bgmMuted;
    localStorage.setItem(STORAGE_KEYS.BGM_MUTED, this.bgmMuted ? "1" : "0");
    if (this.bgmMuted) {
      this.stopScheduler();
    } else {
      this.ensureContext(true);
      this.startSchedulerIfReady();
    }
    if (!this.muted) {
      this.uiClick();
    }
    return this.bgmMuted;
  }

  public unlock() {
    const ctx = this.ensureContext(true);
    if (ctx) {
      this.startSchedulerIfReady();
    }
  }

  public setMusicMode(mode: MusicMode) {
    if (this.musicMode === mode) {
      this.startSchedulerIfReady();
      return;
    }
    this.musicMode = mode;
    this.musicStep = 0;

    if (mode === "none") {
      this.stopScheduler();
      return;
    }

    if (this.ctx && this.ctx.state === "running") {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }
    this.startSchedulerIfReady();
  }

  public setMusicPaused(paused: boolean) {
    this.musicPaused = paused;
    if (paused) {
      this.stopScheduler();
      if (this.bgmGain && this.ctx) {
        this.bgmGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      }
    } else {
      if (this.bgmGain && this.ctx) {
        this.bgmGain.gain.setTargetAtTime(0.2, this.ctx.currentTime, 0.08);
      }
      this.startSchedulerIfReady();
    }
  }

  private ensureContext(allowWhenSfxMuted: boolean = false): AudioContext | null {
    if (!allowWhenSfxMuted && this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.2;
      const bgmFilter = this.ctx.createBiquadFilter();
      bgmFilter.type = "lowpass";
      bgmFilter.frequency.value = 1850;
      this.bgmGain.connect(bgmFilter);
      bgmFilter.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private startSchedulerIfReady() {
    if (
      this.bgmMuted ||
      this.musicPaused ||
      this.musicMode === "none" ||
      !this.ctx ||
      this.musicTimerId !== null
    ) {
      return;
    }
    if (this.bgmGain) {
      this.bgmGain.gain.setTargetAtTime(0.2, this.ctx.currentTime, 0.08);
    }
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    this.musicTimerId = window.setInterval(() => this.scheduleMusicSteps(), 60);
  }

  private stopScheduler() {
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private scheduleMusicSteps() {
    if (
      !this.ctx ||
      !this.bgmGain ||
      this.bgmMuted ||
      this.musicPaused ||
      this.musicMode === "none"
    ) {
      this.stopScheduler();
      return;
    }
    if (this.ctx.state !== "running") return;

    const stepDur =
      this.musicMode === "boss"
        ? 0.145
        : this.musicMode === "combat"
        ? 0.185
        : 0.28;

    if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }

    while (this.nextNoteTime < this.ctx.currentTime + 0.18) {
      this.playMusicStep(this.musicStep, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.musicStep = (this.musicStep + 1) % 32;
    }
  }

  private playMusicTone(
    freq: number,
    time: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ) {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playMusicDrum(time: number, isKick: boolean, volume: number) {
    if (!this.ctx || !this.bgmGain) return;
    if (isKick) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, time);
      osc.frequency.exponentialRampToValueAtTime(38, time + 0.11);
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      osc.connect(gain);
      gain.connect(this.bgmGain);
      osc.start(time);
      osc.stop(time + 0.14);
    } else if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 3200;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.bgmGain);
      src.start(time);
      src.stop(time + 0.055);
    }
  }

  private playMusicStep(step: number, time: number, stepDur: number) {
    if (this.musicMode === "menu") {
      const note = MENU_ARP[step];
      if (note) {
        this.playMusicTone(note, time, stepDur * 1.9, "triangle", 0.16);
      }
      if (step % 8 === 0) {
        const root = step < 16 ? NOTE.D2 : step < 24 ? NOTE.G2 : NOTE.A2;
        this.playMusicTone(root, time, stepDur * 7.5, "sine", 0.24);
      }
      return;
    }

    if (this.musicMode === "combat") {
      if (step % 2 === 0) {
        const bass = COMBAT_BASS[Math.floor(step / 2) % COMBAT_BASS.length];
        this.playMusicTone(bass, time, stepDur * 1.7, "sawtooth", 0.14);
      }
      const lead = COMBAT_LEAD[step];
      if (lead) {
        this.playMusicTone(lead, time, stepDur * 1.45, "triangle", 0.15);
      }
      if (step % 4 === 0) {
        this.playMusicDrum(time, true, 0.26);
      } else if (step % 4 === 2) {
        this.playMusicDrum(time, false, 0.09);
      }
      return;
    }

    if (this.musicMode === "boss") {
      const bass = BOSS_BASS[step % BOSS_BASS.length];
      if (step % 2 === 0) {
        this.playMusicTone(bass, time, stepDur * 1.45, "sawtooth", 0.19);
      } else {
        this.playMusicTone(bass * 2, time, stepDur * 0.75, "square", 0.07);
      }
      const lead = BOSS_LEAD[step];
      if (lead) {
        this.playMusicTone(lead, time, stepDur * 1.25, "sawtooth", 0.11);
        this.playMusicTone(lead * 0.5, time, stepDur * 1.25, "triangle", 0.11);
      }
      if (step % 4 === 0 || step % 8 === 6) {
        this.playMusicDrum(time, true, 0.34);
      }
      if (step % 2 === 1) {
        this.playMusicDrum(time, false, 0.11);
      }
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = "triangle",
    volume: number = 0.18,
    delay: number = 0
  ) {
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
        now + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    duration: number,
    filterFreqStart: number,
    filterFreqEnd: number,
    volume: number = 0.15,
    filterType: BiquadFilterType = "bandpass",
    delay: number = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreqStart, now);
    if (filterFreqEnd !== filterFreqStart) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, filterFreqEnd),
        now + duration
      );
    }
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public uiClick() {
    this.playTone(620, 880, 0.06, "sine", 0.1);
  }

  public swordSwing(fireBuff: boolean = false) {
    this.playNoise(0.13, fireBuff ? 2400 : 1800, 420, 0.16, "bandpass");
    this.playTone(fireBuff ? 460 : 320, 120, 0.11, "triangle", 0.12);
    if (fireBuff) {
      this.playNoise(0.16, 900, 300, 0.1, "lowpass", 0.02);
    }
  }

  public comboFinisher() {
    this.playNoise(0.16, 2600, 340, 0.2, "bandpass");
    this.playTone(440, 150, 0.14, "sawtooth", 0.14);
    this.playTone(880, 520, 0.12, "triangle", 0.11, 0.02);
  }

  public riposteSlash() {
    this.playTone(1046.5, 2093, 0.18, "sine", 0.18);
    this.playTone(523.25, 196, 0.2, "sawtooth", 0.18, 0.02);
    this.playNoise(0.16, 3600, 550, 0.22, "bandpass");
  }

  public enemyTelegraph() {
    this.playTone(1180, 1680, 0.07, "sine", 0.075);
  }

  public enemyHit() {
    this.playTone(170, 55, 0.11, "sawtooth", 0.2);
    this.playNoise(0.09, 2800, 600, 0.18, "highpass");
  }

  public enemyKill() {
    this.playTone(210, 65, 0.14, "sawtooth", 0.2);
    this.playNoise(0.12, 3200, 450, 0.2, "bandpass");
    this.playTone(520, 780, 0.09, "triangle", 0.09, 0.04);
  }

  public shieldBlock() {
    this.playTone(520, 260, 0.14, "square", 0.14);
    this.playTone(1180, 760, 0.18, "triangle", 0.14);
    this.playNoise(0.08, 3500, 1200, 0.14, "highpass");
  }

  public perfectParry() {
    this.playTone(880, 1760, 0.22, "sine", 0.2);
    this.playTone(1320, 1320, 0.32, "triangle", 0.16, 0.02);
    this.playTone(2640, 1980, 0.28, "sine", 0.11, 0.04);
    this.playNoise(0.07, 4500, 1800, 0.16, "highpass");
  }

  public guardBreak() {
    this.playTone(240, 75, 0.28, "sawtooth", 0.22);
    this.playNoise(0.2, 1600, 220, 0.2, "lowpass");
  }

  public dash() {
    this.playNoise(0.16, 650, 2400, 0.16, "bandpass");
    this.playTone(240, 560, 0.12, "sine", 0.09);
  }

  public arrowShoot() {
    this.playTone(420, 210, 0.09, "triangle", 0.1);
    this.playNoise(0.1, 3200, 1200, 0.09, "bandpass");
  }

  public skullCast() {
    this.playTone(480, 160, 0.22, "sawtooth", 0.11);
    this.playTone(360, 110, 0.24, "sine", 0.1, 0.04);
  }

  public playerHurt() {
    this.playTone(190, 58, 0.24, "sawtooth", 0.24);
    this.playTone(130, 45, 0.26, "square", 0.15, 0.03);
    this.playNoise(0.15, 1100, 200, 0.22, "lowpass");
  }

  public pickup() {
    this.playTone(523.25, 523.25, 0.09, "triangle", 0.14, 0);
    this.playTone(659.25, 659.25, 0.09, "triangle", 0.14, 0.07);
    this.playTone(783.99, 1046.5, 0.18, "triangle", 0.16, 0.14);
  }

  public waveStart() {
    this.playTone(392, 392, 0.12, "triangle", 0.14, 0);
    this.playTone(523.25, 523.25, 0.14, "triangle", 0.15, 0.1);
    this.playTone(659.25, 659.25, 0.28, "triangle", 0.17, 0.21);
  }

  public bossWarning() {
    this.playTone(146.83, 138.59, 0.35, "sawtooth", 0.18, 0);
    this.playTone(110, 98, 0.55, "sawtooth", 0.2, 0.32);
    this.playTone(220, 196, 0.5, "triangle", 0.12, 0.32);
  }

  public gameOver() {
    this.playTone(392, 370, 0.22, "sawtooth", 0.16, 0);
    this.playTone(349.23, 330, 0.22, "sawtooth", 0.16, 0.2);
    this.playTone(293.66, 220, 0.48, "sawtooth", 0.18, 0.4);
  }

  public coinPickup() {
    this.playTone(987.77, 987.77, 0.07, "square", 0.1, 0);
    this.playTone(1318.5, 1318.5, 0.16, "square", 0.11, 0.06);
  }

  public bombExplosion() {
    this.playTone(150, 32, 0.42, "sawtooth", 0.26, 0);
    this.playTone(95, 28, 0.48, "triangle", 0.22, 0.02);
    this.playNoise(0.38, 1800, 140, 0.28, "lowpass", 0);
  }

  public bossBlink() {
    this.playTone(680, 220, 0.14, "sine", 0.13, 0);
    this.playNoise(0.12, 2400, 700, 0.11, "bandpass", 0);
  }

  public summon() {
    this.playTone(196, 392, 0.25, "sawtooth", 0.13, 0);
    this.playTone(293.66, 587.33, 0.28, "triangle", 0.12, 0.08);
  }
}

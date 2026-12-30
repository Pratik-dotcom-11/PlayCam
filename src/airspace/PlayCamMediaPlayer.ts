import type { AirMediaState, AirMediaTrackInfo } from './types';

export const PLAYCAM_AMBIENT_TRACKS: readonly AirMediaTrackInfo[] = [
  {
    id: 'obsidian-drift',
    title: 'Obsidian Drift',
    subtitle: 'Warm low fifth drone · A2',
    durationSec: 180,
    baseFreqHz: 110,
    accent: '#D8794D',
  },
  {
    id: 'terracotta-pulse',
    title: 'Terracotta Pulse',
    subtitle: 'Slow analog triad · C3',
    durationSec: 150,
    baseFreqHz: 130.81,
    accent: '#D8A256',
  },
  {
    id: 'sage-horizon',
    title: 'Sage Horizon',
    subtitle: 'Soft suspended pad · D3',
    durationSec: 210,
    baseFreqHz: 146.83,
    accent: '#8B927E',
  },
  {
    id: 'ivory-glass',
    title: 'Ivory Glass',
    subtitle: 'Minimalist harmonic air · E3',
    durationSec: 165,
    baseFreqHz: 164.81,
    accent: '#C6D47B',
  },
];

interface AudioNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  filter: BiquadFilterNode;
  oscillators: OscillatorNode[];
  lfo: OscillatorNode;
  lfoGain: GainNode;
}

/**
 * PlayCam built-in Web Audio ambient soundscape player.
 * Scoped strictly to PlayCam application-level audio playback (does not control external desktop apps).
 * Gracefully operates in headless / Node test environments where AudioContext is unavailable.
 */
export class PlayCamMediaPlayer {
  private readonly tracks: readonly AirMediaTrackInfo[] = PLAYCAM_AMBIENT_TRACKS;
  private currentTrackIndex = 0;
  private isPlaying = false;
  private volume = 0.45;
  private progressSec = 0;
  private nodes: AudioNodes | null = null;

  public getState(): AirMediaState {
    const track = this.tracks[this.currentTrackIndex] ?? this.tracks[0];
    return {
      tracks: this.tracks,
      currentTrackIndex: this.currentTrackIndex,
      isPlaying: this.isPlaying,
      volume: this.volume,
      progressSec: Math.min(track.durationSec, Math.max(0, this.progressSec)),
      durationSec: track.durationSec,
    };
  }

  public play(): void {
    this.isPlaying = true;
    this.startAudioGraph();
  }

  public pause(): void {
    this.isPlaying = false;
    this.stopAudioGraph();
  }

  public togglePlay(): boolean {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
    return this.isPlaying;
  }

  public next(): void {
    this.currentTrackIndex = (this.currentTrackIndex + 1) % this.tracks.length;
    this.progressSec = 0;
    if (this.isPlaying) {
      this.rebuildAudioGraph();
    }
  }

  public previous(): void {
    if (this.progressSec > 4) {
      this.progressSec = 0;
      return;
    }
    this.currentTrackIndex =
      (this.currentTrackIndex - 1 + this.tracks.length) % this.tracks.length;
    this.progressSec = 0;
    if (this.isPlaying) {
      this.rebuildAudioGraph();
    }
  }

  public selectTrack(index: number): void {
    const clamped = Math.max(0, Math.min(this.tracks.length - 1, Math.floor(index)));
    if (clamped === this.currentTrackIndex && this.isPlaying) return;
    this.currentTrackIndex = clamped;
    this.progressSec = 0;
    if (this.isPlaying) {
      this.rebuildAudioGraph();
    }
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.max(0, Math.min(1, Number(nextVolume.toFixed(3))));
    if (this.nodes) {
      const targetGain = this.volume * 0.16;
      try {
        this.nodes.masterGain.gain.setTargetAtTime(targetGain, this.nodes.ctx.currentTime, 0.05);
      } catch {
        this.nodes.masterGain.gain.value = targetGain;
      }
    }
  }

  public seek(seconds: number): void {
    const track = this.tracks[this.currentTrackIndex] ?? this.tracks[0];
    this.progressSec = Math.max(0, Math.min(track.durationSec, seconds));
  }

  public tick(dtSec: number): void {
    if (!this.isPlaying || dtSec <= 0) return;
    const track = this.tracks[this.currentTrackIndex] ?? this.tracks[0];
    this.progressSec += dtSec;
    if (this.progressSec >= track.durationSec) {
      this.next();
    }
  }

  public dispose(): void {
    this.isPlaying = false;
    this.stopAudioGraph();
  }

  private getAudioContextConstructor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  private startAudioGraph(): void {
    if (this.nodes) {
      if (this.nodes.ctx.state === 'suspended') {
        void this.nodes.ctx.resume().catch(() => {});
      }
      return;
    }

    const Ctor = this.getAudioContextConstructor();
    if (!Ctor) return;

    try {
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      filter.Q.value = 0.9;

      const track = this.tracks[this.currentTrackIndex] ?? this.tracks[0];
      const ratios = [1, 1.498, 2.002]; // warm fifth + octave detuned drone
      const types: OscillatorType[] = ['sine', 'triangle', 'sine'];
      const gains = [0.55, 0.28, 0.17];

      const oscillators = ratios.map((ratio, idx) => {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = types[idx];
        osc.frequency.value = track.baseFreqHz * ratio;
        oscGain.gain.value = gains[idx];
        osc.connect(oscGain);
        oscGain.connect(filter);
        osc.start();
        return osc;
      });

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.12 + this.currentTrackIndex * 0.03;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      const targetGain = this.volume * 0.16;
      masterGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.18);

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      this.nodes = { ctx, masterGain, filter, oscillators, lfo, lfoGain };
    } catch {
      this.nodes = null;
    }
  }

  private rebuildAudioGraph(): void {
    this.stopAudioGraph();
    this.startAudioGraph();
  }

  private stopAudioGraph(): void {
    if (!this.nodes) return;
    const current = this.nodes;
    this.nodes = null;
    try {
      const now = current.ctx.currentTime;
      current.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
      for (const osc of current.oscillators) {
        try {
          osc.stop(now + 0.12);
        } catch {
          // ignore
        }
      }
      try {
        current.lfo.stop(now + 0.12);
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        void current.ctx.close().catch(() => {});
      }, 220);
    } catch {
      void current.ctx.close().catch(() => {});
    }
  }
}

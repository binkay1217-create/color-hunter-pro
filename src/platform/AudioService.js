/**
 * 音频服务：全部音效与背景音乐由 Web Audio API 实时合成，不加载外部音频文件。
 * - 浏览器禁止自动播放：AudioContext 只在用户手势（unlock）后创建/恢复；
 * - 页面切到后台时暂停背景音乐，返回后恢复（由 App 调用 suspend/resume）；
 * - 任何不支持的浏览器都会安静降级为无声，不抛错、不影响游戏。
 */

const midiToFreq = (m) => 440 * 2 ** ((m - 69) / 12);

export class AudioService {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.soundEnabled = true;
    this.musicEnabled = false;
    this.suspended = false;
    this._musicPausedByVisibility = false;
    this.supported = typeof window !== 'undefined' && Boolean(window.AudioContext || window.webkitAudioContext);
  }

  /** 必须在用户手势回调内调用 */
  unlock() {
    if (!this.supported) return;
    if (!this.ctx) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(this.ctx.destination);
        this._buildMusicGraph();
        this.ctx.onstatechange = () => {
          this.suspended = this.ctx.state === 'suspended';
        };
      } catch {
        this.supported = false;
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setSoundEnabled(enabled) {
    this.soundEnabled = Boolean(enabled);
    if (this.soundEnabled) this.unlock();
  }

  setMusicEnabled(enabled) {
    const on = Boolean(enabled);
    this.musicEnabled = on;
    if (on) {
      this.unlock();
      this._startMusic();
    } else {
      this._stopMusic();
    }
  }

  /** 页面进入后台：暂停音乐与上下文 */
  suspend() {
    this._stopMusic(true);
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
    this.suspended = true;
  }

  /** 页面回到前台：恢复（若音乐开关开启） */
  resume() {
    this.suspended = false;
    this.musicPausedByVisibility = false;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicEnabled) this._startMusic();
  }

  dispose() {
    this._stopMusic();
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {
        /* ignore */
      }
    }
    this.ctx = null;
  }

  /* ----------------------------- 音效 ----------------------------- */

  /**
   * @param {'click'|'correct'|'wrong'|'timeout'|'over'|'achievement'|'start'} name
   * @param {{combo?:number, pitch?:number}} [opts]
   */
  play(name, opts = {}) {
    if (!this.soundEnabled || !this.ctx || this.suspended || this.ctx.state !== 'running') return;
    switch (name) {
      case 'click':
        this._tone({ freq: 720, freqEnd: 560, dur: 0.06, type: 'sine', gain: 0.05 });
        break;
      case 'correct': {
        const boost = Math.min(opts.combo ?? 1, 15);
        const base = 620 * 1.035 ** (boost - 1);
        this._tone({ freq: base, dur: 0.09, type: 'triangle', gain: 0.11 });
        this._tone({ freq: base * 1.5, dur: 0.14, type: 'triangle', gain: 0.09, delay: 0.065 });
        break;
      }
      case 'wrong':
        this._tone({ freq: 190, freqEnd: 110, dur: 0.2, type: 'sawtooth', gain: 0.08 });
        this._tone({ freq: 140, freqEnd: 90, dur: 0.22, type: 'square', gain: 0.035, delay: 0.02 });
        break;
      case 'timeout':
        this._tone({ freq: 420, freqEnd: 160, dur: 0.3, type: 'triangle', gain: 0.1 });
        break;
      case 'over':
        this._tone({ freq: 392, dur: 0.16, type: 'triangle', gain: 0.09 });
        this._tone({ freq: 311, dur: 0.18, type: 'triangle', gain: 0.09, delay: 0.15 });
        this._tone({ freq: 233, dur: 0.32, type: 'triangle', gain: 0.09, delay: 0.31 });
        break;
      case 'achievement':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this._tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.08, delay: i * 0.085 }),
        );
        break;
      case 'start':
        [330, 440, 660].forEach((f, i) => this._tone({ freq: f, dur: 0.14, type: 'triangle', gain: 0.08, delay: i * 0.08 }));
        break;
      default:
        break;
    }
  }

  _tone({ freq, freqEnd, dur, type = 'sine', gain = 0.1, delay = 0 }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /* ----------------------------- 背景音乐 ----------------------------- */

  _buildMusicGraph() {
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0;
    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 900;
    this.musicGain.connect(lowpass);
    lowpass.connect(this.master);
  }

  _startMusic() {
    if (!this.ctx || !this.musicEnabled || this.musicTimer || this.musicPausedByVisibility) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const t = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(t);
    this.musicGain.gain.setTargetAtTime(0.5, t, 0.6);
    this._playMusicChord();
    this.musicTimer = setInterval(() => this._playMusicChord(), 2600);
  }

  _stopMusic(byVisibility = false) {
    if (byVisibility) this.musicPausedByVisibility = true;
    else this.musicPausedByVisibility = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain && this.ctx) {
      const t = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(t);
      this.musicGain.gain.setTargetAtTime(0, t, 0.25);
    }
  }

  _playMusicChord() {
    if (!this.ctx || !this.musicEnabled || this.suspended) return;
    // 四个温和的小调色彩和弦循环
    const chords = [
      [45, 52, 60, 64], // A2 E3 C4 E4
      [41, 48, 57, 60], // F2 C3 A3 C4
      [50, 57, 65, 69], // D3 A3 F4 A4
      [43, 50, 59, 62], // G2 D3 B3 D4
    ];
    const chord = chords[this.musicStep % chords.length];
    this.musicStep += 1;
    const t0 = this.ctx.currentTime + 0.02;
    chord.forEach((note, i) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = midiToFreq(note);
      const peak = i === 0 ? 0.085 : 0.05;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + 0.9);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.9);
      osc.connect(env);
      env.connect(this.musicGain);
      osc.start(t0);
      osc.stop(t0 + 3.0);
    });
  }
}

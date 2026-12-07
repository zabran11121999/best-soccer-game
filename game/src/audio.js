// Synthesised sound only: whistle, boot thump, crowd cheer and UI clicks,
// all built with WebAudio oscillators and filtered noise. No audio files,
// no network. Every method is safe to call before ensure() runs.
export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
    } catch {
      context = null;
    }
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!context) return;
    const t = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!context) return;
    const len = Math.floor(context.sampleRate * dur);
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.value = vol;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  return {
    ensure,
    kick(power = 0.5) {
      if (!context) return;
      tone(120 + power * 60, 0.09, 'sine', 0.5 + power * 0.4);
      noiseBurst(0.05, 0.15, 900);
    },
    whistle(times = 1) {
      if (!context) return;
      for (let i = 0; i < times; i += 1) {
        tone(2100, 0.28, 'square', 0.12, i * 0.38);
        tone(2350, 0.28, 'square', 0.06, i * 0.38);
      }
    },
    cheer() {
      if (!context) return;
      noiseBurst(1.4, 0.5, 1100);
      tone(520, 0.5, 'sine', 0.08, 0.05);
      tone(660, 0.5, 'sine', 0.08, 0.15);
    },
    click() {
      if (!context) return;
      tone(880, 0.05, 'sine', 0.15);
    },
  };
}

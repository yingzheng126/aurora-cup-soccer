// All sound is synthesized with WebAudio: whistle, boot on ball, post ping,
// and a crowd bed that swells when the ball crosses the line. No audio files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return false;
    ctx = new Factory();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    startCrowdBed();
    return true;
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function startCrowdBed() {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(3);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.45;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.018;
    source.connect(filter).connect(crowdGain).connect(master);
    source.start();
  }

  function tone(freq, seconds, type, gain, slideTo) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    env.gain.setValueAtTime(gain, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(env).connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function thump(power) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(0.12);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240 + power * 420;
    const env = ctx.createGain();
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0.12 + power * 0.3, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    source.connect(filter).connect(env).connect(master);
    source.start(now);
  }

  function whistleBlast(seconds) {
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350 + i * 160;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
      env.gain.setValueAtTime(0.045, now + seconds - 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
      osc.connect(env).connect(master);
      osc.start(now);
      osc.stop(now + seconds + 0.02);
    }
  }

  function crowdSwell(big) {
    if (!crowdGain) return;
    const now = ctx.currentTime;
    crowdGain.gain.cancelScheduledValues(now);
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
    crowdGain.gain.linearRampToValueAtTime(big ? 0.22 : 0.09, now + 0.18);
    crowdGain.gain.exponentialRampToValueAtTime(0.018, now + (big ? 3.4 : 1.4));
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    play(event) {
      if (!ensure()) return;
      if (event === 'pass') thump(0.25);
      else if (event === 'shoot') thump(1);
      else if (event === 'tackle') thump(0.45);
      else if (event === 'post') tone(1180, 0.5, 'triangle', 0.12, 940);
      else if (event === 'save') {
        thump(0.6);
        crowdSwell(false);
      } else if (event === 'goal') {
        whistleBlast(0.5);
        crowdSwell(true);
        tone(523, 0.35, 'triangle', 0.06);
        tone(784, 0.5, 'triangle', 0.06);
      } else if (event === 'whistle') whistleBlast(0.35);
      else if (event === 'fulltime') {
        whistleBlast(0.3);
        setTimeout(() => whistleBlast(0.3), 360);
        setTimeout(() => whistleBlast(0.8), 720);
        crowdSwell(true);
      }
    },
  };
}

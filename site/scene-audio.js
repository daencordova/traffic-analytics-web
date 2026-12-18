/* Optional procedural ambient audio (no assets): distant traffic rumble, sea
   breathing and soft night crickets, synthesized with WebAudio. Created lazily
   and only after an explicit user gesture (the sound toggle button). */

export function createAmbientAudio() {
  let ctx = null;
  let master = null;
  let enabled = false;
  let disposed = false;
  let chirpTimer = 0;
  let hidden = false;

  function makeNoiseBuffer(ac, seconds) {
    const rate = ac.sampleRate;
    const buffer = ac.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.94 + white * 0.06; // brown-ish
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function build() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const noise = makeNoiseBuffer(ctx, 2.0);

    // Distant traffic: low brown noise with a slow swell.
    const traffic = ctx.createBufferSource();
    traffic.buffer = noise;
    traffic.loop = true;
    const tFilter = ctx.createBiquadFilter();
    tFilter.type = "lowpass";
    tFilter.frequency.value = 300;
    tFilter.Q.value = 0.6;
    const tGain = ctx.createGain();
    tGain.gain.value = 0.42;
    traffic.connect(tFilter);
    tFilter.connect(tGain);
    tGain.connect(master);
    traffic.start();
    const tLfo = ctx.createOscillator();
    tLfo.frequency.value = 0.07;
    const tLfoGain = ctx.createGain();
    tLfoGain.gain.value = 0.15;
    tLfo.connect(tLfoGain);
    tLfoGain.connect(tGain.gain);
    tLfo.start();

    // Sea: softer, slower noise with gentle breathing.
    const sea = ctx.createBufferSource();
    sea.buffer = noise;
    sea.loop = true;
    sea.playbackRate.value = 0.6;
    const sFilter = ctx.createBiquadFilter();
    sFilter.type = "lowpass";
    sFilter.frequency.value = 480;
    const sGain = ctx.createGain();
    sGain.gain.value = 0.3;
    sea.connect(sFilter);
    sFilter.connect(sGain);
    sGain.connect(master);
    sea.start();
    const sLfo = ctx.createOscillator();
    sLfo.frequency.value = 0.09;
    const sLfoGain = ctx.createGain();
    sLfoGain.gain.value = 0.13;
    sLfo.connect(sLfoGain);
    sLfoGain.connect(sGain.gain);
    sLfo.start();
  }

  function scheduleChirp() {
    if (!ctx || !enabled || disposed || hidden) {
      chirpTimer = 0;
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 4200 + Math.random() * 800;
    const gain = ctx.createGain();
    const dur = 0.035 + Math.random() * 0.03;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.0008 + Math.random() * 0.001, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    chirpTimer = setTimeout(scheduleChirp, 450 + Math.random() * 1500);
  }

  return {
    toggle() {
      if (disposed) return false;
      enabled = !enabled;
      build();
      if (!ctx) {
        enabled = false;
        return false;
      }
      clearTimeout(chirpTimer);
      chirpTimer = 0;
      if (enabled) {
        if (ctx.state === "suspended") ctx.resume();
        if (hidden) ctx.suspend();
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
        master.gain.linearRampToValueAtTime(0.15, now + 0.8);
        scheduleChirp();
      } else {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(master.gain.value, now);
        master.gain.linearRampToValueAtTime(0.0001, now + 0.35);
        setTimeout(() => {
          if (ctx && !enabled && ctx.state === "running") ctx.suspend();
        }, 450);
      }
      return enabled;
    },
    setSuspended(value) {
      hidden = Boolean(value);
      if (!ctx || !enabled) return;
      if (hidden) {
        if (ctx.state === "running") ctx.suspend();
        clearTimeout(chirpTimer);
        chirpTimer = 0;
      } else if (ctx.state === "suspended") {
        ctx.resume();
        scheduleChirp();
      }
    },
    isEnabled() {
      return enabled;
    },
    dispose() {
      disposed = true;
      clearTimeout(chirpTimer);
      chirpTimer = 0;
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}

// Sunwing Archipelago — synthesized WebAudio: engine, wind, chimes, alarms.
// No audio assets; everything is oscillators and filtered noise.
(function () {
  'use strict';
  var S = window.SKY;
  var ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

  function ensureAudio() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    var engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 520;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter); engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination); engineOsc.start();

    var len = ctx.sampleRate * 2, buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    var windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain);
    windGain.connect(ctx.destination); noise.start();
    return true;
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ctx || muted) return;
    var t = ctx.currentTime + (when || 0);
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.16, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  S.audio = {
    start: ensureAudio,
    toggleMute: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; },
    update: function (plane, playing) {
      if (!ctx) return;
      var on = playing && !muted;
      engineOsc.frequency.value = 52 + plane.throttle * 118 + plane.speed * 0.35;
      engineGain.gain.value += ((on ? 0.028 + plane.throttle * 0.05 : 0) - engineGain.gain.value) * 0.08;
      windGain.gain.value += ((on ? Math.min(0.075, plane.speed * 0.00085) : 0) - windGain.gain.value) * 0.08;
    },
    ring: function (n) { tone(880, 0.22, 'sine', 0.2); tone(1318, 0.34, 'sine', 0.18, 0.09); if (n > 3) tone(1760, 0.4, 'sine', 0.14, 0.18); },
    click: function () { tone(660, 0.07, 'triangle', 0.12); },
    gear: function () { tone(220, 0.16, 'square', 0.06, 0, 160); },
    stall: function () { tone(1046, 0.14, 'square', 0.05); tone(1046, 0.14, 'square', 0.05, 0.18); },
    crash: function () { tone(140, 0.7, 'sawtooth', 0.24, 0, 38); tone(70, 0.9, 'triangle', 0.26, 0.02, 30); },
    fanfare: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.42, 'triangle', 0.18, i * 0.14); });
    }
  };
})();

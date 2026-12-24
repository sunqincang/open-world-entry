/* Emberfall Vale — procedural WebAudio: dusk ambience, chimes, engine.
   No audio files; everything is oscillators and filtered noise. */
(function () {
  'use strict';
  var EV = window.EV;
  var ctx = null, master = null, engineOsc = null, engineGain = null, windGain = null;
  EV.audio = { on: false };

  function ensureContext() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    /* wind / river wash: looped noise through a slow-breathing lowpass */
    var len = ctx.sampleRate * 3;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    var noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    windGain = ctx.createGain(); windGain.gain.value = 0.16;
    noise.connect(filter); filter.connect(windGain); windGain.connect(master);
    noise.start();
    var lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    var lfoGain = ctx.createGain(); lfoGain.gain.value = 0.07;
    lfo.connect(lfoGain); lfoGain.connect(windGain.gain);
    lfo.start();
    /* jeep engine: two detuned saws, gain follows driving */
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    var engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 380;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter); engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    return true;
  }

  EV.audio.toggle = function () {
    if (!EV.audio.on) {
      if (!ensureContext()) return false;
      if (ctx.state === 'suspended') ctx.resume();
      EV.audio.on = true;
    } else {
      EV.audio.on = false;
      if (engineGain) engineGain.gain.value = 0;
      if (ctx) ctx.suspend();
    }
    return EV.audio.on;
  };

  function tone(freq, start, dur, type, gainPeak) {
    if (!EV.audio.on || !ctx) return;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    var t0 = ctx.currentTime + start;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainPeak || 0.16, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  EV.audio.collect = function () { tone(659, 0, 0.5, 'sine', 0.14); tone(988, 0.09, 0.6, 'sine', 0.12); };
  EV.audio.deliver = function () {
    tone(587, 0, 0.55, 'triangle', 0.16);
    tone(880, 0.1, 0.65, 'triangle', 0.15);
    tone(1175, 0.2, 0.85, 'sine', 0.13);
  };
  EV.audio.step = function () { tone(140 + Math.random() * 40, 0, 0.09, 'triangle', 0.035); };
  EV.audio.splash = function () { tone(320, 0, 0.22, 'sine', 0.06); };
  EV.audio.setEngine = function (speed01, driving) {
    if (!ctx || !engineGain) return;
    var target = EV.audio.on && driving ? 0.05 + speed01 * 0.09 : 0;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
    if (engineOsc) {
      engineOsc.frequency.setTargetAtTime(52 + speed01 * 105, ctx.currentTime, 0.1);
    }
  };
})();

/* ==========================================================================
   星光邮局 v1.0 — Studio-Grade Pure Web Audio Soundscape & Foley Engine
   Zero external audio assets, algorithmic stereo hall reverb, smooth 3-theme
   coastal ambient + generative Ghibli music-box/harp/wind-chime, and rich
   tactile foley (paper rustle, quill typing, broom swoosh, fireworks, cat).
   ========================================================================== */

(function (global) {
  "use strict";

  var STORAGE_KEY = "starlight_post_muted";
  // Ascending C-major pentatonic scale: C5, D5, E5, G5, C6
  var STAR_NOTES = [523.25, 587.33, 659.25, 783.99, 1046.5];

  var AMBIENT_PROFILES = {
    midnight: {
      surfFreq: 680,
      surfLfoDepth: 160,
      surfQ: 0.58,
      surfGain: 0.015,
      melodyNotes: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
      melodyType: "musicbox",
      melodyGain: 0.026,
      minGapMs: 2200,
      maxGapMs: 4300
    },
    dawn: {
      surfFreq: 860,
      surfLfoDepth: 210,
      surfQ: 0.65,
      surfGain: 0.013,
      melodyNotes: [349.23, 440.0, 523.25, 659.25, 783.99, 880.0],
      melodyType: "harp",
      melodyGain: 0.025,
      minGapMs: 2400,
      maxGapMs: 4500
    },
    aurora: {
      surfFreq: 1080,
      surfLfoDepth: 260,
      surfQ: 0.92,
      surfGain: 0.012,
      melodyNotes: [587.33, 739.99, 880.0, 987.77, 1174.66, 1318.51],
      melodyType: "chime",
      melodyGain: 0.022,
      minGapMs: 2500,
      maxGapMs: 4800
    }
  };

  var SCENE_MIX = {
    welcome: { breeze: 1.0, melody: 1.0 },
    game:    { breeze: 0.92, melody: 0.95 },
    share:   { breeze: 0.92, melody: 0.95 },
    letter:  { breeze: 0.45, melody: 0.95 },
    compose: { breeze: 0.22, melody: 0.70 }
  };

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function StarlightAudioController() {
    this.ctx = null;
    this.muted = this._readMutePref();
    this.theme = "midnight";
    this.scene = "welcome";
    this.userUnlocked = false;

    // Shared audio graph nodes
    this.masterGain = null;
    this.compressor = null;
    this.sfxBus = null;
    this.reverbSend = null;
    this.reverbNode = null;
    this.ambientBus = null;
    this.breezeBus = null;
    this.melodyBus = null;

    // Continuous ambient graph state (airy sea breeze only — zero low-frequency hum oscillators)
    this.ambientStarted = false;
    this.ambientDelayTimer = null;
    this.surfFilter = null;
    this.surfGain = null;
    this.surfLfoGain = null;
    this.melodyTimer = null;
    this.lastMelodyFreq = 0;

    // Reusable noise buffer & typing throttle
    this.whiteNoiseBuf = null;
    this.lastQuillAt = 0;

    this._onVisibility = this._handleVisibility.bind(this);
    document.addEventListener("visibilitychange", this._onVisibility);
  }

  StarlightAudioController.prototype._readMutePref = function () {
    try {
      return global.localStorage && global.localStorage.getItem(STORAGE_KEY) === "1";
    } catch (e) {
      return false;
    }
  };

  StarlightAudioController.prototype._saveMutePref = function () {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, this.muted ? "1" : "0");
      }
    } catch (e) {
      // Ignore storage failures in private browsing modes
    }
  };

  StarlightAudioController.prototype._createHallImpulse = function (ctx, durationSec, decay) {
    var rate = ctx.sampleRate;
    var length = Math.floor(rate * durationSec);
    var impulse = ctx.createBuffer(2, length, rate);
    for (var ch = 0; ch < 2; ch++) {
      var data = impulse.getChannelData(ch);
      var lp = 0;
      for (var i = 0; i < length; i++) {
        var t = i / length;
        // Soft early reflection build-up + warm high-damped exponential tail
        var env = (i < 420 ? i / 420 : 1) * Math.pow(1 - t, decay);
        var white = Math.random() * 2 - 1;
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * env * 0.52;
      }
    }
    return impulse;
  };

  StarlightAudioController.prototype._createLoopablePinkNoise = function (ctx, seconds) {
    var rate = ctx.sampleRate;
    var length = Math.floor(rate * seconds);
    var buffer = ctx.createBuffer(2, length, rate);
    var fadeSamples = Math.floor(rate * 0.35);

    for (var ch = 0; ch < 2; ch++) {
      var out = buffer.getChannelData(ch);
      var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      var raw = new Float32Array(length + fadeSamples);
      for (var i = 0; i < raw.length; i++) {
        var white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.048;
        b6 = white * 0.115926;
      }
      // Crossfade tail into head for a 100% click-free infinite loop
      for (var j = 0; j < length; j++) {
        if (j < fadeSamples) {
          var w = j / fadeSamples;
          out[j] = raw[j] * w + raw[length + j] * (1 - w);
        } else {
          out[j] = raw[j];
        }
      }
    }
    return buffer;
  };

  StarlightAudioController.prototype._getWhiteNoiseBuffer = function (ctx) {
    if (this.whiteNoiseBuf && this.whiteNoiseBuf.sampleRate === ctx.sampleRate) {
      return this.whiteNoiseBuf;
    }
    var len = Math.floor(ctx.sampleRate * 1.2);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuf = buf;
    return buf;
  };

  StarlightAudioController.prototype._ensureContext = function (allowWhenSuspended) {
    if (this.muted) return null;
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      if (allowWhenSuspended === false) {
        return null;
      }
      try {
        this.ctx = new AudioCtx();
        this._buildMasterBus(this.ctx);
      } catch (e) {
        return null;
      }
    }

    if (this.ctx.state === "suspended" && this.ctx.resume) {
      if (allowWhenSuspended === false) {
        return null;
      }
      this.ctx.resume().catch(function () {});
    }
    return this.ctx;
  };

  StarlightAudioController.prototype._buildMasterBus = function (ctx) {
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    this.compressor.knee.setValueAtTime(18, ctx.currentTime);
    this.compressor.ratio.setValueAtTime(3.2, ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.008, ctx.currentTime);
    this.compressor.release.setValueAtTime(0.22, ctx.currentTime);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0.0001 : 1.0, ctx.currentTime);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // SFX dry + algorithmic stereo hall reverb wet bus
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.setValueAtTime(1.0, ctx.currentTime);
    this.sfxBus.connect(this.compressor);

    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.setValueAtTime(0.36, ctx.currentTime);
    this.sfxBus.connect(this.reverbSend);

    if (typeof ctx.createConvolver === "function") {
      try {
        this.reverbNode = ctx.createConvolver();
        this.reverbNode.buffer = this._createHallImpulse(ctx, 2.35, 2.65);
        this.reverbSend.connect(this.reverbNode);
        this.reverbNode.connect(this.compressor);
      } catch (e) {
        this.reverbNode = null;
      }
    }

    // Dedicated ambient atmosphere bus split into independent breeze & melody sub-buses
    this.ambientBus = ctx.createGain();
    this.ambientBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.ambientBus.connect(this.compressor);

    var mix = SCENE_MIX[this.scene] || SCENE_MIX.welcome;
    this.breezeBus = ctx.createGain();
    this.breezeBus.gain.setValueAtTime(mix.breeze, ctx.currentTime);
    this.breezeBus.connect(this.ambientBus);

    this.melodyBus = ctx.createGain();
    this.melodyBus.gain.setValueAtTime(mix.melody, ctx.currentTime);
    this.melodyBus.connect(this.ambientBus);
  };

  StarlightAudioController.prototype._getAmbientTargetGain = function () {
    if (this.muted || document.hidden) return 0.0001;
    return 1.0;
  };

  StarlightAudioController.prototype._rampAmbientLevel = function (durationSec) {
    if (!this.ctx || !this.ambientBus) return;
    var now = this.ctx.currentTime;
    var target = this._getAmbientTargetGain();
    var dur = Math.max(0.08, durationSec || 0.9);
    try {
      this.ambientBus.gain.cancelScheduledValues(now);
      this.ambientBus.gain.setValueAtTime(Math.max(0.0001, this.ambientBus.gain.value), now);
      this.ambientBus.gain.exponentialRampToValueAtTime(target, now + dur);
    } catch (e) {
      this.ambientBus.gain.value = target;
    }
  };

  StarlightAudioController.prototype._rampSceneSubBuses = function (durationSec) {
    if (!this.ctx) return;
    var mix = SCENE_MIX[this.scene] || SCENE_MIX.welcome;
    var now = this.ctx.currentTime;
    var dur = Math.max(0.12, durationSec || 0.85);
    try {
      if (this.breezeBus) {
        this.breezeBus.gain.cancelScheduledValues(now);
        this.breezeBus.gain.setValueAtTime(Math.max(0.0001, this.breezeBus.gain.value), now);
        this.breezeBus.gain.exponentialRampToValueAtTime(Math.max(0.0001, mix.breeze), now + dur);
      }
      if (this.melodyBus) {
        this.melodyBus.gain.cancelScheduledValues(now);
        this.melodyBus.gain.setValueAtTime(Math.max(0.0001, this.melodyBus.gain.value), now);
        this.melodyBus.gain.exponentialRampToValueAtTime(Math.max(0.0001, mix.melody), now + dur);
      }
    } catch (e) {
      if (this.breezeBus) this.breezeBus.gain.value = mix.breeze;
      if (this.melodyBus) this.melodyBus.gain.value = mix.melody;
    }
  };

  /**
   * Probes whether the browser allows immediate unmuted audio playback on load
   * without logging autoplay warnings (never calls resume() before a user gesture).
   * Returns true if muted OR AudioContext starts immediately in "running" state.
   */
  StarlightAudioController.prototype.probeAutoplayAllowed = function () {
    if (this.muted) return true;
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return true;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this._buildMasterBus(this.ctx);
      } catch (e) {
        return true;
      }
    }

    if (this.ctx.state === "running") {
      this.userUnlocked = true;
      return true;
    }
    return false;
  };

  /**
   * Unlocks Web Audio inside a user gesture for the 5-second witch delivery intro,
   * keeping ambient quiet during flight so the 4-beat opening foley shines cleanly,
   * then bringing in the coastal breeze right as Beat 4 lands.
   */
  StarlightAudioController.prototype.unlockForIntro = function () {
    if (this.muted) return;
    this.userUnlocked = true;
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    if (this.ambientDelayTimer) {
      clearTimeout(this.ambientDelayTimer);
      this.ambientDelayTimer = null;
    }

    if (!this.ambientStarted) {
      this._initAmbientGraph(ctx);
      // Keep ambient hushed during Beats 1-3; Beat 4 (or intro skip) gently swells it in
      this.ambientDelayTimer = setTimeout(function () {
        this.ambientDelayTimer = null;
        this.beginAmbientNow(2.0);
      }.bind(this), 3900);
    }
  };

  StarlightAudioController.prototype.beginAmbientNow = function (fadeSec) {
    if (this.muted || !this.userUnlocked) return;
    if (this.ambientDelayTimer) {
      clearTimeout(this.ambientDelayTimer);
      this.ambientDelayTimer = null;
    }
    var ctx = this._ensureContext(true);
    if (!ctx) return;
    if (!this.ambientStarted) {
      this._initAmbientGraph(ctx);
    }
    this._rampSceneSubBuses(0.4);
    this._rampAmbientLevel(typeof fadeSec === "number" ? fadeSec : 1.8);
    if (!this.melodyTimer) {
      this._scheduleNextAmbientNote(1500);
    }
  };

  /**
   * Unlocks Web Audio on the user's first pointer/key gesture and smoothly
   * fades in the 3-theme coastal ambient & music-box soundscape.
   */
  StarlightAudioController.prototype.unlockAndStartAmbient = function () {
    if (this.muted) return;
    this.userUnlocked = true;
    var ctx = this._ensureContext(true);
    if (!ctx) return;
    if (this.ambientDelayTimer) {
      clearTimeout(this.ambientDelayTimer);
      this.ambientDelayTimer = null;
    }
    if (!this.ambientStarted) {
      this._initAmbientGraph(ctx);
      this._rampSceneSubBuses(0.25);
      this._rampAmbientLevel(2.0);
      this._scheduleNextAmbientNote(1500);
    } else {
      this._rampAmbientLevel(0.9);
      if (!this.melodyTimer) {
        this._scheduleNextAmbientNote(1400);
      }
    }
  };

  StarlightAudioController.prototype._initAmbientGraph = function (ctx) {
    if (this.ambientStarted || !this.ambientBus) return;
    this.ambientStarted = true;
    var profile = AMBIENT_PROFILES[this.theme] || AMBIENT_PROFILES.midnight;
    var now = ctx.currentTime;

    // Airy, high-passed coastal breeze that gently swells and ebbs (strictly removes <480Hz hum/rumble)
    var surfSrc = ctx.createBufferSource();
    surfSrc.buffer = this._createLoopablePinkNoise(ctx, 4.5);
    surfSrc.loop = true;

    var humCut = ctx.createBiquadFilter();
    humCut.type = "highpass";
    humCut.frequency.setValueAtTime(480, now);
    humCut.Q.setValueAtTime(0.7, now);

    this.surfFilter = ctx.createBiquadFilter();
    this.surfFilter.type = "bandpass";
    this.surfFilter.frequency.setValueAtTime(profile.surfFreq, now);
    this.surfFilter.Q.setValueAtTime(profile.surfQ, now);

    var waveLfo = ctx.createOscillator();
    waveLfo.type = "sine";
    waveLfo.frequency.setValueAtTime(0.095, now); // ~10.5s gentle coastal breeze sweep

    this.surfLfoGain = ctx.createGain();
    this.surfLfoGain.gain.setValueAtTime(profile.surfLfoDepth, now);
    waveLfo.connect(this.surfLfoGain);
    this.surfLfoGain.connect(this.surfFilter.frequency);

    // Slow organic breathing envelope so the breeze ebbs and flows instead of sitting flat
    var breezeBreathGain = ctx.createGain();
    breezeBreathGain.gain.setValueAtTime(0.62, now);
    var breathLfo = ctx.createOscillator();
    breathLfo.type = "sine";
    breathLfo.frequency.setValueAtTime(0.085, now);
    var breathDepth = ctx.createGain();
    breathDepth.gain.setValueAtTime(0.36, now);
    breathLfo.connect(breathDepth);
    breathDepth.connect(breezeBreathGain.gain);

    this.surfGain = ctx.createGain();
    this.surfGain.gain.setValueAtTime(profile.surfGain, now);

    surfSrc.connect(humCut);
    humCut.connect(this.surfFilter);
    this.surfFilter.connect(breezeBreathGain);
    breezeBreathGain.connect(this.surfGain);
    this.surfGain.connect(this.breezeBus || this.ambientBus);

    surfSrc.start(now);
    waveLfo.start(now);
    breathLfo.start(now);
  };

  StarlightAudioController.prototype._scheduleNextAmbientNote = function (initialDelayMs) {
    if (this.melodyTimer) {
      clearTimeout(this.melodyTimer);
      this.melodyTimer = null;
    }
    if (this.muted || document.hidden || !this.ambientStarted) return;

    var profile = AMBIENT_PROFILES[this.theme] || AMBIENT_PROFILES.midnight;
    var delay = typeof initialDelayMs === "number"
      ? initialDelayMs
      : rand(profile.minGapMs, profile.maxGapMs);

    this.melodyTimer = setTimeout(function () {
      this.melodyTimer = null;
      if (this.muted || document.hidden || !this.ctx || this.ctx.state !== "running") return;
      this._playAmbientPhrase();
      this._scheduleNextAmbientNote();
    }.bind(this), delay);
  };

  StarlightAudioController.prototype._playAmbientPhrase = function () {
    var profile = AMBIENT_PROFILES[this.theme] || AMBIENT_PROFILES.midnight;
    var notes = profile.melodyNotes;
    var mix = SCENE_MIX[this.scene] || SCENE_MIX.welcome;
    var gainScale = mix.melody;
    var dest = this.melodyBus || this.ambientBus;

    // Choose 1 or 2-3 poetic spaced notes avoiding mechanical back-to-back repeats
    var phraseLen = Math.random() < 0.56 ? 1 : (Math.random() < 0.7 ? 2 : 3);
    for (var i = 0; i < phraseLen; i++) {
      var freq = pick(notes);
      if (freq === this.lastMelodyFreq) {
        freq = pick(notes);
      }
      this.lastMelodyFreq = freq;
      var offset = i * rand(0.32, 0.54);
      var gain = profile.melodyGain * rand(0.78, 1.08);
      if (profile.melodyType === "musicbox") {
        this._playBellTone(freq, offset, rand(1.6, 2.3), gain, dest, true, gainScale);
      } else if (profile.melodyType === "harp") {
        this._playHarpPluck(freq, offset, rand(1.8, 2.5), gain, dest, gainScale);
      } else {
        this._playCrystalChime(freq, offset, rand(2.0, 2.8), gain, dest, gainScale);
      }
    }

    // Occasional whisper-distant morning harbor swallow chirp in Dawn theme
    if (this.theme === "dawn" && Math.random() < 0.22) {
      this._playDistantDawnBird(rand(0.55, 1.1), gainScale);
    }
  };

  StarlightAudioController.prototype._playDistantDawnBird = function (delaySec, gainScale) {
    var ctx = this.ctx;
    if (!ctx || !this.ambientBus) return;
    var now = ctx.currentTime + (delaySec || 0);
    for (var k = 0; k < 2; k++) {
      var t0 = now + k * 0.16;
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(2480 + k * 210, t0);
      osc.frequency.exponentialRampToValueAtTime(3280 + k * 140, t0 + 0.055);
      osc.frequency.exponentialRampToValueAtTime(2720, t0 + 0.11);

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.009 * (gainScale || 1), t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);

      osc.connect(g);
      g.connect(this.reverbNode || this.ambientBus);
      osc.start(t0);
      osc.stop(t0 + 0.14);
    }
  };

  StarlightAudioController.prototype.setTheme = function (themeName) {
    var valid = AMBIENT_PROFILES[themeName] ? themeName : "midnight";
    this.theme = valid;
    if (!this.ctx || !this.ambientStarted) return;

    var profile = AMBIENT_PROFILES[valid];
    var now = this.ctx.currentTime;
    var glide = 1.35;

    try {
      if (this.surfFilter) {
        this.surfFilter.frequency.cancelScheduledValues(now);
        this.surfFilter.frequency.setValueAtTime(Math.max(80, this.surfFilter.frequency.value), now);
        this.surfFilter.frequency.exponentialRampToValueAtTime(profile.surfFreq, now + glide);
        this.surfFilter.Q.setTargetAtTime(profile.surfQ, now, 0.45);
      }
      if (this.surfLfoGain) {
        this.surfLfoGain.gain.setTargetAtTime(profile.surfLfoDepth, now, 0.45);
      }
      if (this.surfGain) {
        this.surfGain.gain.setTargetAtTime(profile.surfGain, now, 0.45);
      }
    } catch (e) {
      // Ignore Web Audio automation edge errors
    }
  };

  StarlightAudioController.prototype.setSceneMix = function (sceneName) {
    var next = SCENE_MIX[sceneName] ? sceneName : "welcome";
    this.scene = next;
    if (this.ambientStarted) {
      this._rampSceneSubBuses(0.85);
    }
  };

  StarlightAudioController.prototype.setAmbientDucked = function (isDucked) {
    this.setSceneMix(isDucked ? "compose" : "welcome");
  };

  StarlightAudioController.prototype._handleVisibility = function () {
    if (!this.ctx || !this.ambientStarted) return;
    if (document.hidden) {
      if (this.melodyTimer) {
        clearTimeout(this.melodyTimer);
        this.melodyTimer = null;
      }
      this._rampAmbientLevel(0.25);
    } else if (!this.muted) {
      if (this.ctx.state === "suspended" && this.ctx.resume) {
        this.ctx.resume().catch(function () {});
      }
      this._rampAmbientLevel(0.95);
      this._scheduleNextAmbientNote(1400);
    }
  };

  // =========================================================================
  // Core Voice Primitives (Celesta Bell, Warm Harp Pluck, Crystal Wind Chime)
  // =========================================================================

  StarlightAudioController.prototype._playBellTone = function (freq, delaySec, durationSec, peakGain, destNode, sendReverb, revScale) {
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var dest = destNode || this.sfxBus || ctx.destination;
    var now = ctx.currentTime + (delaySec || 0);
    var dur = durationSec || 1.05;
    var gainVal = peakGain || 0.12;

    var master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(gainVal, now + 0.014);
    master.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    master.connect(dest);
    if (sendReverb && this.reverbNode) {
      var rev = ctx.createGain();
      rev.gain.setValueAtTime(0.55 * (typeof revScale === "number" ? revScale : 1), now);
      master.connect(rev);
      rev.connect(this.reverbNode);
    }

    var osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    osc1.connect(master);

    var overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.22, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.55);
    overtoneGain.connect(master);

    var osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, now);
    osc2.connect(overtoneGain);

    var pingGain = ctx.createGain();
    pingGain.gain.setValueAtTime(0.07, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    pingGain.connect(master);

    var osc3 = ctx.createOscillator();
    osc3.type = "sine";
    osc3.frequency.setValueAtTime(freq * 3.01, now);
    osc3.connect(pingGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);

    var stopAt = now + dur + 0.04;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
  };

  StarlightAudioController.prototype._playHarpPluck = function (freq, delaySec, durationSec, peakGain, destNode, revScale) {
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var dest = destNode || this.sfxBus || ctx.destination;
    var now = ctx.currentTime + (delaySec || 0);
    var dur = durationSec || 1.8;
    var gainVal = peakGain || 0.06;

    var lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(freq * 4.5, now);
    lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), now + dur * 0.65);

    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    lp.connect(env);
    env.connect(dest);
    if (destNode && this.reverbNode) {
      var rev = ctx.createGain();
      rev.gain.setValueAtTime(0.45 * (typeof revScale === "number" ? revScale : 1), now);
      env.connect(rev);
      rev.connect(this.reverbNode);
    }

    var osc1 = ctx.createOscillator();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, now);

    var osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2, now);
    var g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.18, now);

    osc1.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.04);
    osc2.stop(now + dur + 0.04);
  };

  StarlightAudioController.prototype._playCrystalChime = function (freq, delaySec, durationSec, peakGain, destNode, revScale) {
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var dest = destNode || this.sfxBus || ctx.destination;
    var now = ctx.currentTime + (delaySec || 0);
    var dur = durationSec || 2.1;
    var gainVal = peakGain || 0.05;

    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    env.connect(dest);
    if (destNode && this.reverbNode) {
      var rev = ctx.createGain();
      rev.gain.setValueAtTime(0.65 * (typeof revScale === "number" ? revScale : 1), now);
      env.connect(rev);
      rev.connect(this.reverbNode);
    }

    var ratios = [1, 2.0, 2.756];
    var amps = [0.68, 0.22, 0.1];
    for (var i = 0; i < ratios.length; i++) {
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * ratios[i], now);
      var g = ctx.createGain();
      g.gain.setValueAtTime(amps[i], now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur * (i === 0 ? 1 : 0.45));
      osc.connect(g);
      g.connect(env);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    }
  };

  // =========================================================================
  // Core Game & Ceremony SFX
  // =========================================================================

  StarlightAudioController.prototype.playEnterChime = function () {
    this._playBellTone(392.0, 0, 0.78, 0.08);
    this._playBellTone(587.33, 0.09, 0.92, 0.09);
  };

  StarlightAudioController.prototype.playPaperFold = function () {
    // Tactile cotton-stationery horizontal fold & crease slide
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dest = this.sfxBus || ctx.destination;

    // 1. Soft cotton paper bend swoosh
    var bend = ctx.createBufferSource();
    bend.buffer = this._getWhiteNoiseBuffer(ctx);
    var bp1 = ctx.createBiquadFilter();
    bp1.type = "bandpass";
    bp1.Q.setValueAtTime(1.5, now);
    bp1.frequency.setValueAtTime(920, now);
    bp1.frequency.exponentialRampToValueAtTime(1880, now + 0.24);
    bp1.frequency.exponentialRampToValueAtTime(1250, now + 0.36);

    var g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.056, now + 0.08);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    bend.connect(bp1);
    bp1.connect(g1);
    g1.connect(dest);
    bend.start(now, rand(0, 0.4), 0.4);

    // 2. Crisp crease-smoothing brush slide as the fold settles
    var t2 = now + 0.24;
    var crease = ctx.createBufferSource();
    crease.buffer = this._getWhiteNoiseBuffer(ctx);
    var bp2 = ctx.createBiquadFilter();
    bp2.type = "bandpass";
    bp2.Q.setValueAtTime(2.6, t2);
    bp2.frequency.setValueAtTime(2100, t2);
    bp2.frequency.exponentialRampToValueAtTime(3200, t2 + 0.16);

    var g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t2);
    g2.gain.linearRampToValueAtTime(0.036, t2 + 0.035);
    g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.19);

    crease.connect(bp2);
    bp2.connect(g2);
    g2.connect(dest);
    crease.start(t2, rand(0.2, 0.7), 0.22);

    this._playBellTone(523.25, 0.06, 0.68, 0.034);
  };

  StarlightAudioController.prototype.playEnvelopeSlip = function () {
    // Cotton folded letter sliding snugly into envelope pocket + top flap closing
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dest = this.sfxBus || ctx.destination;

    // 1. Snug paper-on-paper pocket slide
    var slip = ctx.createBufferSource();
    slip.buffer = this._getWhiteNoiseBuffer(ctx);
    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(2.0, now);
    bp.frequency.setValueAtTime(1750, now);
    bp.frequency.exponentialRampToValueAtTime(1120, now + 0.28);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.048, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.31);

    slip.connect(bp);
    bp.connect(g);
    g.connect(dest);
    slip.start(now, rand(0, 0.5), 0.34);

    // 2. Soft flap fold-shut pat at +0.26s
    var tFlap = now + 0.26;
    var flap = ctx.createBufferSource();
    flap.buffer = this._getWhiteNoiseBuffer(ctx);
    var fbp = ctx.createBiquadFilter();
    fbp.type = "bandpass";
    fbp.Q.setValueAtTime(1.4, tFlap);
    fbp.frequency.setValueAtTime(1320, tFlap);
    fbp.frequency.exponentialRampToValueAtTime(780, tFlap + 0.14);

    var fg = ctx.createGain();
    fg.gain.setValueAtTime(0.0001, tFlap);
    fg.gain.linearRampToValueAtTime(0.042, tFlap + 0.025);
    fg.gain.exponentialRampToValueAtTime(0.0001, tFlap + 0.16);

    flap.connect(fbp);
    fbp.connect(fg);
    fg.connect(dest);
    flap.start(tFlap, rand(0.1, 0.6), 0.18);

    this._playBellTone(659.25, 0.14, 0.72, 0.036);
  };

  StarlightAudioController.prototype.playSealStamp = function () {
    // Tactile warm wax-seal press thump + luminous rising chord
    var ctx = this._ensureContext(true);
    if (ctx) {
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.13);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      osc.connect(g);
      g.connect(this.sfxBus || ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }
    this._playBellTone(261.63, 0.02, 0.55, 0.08);
    this._playBellTone(523.25, 0.09, 0.95, 0.08);
    this._playBellTone(783.99, 0.19, 1.25, 0.075);
  };

  StarlightAudioController.prototype.playMagicResize = function (isGrowing) {
    var notes = isGrowing
      ? [523.25, 659.25, 783.99, 1046.5]
      : [1046.5, 783.99, 659.25, 523.25];
    var step = isGrowing ? 0.046 : 0.042;
    var baseGain = isGrowing ? 0.05 : 0.042;
    for (var i = 0; i < notes.length; i++) {
      var gain = i === notes.length - 1 ? baseGain * 1.15 : baseGain;
      this._playBellTone(notes[i], i * step, isGrowing ? 0.92 : 0.74, gain);
    }
  };

  StarlightAudioController.prototype.playInkBloom = function () {
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dur = 0.22;
    var noise = ctx.createBufferSource();
    noise.buffer = this._getWhiteNoiseBuffer(ctx);

    var filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(760, now);
    filter.frequency.exponentialRampToValueAtTime(1620, now + dur);
    filter.Q.setValueAtTime(1.8, now);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.03, now + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus || ctx.destination);
    noise.start(now, rand(0, 0.6), dur + 0.02);

    this._playBellTone(880.0, 0.04, 0.56, 0.024);
  };

  StarlightAudioController.prototype.playStarChime = function (indexZeroBased) {
    var idx = Math.max(0, Math.min(STAR_NOTES.length - 1, indexZeroBased | 0));
    var freq = STAR_NOTES[idx];
    this._playBellTone(freq, 0, 1.25, 0.125);
    if (idx >= 3) {
      this._playBellTone(freq * 1.5, 0.075, 0.95, 0.052);
    }
  };

  StarlightAudioController.prototype.playSealPulse = function (indexZeroBased) {
    var idx = Math.max(0, Math.min(STAR_NOTES.length - 1, indexZeroBased | 0));
    this._playBellTone(STAR_NOTES[idx] * 0.375, 0, 0.55, 0.105);
    this._playBellTone(STAR_NOTES[idx] * 0.5, 0.02, 0.76, 0.08);
    this._playBellTone(STAR_NOTES[idx] * 1.5, 0.04, 0.62, 0.044);
  };

  StarlightAudioController.prototype.playUnlockChord = function () {
    var chord = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
    for (var i = 0; i < chord.length; i++) {
      this._playHarpPluck(chord[i], i * 0.072, 1.85, i === chord.length - 1 ? 0.105 : 0.082);
    }
  };

  StarlightAudioController.prototype.playLetterUnfold = function () {
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dur = 0.28;
    var noise = ctx.createBufferSource();
    noise.buffer = this._getWhiteNoiseBuffer(ctx);

    var filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.exponentialRampToValueAtTime(1950, now + dur);
    filter.Q.setValueAtTime(1.4, now);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus || ctx.destination);
    noise.start(now, rand(0, 0.6), dur + 0.02);

    this._playBellTone(587.33, 0.06, 1.3, 0.052);
    this._playBellTone(880.0, 0.17, 1.5, 0.046);
  };

  // =========================================================================
  // New Bespoke Foley: Theme, Stationery Paper, Calligraphy Font & Quill Typing
  // =========================================================================

  StarlightAudioController.prototype.playThemeTransition = function (themeName) {
    if (themeName === "dawn") {
      // Warm hopeful sunrise harp sweep
      var dawnNotes = [349.23, 440.0, 523.25, 659.25, 783.99];
      for (var d = 0; d < dawnNotes.length; d++) {
        this._playHarpPluck(dawnNotes[d], d * 0.055, 1.35, 0.052);
      }
    } else if (themeName === "aurora") {
      // Shimmering icy Nordic crystal wind-chime cascade
      var aurNotes = [587.33, 880.0, 1174.66, 1479.98];
      for (var a = 0; a < aurNotes.length; a++) {
        this._playCrystalChime(aurNotes[a], a * 0.065, 1.65, 0.045);
      }
    } else {
      // Deep starlit harbor music-box shimmer
      var midNotes = [392.0, 523.25, 659.25, 783.99];
      for (var m = 0; m < midNotes.length; m++) {
        this._playBellTone(midNotes[m], m * 0.06, 1.3, 0.058);
      }
    }
  };

  StarlightAudioController.prototype.playPaperSwitch = function (paperName) {
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    // 1. Tactile cotton-paper page rustle
    var now = ctx.currentTime;
    var dur = 0.15;
    var noise = ctx.createBufferSource();
    noise.buffer = this._getWhiteNoiseBuffer(ctx);

    var filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1450, now);
    filter.frequency.exponentialRampToValueAtTime(2450, now + dur);
    filter.Q.setValueAtTime(1.5, now);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.032);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus || ctx.destination);
    noise.start(now, rand(0, 0.7), dur + 0.02);

    // 2. Signature seasonal micro-accent
    if (paperName === "sakura") {
      this._playHarpPluck(659.25, 0.03, 0.85, 0.048);
      this._playHarpPluck(880.0, 0.1, 0.95, 0.04);
    } else if (paperName === "snow") {
      this._playCrystalChime(1046.5, 0.03, 1.05, 0.038);
      this._playCrystalChime(1567.98, 0.095, 1.1, 0.028);
    } else {
      // Summer lime warm sunny pluck
      this._playBellTone(440.0, 0.03, 0.72, 0.05);
      this._playBellTone(587.33, 0.095, 0.82, 0.044);
    }
  };

  StarlightAudioController.prototype.playFontSwitch = function () {
    var ctx = this._ensureContext(true);
    if (!ctx) return;
    var now = ctx.currentTime;

    // Delicate wooden quill-nib ink dip tap
    var osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.045);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);

    osc.connect(g);
    g.connect(this.sfxBus || ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);

    this._playBellTone(1174.66, 0.025, 0.34, 0.024);
  };

  StarlightAudioController.prototype.playQuillStroke = function (isDelete) {
    var nowMs = Date.now();
    if (nowMs - this.lastQuillAt < 54) return;
    this.lastQuillAt = nowMs;

    var ctx = this._ensureContext(false);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dur = isDelete ? rand(0.045, 0.065) : rand(0.036, 0.058);
    var noise = ctx.createBufferSource();
    noise.buffer = this._getWhiteNoiseBuffer(ctx);

    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(isDelete ? 2.1 : 2.8, now);
    var baseFreq = isDelete ? rand(1050, 1420) : rand(1950, 3150);
    bp.frequency.setValueAtTime(baseFreq, now);
    bp.frequency.exponentialRampToValueAtTime(baseFreq * (isDelete ? 0.78 : rand(1.12, 1.32)), now + dur);

    var gain = ctx.createGain();
    var peak = isDelete ? 0.017 : rand(0.02, 0.028);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus || ctx.destination);
    noise.start(now, rand(0, 0.9), dur + 0.015);
  };

  // =========================================================================
  // New Scene Foley: 4-Beat Ghibli Witch Intro Flight & 5/5 Coastal Fireworks
  // =========================================================================

  StarlightAudioController.prototype._makeStereoOut = function (ctx, startPan, endPan, durSec) {
    var dest = this.sfxBus || ctx.destination;
    if (typeof ctx.createStereoPanner !== "function") {
      return dest;
    }
    var panner = ctx.createStereoPanner();
    var now = ctx.currentTime;
    panner.pan.setValueAtTime(startPan || 0, now);
    if (typeof endPan === "number" && endPan !== startPan && durSec > 0) {
      panner.pan.linearRampToValueAtTime(endPan, now + durSec);
    }
    panner.connect(dest);
    return panner;
  };

  StarlightAudioController.prototype.playBroomSwoosh = function () {
    // Beat 1 (0.06s): Stereo right-to-moon broomstick wind rush + trailing stardust celesta
    if (!this.userUnlocked) return;
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dur = 1.38;
    var out = this._makeStereoOut(ctx, 0.82, 0.22, dur);

    // Layer 1: Clean airy mid-high wind swoosh (high-passed >340Hz, zero low hum)
    var noise1 = ctx.createBufferSource();
    noise1.buffer = this._getWhiteNoiseBuffer(ctx);
    noise1.loop = true;

    var hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(340, now);

    var bp1 = ctx.createBiquadFilter();
    bp1.type = "bandpass";
    bp1.Q.setValueAtTime(1.5, now);
    bp1.frequency.setValueAtTime(420, now);
    bp1.frequency.exponentialRampToValueAtTime(1480, now + 0.44);
    bp1.frequency.exponentialRampToValueAtTime(520, now + dur);

    var g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.125, now + 0.34);
    g1.gain.exponentialRampToValueAtTime(0.036, now + 0.85);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise1.connect(hp);
    hp.connect(bp1);
    bp1.connect(g1);
    g1.connect(out);
    noise1.start(now);
    noise1.stop(now + dur + 0.05);

    // Layer 2: Crisp silken straw-broom high air rush
    var noise2 = ctx.createBufferSource();
    noise2.buffer = this._getWhiteNoiseBuffer(ctx);
    noise2.loop = true;

    var bp2 = ctx.createBiquadFilter();
    bp2.type = "bandpass";
    bp2.Q.setValueAtTime(2.2, now);
    bp2.frequency.setValueAtTime(1900, now);
    bp2.frequency.exponentialRampToValueAtTime(3400, now + 0.38);
    bp2.frequency.exponentialRampToValueAtTime(1500, now + 1.05);

    var g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(0.044, now + 0.28);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.08);

    noise2.connect(bp2);
    bp2.connect(g2);
    g2.connect(out);
    noise2.start(now, 0.3);
    noise2.stop(now + 1.12);

    // Layer 3: Ascending golden stardust celesta ribbon behind the broomstick
    var sparkles = [783.99, 987.77, 1174.66, 1567.98, 1760.0];
    for (var i = 0; i < sparkles.length; i++) {
      var gain = i === sparkles.length - 1 ? 0.044 : 0.052;
      this._playBellTone(sparkles[i], 0.1 + i * 0.12, 0.92, gain, out, true, 0.8);
    }
  };

  StarlightAudioController.prototype.playEnvelopeDrop = function () {
    // Beat 2 (1.55s): Witch pauses under the crescent moon & releases glowing envelope
    if (!this.userUnlocked) return;
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var out = this._makeStereoOut(ctx, 0.3, 0.24, 0.85);

    // Delicate parchment-slip flutter from her courier satchel
    var slip = ctx.createBufferSource();
    slip.buffer = this._getWhiteNoiseBuffer(ctx);
    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(1.8, now);
    bp.frequency.setValueAtTime(1550, now);
    bp.frequency.exponentialRampToValueAtTime(2650, now + 0.15);

    var sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.042, now + 0.03);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    slip.connect(bp);
    bp.connect(sg);
    sg.connect(out);
    slip.start(now, rand(0, 0.5), 0.19);

    // Shimmering 3-note satchel release magic chimes
    this._playBellTone(880.0, 0.01, 0.85, 0.058, out, true, 0.85);
    this._playBellTone(1174.66, 0.09, 0.95, 0.052, out, true, 0.85);
    this._playBellTone(1318.51, 0.19, 1.05, 0.046, out, true, 0.85);
  };

  StarlightAudioController.prototype.playEnvelopeGlide = function () {
    // Beat 3 (2.55s): Glowing letter rotates & glides forward to center screen
    if (!this.userUnlocked) return;
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dur = 1.32;
    var out = this._makeStereoOut(ctx, 0.24, 0.0, dur);

    // Gentle silk-wing approaching air swell
    var noise = ctx.createBufferSource();
    noise.buffer = this._getWhiteNoiseBuffer(ctx);
    noise.loop = true;

    var hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(380, now);

    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(1.4, now);
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(1180, now + 0.65);
    bp.frequency.exponentialRampToValueAtTime(680, now + dur);

    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.056, now + 0.55);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now, 0.2);
    noise.stop(now + dur + 0.04);

    // Floating warm harp shimmer building gently into Beat 4 landing
    var glideNotes = [523.25, 783.99, 987.77, 1318.51];
    for (var i = 0; i < glideNotes.length; i++) {
      this._playHarpPluck(glideNotes[i], 0.08 + i * 0.17, 1.35, 0.04, out, 0.75);
    }
  };

  StarlightAudioController.prototype.playEnvelopeLand = function () {
    // Beat 4 (4.05s): Envelope settles pixel-exact at center + luminous welcome chord
    if (!this.userUnlocked) return;
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dest = this.sfxBus || ctx.destination;

    // 1. Cushioned warm cotton-envelope settle thud
    var osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.13);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.105, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.19);

    // 2. Soft paper settle rustle
    var rustle = ctx.createBufferSource();
    rustle.buffer = this._getWhiteNoiseBuffer(ctx);
    var rbp = ctx.createBiquadFilter();
    rbp.type = "bandpass";
    rbp.Q.setValueAtTime(1.5, now);
    rbp.frequency.setValueAtTime(1200, now);
    rbp.frequency.exponentialRampToValueAtTime(2100, now + 0.12);
    var rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, now);
    rg.gain.linearRampToValueAtTime(0.036, now + 0.025);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    rustle.connect(rbp);
    rbp.connect(rg);
    rg.connect(dest);
    rustle.start(now, rand(0, 0.5), 0.15);

    // 3. Luminous Ghibli Cmaj9 welcoming chord
    var chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
    for (var i = 0; i < chord.length; i++) {
      this._playBellTone(chord[i], 0.02 + i * 0.055, 1.55, i === 0 ? 0.068 : 0.056, dest, true, 0.9);
    }

    // 4. Gently bloom the coastal breeze & music box right as Welcome appears
    this.beginAmbientNow(2.0);
  };

  StarlightAudioController.prototype.playFireworkLaunch = function () {
    var ctx = this._ensureContext(false);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dur = 0.42;
    var noise = ctx.createBufferSource();
    noise.buffer = this._getWhiteNoiseBuffer(ctx);

    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(6.0, now);
    bp.frequency.setValueAtTime(560, now);
    bp.frequency.exponentialRampToValueAtTime(1520, now + dur);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.018, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus || ctx.destination);
    noise.start(now, rand(0, 0.5), dur + 0.02);
  };

  StarlightAudioController.prototype.playFireworkBloom = function (scale) {
    var ctx = this._ensureContext(false);
    if (!ctx) return;

    var s = Math.max(0.65, Math.min(1.2, scale || 0.9));
    var now = ctx.currentTime;

    // 1. Warm muffled distant coastal boom
    var boomOsc = ctx.createOscillator();
    boomOsc.type = "sine";
    boomOsc.frequency.setValueAtTime(118, now);
    boomOsc.frequency.exponentialRampToValueAtTime(38, now + 0.28);

    var boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.linearRampToValueAtTime(0.085 * s, now + 0.016);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    boomOsc.connect(boomGain);
    boomGain.connect(this.sfxBus || ctx.destination);
    boomOsc.start(now);
    boomOsc.stop(now + 0.38);

    // 2. Soft distant burst air wash
    var wash = ctx.createBufferSource();
    wash.buffer = this._getWhiteNoiseBuffer(ctx);
    var lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1250, now);
    lp.frequency.exponentialRampToValueAtTime(280, now + 0.55);

    var washGain = ctx.createGain();
    washGain.gain.setValueAtTime(0.0001, now);
    washGain.gain.linearRampToValueAtTime(0.032 * s, now + 0.02);
    washGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

    wash.connect(lp);
    lp.connect(washGain);
    washGain.connect(this.sfxBus || ctx.destination);
    wash.start(now, rand(0, 0.4), 0.65);

    // 3. Delicate crackling golden spark tail
    for (var i = 0; i < 6; i++) {
      var t = now + 0.09 + i * rand(0.045, 0.085);
      var crack = ctx.createBufferSource();
      crack.buffer = this._getWhiteNoiseBuffer(ctx);
      var hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.setValueAtTime(rand(2600, 4800), t);
      hp.Q.setValueAtTime(3.0, t);

      var cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t);
      cg.gain.linearRampToValueAtTime(rand(0.011, 0.02) * s, t + 0.005);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

      crack.connect(hp);
      hp.connect(cg);
      cg.connect(this.sfxBus || ctx.destination);
      crack.start(t, rand(0, 0.9), 0.055);
    }
  };

  // =========================================================================
  // Living Black Cat Voices: Happy Chirp Meow & Affectionate Purr
  // =========================================================================

  StarlightAudioController.prototype.playHappyMeow = function (delaySec) {
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime + (delaySec || 0);
    var dur = 0.48;

    var oscMain = ctx.createOscillator();
    oscMain.type = "sawtooth";
    oscMain.frequency.setValueAtTime(510, now);
    oscMain.frequency.exponentialRampToValueAtTime(870, now + 0.15);
    oscMain.frequency.exponentialRampToValueAtTime(920, now + 0.24);
    oscMain.frequency.exponentialRampToValueAtTime(640, now + dur);

    var oscSoft = ctx.createOscillator();
    oscSoft.type = "triangle";
    oscSoft.frequency.setValueAtTime(510, now);
    oscSoft.frequency.exponentialRampToValueAtTime(870, now + 0.15);
    oscSoft.frequency.exponentialRampToValueAtTime(920, now + 0.24);
    oscSoft.frequency.exponentialRampToValueAtTime(640, now + dur);

    var lfo = ctx.createOscillator();
    var lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(6.5, now);
    lfoGain.gain.setValueAtTime(9, now);
    lfo.connect(lfoGain);
    lfoGain.connect(oscMain.frequency);
    lfoGain.connect(oscSoft.frequency);

    var preLp = ctx.createBiquadFilter();
    preLp.type = "lowpass";
    preLp.frequency.setValueAtTime(3200, now);

    var mainMix = ctx.createGain();
    mainMix.gain.setValueAtTime(0.55, now);
    var softMix = ctx.createGain();
    softMix.gain.setValueAtTime(0.45, now);

    oscMain.connect(mainMix);
    oscSoft.connect(softMix);
    mainMix.connect(preLp);
    softMix.connect(preLp);

    var f1 = ctx.createBiquadFilter();
    f1.type = "bandpass";
    f1.Q.setValueAtTime(4.2, now);
    f1.frequency.setValueAtTime(680, now);
    f1.frequency.exponentialRampToValueAtTime(1180, now + 0.17);
    f1.frequency.exponentialRampToValueAtTime(800, now + dur);

    var f2 = ctx.createBiquadFilter();
    f2.type = "bandpass";
    f2.Q.setValueAtTime(5.2, now);
    f2.frequency.setValueAtTime(1950, now);
    f2.frequency.exponentialRampToValueAtTime(2680, now + 0.16);
    f2.frequency.exponentialRampToValueAtTime(1760, now + dur);

    var f1Gain = ctx.createGain();
    f1Gain.gain.setValueAtTime(1.15, now);
    var f2Gain = ctx.createGain();
    f2Gain.gain.setValueAtTime(0.65, now);

    preLp.connect(f1);
    preLp.connect(f2);
    f1.connect(f1Gain);
    f2.connect(f2Gain);

    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.055);
    env.gain.linearRampToValueAtTime(0.16, now + 0.18);
    env.gain.exponentialRampToValueAtTime(0.085, now + 0.34);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    f1Gain.connect(env);
    f2Gain.connect(env);
    env.connect(this.sfxBus || ctx.destination);

    oscMain.start(now);
    oscSoft.start(now);
    lfo.start(now);

    var stopAt = now + dur + 0.04;
    oscMain.stop(stopAt);
    oscSoft.stop(stopAt);
    lfo.stop(stopAt);
  };

  StarlightAudioController.prototype.playCatPurr = function () {
    // Cozy warm rhythmic 26Hz feline purr + tiny contented trill
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var now = ctx.currentTime;
    var dur = 0.96;

    var carrier = ctx.createOscillator();
    carrier.type = "triangle";
    carrier.frequency.setValueAtTime(78, now);
    carrier.frequency.linearRampToValueAtTime(92, now + 0.42);
    carrier.frequency.linearRampToValueAtTime(74, now + dur);

    var harmonic = ctx.createOscillator();
    harmonic.type = "sine";
    harmonic.frequency.setValueAtTime(156, now);
    harmonic.frequency.linearRampToValueAtTime(182, now + 0.42);
    harmonic.frequency.linearRampToValueAtTime(148, now + dur);

    var lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(340, now);

    // 25.5 Hz rhythmic feline purr modulation
    var purrMod = ctx.createGain();
    purrMod.gain.setValueAtTime(0.55, now);

    var purrLfo = ctx.createOscillator();
    purrLfo.type = "sine";
    purrLfo.frequency.setValueAtTime(25.5, now);
    var purrDepth = ctx.createGain();
    purrDepth.gain.setValueAtTime(0.42, now);
    purrLfo.connect(purrDepth);
    purrDepth.connect(purrMod.gain);

    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.09, now + 0.16);
    env.gain.linearRampToValueAtTime(0.075, now + 0.62);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    var hTrim = ctx.createGain();
    hTrim.gain.setValueAtTime(0.45, now);

    carrier.connect(lp);
    harmonic.connect(hTrim);
    hTrim.connect(lp);
    lp.connect(purrMod);
    purrMod.connect(env);
    env.connect(this.sfxBus || ctx.destination);

    carrier.start(now);
    harmonic.start(now);
    purrLfo.start(now);

    var stopAt = now + dur + 0.05;
    carrier.stop(stopAt);
    harmonic.stop(stopAt);
    purrLfo.stop(stopAt);
  };

  StarlightAudioController.prototype.playWitchBlushChime = function () {
    // Cheerful shy courier-witch magical sparkle chime (G5 -> B5 -> D6 -> G6)
    var ctx = this._ensureContext(true);
    if (!ctx) return;

    var notes = [783.99, 987.77, 1174.66, 1567.98];
    var offsets = [0, 0.055, 0.115, 0.185];
    var gains = [0.056, 0.062, 0.066, 0.058];
    for (var i = 0; i < notes.length; i++) {
      this._playBellTone(notes[i], offsets[i], 0.85, gains[i]);
    }
  };

  // =========================================================================
  // Mute Controls (Smooth Anti-Pop Master Ramp)
  // =========================================================================

  StarlightAudioController.prototype.isMuted = function () {
    return this.muted;
  };

  StarlightAudioController.prototype.setMuted = function (flag) {
    this.muted = Boolean(flag);
    this._saveMutePref();

    if (this.ctx && this.masterGain) {
      var now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.exponentialRampToValueAtTime(this.muted ? 0.0001 : 1.0, now + 0.16);
      } catch (e) {
        this.masterGain.gain.value = this.muted ? 0.0001 : 1.0;
      }
    }

    if (this.muted) {
      if (this.ambientDelayTimer) {
        clearTimeout(this.ambientDelayTimer);
        this.ambientDelayTimer = null;
      }
      if (this.melodyTimer) {
        clearTimeout(this.melodyTimer);
        this.melodyTimer = null;
      }
      this._rampAmbientLevel(0.18);
    } else if (this.ambientStarted) {
      this._rampAmbientLevel(0.85);
      this._scheduleNextAmbientNote(1100);
    }
  };

  StarlightAudioController.prototype.toggleMute = function () {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlockAndStartAmbient();
      this._playBellTone(659.25, 0, 0.55, 0.075);
    }
    return this.muted;
  };

  global.StarlightAudioController = StarlightAudioController;
})(window);

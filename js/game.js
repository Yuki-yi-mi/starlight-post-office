/* ==========================================================================
   星光邮局 v1.0 — Task 2: Falling Starlight Catcher & Progressive Wax-Seal Unlock
   Stars fall gently one-by-one from random upper sky lanes; catching each star
   launches a sweeping golden arc straight into the centered crimson wax seal,
   triggering a crisp physical tremor and progressive 5-step seal release.
   ========================================================================== */

(function (global) {
  "use strict";

  var TOTAL_STARS = 5;

  // Desktop upper drop lanes: flanking left & right of centered envelope plus drifting upper-center
  var DESKTOP_LANES = [
    { xMin: 0.25, xMax: 0.32, drift: 8 },
    { xMin: 0.33, xMax: 0.39, drift: -6 },
    { xMin: 0.61, xMax: 0.67, drift: 6 },
    { xMin: 0.43, xMax: 0.57, drift: 0 }
  ];

  // Mobile portrait upper drop lanes across full upper starry sky
  var MOBILE_LANES = [
    { xMin: 0.16, xMax: 0.33, drift: 6 },
    { xMin: 0.39, xMax: 0.61, drift: 0 },
    { xMin: 0.67, xMax: 0.84, drift: -6 }
  ];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function buildStarSvg() {
    return (
      '<svg class="collect-star-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">' +
        '<circle class="star-halo-core" cx="32" cy="32" r="11" fill="currentColor" opacity="0.34"/>' +
        '<path class="star-ray-sub" d="M32 11L36 28L53 32L36 36L32 53L28 36L11 32L28 28L32 11Z" transform="rotate(45 32 32)" fill="currentColor" opacity="0.64"/>' +
        '<path class="star-ray-main" d="M32 2L38 26L62 32L38 38L32 62L26 38L2 32L26 26L32 2Z" fill="currentColor"/>' +
        '<circle class="star-core" cx="32" cy="32" r="6.2" fill="#FFFDF6"/>' +
      "</svg>"
    );
  }

  function StarlightGameController(options) {
    this.fieldEl = options.fieldEl;
    this.dockEl = options.dockEl;
    this.sealAnchorEl = options.sealAnchorEl;
    this.firstHintEl = options.firstHintEl;
    this.srStatusEl = options.srStatusEl;
    this.sky = options.sky;
    this.audio = options.audio;
    this.cat = options.cat;
    this.onComplete = options.onComplete;

    this.active = false;
    this.sessionId = 0;
    this.collectedCount = 0;
    this.chargedCount = 0;
    this.lastLaneIndex = -1;
    this.currentStar = null;

    this.fallRafId = null;
    this.lastFrameTs = 0;
    this.spawnTimer = null;
    this.hintTimer = null;
    this.tremorTimer = null;
    this.meowTimer = null;
    this.completeTimer = null;

    this.reducedMotion = global.matchMedia
      ? global.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

    this._onFallTick = this._fallLoop.bind(this);
    this._onResize = this._handleResize.bind(this);
    global.addEventListener("resize", this._onResize, { passive: true });
  }

  StarlightGameController.prototype._handleResize = function () {
    if (!this.active || !this.currentStar || this.currentStar.collected || this.currentStar.missed) return;
    var w = Math.max(global.innerWidth || 360, 320);
    var h = Math.max(global.innerHeight || 640, 480);
    var portrait = this._isPortrait();
    var st = this.currentStar;
    st.safeMinX = portrait ? w * 0.11 : w * 0.23;
    st.safeMaxX = portrait ? w * 0.89 : w * 0.72;
    st.endY = portrait ? h * 0.67 : h * 0.84;
    st.baseX = clamp(st.baseX, st.safeMinX, st.safeMaxX);
    st.x = clamp(st.x, st.safeMinX, st.safeMaxX);
    st.y = clamp(st.y, Math.max(64, h * 0.08), st.endY - 12);
    if (st.el) {
      st.el.style.left = st.x.toFixed(1) + "px";
      st.el.style.top = st.y.toFixed(1) + "px";
    }
  };

  StarlightGameController.prototype._isPortrait = function () {
    return (global.innerWidth || 1024) / Math.max(global.innerHeight || 768, 1) < 0.85;
  };

  StarlightGameController.prototype._updateHud = function () {
    if (this.srStatusEl) {
      this.srStatusEl.textContent = "已收集 " + this.chargedCount + " 颗，共 " + TOTAL_STARS + " 颗星光";
    }
    if (this.dockEl) {
      this.dockEl.setAttribute("data-charge", String(this.chargedCount));
    }
  };

  StarlightGameController.prototype._getSealCenter = function () {
    var target = this.sealAnchorEl || this.dockEl;
    if (target) {
      var rect = target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return {
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.5
        };
      }
    }
    return {
      x: (global.innerWidth || 1024) * 0.5,
      y: (global.innerHeight || 768) * 0.48
    };
  };

  StarlightGameController.prototype._triggerSealTremor = function (isFinal) {
    if (!this.dockEl) return;
    var cls = isFinal ? "is-seal-breaking" : "is-seal-tremor";
    this.dockEl.classList.remove("is-seal-tremor", "is-seal-breaking");
    void this.dockEl.offsetWidth; // Force reflow for crisp back-to-back tremor
    this.dockEl.classList.add(cls);

    if (this.tremorTimer) clearTimeout(this.tremorTimer);
    this.tremorTimer = setTimeout(function () {
      if (this.dockEl && !isFinal) {
        this.dockEl.classList.remove("is-seal-tremor");
      }
    }.bind(this), isFinal ? 900 : 420);
  };

  StarlightGameController.prototype._pickDropConfig = function () {
    var w = Math.max(global.innerWidth || 360, 320);
    var h = Math.max(global.innerHeight || 640, 480);
    var portrait = this._isPortrait();
    var lanes = portrait ? MOBILE_LANES : DESKTOP_LANES;

    // Pick a different upper sky lane from the previous star for organic variety
    var candidates = [];
    for (var i = 0; i < lanes.length; i++) {
      if (i !== this.lastLaneIndex) candidates.push(i);
    }
    var laneIdx = candidates[Math.floor(Math.random() * candidates.length)];
    this.lastLaneIndex = laneIdx;
    var lane = lanes[laneIdx];

    var startX = rand(lane.xMin, lane.xMax) * w;
    var startY = portrait ? Math.max(76, h * 0.1) : Math.max(72, h * 0.085);
    var endY = portrait ? h * 0.67 : h * 0.84;

    // If desktop center lane, add a subtle breeze steering slightly left or right
    var driftX = lane.drift;
    if (!portrait && laneIdx === 3) {
      driftX = Math.random() < 0.5 ? rand(-24, -12) : rand(12, 24);
    }

    var scale = Math.max(1, Math.min(h / 900, 1.45));
    var speedY = (portrait ? rand(72, 92) : rand(84, 108)) * scale;

    return {
      x: startX,
      baseX: startX,
      y: startY,
      startY: startY,
      endY: endY,
      speedY: speedY,
      driftX: driftX,
      swayAmp: portrait ? rand(14, 22) : rand(18, 30),
      swayFreq: rand(1.4, 2.2),
      swayPhase: rand(0, Math.PI * 2),
      safeMinX: portrait ? w * 0.11 : w * 0.23,
      safeMaxX: portrait ? w * 0.89 : w * 0.72
    };
  };

  StarlightGameController.prototype._stopFallLoop = function () {
    if (this.fallRafId !== null) {
      global.cancelAnimationFrame(this.fallRafId);
      this.fallRafId = null;
    }
    this.lastFrameTs = 0;
  };

  StarlightGameController.prototype._clearActiveStarEl = function () {
    if (this.currentStar && this.currentStar.el && this.currentStar.el.parentNode) {
      this.currentStar.el.parentNode.removeChild(this.currentStar.el);
    }
    this.currentStar = null;
  };

  StarlightGameController.prototype._scheduleNextStar = function (delayMs, session) {
    if (this.spawnTimer) clearTimeout(this.spawnTimer);
    this.spawnTimer = setTimeout(function () {
      if (!this.active || session !== this.sessionId) return;
      if (this.collectedCount < TOTAL_STARS) {
        this._spawnSingleFallingStar(session);
      }
    }.bind(this), delayMs);
  };

  StarlightGameController.prototype._spawnSingleFallingStar = function (session) {
    if (!this.active || session !== this.sessionId || !this.fieldEl) return;
    if (this.collectedCount >= TOTAL_STARS) return;

    this._stopFallLoop();
    this._clearActiveStarEl();

    var cfg = this._pickDropConfig();
    var starNum = this.collectedCount + 1;

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "collect-star is-falling-star";
    btn.setAttribute("aria-label", "接住第 " + starNum + " 颗坠落的星光");
    btn.style.setProperty("--star-scale", rand(0.96, 1.1).toFixed(2));
    btn.innerHTML = '<span class="collect-star-inner">' + buildStarSvg() + "</span>";

    var item = {
      session: session,
      el: btn,
      collected: false,
      missed: false,
      age: 0,
      trailTimer: 0,
      x: cfg.x,
      baseX: cfg.baseX,
      y: this.reducedMotion ? (this._isPortrait() ? (global.innerHeight || 844) * 0.22 : (global.innerHeight || 900) * 0.24) : cfg.y,
      startY: cfg.startY,
      endY: cfg.endY,
      speedY: cfg.speedY,
      driftX: cfg.driftX,
      swayAmp: cfg.swayAmp,
      swayFreq: cfg.swayFreq,
      swayPhase: cfg.swayPhase,
      safeMinX: cfg.safeMinX,
      safeMaxX: cfg.safeMaxX
    };

    btn.style.left = item.x.toFixed(1) + "px";
    btn.style.top = item.y.toFixed(1) + "px";
    btn.style.opacity = this.reducedMotion ? "1" : "0";

    var onCatch = function (evt) {
      if (evt && evt.type === "pointerdown") {
        // Prevent subsequent synthetic click delay so catching a moving star feels instantaneous
        evt.preventDefault();
      }
      this._handleStarCatch(item);
    }.bind(this);

    btn.addEventListener("pointerdown", onCatch);
    btn.addEventListener("click", onCatch);

    this.fieldEl.appendChild(btn);
    this.currentStar = item;

    if (!this.reducedMotion && this.sky && this.sky.spawnBurstAt) {
      this.sky.spawnBurstAt(item.x, item.y, 0.58);
    }

    if (!this.reducedMotion) {
      this.lastFrameTs = 0;
      this.fallRafId = global.requestAnimationFrame(this._onFallTick);
    }
  };

  StarlightGameController.prototype._fallLoop = function (timestamp) {
    if (!this.active || !this.currentStar || this.currentStar.collected || this.currentStar.missed) {
      this._stopFallLoop();
      return;
    }

    if (!this.lastFrameTs) this.lastFrameTs = timestamp;
    var dt = Math.min((timestamp - this.lastFrameTs) / 1000, 0.05);
    this.lastFrameTs = timestamp;

    var st = this.currentStar;
    st.age += dt;
    st.y += st.speedY * dt;
    st.baseX += st.driftX * dt;
    st.x = clamp(
      st.baseX + Math.sin(st.age * st.swayFreq + st.swayPhase) * st.swayAmp,
      st.safeMinX,
      st.safeMaxX
    );

    // Crisp quick entrance fade-in at top and soft fade-out near bottom horizon
    var fadeIn = Math.min(1, st.age / 0.22);
    var distToEnd = st.endY - st.y;
    var fadeOut = distToEnd < 72 ? Math.max(0, distToEnd / 72) : 1;
    var alpha = Math.min(fadeIn, fadeOut);

    st.el.style.left = st.x.toFixed(1) + "px";
    st.el.style.top = st.y.toFixed(1) + "px";
    st.el.style.opacity = alpha.toFixed(3);

    // Shed luminous trailing stardust while falling so the star catches the eye effortlessly
    st.trailTimer += dt;
    if (st.trailTimer >= 0.044 && alpha > 0.3 && this.sky && this.sky.spawnFallTrail) {
      st.trailTimer = 0;
      this.sky.spawnFallTrail(st.x, st.y);
    }

    // Missed gently -> dissolve softly and drop the next star automatically
    if (st.y >= st.endY) {
      st.missed = true;
      this._stopFallLoop();
      if (this.sky) {
        this.sky.spawnFallTrail(st.x, st.y);
      }
      var sess = st.session;
      this._clearActiveStarEl();
      this._scheduleNextStar(460, sess);
      return;
    }

    this.fallRafId = global.requestAnimationFrame(this._onFallTick);
  };

  StarlightGameController.prototype._handleStarCatch = function (item) {
    if (!this.active || item.collected || item.missed || item.session !== this.sessionId) return;

    item.collected = true;
    this._stopFallLoop();
    this._hideFirstHint();

    var btn = item.el;
    btn.disabled = true;
    btn.setAttribute("aria-disabled", "true");
    btn.style.opacity = "";
    btn.classList.add("is-collected");

    var stepIndex = this.collectedCount;
    this.collectedCount = Math.min(TOTAL_STARS, this.collectedCount + 1);
    var session = this.sessionId;

    var fromX = item.x;
    var fromY = item.y;
    var sealPos = this._getSealCenter();

    // Clean up DOM element right after its 260ms burst fade completes
    setTimeout(function () {
      if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
    }, 300);
    if (this.currentStar === item) {
      this.currentStar = null;
    }

    if (this.audio) {
      this.audio.playStarChime(stepIndex);
    }

    if (this.sky) {
      this.sky.spawnBurstAt(fromX, fromY, 1.2);
      this.sky.launchStarComet(fromX, fromY, sealPos.x, sealPos.y, function () {
        this._handleCometStrikeSeal(session, stepIndex);
      }.bind(this));
    } else {
      this._handleCometStrikeSeal(session, stepIndex);
    }
  };

  StarlightGameController.prototype._handleCometStrikeSeal = function (session, stepIndex) {
    if (!this.active || session !== this.sessionId) return;

    this.chargedCount = Math.min(TOTAL_STARS, this.chargedCount + 1);
    var isFinal = this.chargedCount >= TOTAL_STARS;

    this._updateHud();
    this._triggerSealTremor(isFinal);

    var sealPos = this._getSealCenter();

    if (!isFinal) {
      if (this.audio) {
        this.audio.playSealPulse(stepIndex);
      }
      if (this.sky) {
        this.sky.spawnBurstAt(sealPos.x, sealPos.y, 1.05);
      }
      // Subtle living cat reaction: quietly blinks or twitches her ear on every collected star!
      if (this.cat) {
        this.cat.reactToStar(stepIndex);
      }
      // Drop the next single star right after the wax-seal tremor settles
      this._scheduleNextStar(440, session);
      return;
    }

    // 5/5 Final star struck the wax seal -> grand luminosity bloom + happy cat meow + fireworks!
    if (this.dockEl) {
      this.dockEl.classList.add("is-unlocked");
    }
    if (this.sky) {
      this.sky.spawnBurstAt(sealPos.x, sealPos.y, 2.0);
      this.sky.launchCelebration();
    }
    if (this.audio) {
      this.audio.playUnlockChord();
      this.audio.playHappyMeow(0.28);
    }
    if (this.cat) {
      if (this.meowTimer) clearTimeout(this.meowTimer);
      this.meowTimer = setTimeout(function () {
        this.meowTimer = null;
        if (!this.active || session !== this.sessionId) return;
        if (this.cat) this.cat.celebrateMeow();
      }.bind(this), 260);
    }

    this.completeTimer = setTimeout(function () {
      if (!this.active || session !== this.sessionId) return;
      this.active = false;
      if (typeof this.onComplete === "function") {
        this.onComplete();
      }
    }.bind(this), 1480);
  };

  StarlightGameController.prototype._hideFirstHint = function () {
    if (this.hintTimer) {
      clearTimeout(this.hintTimer);
      this.hintTimer = null;
    }
    if (this.firstHintEl) {
      this.firstHintEl.classList.remove("is-visible");
    }
  };

  StarlightGameController.prototype.start = function () {
    this.stop();
    this.sessionId++;
    var session = this.sessionId;
    this.active = true;
    this.collectedCount = 0;
    this.chargedCount = 0;
    this.lastLaneIndex = -1;

    if (this.dockEl) {
      this.dockEl.classList.remove("is-unlocked", "is-seal-tremor", "is-seal-breaking");
    }

    this._updateHud();
    this._scheduleNextStar(340, session);

    // Zero-clutter delayed whisper: only fades in if a fast-clicking first-time user pauses before Star #1
    if (this.firstHintEl) {
      this.hintTimer = setTimeout(function () {
        if (!this.active || session !== this.sessionId || this.collectedCount > 0) return;
        this.firstHintEl.classList.add("is-visible");
      }.bind(this), 1350);
    }
  };

  StarlightGameController.prototype.stop = function () {
    this.active = false;
    this.sessionId++;
    this._stopFallLoop();
    this._clearActiveStarEl();
    this._hideFirstHint();

    if (this.spawnTimer) {
      clearTimeout(this.spawnTimer);
      this.spawnTimer = null;
    }
    if (this.tremorTimer) {
      clearTimeout(this.tremorTimer);
      this.tremorTimer = null;
    }
    if (this.meowTimer) {
      clearTimeout(this.meowTimer);
      this.meowTimer = null;
    }
    if (this.completeTimer) {
      clearTimeout(this.completeTimer);
      this.completeTimer = null;
    }
    if (this.sky && this.sky.clearComets) {
      this.sky.clearComets();
    }
    if (this.fieldEl) {
      this.fieldEl.innerHTML = "";
    }
  };

  global.StarlightGameController = StarlightGameController;
})(window);

/* ==========================================================================
   星光邮局 v1.0 — Living Black Cat Companion Controller
   Sub-pixel projects the 4K cat's blinking eyelid, twitching foreground ear,
   and celebratory meow sparkle onto the exact painted cat across all ratios.
   ========================================================================== */

(function (global) {
  "use strict";

  var BG_W = 3840;
  var BG_H = 2160;

  // Pixel-exact 4K normalized bounds from CatAnimatorAssets extraction
  var CAT_EAR_NORM = { left: 0.17604, top: 0.57222, width: 0.01589, height: 0.05046 };
  var CAT_EYE_NORM = { left: 0.20130, top: 0.59537, width: 0.01120, height: 0.01806 };
  var CAT_BODY_NORM = { left: 0.146, top: 0.562, width: 0.084, height: 0.256 };
  var CAT_HEAD_NORM = { left: 0.194, top: 0.584 };
  var CAT_MEOW_NORM = { left: 0.222, top: 0.556 };

  function StarlightCatController(options) {
    this.backdropImgEl = options.backdropImgEl;
    this.earEl = options.earEl;
    this.eyeEl = options.eyeEl;
    this.meowEl = options.meowEl;
    this.petBtnEl = options.petBtnEl || null;

    this.blinkTimer = null;
    this.earTimer = null;
    this.meowTimer = null;
    this.idleTimer = null;
    this.lastPetAt = 0;
    this.petCount = 0;
    this.reducedMotion = global.matchMedia
      ? global.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

    this._onResize = this.syncPosition.bind(this);
    global.addEventListener("resize", this._onResize, { passive: true });
    if (this.backdropImgEl) {
      this.backdropImgEl.addEventListener("load", this._onResize);
    }

    this.syncPosition();
    this._scheduleIdleBlink();
  }

  StarlightCatController.prototype._computeBackdropDrawRect = function () {
    var vw = Math.max(global.innerWidth || 1280, 320);
    var vh = Math.max(global.innerHeight || 720, 400);
    var aspect = vw / vh;
    var drawLeft, drawTop, drawW, drawH;

    if (aspect < 0.8 && this.backdropImgEl) {
      var rect = this.backdropImgEl.getBoundingClientRect();
      var boxW = rect.width > 0 ? rect.width : vw * 1.06;
      var boxH = rect.height > 0 ? rect.height : Math.max(vh * 0.28, boxW * (BG_H / BG_W));
      var scaleM = Math.max(boxW / BG_W, boxH / BG_H);
      drawW = BG_W * scaleM;
      drawH = BG_H * scaleM;
      drawLeft = (rect.width > 0 ? rect.left : (vw - boxW) * 0.5) + (boxW - drawW) * 0.5;
      drawTop = (rect.height > 0 ? rect.bottom : vh) - drawH;
    } else {
      var objY = aspect >= 16 / 9 ? 0.34 : 0.24;
      var scaleD = Math.max(vw / BG_W, vh / BG_H);
      drawW = BG_W * scaleD;
      drawH = BG_H * scaleD;
      drawLeft = (vw - drawW) * 0.5;
      drawTop = (vh - drawH) * objY;
    }

    return { left: drawLeft, top: drawTop, width: drawW, height: drawH };
  };

  StarlightCatController.prototype._applyBox = function (el, norm, drawRect) {
    if (!el) return;
    el.style.left = (drawRect.left + norm.left * drawRect.width).toFixed(2) + "px";
    el.style.top = (drawRect.top + norm.top * drawRect.height).toFixed(2) + "px";
    el.style.width = (norm.width * drawRect.width).toFixed(2) + "px";
    el.style.height = (norm.height * drawRect.height).toFixed(2) + "px";
  };

  StarlightCatController.prototype.syncPosition = function () {
    var drawRect = this._computeBackdropDrawRect();
    this._applyBox(this.earEl, CAT_EAR_NORM, drawRect);
    this._applyBox(this.eyeEl, CAT_EYE_NORM, drawRect);
    this._applyBox(this.petBtnEl, CAT_BODY_NORM, drawRect);

    if (this.meowEl) {
      this.meowEl.style.left = (drawRect.left + CAT_MEOW_NORM.left * drawRect.width).toFixed(2) + "px";
      this.meowEl.style.top = (drawRect.top + CAT_MEOW_NORM.top * drawRect.height).toFixed(2) + "px";
    }
  };

  StarlightCatController.prototype.blink = function (slowHappy) {
    if (!this.eyeEl) return;
    var cls = slowHappy ? "is-happy-blink" : "is-blinking";
    this.eyeEl.classList.remove("is-blinking", "is-happy-blink");
    void this.eyeEl.offsetWidth;
    this.eyeEl.classList.add(cls);

    if (this.blinkTimer) clearTimeout(this.blinkTimer);
    this.blinkTimer = setTimeout(function () {
      if (this.eyeEl) this.eyeEl.classList.remove("is-blinking", "is-happy-blink");
    }.bind(this), slowHappy ? 920 : 340);
  };

  StarlightCatController.prototype.twitchEar = function (lively) {
    if (!this.earEl || this.reducedMotion) return;
    var cls = lively ? "is-ear-joy" : "is-ear-twitch";
    this.earEl.classList.remove("is-ear-twitch", "is-ear-joy");
    void this.earEl.offsetWidth;
    this.earEl.classList.add(cls);

    if (this.earTimer) clearTimeout(this.earTimer);
    this.earTimer = setTimeout(function () {
      if (this.earEl) this.earEl.classList.remove("is-ear-twitch", "is-ear-joy");
    }.bind(this), lively ? 680 : 420);
  };

  StarlightCatController.prototype.reactToStar = function (stepZeroBased) {
    // Organic feline reactions on stars 1..4: quietly blink or twitch her ear!
    if (stepZeroBased === 0) {
      this.blink(false);
    } else if (stepZeroBased === 1) {
      this.twitchEar(false);
    } else if (stepZeroBased === 2) {
      this.blink(false);
      setTimeout(function () {
        this.twitchEar(false);
      }.bind(this), 220);
    } else {
      this.twitchEar(false);
      setTimeout(function () {
        this.blink(false);
      }.bind(this), 160);
    }
  };

  StarlightCatController.prototype._showBubble = function (text) {
    if (!this.meowEl) return;
    this.meowEl.textContent = text;
    this.meowEl.classList.remove("is-floating");
    this.meowEl.hidden = false;
    void this.meowEl.offsetWidth;
    this.meowEl.classList.add("is-floating");

    if (this.meowTimer) clearTimeout(this.meowTimer);
    this.meowTimer = setTimeout(function () {
      if (this.meowEl) {
        this.meowEl.classList.remove("is-floating");
        this.meowEl.hidden = true;
      }
    }.bind(this), 1350);
  };

  StarlightCatController.prototype.celebrateMeow = function () {
    // 5/5 joyful reaction: contented smiling blink + lively ear perk + floating "喵~" whisper!
    this.blink(true);
    this.twitchEar(true);
    this._showBubble("喵~");
  };

  StarlightCatController.prototype.petReact = function (audio, sky) {
    // Interactive windowsill petting Easter egg: alternating affectionate purr & cheerful meow!
    var now = Date.now();
    if (now - this.lastPetAt < 650) return false;
    this.lastPetAt = now;
    this.petCount += 1;

    var isPurr = this.petCount % 2 === 1;
    this.blink(true);
    this.twitchEar(true);
    this._showBubble(isPurr ? "呼噜~" : "喵~");

    if (audio) {
      if (isPurr && typeof audio.playCatPurr === "function") {
        audio.playCatPurr();
      } else if (typeof audio.playHappyMeow === "function") {
        audio.playHappyMeow(0);
      }
    }

    if (sky && typeof sky.spawnBurstAt === "function") {
      var drawRect = this._computeBackdropDrawRect();
      var sparkX = drawRect.left + CAT_HEAD_NORM.left * drawRect.width;
      var sparkY = drawRect.top + CAT_HEAD_NORM.top * drawRect.height;
      sky.spawnBurstAt(sparkX, sparkY, 0.72);
    }

    return true;
  };

  StarlightCatController.prototype._scheduleIdleBlink = function () {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    var delay = 5800 + Math.random() * 5200;
    this.idleTimer = setTimeout(function () {
      if (!document.hidden && this.eyeEl && !this.eyeEl.classList.contains("is-happy-blink")) {
        this.blink(false);
      }
      this._scheduleIdleBlink();
    }.bind(this), delay);
  };

  global.StarlightCatController = StarlightCatController;
})(window);

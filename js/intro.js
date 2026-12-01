/* ==========================================================================
   星光邮局 v1.0 — 5-Second "Witch Courier Delivery" Opening Choreography
   Four storyboard beats seamlessly landing right into the interactive Welcome:
     0.0–1.55s: Flying witch sweeps in from upper-right trailing golden stardust
     1.55–2.55s: Witch pauses beneath aligned crescent moon & drops glowing letter
     2.55–4.05s: Letter rotates & glides forward to center as sky softly focuses
     4.05–5.00s: Letter locks onto #welcome-envelope, CTA & copy reveal (endpoint = start!)
   ========================================================================== */

(function (global) {
  "use strict";

  // Exact normalized bounds of witch-courier.webp inside the 3840x2160 4K backdrop
  var BG_W = 3840;
  var BG_H = 2160;
  var WITCH_NORM = {
    left: 0.68932,
    top: 0.20556,
    width: 0.21771,
    height: 0.28194
  };

  // Normalized anchor points inside witch-courier.webp
  var BROOM_TAIL_NORM = { x: 0.96, y: 0.77 };
  var SATCHEL_NORM = { x: 0.54, y: 0.62 };

  var WITCH_GENERAL_LINES = [
    "呀，被你发现啦！愿你今晚做个甜甜的梦~",
    "唔……突然戳我会害羞的啦，把这份星光好运送给你！",
    "嘿嘿，别挠扫帚啦，差点把你的好运晃出来！",
    "今夜的风很温柔呢，愿你心里想念的人也正抬头看月亮。",
    "偷偷往你的窗台撒了一把星尘，明天一定会有好消息！",
    "跨越整片星海飞来，就是为了祝你平安顺遂、常常开心！",
    "慢一点也没关系呀，海边的灯塔和星光都会陪着你。",
    "呀！差点撞到弯月啦……祝你接下来的每一天都闪闪发光！",
    "我背包里装满了大家的牵挂，也悄悄替你留了一颗许愿星。",
    "连窗台的黑猫都在夸你呢，今晚要早点休息哦~",
    "嘘，刚才那颗流星，我替你许了个称心如意的愿望！",
    "无论去到哪座城市，抬头时星光邮局都会为你亮着灯。"
  ];

  var WITCH_SCENE_LINES = {
    compose: [
      "慢慢写呀，我骑着扫帚在月亮下等你封缄~",
      "写给重要的人的信，不管多长我都会稳稳送到！",
      "悄悄告诉你，点信纸顶端的星徽可以施法把信纸放大哦~",
      "想不到怎么开头的话，试试点一下左下角的魔女墨印吧~"
    ],
    letter: [
      "嘻嘻，这封信我可是护着火漆印一路飞过来的！",
      "读完如果心里暖暖的，也可以写一封回信交给我哦~"
    ],
    share: [
      "信封已经贴好星光邮票啦，快把专属链接发给 TA 吧！",
      "专属链接已经装进星光里啦，发给对方就能拆开它~"
    ]
  };

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function quadBezier(p0, p1, p2, t) {
    var inv = 1 - t;
    return inv * inv * p0 + 2 * inv * t * p1 + t * t * p2;
  }

  function StarlightIntroController(options) {
    this.stageEl = options.stageEl;
    this.backdropImgEl = options.backdropImgEl;
    this.witchEl = options.witchEl;
    this.interactBtnEl = options.interactBtnEl || null;
    this.bubbleEl = options.bubbleEl || null;
    this.bubbleTextEl = options.bubbleTextEl || null;
    this.getScene = options.getScene || null;
    this.introEnvelopeEl = options.introEnvelopeEl;
    this.welcomeEnvelopeEl = options.welcomeEnvelopeEl;
    this.skipBtnEl = options.skipBtnEl;
    this.sky = options.sky;
    this.audio = options.audio;
    this.onComplete = options.onComplete;

    this.playing = false;
    this.completed = false;
    this.rafId = null;
    this.startTs = 0;
    this.lastDustTime = 0;
    this.lastEnvTrailTime = 0;
    this.lastAmbientDustTs = 0;
    this.swooshFired = false;
    this.dropBurstFired = false;
    this.glideFired = false;
    this.landedFired = false;
    this.ambientRafId = null;

    this.lastInteractAt = 0;
    this.lastSpokenLine = "";
    this.blushTimer = null;
    this.wiggleTimer = null;
    this.bubbleTimer = null;
    this.bubbleHideTimer = null;

    this.reducedMotion = global.matchMedia
      ? global.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

    this.homeRect = null;
    this.targetRect = null;

    this._onResize = this._handleResize.bind(this);
    this._onTick = this._tick.bind(this);
    this._onAmbientTick = this._ambientTick.bind(this);

    global.addEventListener("resize", this._onResize, { passive: true });
    if (this.skipBtnEl) {
      this.skipBtnEl.addEventListener("click", this.skip.bind(this));
    }

    this.syncWitchHomeRect();
  }

  /**
   * Computes the exact rendered box of the 3840x2160 backdrop on screen
   * (honoring desktop object-fit:cover + object-position and mobile portrait bottom anchor)
   * so the independent 4K witch sprite aligns to the sub-pixel beside the crescent moon.
   */
  StarlightIntroController.prototype.computeWitchHomeRect = function () {
    var vw = Math.max(global.innerWidth || 1280, 320);
    var vh = Math.max(global.innerHeight || 720, 400);
    var aspect = vw / vh;
    var drawLeft, drawTop, drawW, drawH;

    if (aspect < 0.8 && this.backdropImgEl) {
      // Portrait mobile: backdrop-image is bottom-anchored width: 106% with object-position 50% 100%
      var rect = this.backdropImgEl.getBoundingClientRect();
      var boxW = rect.width > 0 ? rect.width : vw * 1.06;
      var boxH = rect.height > 0 ? rect.height : Math.max(vh * 0.28, boxW * (BG_H / BG_W));
      var scaleM = Math.max(boxW / BG_W, boxH / BG_H);
      drawW = BG_W * scaleM;
      drawH = BG_H * scaleM;
      drawLeft = (rect.width > 0 ? rect.left : (vw - boxW) * 0.5) + (boxW - drawW) * 0.5;
      drawTop = (rect.height > 0 ? rect.bottom : vh) - drawH;
    } else {
      // Landscape / Desktop: full-viewport object-fit: cover
      var objY = aspect >= 16 / 9 ? 0.34 : 0.24;
      var scaleD = Math.max(vw / BG_W, vh / BG_H);
      drawW = BG_W * scaleD;
      drawH = BG_H * scaleD;
      drawLeft = (vw - drawW) * 0.5;
      drawTop = (vh - drawH) * objY;
    }

    return {
      left: drawLeft + WITCH_NORM.left * drawW,
      top: drawTop + WITCH_NORM.top * drawH,
      width: WITCH_NORM.width * drawW,
      height: WITCH_NORM.height * drawH
    };
  };

  StarlightIntroController.prototype.syncWitchHomeRect = function () {
    this.homeRect = this.computeWitchHomeRect();
    if (!this.witchEl) return;
    this.witchEl.style.width = this.homeRect.width.toFixed(2) + "px";
    this.witchEl.style.height = this.homeRect.height.toFixed(2) + "px";

    if (!this.playing) {
      this.witchEl.style.left = this.homeRect.left.toFixed(2) + "px";
      this.witchEl.style.top = this.homeRect.top.toFixed(2) + "px";
      this.witchEl.style.transform = "translate3d(0, 0, 0) scale(1) rotate(0deg)";
      this.witchEl.style.opacity = "1";
    }

    if (this.interactBtnEl) {
      this.interactBtnEl.style.left = (this.homeRect.left + this.homeRect.width * 0.14).toFixed(2) + "px";
      this.interactBtnEl.style.top = (this.homeRect.top + this.homeRect.height * 0.05).toFixed(2) + "px";
      this.interactBtnEl.style.width = (this.homeRect.width * 0.76).toFixed(2) + "px";
      this.interactBtnEl.style.height = (this.homeRect.height * 0.86).toFixed(2) + "px";
    }

    if (this.bubbleEl && !this.bubbleEl.hidden) {
      this._positionSpeechBubble();
    }
  };

  StarlightIntroController.prototype._measureTargetEnvelopeRect = function () {
    if (this.welcomeEnvelopeEl) {
      var rect = this.welcomeEnvelopeEl.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 30) {
        return {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          cx: rect.left + rect.width * 0.5,
          cy: rect.top + rect.height * 0.5
        };
      }
    }
    var vw = global.innerWidth || 1280;
    var vh = global.innerHeight || 720;
    var fallbackW = Math.min(340, Math.max(240, vw * 0.22));
    var fallbackH = fallbackW * (523 / 854);
    return {
      left: (vw - fallbackW) * 0.5,
      top: vh * 0.34 - fallbackH * 0.5,
      width: fallbackW,
      height: fallbackH,
      cx: vw * 0.5,
      cy: vh * 0.34
    };
  };

  StarlightIntroController.prototype._handleResize = function () {
    this.syncWitchHomeRect();
    if (this.playing) {
      this.targetRect = this._measureTargetEnvelopeRect();
    }
  };

  StarlightIntroController.prototype._startAmbientDust = function () {
    if (this.reducedMotion || this.ambientRafId !== null) return;
    this.lastAmbientDustTs = 0;
    this.ambientRafId = global.requestAnimationFrame(this._onAmbientTick);
  };

  StarlightIntroController.prototype._stopAmbientDust = function () {
    if (this.ambientRafId !== null) {
      global.cancelAnimationFrame(this.ambientRafId);
      this.ambientRafId = null;
    }
  };

  StarlightIntroController.prototype._ambientTick = function (ts) {
    if (this.playing || this.reducedMotion) {
      this.ambientRafId = null;
      return;
    }
    if (!document.hidden && this.sky && this.sky.spawnBroomDust && this.witchEl) {
      if (!this.lastAmbientDustTs) this.lastAmbientDustTs = ts;
      if (ts - this.lastAmbientDustTs > 320) {
        this.lastAmbientDustTs = ts;
        var rect = this.witchEl.getBoundingClientRect();
        if (rect.width > 20) {
          var tailX = rect.left + rect.width * BROOM_TAIL_NORM.x;
          var tailY = rect.top + rect.height * BROOM_TAIL_NORM.y;
          this.sky.spawnBroomDust(tailX, tailY, 26, 4, true);
        }
      }
    }
    this.ambientRafId = global.requestAnimationFrame(this._onAmbientTick);
  };

  StarlightIntroController.prototype.start = function () {
    this._stopAnimationOnly();
    this._stopAmbientDust();
    this.hideWitchBubble(true);
    this.syncWitchHomeRect();

    if (this.reducedMotion) {
      this.skip();
      return;
    }

    this.playing = true;
    this.completed = false;
    this.startTs = 0;
    this.lastDustTime = 0;
    this.lastEnvTrailTime = 0;
    this.swooshFired = false;
    this.dropBurstFired = false;
    this.glideFired = false;
    this.landedFired = false;

    if (this.stageEl) {
      this.stageEl.classList.remove("is-intro-focused", "is-intro-revealing");
      this.stageEl.classList.add("is-intro-playing");
    }
    if (this.witchEl) {
      this.witchEl.classList.remove("is-hovering");
      this.witchEl.style.opacity = "0";
    }
    if (this.introEnvelopeEl) {
      this.introEnvelopeEl.hidden = true;
      this.introEnvelopeEl.style.opacity = "0";
    }
    if (this.skipBtnEl) {
      this.skipBtnEl.hidden = false;
    }

    // Measure welcome envelope slot on next layout frame to ensure pixel-exact landing
    global.requestAnimationFrame(function () {
      if (!this.playing) return;
      this.syncWitchHomeRect();
      this.targetRect = this._measureTargetEnvelopeRect();
      if (this.introEnvelopeEl) {
        this.introEnvelopeEl.style.width = this.targetRect.width.toFixed(2) + "px";
        this.introEnvelopeEl.style.height = this.targetRect.height.toFixed(2) + "px";
      }
      this.rafId = global.requestAnimationFrame(this._onTick);
    }.bind(this));
  };

  StarlightIntroController.prototype._tick = function (ts) {
    if (!this.playing) return;
    if (!this.startTs) this.startTs = ts;
    var sec = (ts - this.startTs) / 1000;

    var vw = Math.max(global.innerWidth || 1280, 320);
    var vh = Math.max(global.innerHeight || 720, 400);
    var hr = this.homeRect || this.computeWitchHomeRect();
    var tr = this.targetRect || this._measureTargetEnvelopeRect();

    // ------------------------------------------------------------------
    // Beat 1 (0.00s – 1.55s): Flying witch sweeps in from upper-right distance
    // trailing a luminous golden stardust arc into her exact moonlit spot
    // ------------------------------------------------------------------
    if (sec <= 1.55) {
      if (!this.swooshFired && sec >= 0.06) {
        this.swooshFired = true;
        if (this.audio && typeof this.audio.playBroomSwoosh === "function") {
          this.audio.playBroomSwoosh();
        }
      }
      var u = Math.min(1, sec / 1.55);
      var eu = easeOutCubic(u);

      var startLeft = vw + hr.width * 0.45;
      var startTop = Math.max(-hr.height * 0.3, hr.top - vh * 0.16);
      var ctrlLeft = lerp(startLeft, hr.left, 0.48);
      var ctrlTop = hr.top - vh * 0.11;

      var curLeft = quadBezier(startLeft, ctrlLeft, hr.left, eu);
      var curTop = quadBezier(startTop, ctrlTop, hr.top, eu);
      var curScale = lerp(0.36, 1.0, easeOutQuart(u));

      // Graceful broom dive -> gentle upward brake near arrival -> settled level
      var curRot;
      if (u < 0.72) {
        curRot = lerp(-10.5, 3.2, easeInOutCubic(u / 0.72));
      } else {
        curRot = lerp(3.2, 0, easeOutCubic((u - 0.72) / 0.28));
      }

      var wAlpha = Math.min(1, sec / 0.22);
      if (this.witchEl) {
        this.witchEl.style.left = curLeft.toFixed(2) + "px";
        this.witchEl.style.top = curTop.toFixed(2) + "px";
        this.witchEl.style.transform =
          "translate3d(0, 0, 0) scale(" + curScale.toFixed(4) + ") rotate(" + curRot.toFixed(2) + "deg)";
        this.witchEl.style.opacity = wAlpha.toFixed(3);
      }

      // Emit golden broomstick stardust ribbon continuously along flight arc
      if (sec - this.lastDustTime >= 0.022 && sec > 0.05 && this.sky && this.sky.spawnBroomDust) {
        this.lastDustTime = sec;
        var tailX = curLeft + hr.width * 0.5 + (BROOM_TAIL_NORM.x - 0.5) * hr.width * curScale;
        var tailY = curTop + hr.height * 0.5 + (BROOM_TAIL_NORM.y - 0.5) * hr.height * curScale;
        this.sky.spawnBroomDust(tailX, tailY, 88, 12, false);
      }
    } else {
      // Witch locked cleanly at homeRect and transitions into subtle wind hover
      if (this.witchEl && !this.witchEl.classList.contains("is-hovering")) {
        this.witchEl.style.left = hr.left.toFixed(2) + "px";
        this.witchEl.style.top = hr.top.toFixed(2) + "px";
        this.witchEl.style.transform = "translate3d(0, 0, 0) scale(1) rotate(0deg)";
        this.witchEl.style.opacity = "1";
        this.witchEl.classList.add("is-hovering");
      }
    }

    // ------------------------------------------------------------------
    // Beat 2 (1.55s – 2.55s): Glowing letter released from witch's satchel & drifts down
    // ------------------------------------------------------------------
    var satchelX = hr.left + hr.width * SATCHEL_NORM.x;
    var satchelY = hr.top + hr.height * SATCHEL_NORM.y;
    var isPortrait = vw / vh < 0.85;
    var midX = isPortrait ? tr.cx + vw * 0.14 : lerp(satchelX, tr.cx, 0.52);
    var midY = isPortrait ? Math.min(tr.cy + vh * 0.08, satchelY - vh * 0.08) : Math.max(satchelY + vh * 0.11, tr.cy + vh * 0.04);

    if (sec >= 1.55 && sec < 2.55) {
      if (!this.dropBurstFired) {
        this.dropBurstFired = true;
        if (this.audio && typeof this.audio.playEnvelopeDrop === "function") {
          this.audio.playEnvelopeDrop();
        }
        if (this.sky) {
          this.sky.spawnBurstAt(satchelX, satchelY, 1.15);
          this.sky.spawnMeteor(true);
        }
        if (this.introEnvelopeEl) {
          this.introEnvelopeEl.hidden = false;
        }
      }

      var p2 = Math.min(1, (sec - 1.55) / 1.0);
      var ep2 = easeInOutCubic(p2);

      // Gentle falling-leaf parabola with slight horizontal sway
      var dropCtrlX = lerp(satchelX, midX, 0.35);
      var dropCtrlY = Math.min(satchelY, midY) - vh * 0.045;
      var envX = quadBezier(satchelX, dropCtrlX, midX, ep2) + Math.sin(p2 * Math.PI * 1.4) * 14;
      var envY = quadBezier(satchelY, dropCtrlY, midY, ep2);
      var envScale = lerp(0.14, 0.36, easeOutCubic(p2));
      var envRotZ = lerp(-24, 10, ep2);
      var envRotY = lerp(-28, -16, ep2);
      var envAlpha = Math.min(1, p2 / 0.18);

      if (this.introEnvelopeEl) {
        this.introEnvelopeEl.style.left = envX.toFixed(2) + "px";
        this.introEnvelopeEl.style.top = envY.toFixed(2) + "px";
        this.introEnvelopeEl.style.opacity = envAlpha.toFixed(3);
        this.introEnvelopeEl.style.transform =
          "translate3d(-50%, -50%, 0) perspective(900px) scale(" + envScale.toFixed(4) +
          ") rotateZ(" + envRotZ.toFixed(2) + "deg) rotateY(" + envRotY.toFixed(2) + "deg) rotateX(12deg)";
      }

      if (sec - this.lastEnvTrailTime >= 0.055 && this.sky && this.sky.spawnFallTrail) {
        this.lastEnvTrailTime = sec;
        this.sky.spawnFallTrail(envX, envY);
      }
    }

    // ------------------------------------------------------------------
    // Beat 3 (2.55s – 4.05s): Envelope rotates smoothly forward to center & sky focuses
    // ------------------------------------------------------------------
    if (sec >= 2.55 && sec < 4.05) {
      if (!this.glideFired) {
        this.glideFired = true;
        if (this.audio && typeof this.audio.playEnvelopeGlide === "function") {
          this.audio.playEnvelopeGlide();
        }
      }
      if (this.stageEl && !this.stageEl.classList.contains("is-intro-focused")) {
        this.stageEl.classList.add("is-intro-focused");
      }

      var p3 = Math.min(1, (sec - 2.55) / 1.5);
      var ep3 = easeOutQuart(p3);

      var zoomCtrlX = lerp(midX, tr.cx, 0.45);
      var zoomCtrlY = Math.min(midY, tr.cy) - vh * 0.04;
      var zX = quadBezier(midX, zoomCtrlX, tr.cx, ep3);
      var zY = quadBezier(midY, zoomCtrlY, tr.cy, ep3);
      var zScale = lerp(0.36, 1.0, ep3);
      var zRotZ = lerp(10, -0.8, ep3);
      var zRotY = lerp(-16, 0, easeOutCubic(p3));
      var zRotX = lerp(12, 0, easeOutCubic(p3));

      if (this.introEnvelopeEl) {
        this.introEnvelopeEl.hidden = false;
        this.introEnvelopeEl.style.left = zX.toFixed(2) + "px";
        this.introEnvelopeEl.style.top = zY.toFixed(2) + "px";
        this.introEnvelopeEl.style.opacity = "1";
        this.introEnvelopeEl.style.transform =
          "translate3d(-50%, -50%, 0) perspective(900px) scale(" + zScale.toFixed(4) +
          ") rotateZ(" + zRotZ.toFixed(2) + "deg) rotateY(" + zRotY.toFixed(2) + "deg) rotateX(" + zRotX.toFixed(2) + "deg)";
      }

      if (sec - this.lastEnvTrailTime >= 0.075 && p3 < 0.82 && this.sky && this.sky.spawnFallTrail) {
        this.lastEnvTrailTime = sec;
        this.sky.spawnFallTrail(zX, zY);
      }
    }

    // ------------------------------------------------------------------
    // Beat 4 (4.05s – 5.00s): Pixel-exact lock onto #welcome-envelope -> reveal interactive UI
    // ------------------------------------------------------------------
    if (sec >= 4.05 && !this.landedFired) {
      this.landedFired = true;
      if (this.audio && typeof this.audio.playEnvelopeLand === "function") {
        this.audio.playEnvelopeLand();
      }
      if (this.introEnvelopeEl) {
        this.introEnvelopeEl.hidden = true;
        this.introEnvelopeEl.style.opacity = "0";
      }
      if (this.stageEl) {
        this.stageEl.classList.add("is-intro-revealing");
      }
      if (this.sky) {
        var sealX = tr.left + tr.width * 0.49;
        var sealY = tr.top + tr.height * 0.56;
        this.sky.spawnBurstAt(sealX, sealY, 1.0);
      }
      if (this.skipBtnEl) {
        this.skipBtnEl.hidden = true;
      }
    }

    if (sec >= 5.0) {
      this._finish();
      return;
    }

    this.rafId = global.requestAnimationFrame(this._onTick);
  };

  StarlightIntroController.prototype._stopAnimationOnly = function () {
    this.playing = false;
    if (this.rafId !== null) {
      global.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  };

  StarlightIntroController.prototype._finish = function () {
    this._stopAnimationOnly();
    this.completed = true;
    this.syncWitchHomeRect();

    if (this.witchEl) {
      this.witchEl.classList.add("is-hovering");
    }
    if (this.introEnvelopeEl) {
      this.introEnvelopeEl.hidden = true;
      this.introEnvelopeEl.style.opacity = "0";
    }
    if (this.skipBtnEl) {
      this.skipBtnEl.hidden = true;
    }
    if (this.stageEl) {
      this.stageEl.classList.remove("is-intro-playing", "is-intro-focused", "is-intro-revealing");
    }

    this._startAmbientDust();

    if (this.audio && typeof this.audio.beginAmbientNow === "function") {
      this.audio.beginAmbientNow(1.6);
    }

    if (typeof this.onComplete === "function") {
      this.onComplete();
    }
  };

  StarlightIntroController.prototype.skip = function () {
    if (this.completed && !this.playing) return;
    this._finish();
  };

  StarlightIntroController.prototype.replay = function () {
    this.start();
  };

  StarlightIntroController.prototype._pickWitchLine = function () {
    var scene = typeof this.getScene === "function" ? this.getScene() : "welcome";
    var scenePool = WITCH_SCENE_LINES[scene];
    var pool = (scenePool && scenePool.length && Math.random() < 0.45)
      ? scenePool
      : WITCH_GENERAL_LINES;

    var line = pool[Math.floor(Math.random() * pool.length)];
    if (line === this.lastSpokenLine && pool.length > 1) {
      var filtered = pool.filter(function (item) {
        return item !== this.lastSpokenLine;
      }.bind(this));
      line = filtered[Math.floor(Math.random() * filtered.length)];
    }
    this.lastSpokenLine = line;
    return line;
  };

  StarlightIntroController.prototype._positionSpeechBubble = function () {
    if (!this.bubbleEl) return;
    var vw = Math.max(global.innerWidth || 1280, 320);
    var vh = Math.max(global.innerHeight || 720, 400);
    var rect = this.witchEl ? this.witchEl.getBoundingClientRect() : null;
    if (!rect || rect.width < 20) {
      rect = this.homeRect || this.computeWitchHomeRect();
    }

    var faceX = rect.left + rect.width * 0.30;
    var faceY = rect.top + rect.height * 0.03;
    var bw = this.bubbleEl.offsetWidth || Math.min(256, vw - 32);
    var bh = this.bubbleEl.offsetHeight || 52;

    var minCenter = 16 + bw * 0.5;
    var maxCenter = vw - 16 - bw * 0.5;
    var centerX = Math.max(minCenter, Math.min(maxCenter, faceX));
    var bubbleLeft = centerX - bw * 0.5;
    var tailPct = Math.max(16, Math.min(84, ((faceX - bubbleLeft) / Math.max(bw, 1)) * 100));

    var anchorY = Math.max(bh + 76, Math.min(vh - 24, faceY - 8));

    this.bubbleEl.style.left = centerX.toFixed(1) + "px";
    this.bubbleEl.style.top = anchorY.toFixed(1) + "px";
    this.bubbleEl.style.setProperty("--bubble-tx", "-50%");
    this.bubbleEl.style.setProperty("--bubble-tail-x", tailPct.toFixed(1) + "%");
  };

  StarlightIntroController.prototype.hideWitchBubble = function (immediate) {
    if (this.bubbleTimer) {
      clearTimeout(this.bubbleTimer);
      this.bubbleTimer = null;
    }
    if (this.bubbleHideTimer) {
      clearTimeout(this.bubbleHideTimer);
      this.bubbleHideTimer = null;
    }
    if (this.bubbleEl) {
      this.bubbleEl.classList.remove("is-visible");
      if (immediate) {
        this.bubbleEl.hidden = true;
      } else {
        this.bubbleHideTimer = setTimeout(function () {
          if (this.bubbleEl && !this.bubbleEl.classList.contains("is-visible")) {
            this.bubbleEl.hidden = true;
          }
          this.bubbleHideTimer = null;
        }.bind(this), 280);
      }
    }
  };

  StarlightIntroController.prototype.celebrateSealDust = function () {
    // Gentle celebratory broomstick hop + golden stardust puff when a letter is wax-sealed
    if (this.playing || !this.witchEl) return;
    if (!this.reducedMotion) {
      this.witchEl.classList.remove("is-shy-wiggle");
      void this.witchEl.offsetWidth;
      this.witchEl.classList.add("is-shy-wiggle");
      if (this.wiggleTimer) clearTimeout(this.wiggleTimer);
      this.wiggleTimer = setTimeout(function () {
        if (this.witchEl) this.witchEl.classList.remove("is-shy-wiggle");
        this.wiggleTimer = null;
      }.bind(this), 580);
    }
    if (this.sky) {
      var rect = this.witchEl.getBoundingClientRect();
      if (rect.width > 20) {
        var tailX = rect.left + rect.width * BROOM_TAIL_NORM.x;
        var tailY = rect.top + rect.height * BROOM_TAIL_NORM.y;
        if (typeof this.sky.spawnBroomDust === "function") {
          this.sky.spawnBroomDust(tailX, tailY, 105, -14, false);
        }
        if (typeof this.sky.spawnBurstAt === "function") {
          this.sky.spawnBurstAt(tailX, tailY, 0.85);
        }
      }
    }
  };

  StarlightIntroController.prototype.interactWitch = function () {
    if (this.playing) return false;
    var now = Date.now();
    if (now - this.lastInteractAt < 520) return false;
    this.lastInteractAt = now;

    // 1. Hand-painted Ghibli cheek blush + playful shy broomstick wiggle
    if (this.witchEl) {
      this.witchEl.classList.add("is-blushing");
      if (this.blushTimer) clearTimeout(this.blushTimer);
      this.blushTimer = setTimeout(function () {
        if (this.witchEl) this.witchEl.classList.remove("is-blushing");
        this.blushTimer = null;
      }.bind(this), 3100);

      if (!this.reducedMotion) {
        this.witchEl.classList.remove("is-shy-wiggle");
        void this.witchEl.offsetWidth;
        this.witchEl.classList.add("is-shy-wiggle");
        if (this.wiggleTimer) clearTimeout(this.wiggleTimer);
        this.wiggleTimer = setTimeout(function () {
          if (this.witchEl) this.witchEl.classList.remove("is-shy-wiggle");
          this.wiggleTimer = null;
        }.bind(this), 580);
      }
    }

    // 2. Cheerful witch chime sound
    if (this.audio && typeof this.audio.playWitchBlushChime === "function") {
      this.audio.playWitchBlushChime();
    }

    // 3. Golden stardust puff from broomstick tail
    if (this.sky && this.witchEl) {
      var rect = this.witchEl.getBoundingClientRect();
      if (rect.width > 20) {
        var tailX = rect.left + rect.width * BROOM_TAIL_NORM.x;
        var tailY = rect.top + rect.height * BROOM_TAIL_NORM.y;
        if (typeof this.sky.spawnBroomDust === "function") {
          this.sky.spawnBroomDust(tailX, tailY, 92, -16, false);
        }
        if (typeof this.sky.spawnBurstAt === "function") {
          this.sky.spawnBurstAt(tailX, tailY, 0.72);
        }
      }
    }

    // 4. Random non-repeating scene-aware blessing speech bubble
    if (this.bubbleEl && this.bubbleTextEl) {
      if (this.bubbleTimer) {
        clearTimeout(this.bubbleTimer);
        this.bubbleTimer = null;
      }
      if (this.bubbleHideTimer) {
        clearTimeout(this.bubbleHideTimer);
        this.bubbleHideTimer = null;
      }
      this.bubbleTextEl.textContent = this._pickWitchLine();
      this.bubbleEl.classList.remove("is-visible");
      this.bubbleEl.hidden = false;
      this._positionSpeechBubble();
      global.requestAnimationFrame(function () {
        if (this.bubbleEl) {
          this._positionSpeechBubble();
          this.bubbleEl.classList.add("is-visible");
        }
      }.bind(this));

      this.bubbleTimer = setTimeout(function () {
        this.hideWitchBubble(false);
      }.bind(this), 3600);
    }

    return true;
  };

  global.StarlightIntroController = StarlightIntroController;
})(window);

/* ==========================================================================
   星光邮局 v1.0 — Living Night Sky Canvas
   Painterly twinkling stars, golden shooting stars, and delicate distant
   festival fireworks calibrated to the Ghibli midnight illustration.
   ========================================================================== */

(function (global) {
  "use strict";

  var FIREWORK_PALETTES = [
    ["#fff6d6", "#f5d47a", "#e8a855"], // Champagne gold
    ["#fff0e4", "#ffc4ad", "#f09986"], // Warm peach blossom
    ["#eef5ff", "#cfe1ff", "#f6d98a"], // Moonlight pearl & gold
    ["#fff4cc", "#ffd27d", "#f59d6e"]  // Lantern amber
  ];

  var STAR_COLORS = [
    [255, 248, 232],
    [245, 214, 134],
    [212, 228, 255],
    [255, 236, 194]
  ];

  var THEME_FX = {
    midnight: {
      burstPalette: ["#fff6d6", "#f5d47a", "#e8a855"],
      ripple: "#ffe6a3",
      cometStroke: "255, 234, 168",
      cometGlow: "248, 214, 124",
      dust: ["#fff8df", "#f7d67e", "#ffe8a6", "#f2b963"]
    },
    dawn: {
      burstPalette: ["#fff2f8", "#ffc2dc", "#ff96c2"],
      ripple: "#ffafd2",
      cometStroke: "255, 194, 222",
      cometGlow: "255, 138, 190",
      dust: ["#fff2f8", "#ffc8e0", "#ff9cc6", "#ffd6ea"]
    },
    aurora: {
      burstPalette: ["#effff7", "#9ef2c8", "#74d4e6"],
      ripple: "#a2f4cc",
      cometStroke: "162, 244, 206",
      cometGlow: "122, 232, 196",
      dust: ["#f0fff8", "#a8f5ce", "#7ce2e8", "#d8ffe8"]
    }
  };

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function StarlightSkyController(canvas, fxCanvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext("2d") : null;
    this.fxCanvas = fxCanvas || null;
    this.fxCtx = fxCanvas ? fxCanvas.getContext("2d") : null;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.isPortrait = false;
    this.reducedMotion = global.matchMedia
      ? global.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false;

    this.theme = "midnight";
    this.audio = null;
    this.stars = [];
    this.fireflies = [];
    this.meteors = [];
    this.rockets = [];
    this.sparks = [];
    this.fxSparks = [];
    this.reflections = [];
    this.comets = [];
    this.ripples = [];

    this.running = false;
    this.rafId = null;
    this.lastTime = 0;
    this.nextMeteorIn = 0.55;
    this.nextFireworkIn = 0.85;
    this.elapsed = 0;

    if (!this.ctx) return;

    this._onResize = this.resize.bind(this);
    this._onVisibility = this._handleVisibility.bind(this);
    this._tick = this._loop.bind(this);

    this.resize();
    global.addEventListener("resize", this._onResize, { passive: true });
    document.addEventListener("visibilitychange", this._onVisibility);

    if (global.matchMedia) {
      var mq = global.matchMedia("(prefers-reduced-motion: reduce)");
      if (mq.addEventListener) {
        mq.addEventListener("change", function (e) {
          this.reducedMotion = e.matches;
          if (this.reducedMotion) {
            this.stop();
            this.renderStaticFrame();
          } else {
            this.start();
          }
        }.bind(this));
      }
    }

    if (this.reducedMotion) {
      this.renderStaticFrame();
    } else {
      this.start();
    }
  }

  StarlightSkyController.prototype.resize = function () {
    this.width = Math.max(global.innerWidth || 320, 320);
    this.height = Math.max(global.innerHeight || 480, 400);
    var rawDpr = Math.min(global.devicePixelRatio || 1, 2.5);
    // Keep backing canvas crisp on 4K while safely capped at 4096px GPU texture size
    var maxScale = Math.min(4096 / this.width, 4096 / this.height);
    this.dpr = Math.max(1, Math.min(rawDpr, maxScale));
    this.isPortrait = this.width / this.height < 0.85;
    this.viewScale = Math.max(1, Math.min(this.width / 1440, 1.75));

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = this.width + "px";
    this.canvas.style.height = this.height + "px";
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (this.fxCanvas && this.fxCtx) {
      this.fxCanvas.width = Math.round(this.width * this.dpr);
      this.fxCanvas.height = Math.round(this.height * this.dpr);
      this.fxCanvas.style.width = this.width + "px";
      this.fxCanvas.style.height = this.height + "px";
      this.fxCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    this._seedStars();
    this._seedSeasonalParticles();

    if (this.reducedMotion) {
      this.renderStaticFrame();
    }
  };

  StarlightSkyController.prototype.setAudio = function (audio) {
    this.audio = audio || null;
  };

  StarlightSkyController.prototype.setTheme = function (themeName) {
    var next = THEME_FX[themeName] ? themeName : "midnight";
    if (this.theme === next) return;
    this.theme = next;
    // Clear previous season's transient ambient projectiles so transitions feel clean
    this.meteors = [];
    this.rockets = [];
    this.reflections = [];
    this._seedSeasonalParticles();
    if (this.reducedMotion) {
      this.renderStaticFrame();
    }
  };

  StarlightSkyController.prototype._getFx = function () {
    return THEME_FX[this.theme] || THEME_FX.midnight;
  };

  StarlightSkyController.prototype._seedSeasonalParticles = function () {
    var vs = Math.sqrt(this.viewScale || 1);
    var count = this.isPortrait ? 24 : 38;
    this.fireflies = [];
    for (var i = 0; i < count; i++) {
      this.fireflies.push({
        x: Math.random() * this.width,
        y: rand(this.height * 0.08, this.height * (this.isPortrait ? 0.72 : 0.82)),
        r: rand(1.4, 2.9) * vs,
        vx: rand(-10, 10) * vs,
        vy: rand(-14, -4) * vs,
        swayAmp: rand(10, 24) * vs,
        swayFreq: rand(0.6, 1.4),
        phase: rand(0, Math.PI * 2),
        pulseSpeed: rand(1.2, 2.6),
        baseAlpha: rand(0.32, 0.78)
      });
    }
  };

  StarlightSkyController.prototype._isInsidePaintedForeground = function (nx, ny) {
    if (this.isPortrait) {
      // Portrait mode keeps the painted panorama along the lower ~34%
      return ny > 0.72;
    }
    // Desktop: avoid placing stars over the left cottage/roof & lower sea/town
    if (nx < 0.26 && ny > 0.32) return true;
    if (ny > 0.74) return true;
    if (nx > 0.56 && ny > 0.62) return true;
    return false;
  };

  StarlightSkyController.prototype._seedStars = function () {
    var count = this.isPortrait ? 78 : 105;
    this.stars = [];
    var attempts = 0;

    while (this.stars.length < count && attempts < count * 5) {
      attempts++;
      var nx = Math.random();
      // Slightly denser toward the upper sky
      var ny = Math.pow(Math.random(), 1.25) * (this.isPortrait ? 0.74 : 0.76);
      if (this._isInsidePaintedForeground(nx, ny)) continue;

      var tier = Math.random();
      var vs = this.viewScale || 1;
      var radius = (tier > 0.9 ? rand(1.7, 2.35) : tier > 0.65 ? rand(1.1, 1.65) : rand(0.55, 1.05)) * Math.sqrt(vs);
      var cross = tier > 0.91;

      this.stars.push({
        x: nx * this.width,
        y: ny * this.height,
        r: radius,
        cross: cross,
        color: pick(STAR_COLORS),
        baseAlpha: rand(0.28, 0.78),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.75, 2.1)
      });
    }
  };

  StarlightSkyController.prototype.spawnMeteor = function (forceProminent) {
    var w = this.width;
    var h = this.height;

    // Gentle diagonal arcs across the upper sky
    var rightToLeft = Math.random() < 0.72;
    var startX = rightToLeft ? rand(w * 0.28, w * 0.88) : rand(w * 0.08, w * 0.52);
    var startY = rand(h * 0.04, h * (this.isPortrait ? 0.28 : 0.34));

    var angle = rightToLeft ? rand(2.58, 2.86) : rand(0.28, 0.56); // ~16°–32° downward slant
    var vs = this.viewScale || 1;
    var speed = rand(380, 560) * vs;

    this.meteors.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      length: (forceProminent ? rand(135, 185) : rand(88, 155)) * vs,
      life: 0,
      maxLife: rand(0.78, 1.18),
      thickness: (forceProminent ? 1.85 : rand(1.15, 1.65)) * Math.sqrt(vs),
      dustTimer: 0
    });
  };

  StarlightSkyController.prototype.spawnFirework = function (customTarget) {
    var w = this.width;
    var h = this.height;
    var targetX;
    var targetY;
    var launchY;
    var scale;
    var overSea = false;
    var celebration = Boolean(customTarget && customTarget.celebration);

    if (customTarget && typeof customTarget.x === "number" && typeof customTarget.y === "number") {
      targetX = customTarget.x;
      targetY = customTarget.y;
      launchY = customTarget.launchY || h * 0.84;
      scale = customTarget.scale || 1;
      overSea = Boolean(customTarget.overSea);
    } else if (this.isPortrait) {
      // Portrait mobile: keep center clear — bloom above distant town or upper sky edges
      var slot = Math.random();
      if (slot < 0.55) {
        targetX = rand(w * 0.58, w * 0.86);
        targetY = rand(h * 0.62, h * 0.72);
        launchY = h * 0.86;
        scale = rand(0.55, 0.72);
        overSea = true;
      } else {
        targetX = Math.random() < 0.5 ? rand(w * 0.14, w * 0.28) : rand(w * 0.72, w * 0.88);
        targetY = rand(h * 0.14, h * 0.26);
        launchY = targetY + rand(70, 110);
        scale = rand(0.52, 0.68);
      }
    } else {
      // Desktop: mostly bloom delicately above the distant coastal town on the lower-right horizon,
      // plus occasional softer high-left balance above the cottage sky
      if (Math.random() < 0.76) {
        targetX = rand(w * 0.58, w * 0.88);
        targetY = rand(h * 0.44, h * 0.64);
        launchY = h * 0.82;
        scale = rand(0.68, 0.95) * Math.sqrt(this.viewScale || 1);
        overSea = true;
      } else {
        targetX = rand(w * 0.16, w * 0.34);
        targetY = rand(h * 0.14, h * 0.30);
        launchY = h * 0.48;
        scale = rand(0.56, 0.76) * Math.sqrt(this.viewScale || 1);
      }
    }

    var duration = rand(0.58, 0.82);
    this.rockets.push({
      x: targetX + rand(-18, 18),
      y: launchY,
      startX: targetX + rand(-18, 18),
      startY: launchY,
      targetX: targetX,
      targetY: targetY,
      life: 0,
      duration: duration,
      palette: pick(FIREWORK_PALETTES),
      scale: scale,
      overSea: overSea,
      celebration: celebration,
      trail: []
    });

    if (celebration && this.audio && typeof this.audio.playFireworkLaunch === "function") {
      this.audio.playFireworkLaunch();
    }
  };

  StarlightSkyController.prototype._detonateRocket = function (rocket) {
    if (rocket.celebration && this.audio && typeof this.audio.playFireworkBloom === "function") {
      this.audio.playFireworkBloom(rocket.scale);
    }
    var count = Math.round(rand(26, 38) * (0.75 + rocket.scale * 0.35));
    var palette = rocket.palette;
    var baseSpeed = rand(62, 92) * rocket.scale;

    for (var i = 0; i < count; i++) {
      var angle = (Math.PI * 2 * i) / count + rand(-0.12, 0.12);
      var speed = baseSpeed * rand(0.45, 1.08);
      this.sparks.push({
        x: rocket.targetX,
        y: rocket.targetY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: pick(palette),
        size: rand(1.1, 2.0) * Math.min(1, rocket.scale + 0.15),
        life: 0,
        maxLife: rand(1.15, 1.85),
        drag: rand(0.952, 0.968),
        gravity: rand(20, 32),
        twinkle: Math.random() < 0.55,
        trail: []
      });
    }

    // Soft core flash
    this.reflections.push({
      x: rocket.targetX,
      y: rocket.targetY,
      radius: 42 * rocket.scale,
      color: palette[0],
      life: 0,
      maxLife: 0.45,
      isWater: false
    });

    // Subtle shimmer reflection on the distant sea below coastal fireworks
    if (rocket.overSea) {
      this.reflections.push({
        x: rocket.targetX,
        y: this.height * (this.isPortrait ? 0.93 : 0.91),
        radius: 64 * rocket.scale,
        color: palette[1],
        life: 0,
        maxLife: 1.45,
        isWater: true
      });
    }
  };

  StarlightSkyController.prototype.spawnBurstAt = function (x, y, intensity) {
    if (this.reducedMotion) return;
    var power = intensity || 1;
    var fx = this._getFx();
    var palette = fx.burstPalette;
    var count = Math.round(18 * power);
    var targetSparks = this.fxCtx ? this.fxSparks : this.sparks;
    for (var i = 0; i < count; i++) {
      var angle = (Math.PI * 2 * i) / count + rand(-0.22, 0.22);
      var speed = rand(42, 112) * Math.sqrt(power);
      targetSparks.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: pick(palette),
        size: rand(1.2, 2.2),
        life: 0,
        maxLife: rand(0.55, 0.98),
        drag: 0.94,
        gravity: 16,
        twinkle: true,
        trail: []
      });
    }
    this.ripples.push({
      x: x,
      y: y,
      maxRadius: 46 * power,
      color: fx.ripple,
      life: 0,
      maxLife: 0.5
    });
  };

  StarlightSkyController.prototype.spawnMagicSheetSpell = function (crestX, crestY, sheetRect, isGrowing, paper) {
    if (this.reducedMotion) return;
    var targetSparks = this.fxCtx ? this.fxSparks : this.sparks;

    var palettes = {
      vintage: {
        sparks: ["#fff7d6", "#ffdc78", "#f3b744", "#d9f094"],
        ripple: "rgba(255, 218, 118, 0.72)"
      },
      sakura: {
        sparks: ["#fff2f7", "#ffc2d8", "#f79ec0", "#ffe4be"],
        ripple: "rgba(255, 184, 212, 0.72)"
      },
      snow: {
        sparks: ["#ffffff", "#d8eeff", "#9cc8f4", "#e8f6ff"],
        ripple: "rgba(176, 218, 255, 0.76)"
      }
    };
    var style = palettes[paper] || palettes.vintage;

    // 1. Magic crest pulse rings (expanding outward on grow, gathering inward on shrink)
    if (isGrowing) {
      this.ripples.push({
        x: crestX,
        y: crestY,
        maxRadius: 36,
        color: style.ripple,
        life: 0,
        maxLife: 0.44,
        reverse: false
      });
      this.ripples.push({
        x: crestX,
        y: crestY,
        maxRadius: 70,
        color: style.ripple,
        life: 0,
        maxLife: 0.62,
        reverse: false
      });
    } else {
      this.ripples.push({
        x: crestX,
        y: crestY,
        maxRadius: 62,
        color: style.ripple,
        life: 0,
        maxLife: 0.48,
        reverse: true
      });
    }

    // 2. Radiant crest starlight sparks right around the Sun / Moon / Polaris sigil
    var crestCount = isGrowing ? 14 : 10;
    for (var i = 0; i < crestCount; i++) {
      var angle = (Math.PI * 2 * i) / crestCount + rand(-0.24, 0.24);
      var dist = isGrowing ? rand(4, 14) : rand(30, 52);
      var speed = isGrowing ? rand(38, 92) : rand(44, 84);
      var dir = isGrowing ? 1 : -1;
      targetSparks.push({
        x: crestX + Math.cos(angle) * dist,
        y: crestY + Math.sin(angle) * dist,
        vx: Math.cos(angle) * speed * dir,
        vy: Math.sin(angle) * speed * dir + (isGrowing ? -10 : 0),
        color: pick(style.sparks),
        size: rand(1.4, 2.5),
        life: 0,
        maxLife: rand(0.46, 0.78),
        drag: 0.935,
        gravity: isGrowing ? -8 : 0,
        twinkle: true,
        starShape: i % 2 === 0,
        trail: []
      });
    }

    // 3. Delicate enchantment stardust drifting outward from (or gathering back to) the 4 paper edges
    if (sheetRect && sheetRect.width > 40 && sheetRect.height > 40) {
      var centerX = sheetRect.left + sheetRect.width * 0.5;
      var centerY = sheetRect.top + sheetRect.height * 0.5;
      var edgeCount = 26;
      for (var j = 0; j < edgeCount; j++) {
        var edge = j % 4;
        var px, py;
        var t = (Math.floor(j / 4) + rand(0.15, 0.85)) / Math.ceil(edgeCount / 4);
        if (edge === 0) {
          px = sheetRect.left + sheetRect.width * t;
          py = sheetRect.top + rand(-6, 6);
        } else if (edge === 1) {
          px = sheetRect.right + rand(-6, 6);
          py = sheetRect.top + sheetRect.height * t;
        } else if (edge === 2) {
          px = sheetRect.left + sheetRect.width * t;
          py = sheetRect.bottom + rand(-6, 6);
        } else {
          px = sheetRect.left + rand(-6, 6);
          py = sheetRect.top + sheetRect.height * t;
        }

        var outX = px - centerX;
        var outY = py - centerY;
        var len = Math.hypot(outX, outY) || 1;
        var nx = outX / len;
        var ny = outY / len;
        var edgeSpeed = isGrowing ? rand(26, 62) : rand(28, 56);
        var edgeDir = isGrowing ? 1 : -1;

        targetSparks.push({
          x: px + (isGrowing ? 0 : nx * rand(8, 20)),
          y: py + (isGrowing ? 0 : ny * rand(8, 20)),
          vx: nx * edgeSpeed * edgeDir + rand(-10, 10),
          vy: ny * edgeSpeed * edgeDir + (isGrowing ? rand(-16, -2) : rand(-14, 4)),
          color: pick(style.sparks),
          size: rand(1.2, 2.2),
          life: 0,
          maxLife: rand(0.54, 0.92),
          drag: 0.945,
          gravity: isGrowing ? -6 : -4,
          twinkle: true,
          starShape: j % 3 === 0,
          trail: []
        });
      }
    }
  };

  StarlightSkyController.prototype.spawnMagicWakeRing = function (crestX, crestY, paper) {
    if (this.reducedMotion) return;
    var targetSparks = this.fxCtx ? this.fxSparks : this.sparks;
    var palettes = {
      vintage: { sparks: ["#fff7d6", "#ffdc78"], ripple: "rgba(255, 218, 118, 0.65)" },
      sakura: { sparks: ["#fff2f7", "#ffc2d8"], ripple: "rgba(255, 184, 212, 0.65)" },
      snow: { sparks: ["#ffffff", "#cfe8ff"], ripple: "rgba(176, 218, 255, 0.72)" }
    };
    var style = palettes[paper] || palettes.vintage;

    this.ripples.push({
      x: crestX,
      y: crestY,
      maxRadius: 42,
      color: style.ripple,
      life: 0,
      maxLife: 0.68,
      reverse: false
    });

    for (var i = 0; i < 6; i++) {
      var angle = (Math.PI * 2 * i) / 6 + rand(-0.3, 0.3);
      var speed = rand(22, 46);
      targetSparks.push({
        x: crestX + Math.cos(angle) * rand(8, 16),
        y: crestY + Math.sin(angle) * rand(8, 16),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 8,
        color: pick(style.sparks),
        size: rand(1.25, 2.0),
        life: 0,
        maxLife: rand(0.52, 0.85),
        drag: 0.94,
        gravity: -5,
        twinkle: true,
        starShape: true,
        trail: []
      });
    }
  };

  StarlightSkyController.prototype.spawnBroomDust = function (x, y, vx, vy, ambient) {
    if (this.reducedMotion) return;
    var targetSparks = ambient ? this.sparks : (this.fxCtx ? this.fxSparks : this.sparks);
    if (targetSparks.length > 260) return;

    var fx = this._getFx();
    var count = ambient ? 1 : 3;
    for (var i = 0; i < count; i++) {
      targetSparks.push({
        x: x + rand(-4, 6),
        y: y + rand(-5, 5),
        vx: (vx || 24) * rand(0.18, 0.45) + rand(-14, 24),
        vy: (vy || 6) * rand(0.1, 0.35) + rand(-12, 16),
        color: pick(fx.dust),
        size: ambient ? rand(0.9, 1.55) : rand(1.15, 2.35),
        life: 0,
        maxLife: ambient ? rand(0.65, 1.15) : rand(0.55, 1.05),
        drag: 0.945,
        gravity: ambient ? 3 : 8,
        twinkle: true,
        trail: []
      });
    }
  };

  StarlightSkyController.prototype.spawnFallTrail = function (x, y) {
    if (this.reducedMotion) return;
    var targetSparks = this.fxCtx ? this.fxSparks : this.sparks;
    if (targetSparks.length > 260) return;
    var fx = this._getFx();
    for (var i = 0; i < 2; i++) {
      targetSparks.push({
        x: x + rand(-8, 8),
        y: y + rand(-6, 4),
        vx: rand(-14, 14),
        vy: rand(-24, -6),
        color: pick(fx.dust),
        size: i === 0 ? rand(1.3, 2.25) : rand(0.95, 1.6),
        life: 0,
        maxLife: rand(0.48, 0.82),
        drag: 0.95,
        gravity: 3,
        twinkle: true,
        starShape: i === 0 && Math.random() < 0.45,
        trail: []
      });
    }
  };

  StarlightSkyController.prototype.launchStarComet = function (fromX, fromY, toX, toY, onArrive) {
    if (this.reducedMotion) {
      setTimeout(function () {
        if (typeof onArrive === "function") onArrive();
      }, 120);
      return;
    }

    var dx = toX - fromX;
    var dy = toY - fromY;
    var dist = Math.hypot(dx, dy) || 1;
    // Expressive wide sweeping starlight arc from caught falling star into the centered wax seal
    var side = fromX <= toX ? -1 : 1;
    var bend = Math.min(220, Math.max(85, dist * 0.42));
    var ctrlX = (fromX + toX) * 0.5 + side * bend * 0.65;
    var ctrlY = Math.min(fromY, toY) - bend * 0.58;

    this.comets.push({
      x0: fromX,
      y0: fromY,
      cx: ctrlX,
      cy: ctrlY,
      x1: toX,
      y1: toY,
      x: fromX,
      y: fromY,
      life: 0,
      duration: Math.max(0.48, Math.min(0.68, 0.45 + dist / 2200)),
      trail: [],
      dustTimer: 0,
      onArrive: onArrive
    });
  };

  StarlightSkyController.prototype.clearComets = function () {
    this.comets = [];
    this.ripples = [];
    this.fxSparks = [];
    if (this.fxCtx) {
      this.fxCtx.clearRect(0, 0, this.width, this.height);
    }
  };

  StarlightSkyController.prototype.launchCelebration = function () {
    if (this.reducedMotion) return;
    var self = this;
    var delays = [0, 360, 780, 1240];
    delays.forEach(function (ms) {
      setTimeout(function () {
        if (self.running) self.spawnFirework({ celebration: true });
      }, ms);
    });
  };

  StarlightSkyController.prototype.renderStaticFrame = function () {
    var ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (this.theme === "aurora") {
      this._drawAuroraRibbons(0);
    }
    this._drawStars(0);
    if (this.theme === "dawn") {
      this._drawDawnMotes(0, false);
    }

    // Paint 2 serene diagonal shooting stars for reduced-motion atmosphere
    this._drawStaticMeteor(this.width * 0.34, this.height * 0.16, 120, 2.72);
    this._drawStaticMeteor(this.width * 0.72, this.height * 0.42, 90, 2.66);
  };

  StarlightSkyController.prototype._drawDawnMotes = function (dt, animate) {
    var ctx = this.ctx;
    for (var i = 0; i < this.fireflies.length; i++) {
      var m = this.fireflies[i];
      if (animate) {
        m.x += (m.vx + Math.sin(this.elapsed * m.swayFreq + m.phase) * m.swayAmp * 0.4) * dt;
        m.y += m.vy * dt;
        if (m.y < -14) {
          m.y = this.height * (this.isPortrait ? 0.72 : 0.84);
          m.x = Math.random() * this.width;
        }
        if (m.x < -14) m.x = this.width + 10;
        if (m.x > this.width + 14) m.x = -10;
      }
      var glowAlpha = m.baseAlpha * (0.45 + 0.55 * Math.sin(this.elapsed * m.pulseSpeed + m.phase));
      ctx.save();
      var grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3.2);
      grad.addColorStop(0, "rgba(255, 240, 214, " + glowAlpha.toFixed(3) + ")");
      grad.addColorStop(0.45, "rgba(255, 194, 168, " + (glowAlpha * 0.48).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(255, 194, 168, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  StarlightSkyController.prototype._drawAuroraRibbons = function (t) {
    var ctx = this.ctx;
    var w = this.width;
    var h = this.height;
    var bandMaxY = this.isPortrait ? h * 0.42 : h * 0.46;

    ctx.save();
    ctx.globalCompositeOperation = "screen";

    var ribbons = [
      { yBase: bandMaxY * 0.42, amp: 20, freq: 2.1, speed: 0.26, height: bandMaxY * 0.48, c1: "rgba(92, 232, 184, 0.055)", c2: "rgba(64, 186, 216, 0.025)" },
      { yBase: bandMaxY * 0.62, amp: 16, freq: 3.0, speed: -0.2, height: bandMaxY * 0.36, c1: "rgba(134, 245, 198, 0.045)", c2: "rgba(96, 172, 224, 0.02)" }
    ];

    for (var r = 0; r < ribbons.length; r++) {
      var rb = ribbons[r];
      var grad = ctx.createLinearGradient(0, rb.yBase - rb.height * 0.35, 0, rb.yBase + rb.height);
      grad.addColorStop(0, "rgba(92, 232, 184, 0)");
      grad.addColorStop(0.32, rb.c1);
      grad.addColorStop(0.7, rb.c2);
      grad.addColorStop(1, "rgba(64, 186, 216, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      var steps = 26;
      for (var i = 0; i <= steps; i++) {
        var frac = i / steps;
        var x = frac * w;
        var wave = Math.sin(frac * Math.PI * rb.freq + t * rb.speed + r * 1.4) * rb.amp
          + Math.cos(frac * Math.PI * (rb.freq * 1.6) - t * rb.speed * 0.7) * (rb.amp * 0.45);
        var y = rb.yBase + wave;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineTo(w, rb.yBase + rb.height);
      ctx.lineTo(0, rb.yBase + rb.height);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  };

  StarlightSkyController.prototype._drawStaticMeteor = function (x, y, len, angle) {
    var ctx = this.ctx;
    var tailX = x - Math.cos(angle) * len;
    var tailY = y - Math.sin(angle) * len;
    var grad = ctx.createLinearGradient(x, y, tailX, tailY);
    grad.addColorStop(0, "rgba(255, 249, 230, 0.85)");
    grad.addColorStop(0.35, "rgba(245, 212, 126, 0.4)");
    grad.addColorStop(1, "rgba(245, 212, 126, 0)");

    ctx.save();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tailX, tailY);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 250, 236, 0.9)";
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  StarlightSkyController.prototype._drawStars = function (t) {
    var ctx = this.ctx;
    for (var i = 0; i < this.stars.length; i++) {
      var s = this.stars[i];
      var wave = 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
      var alpha = s.baseAlpha * (0.45 + 0.55 * wave);
      var rgb = s.color[0] + "," + s.color[1] + "," + s.color[2];

      if (s.cross) {
        var arm = s.r * (2.6 + wave * 1.1);
        ctx.save();
        ctx.strokeStyle = "rgba(" + rgb + "," + (alpha * 0.72).toFixed(3) + ")";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(s.x - arm, s.y);
        ctx.lineTo(s.x + arm, s.y);
        ctx.moveTo(s.x, s.y - arm);
        ctx.lineTo(s.x, s.y + arm);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = "rgba(" + rgb + "," + alpha.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  StarlightSkyController.prototype._updateAndDrawMeteors = function (dt) {
    var ctx = this.ctx;
    for (var i = this.meteors.length - 1; i >= 0; i--) {
      var m = this.meteors[i];
      m.life += dt;
      if (m.life >= m.maxLife) {
        this.meteors.splice(i, 1);
        continue;
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      var progress = m.life / m.maxLife;
      var fade = progress < 0.18
        ? progress / 0.18
        : progress > 0.65
          ? (1 - progress) / 0.35
          : 1;

      // Occasional tiny drifting golden dust spark behind meteor
      m.dustTimer += dt;
      if (m.dustTimer > 0.08 && this.sparks.length < 180) {
        m.dustTimer = 0;
        this.sparks.push({
          x: m.x + rand(-2, 2),
          y: m.y + rand(-2, 2),
          vx: m.vx * 0.04 + rand(-8, 8),
          vy: m.vy * 0.04 + rand(4, 14),
          color: "#fce4a6",
          size: rand(0.7, 1.2),
          life: 0,
          maxLife: rand(0.35, 0.6),
          drag: 0.96,
          gravity: 8,
          twinkle: true,
          trail: []
        });
      }

      var mag = Math.hypot(m.vx, m.vy) || 1;
      var tailLen = m.length * (0.45 + 0.55 * Math.min(1, progress * 3));
      var tailX = m.x - (m.vx / mag) * tailLen;
      var tailY = m.y - (m.vy / mag) * tailLen;

      var grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      grad.addColorStop(0, "rgba(255, 252, 238, " + (0.94 * fade).toFixed(3) + ")");
      grad.addColorStop(0.28, "rgba(246, 214, 130, " + (0.58 * fade).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(246, 214, 130, 0)");

      ctx.save();
      ctx.strokeStyle = grad;
      ctx.lineWidth = m.thickness;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();

      // Warm glowing meteor head
      var headGlow = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.thickness * 4.2);
      headGlow.addColorStop(0, "rgba(255, 252, 240, " + (0.95 * fade).toFixed(3) + ")");
      headGlow.addColorStop(0.45, "rgba(248, 216, 136, " + (0.38 * fade).toFixed(3) + ")");
      headGlow.addColorStop(1, "rgba(248, 216, 136, 0)");
      ctx.fillStyle = headGlow;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.thickness * 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  StarlightSkyController.prototype._updateAndDrawFireworks = function (dt) {
    var ctx = this.ctx;

    // 1. Rising gentle rockets
    for (var i = this.rockets.length - 1; i >= 0; i--) {
      var r = this.rockets[i];
      r.life += dt;
      var t = Math.min(1, r.life / r.duration);
      var eased = 1 - Math.pow(1 - t, 2.3);

      r.x = r.startX + (r.targetX - r.startX) * eased;
      r.y = r.startY + (r.targetY - r.startY) * eased;
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 7) r.trail.shift();

      if (r.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 226, 158, 0.36)";
        ctx.lineWidth = 1.25;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(r.trail[0].x, r.trail[0].y);
        for (var j = 1; j < r.trail.length; j++) {
          ctx.lineTo(r.trail[j].x, r.trail[j].y);
        }
        ctx.stroke();

        ctx.fillStyle = "rgba(255, 246, 214, 0.85)";
        ctx.beginPath();
        ctx.arc(r.x, r.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (t >= 1) {
        this._detonateRocket(r);
        this.rockets.splice(i, 1);
      }
    }

    // 2. Soft core flashes & sea reflections
    for (var k = this.reflections.length - 1; k >= 0; k--) {
      var ref = this.reflections[k];
      ref.life += dt;
      if (ref.life >= ref.maxLife) {
        this.reflections.splice(k, 1);
        continue;
      }
      var p = ref.life / ref.maxLife;
      var alpha = ref.isWater
        ? Math.sin(p * Math.PI) * 0.22
        : (1 - p) * 0.26;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (ref.isWater) {
        ctx.translate(ref.x, ref.y);
        ctx.scale(1.6, 0.28);
        var wGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, ref.radius);
        wGrad.addColorStop(0, ref.color);
        wGrad.addColorStop(1, "transparent");
        ctx.fillStyle = wGrad;
        ctx.beginPath();
        ctx.arc(0, 0, ref.radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var fGrad = ctx.createRadialGradient(ref.x, ref.y, 0, ref.x, ref.y, ref.radius);
        fGrad.addColorStop(0, ref.color);
        fGrad.addColorStop(1, "transparent");
        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.arc(ref.x, ref.y, ref.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Firework & stardust sparks
    var frameScale = dt * 60;
    for (var sIdx = this.sparks.length - 1; sIdx >= 0; sIdx--) {
      var sp = this.sparks[sIdx];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.sparks.splice(sIdx, 1);
        continue;
      }

      sp.trail.push({ x: sp.x, y: sp.y });
      if (sp.trail.length > 5) sp.trail.shift();

      var dragFactor = Math.pow(sp.drag, frameScale);
      sp.vx *= dragFactor;
      sp.vy = sp.vy * dragFactor + sp.gravity * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;

      var lifeRatio = sp.life / sp.maxLife;
      var spAlpha = Math.pow(1 - lifeRatio, 1.35);
      if (sp.twinkle && lifeRatio > 0.45) {
        spAlpha *= 0.55 + 0.45 * Math.sin(this.elapsed * 22 + sIdx * 1.7);
      }

      ctx.save();
      if (sp.trail.length > 1) {
        ctx.globalAlpha = spAlpha * 0.42;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = Math.max(0.7, sp.size * 0.72);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sp.trail[0].x, sp.trail[0].y);
        for (var tIdx = 1; tIdx < sp.trail.length; tIdx++) {
          ctx.lineTo(sp.trail[tIdx].x, sp.trail[tIdx].y);
        }
        ctx.stroke();
      }

      ctx.globalAlpha = spAlpha * 0.9;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  StarlightSkyController.prototype._loop = function (timestamp) {
    if (!this.running) return;
    if (!this.lastTime) this.lastTime = timestamp;
    var dt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;
    this.elapsed += dt;

    this.ctx.clearRect(0, 0, this.width, this.height);

    // Schedule ambient shooting stars across all 3 night/twilight themes
    this.nextMeteorIn -= dt;
    if (this.nextMeteorIn <= 0) {
      this.spawnMeteor(this.elapsed < 2.2);
      if (Math.random() < 0.32) {
        setTimeout(function () {
          if (this.running) this.spawnMeteor(false);
        }.bind(this), rand(200, 480));
      }
      this.nextMeteorIn = rand(2.4, 4.4);
    }

    // Schedule gentle distant festival fireworks
    this.nextFireworkIn -= dt;
    if (this.nextFireworkIn <= 0) {
      if (this.rockets.length < 2) {
        this.spawnFirework();
      }
      this.nextFireworkIn = rand(3.6, 6.0);
    }

    if (this.theme === "aurora") {
      this._drawAuroraRibbons(this.elapsed);
    }
    this._drawStars(this.elapsed);
    if (this.theme === "dawn") {
      this._drawDawnMotes(dt, true);
    }
    this._updateAndDrawMeteors(dt);
    this._updateAndDrawFireworks(dt);
    this._updateAndDrawCometsAndRipples(dt);

    this.rafId = global.requestAnimationFrame(this._tick);
  };

  StarlightSkyController.prototype._updateAndDrawCometsAndRipples = function (dt) {
    var ctx = this.fxCtx || this.ctx;
    if (this.fxCtx) {
      this.fxCtx.clearRect(0, 0, this.width, this.height);
    }

    // Foreground interactive starburst & comet-tail sparks
    var frameScale = dt * 60;
    for (var fIdx = this.fxSparks.length - 1; fIdx >= 0; fIdx--) {
      var sp = this.fxSparks[fIdx];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.fxSparks.splice(fIdx, 1);
        continue;
      }
      sp.trail.push({ x: sp.x, y: sp.y });
      if (sp.trail.length > 5) sp.trail.shift();

      var dragFactor = Math.pow(sp.drag, frameScale);
      sp.vx *= dragFactor;
      sp.vy = sp.vy * dragFactor + sp.gravity * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;

      var lifeRatio = sp.life / sp.maxLife;
      var spAlpha = Math.pow(1 - lifeRatio, 1.3);
      if (sp.twinkle && lifeRatio > 0.4) {
        spAlpha *= 0.58 + 0.42 * Math.sin(this.elapsed * 24 + fIdx * 1.9);
      }

      ctx.save();
      if (sp.trail.length > 1) {
        ctx.globalAlpha = spAlpha * 0.46;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = Math.max(0.75, sp.size * 0.72);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sp.trail[0].x, sp.trail[0].y);
        for (var ti = 1; ti < sp.trail.length; ti++) {
          ctx.lineTo(sp.trail[ti].x, sp.trail[ti].y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = spAlpha * 0.94;
      ctx.fillStyle = sp.color;
      if (sp.starShape) {
        var rOut = sp.size * 2.35;
        var rIn = sp.size * 0.58;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y - rOut);
        ctx.lineTo(sp.x + rIn, sp.y - rIn);
        ctx.lineTo(sp.x + rOut, sp.y);
        ctx.lineTo(sp.x + rIn, sp.y + rIn);
        ctx.lineTo(sp.x, sp.y + rOut);
        ctx.lineTo(sp.x - rIn, sp.y + rIn);
        ctx.lineTo(sp.x - rOut, sp.y);
        ctx.lineTo(sp.x - rIn, sp.y - rIn);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Expanding or contracting luminous magic rings (star tap, seal pulse, parchment resize spell)
    for (var rIdx = this.ripples.length - 1; rIdx >= 0; rIdx--) {
      var rp = this.ripples[rIdx];
      rp.life += dt;
      if (rp.life >= rp.maxLife) {
        this.ripples.splice(rIdx, 1);
        continue;
      }
      var p = rp.life / rp.maxLife;
      var eased = 1 - Math.pow(1 - p, 2.5);
      var rad = rp.reverse
        ? Math.max(4, rp.maxRadius * (1 - eased) + 4)
        : 6 + rp.maxRadius * eased;
      var alpha = rp.reverse
        ? Math.sin(p * Math.PI) * 0.72
        : (1 - p) * 0.68;

      ctx.save();
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(0.85, 2.3 * (1 - p));
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Homing starlight comets flying from collected stars into the docked wax seal
    var fx = this._getFx();
    var dustTarget = this.fxCtx ? this.fxSparks : this.sparks;
    for (var cIdx = this.comets.length - 1; cIdx >= 0; cIdx--) {
      var cm = this.comets[cIdx];
      cm.life += dt;
      var rawT = Math.min(1, cm.life / cm.duration);
      var t = rawT < 0.5
        ? 4 * rawT * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      var inv = 1 - t;

      cm.x = inv * inv * cm.x0 + 2 * inv * t * cm.cx + t * t * cm.x1;
      cm.y = inv * inv * cm.y0 + 2 * inv * t * cm.cy + t * t * cm.y1;
      cm.trail.push({ x: cm.x, y: cm.y });
      if (cm.trail.length > 15) cm.trail.shift();

      cm.dustTimer += dt;
      if (cm.dustTimer > 0.024 && dustTarget.length < 220) {
        cm.dustTimer = 0;
        dustTarget.push({
          x: cm.x + rand(-2.5, 2.5),
          y: cm.y + rand(-2.5, 2.5),
          vx: rand(-20, 20),
          vy: rand(-14, 18),
          color: pick(fx.dust),
          size: rand(0.95, 1.6),
          life: 0,
          maxLife: rand(0.32, 0.58),
          drag: 0.94,
          gravity: 10,
          twinkle: true,
          trail: []
        });
      }

      if (cm.trail.length > 1) {
        for (var k = 1; k < cm.trail.length; k++) {
          var segFrac = k / cm.trail.length;
          ctx.save();
          ctx.strokeStyle = "rgba(" + fx.cometStroke + ", " + (segFrac * 0.84).toFixed(3) + ")";
          ctx.lineWidth = 1.4 + segFrac * 3.8;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(cm.trail[k - 1].x, cm.trail[k - 1].y);
          ctx.lineTo(cm.trail[k].x, cm.trail[k].y);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.save();
      var glow = ctx.createRadialGradient(cm.x, cm.y, 0, cm.x, cm.y, 18);
      glow.addColorStop(0, "rgba(255, 253, 246, 1)");
      glow.addColorStop(0.35, "rgba(" + fx.cometGlow + ", 0.8)");
      glow.addColorStop(1, "rgba(" + fx.cometGlow + ", 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cm.x, cm.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (rawT >= 1) {
        this.spawnBurstAt(cm.x1, cm.y1, 1.05);
        var cb = cm.onArrive;
        this.comets.splice(cIdx, 1);
        if (typeof cb === "function") cb();
      }
    }
  };

  StarlightSkyController.prototype.start = function () {
    if (this.running || this.reducedMotion || !this.ctx) return;
    this.running = true;
    this.lastTime = 0;
    this.rafId = global.requestAnimationFrame(this._tick);
  };

  StarlightSkyController.prototype.stop = function () {
    this.running = false;
    if (this.rafId !== null) {
      global.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  };

  StarlightSkyController.prototype._handleVisibility = function () {
    if (document.hidden) {
      this.stop();
    } else if (!this.reducedMotion) {
      this.start();
    }
  };

  global.StarlightSkyController = StarlightSkyController;
})(window);

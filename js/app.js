/* ==========================================================================
   星光邮局 v1.0 — Main Application Controller
   5s Witch Delivery Intro -> Welcome -> Falling-Star Unlock -> Letter Reveal
   + Stage 2: 3 Night Sky Themes (midnight/dawn/aurora),
     3 4K Stationery Sheets (vintage/sakura/snow), 4 Letter Fonts,
     Unlimited-Length Compressed Share Links & Wax-Seal Ceremony
   ========================================================================== */

(function (global) {
  "use strict";

  var THEME_CONFIG = {
    midnight: {
      label: "午夜星海",
      metaColor: "#09183b",
      bgWebp: "assets/images/bg-midnight-4k.webp?v=4k5",
      bgFallback: "assets/images/bg-midnight.jpg?v=4k5",
      catEarWebp: "assets/images/cat-ear.webp?v=4k5",
      catEarPng: "assets/images/cat-ear.png?v=4k5"
    },
    dawn: {
      label: "拂晓微光",
      metaColor: "#1d1641",
      bgWebp: "assets/images/bg-dawn-4k.webp?v=4k2",
      bgFallback: "assets/images/bg-dawn.jpg?v=4k2",
      catEarWebp: "assets/images/cat-ear-dawn.webp?v=4k",
      catEarPng: "assets/images/cat-ear-dawn.png?v=4k"
    },
    aurora: {
      label: "极光松林",
      metaColor: "#022930",
      bgWebp: "assets/images/bg-aurora-4k.webp?v=4k2",
      bgFallback: "assets/images/bg-aurora.jpg?v=4k2",
      catEarWebp: "assets/images/cat-ear-aurora.webp?v=4k",
      catEarPng: "assets/images/cat-ear-aurora.png?v=4k"
    }
  };

  var PAPER_CONFIG = {
    vintage: {
      label: "盛夏青柠",
      webp: "assets/images/letter-sheet.webp?v=4k4",
      png: "assets/images/letter-sheet.png?v=4k4",
      stamp: "assets/images/witch-stamp-vintage.png?v=4k"
    },
    sakura: {
      label: "春日落樱",
      webp: "assets/images/letter-sheet-sakura.webp?v=4k",
      png: "assets/images/letter-sheet-sakura.png?v=4k",
      stamp: "assets/images/witch-stamp-sakura.png?v=4k"
    },
    snow: {
      label: "冬日初雪",
      webp: "assets/images/letter-sheet-snow.webp?v=4k2",
      png: "assets/images/letter-sheet-snow.png?v=4k2",
      stamp: "assets/images/witch-stamp-snow.png?v=4k"
    }
  };

  var FONT_CONFIG = {
    serif: { label: "典雅宋体" },
    kai: { label: "温润文楷" },
    hand: { label: "轻盈手写" },
    brush: { label: "诗意笔墨" }
  };

  var BLESSING_PRESETS = {
    birthday:
      "生日快乐！愿今晚的星光穿过遥远的夜空，稳稳落在你的窗前。\n愿你新的一岁眼底有光、心中有海，所念皆有回响，岁岁常欢愉。",
    miss:
      "好久不见，今晚抬头看星空的时候忽然很想你。\n愿你每天都有不慌不忙的温柔时光，照顾好自己，期待我们下次相见。",
    journey:
      "恭喜翻开新的一页！无论接下来奔赴哪座城市，愿你推开窗总有微风，抬头总有亮晶晶的月光。\n前路坦荡，万事胜意。",
    wish:
      "愿今晚的星光穿过遥远的夜空，稳稳落在你的窗前。\n愿你被世界温柔以待，日子清欢自在，所念皆有回响，万事皆胜意。"
  };

  var PRESET_LABELS = {
    birthday: "生日",
    miss: "想念",
    journey: "新程",
    wish: "祝福"
  };

  var toastTimer = null;
  var copyResetTimer = null;

  function clearActionToast() {
    var toastEl = document.getElementById("toast");
    if (!toastEl || !toastEl.classList.contains("has-action")) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastEl.classList.remove("is-visible", "has-action");
    toastEl.textContent = "";
  }

  function showToast(message) {
    var toastEl = document.getElementById("toast");
    if (!toastEl) return;
    toastEl.classList.remove("has-action");
    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("is-visible");
    }, 3400);
  }

  function showToastWithAction(message, actionLabel, onAction, durationMs) {
    var toastEl = document.getElementById("toast");
    if (!toastEl) return;
    toastEl.textContent = "";
    toastEl.classList.add("has-action");

    var msgSpan = document.createElement("span");
    msgSpan.className = "toast-msg";
    msgSpan.textContent = message;
    toastEl.appendChild(msgSpan);

    var actBtn = document.createElement("button");
    actBtn.type = "button";
    actBtn.className = "toast-action-btn";
    actBtn.textContent = actionLabel;
    actBtn.addEventListener("click", function () {
      clearActionToast();
      if (typeof onAction === "function") {
        onAction();
      }
    });
    toastEl.appendChild(actBtn);

    toastEl.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("is-visible", "has-action");
      toastTimer = null;
    }, durationMs || 6200);
  }

  function isUnmodifiedPresetText(rawText) {
    var trimmed = String(rawText || "").trim();
    if (!trimmed) return false;
    var keys = Object.keys(BLESSING_PRESETS);
    for (var i = 0; i < keys.length; i++) {
      if (BLESSING_PRESETS[keys[i]].trim() === trimmed) {
        return true;
      }
    }
    return false;
  }

  function shouldConfirmPresetOverwrite(rawText) {
    var trimmed = String(rawText || "").trim();
    if (!trimmed) return false;
    if (isUnmodifiedPresetText(trimmed)) return false;

    var charCount = Array.from(trimmed).length;
    if (charCount >= 20) return true;

    var lines = trimmed.split(/\r?\n/);
    var nonEmptyLines = 0;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].trim().length > 0) {
        nonEmptyLines += 1;
        if (nonEmptyLines >= 2) return true;
      }
    }
    return false;
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return fallbackCopy(text); }
      );
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (e) {
      return false;
    }
  }

  function syncSoundButton(btn, muted) {
    if (!btn) return;
    btn.classList.toggle("is-muted", muted);
    btn.setAttribute("aria-pressed", muted ? "true" : "false");
    btn.setAttribute("aria-label", muted ? "开启氛围与音效" : "关闭氛围与音效");
    btn.setAttribute("title", muted ? "星光氛围与音效已静音，点击开启" : "星光氛围与音效已开启，点击静音");
  }

  function setWelcomeSubtitle(el, beforeText, highlightText, afterText) {
    if (!el) return;
    el.textContent = "";
    if (beforeText) {
      el.appendChild(document.createTextNode(beforeText));
    }
    if (highlightText) {
      var span = document.createElement("span");
      span.className = "subtitle-accent";
      span.textContent = highlightText;
      el.appendChild(span);
    }
    if (afterText) {
      el.appendChild(document.createTextNode(afterText));
    }
  }

  function applyPaperToSheet(sheetEl, webpEl, imgEl, paperName) {
    var cfg = PAPER_CONFIG[paperName] || PAPER_CONFIG.vintage;
    if (sheetEl) {
      sheetEl.setAttribute("data-paper", paperName in PAPER_CONFIG ? paperName : "vintage");
    }
    if (webpEl && webpEl.getAttribute("srcset") !== cfg.webp) {
      webpEl.setAttribute("srcset", cfg.webp);
    }
    if (imgEl && imgEl.getAttribute("src") !== cfg.png) {
      imgEl.setAttribute("src", cfg.png);
    }
  }

  function applyFontToSheet(sheetEl, fontName) {
    if (sheetEl) {
      sheetEl.setAttribute("data-letter-font", fontName in FONT_CONFIG ? fontName : "serif");
    }
  }

  function renderLetterParagraphs(containerEl, rawMsg) {
    if (!containerEl) return;
    containerEl.textContent = "";
    var lines = String(rawMsg || "").split("\n");
    var pendingBreak = false;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) {
        if (containerEl.childNodes.length > 0) {
          pendingBreak = true;
        }
        continue;
      }
      var p = document.createElement("p");
      p.className = pendingBreak ? "letter-para is-section-break" : "letter-para";
      p.textContent = line;
      containerEl.appendChild(p);
      pendingBreak = false;
    }
  }

  function renderLetterState(state) {
    var letterSheet = document.getElementById("letter-sheet");
    var letterWebp = document.getElementById("letter-sheet-webp");
    var letterImg = document.getElementById("letter-sheet-img");
    var salutationEl = document.getElementById("letter-salutation");
    var bodyEl = document.getElementById("letter-body");
    var bodyScrollEl = document.getElementById("letter-body-scroll");
    var signatureEl = document.getElementById("letter-signature");
    var replyLabelEl = document.getElementById("btn-letter-reply-label");
    var letter = state.letter;

    applyPaperToSheet(letterSheet, letterWebp, letterImg, letter.paper);
    applyFontToSheet(letterSheet, letter.font);

    if (salutationEl) {
      salutationEl.textContent = "致 " + letter.to + "：";
    }
    renderLetterParagraphs(bodyEl, letter.msg);
    if (signatureEl) {
      signatureEl.textContent = "来自 " + letter.from;
    }
    if (replyLabelEl) {
      var isFriendLetter = Boolean(state.isShared && letter && letter.from && letter.from !== "星光邮局");
      replyLabelEl.textContent = isFriendLetter ? "回一封信" : "写一封信";
    }
    if (bodyScrollEl) {
      bodyScrollEl.scrollTop = 0;
    }
    var cueSlotEl = document.getElementById("letter-scroll-cue-slot");
    if (cueSlotEl) {
      cueSlotEl.classList.remove("is-overflowing");
    }
  }

  function renderWelcomeState(state) {
    var titleEl = document.getElementById("welcome-title");
    var subtitleEl = document.getElementById("welcome-subtitle");
    var composeEntryEl = document.getElementById("btn-compose-entry");
    var welcomeActionsEl = document.querySelector(".welcome-actions");
    var envelopeRecipientEl = document.getElementById("envelope-recipient");
    var gameEnvelopeRecipientEl = document.getElementById("game-envelope-recipient");
    var envelopeBtn = document.getElementById("welcome-envelope");

    if (state.isShared) {
      var recipient = state.letter.to;
      titleEl.textContent = "你有一封星光来信";
      titleEl.classList.add("is-shared-title");
      setWelcomeSubtitle(subtitleEl, recipient + "，轻触发光的信封，", "收集五颗星光", "拆开它。");

      envelopeRecipientEl.textContent = "致 " + recipient;
      envelopeRecipientEl.hidden = false;
      if (gameEnvelopeRecipientEl) {
        gameEnvelopeRecipientEl.textContent = "致 " + recipient;
        gameEnvelopeRecipientEl.hidden = false;
      }

      if (envelopeBtn) {
        envelopeBtn.classList.add("is-beckoning");
        envelopeBtn.setAttribute("aria-label", "轻触寄给 " + recipient + " 的发光星光信封，拆开来信");
      }
      if (composeEntryEl) composeEntryEl.hidden = true;
      if (welcomeActionsEl) welcomeActionsEl.hidden = true;

      document.title = "给 " + recipient + " 的星光来信 - 星光邮局";
    } else {
      titleEl.textContent = "星光邮局";
      titleEl.classList.remove("is-shared-title");
      setWelcomeSubtitle(subtitleEl, "轻触发光的信封，", "收集五颗星光", "拆开跨越夜空的来信。");

      envelopeRecipientEl.textContent = "";
      envelopeRecipientEl.hidden = true;
      if (gameEnvelopeRecipientEl) {
        gameEnvelopeRecipientEl.textContent = "";
        gameEnvelopeRecipientEl.hidden = true;
      }

      if (envelopeBtn) {
        envelopeBtn.classList.add("is-beckoning");
        envelopeBtn.setAttribute("aria-label", "轻触发光的星光信封，拆开来信");
      }
      if (composeEntryEl) composeEntryEl.hidden = false;
      if (welcomeActionsEl) welcomeActionsEl.hidden = false;

      document.title = "星光邮局";
    }

    renderLetterState(state);
  }

  function transitionScenes(fromEl, toEl, onMidpoint, onEntered) {
    if (!fromEl || !toEl) return;
    if (fromEl === toEl) {
      if (typeof onMidpoint === "function") onMidpoint();
      if (typeof onEntered === "function") onEntered();
      return;
    }

    fromEl.classList.add("is-exiting");

    setTimeout(function () {
      fromEl.hidden = true;
      fromEl.classList.remove("is-exiting");

      toEl.classList.add("is-entering");
      toEl.hidden = false;

      if (typeof onMidpoint === "function") {
        onMidpoint();
      }

      global.requestAnimationFrame(function () {
        global.requestAnimationFrame(function () {
          toEl.classList.remove("is-entering");
          if (typeof onEntered === "function") {
            onEntered();
          }
        });
      });
    }, 240);
  }

  function init() {
    var stageEl = document.getElementById("app-stage");
    var backdropSourceWebp = document.getElementById("backdrop-source-webp");
    var backdropImg = document.getElementById("backdrop-image");
    var catEarWebp = document.getElementById("cat-ear-webp");
    var catEarImg = document.getElementById("cat-ear-img");
    var metaThemeColor = document.querySelector('meta[name="theme-color"]');

    var skyCanvas = document.getElementById("sky-canvas");
    var fxCanvas = document.getElementById("fx-canvas");
    var sky = new global.StarlightSkyController(skyCanvas, fxCanvas);
    var audio = new global.StarlightAudioController();
    sky.setAudio(audio);
    var btnCatPet = document.getElementById("cat-pet-trigger");
    var cat = new global.StarlightCatController({
      backdropImgEl: backdropImg,
      earEl: document.getElementById("cat-ear-actor"),
      eyeEl: document.getElementById("cat-eye-actor"),
      meowEl: document.getElementById("cat-meow-bubble"),
      petBtnEl: btnCatPet
    });
    global.StarlightSky = sky;
    global.StarlightAudio = audio;
    global.StarlightCat = cat;

    var parsed = global.StarlightCodec.parseFromLocation(global.location);
    var appState = {
      letter: parsed.letter,
      isShared: parsed.isShared,
      activeTheme: parsed.letter.theme,
      composePaper: parsed.letter.paper,
      composeFont: parsed.letter.font,
      composeZoomed: false,
      draft: null,
      shareUrl: "",
      composeReturnScene: "welcome",
      currentScene: "welcome",
      transitioning: false,
      pendingLinkError: parsed.hasError
    };
    global.StarlightState = appState;

    var welcomeScene = document.getElementById("scene-welcome");
    var gameScene = document.getElementById("scene-game");
    var letterScene = document.getElementById("scene-letter");
    var composeScene = document.getElementById("scene-compose");
    var shareScene = document.getElementById("scene-share");

    var letterStage = document.getElementById("letter-stage");
    var letterBodyScroll = document.getElementById("letter-body-scroll");
    var letterScrollRail = document.getElementById("letter-scroll-rail");
    var letterScrollThumb = document.getElementById("letter-scroll-thumb");
    var letterScrollCueSlot = document.getElementById("letter-scroll-cue-slot");
    var btnLetterScrollMore = document.getElementById("btn-letter-scroll-more");
    var composeScrollRail = document.getElementById("compose-scroll-rail");
    var composeScrollThumb = document.getElementById("compose-scroll-thumb");

    var composeForm = document.getElementById("compose-form");
    var composeSheet = document.getElementById("compose-sheet");
    var composeWebp = document.getElementById("compose-sheet-webp");
    var composeImg = document.getElementById("compose-sheet-img");
    var btnComposeZoom = document.getElementById("btn-compose-zoom");
    var composeZoomWhisper = document.getElementById("compose-zoom-whisper");
    var composeInkPresets = document.getElementById("compose-ink-presets");
    var btnInkStamp = document.getElementById("btn-ink-stamp");
    var inkStampImg = document.getElementById("ink-stamp-img");
    var inkStampWhisper = document.getElementById("ink-stamp-whisper");
    var presetConfirmNote = document.getElementById("preset-confirm-note");
    var presetConfirmText = document.getElementById("preset-confirm-text");
    var btnPresetConfirm = document.getElementById("btn-preset-confirm");
    var btnPresetCancel = document.getElementById("btn-preset-cancel");
    var pendingPresetKey = null;
    var presetConfirmHideTimer = null;
    var composeSpellTimer = null;
    var inkCloseTimer = null;
    var inkRecedeTimer = null;
    var inkLastAudioAt = 0;
    var inkOpenedAt = 0;
    var wakeTimers = [];
    var inputTo = document.getElementById("input-to");
    var inputMsg = document.getElementById("input-msg");
    var inputFrom = document.getElementById("input-from");
    var composeCounter = document.getElementById("compose-counter");

    var shareEnvelopeDisplay = document.getElementById("share-envelope-display");
    var shareEnvelopeRecipient = document.getElementById("share-envelope-recipient");
    var shareSubtitle = document.getElementById("share-subtitle");
    var sealCeremonyEl = document.getElementById("seal-ceremony");
    var sealStageAnchorEl = document.getElementById("seal-stage-anchor");
    var sealCopyToEl = document.getElementById("seal-copy-to");
    var sealCopyExcerptEl = document.getElementById("seal-copy-excerpt");
    var sealCopySigEl = document.getElementById("seal-copy-sig");
    var sealCeremonyRecipientEl = document.getElementById("seal-ceremony-recipient");
    var sealCeremonyTimers = [];
    var btnCopyShare = document.getElementById("btn-copy-share");
    var btnCopyShareLabel = document.getElementById("btn-copy-share-label");
    var btnPreviewRecipient = document.getElementById("btn-preview-recipient");
    var btnEditLetter = document.getElementById("btn-edit-letter");

    var btnBrandHome = document.getElementById("brand-home");
    var btnSound = document.getElementById("btn-sound");
    var btnSkipIntro = document.getElementById("btn-skip-intro");
    var introCurtain = document.getElementById("intro-curtain");
    var introCurtainTitle = document.getElementById("intro-curtain-title");
    var btnEnvelope = document.getElementById("welcome-envelope");
    var btnCompose = document.getElementById("btn-compose-entry");
    var btnLetterReply = document.getElementById("btn-letter-reply");
    var btnLetterReplay = document.getElementById("btn-letter-replay");
    var btnComposeCancel = document.getElementById("btn-compose-cancel");

    var themeChoiceBtns = document.querySelectorAll("[data-theme-choice]");
    var paperChoiceBtns = document.querySelectorAll("[data-paper-choice]");
    var fontChoiceBtns = document.querySelectorAll("[data-font-choice]");
    var presetBtns = document.querySelectorAll("[data-preset]");

    function applyTheme(themeName, options) {
      var valid = global.StarlightCodec.sanitizeTheme(themeName);
      var cfg = THEME_CONFIG[valid] || THEME_CONFIG.midnight;
      var changed = appState.activeTheme !== valid;

      appState.activeTheme = valid;
      document.documentElement.setAttribute("data-theme", valid);
      if (metaThemeColor) {
        metaThemeColor.setAttribute("content", cfg.metaColor);
      }

      if (backdropSourceWebp && backdropSourceWebp.getAttribute("srcset") !== cfg.bgWebp) {
        backdropSourceWebp.setAttribute("srcset", cfg.bgWebp);
      }
      if (backdropImg && backdropImg.getAttribute("src") !== cfg.bgFallback) {
        backdropImg.setAttribute("src", cfg.bgFallback);
      }
      if (catEarWebp && catEarWebp.getAttribute("srcset") !== cfg.catEarWebp) {
        catEarWebp.setAttribute("srcset", cfg.catEarWebp);
      }
      if (catEarImg && catEarImg.getAttribute("src") !== cfg.catEarPng) {
        catEarImg.setAttribute("src", cfg.catEarPng);
      }

      sky.setTheme(valid);
      audio.setTheme(valid);

      for (var i = 0; i < themeChoiceBtns.length; i++) {
        var btn = themeChoiceBtns[i];
        btn.setAttribute("aria-checked", btn.getAttribute("data-theme-choice") === valid ? "true" : "false");
      }

      if (options && options.announce && changed) {
        audio.playThemeTransition(valid);
        showToast("已切换为「" + cfg.label + "」夜空");
      }
    }

    function applyComposePaper(paperName, options) {
      var valid = global.StarlightCodec.sanitizePaper(paperName);
      var changed = appState.composePaper !== valid;
      appState.composePaper = valid;
      applyPaperToSheet(composeSheet, composeWebp, composeImg, valid);
      if (inkStampImg) {
        var stampCfg = PAPER_CONFIG[valid] || PAPER_CONFIG.vintage;
        if (stampCfg.stamp && inkStampImg.getAttribute("src") !== stampCfg.stamp) {
          inkStampImg.setAttribute("src", stampCfg.stamp);
        }
      }

      for (var i = 0; i < paperChoiceBtns.length; i++) {
        var btn = paperChoiceBtns[i];
        btn.setAttribute("aria-checked", btn.getAttribute("data-paper-choice") === valid ? "true" : "false");
      }

      if (options && options.announce && changed) {
        audio.playPaperSwitch(valid);
      }
    }

    function updateHairlineScrollRail(scrollEl, railEl, thumbEl, overflow) {
      if (!scrollEl || !railEl || !thumbEl) return;
      railEl.classList.toggle("is-visible", overflow);
      if (!overflow) {
        thumbEl.style.setProperty("--thumb-y", "0px");
        return;
      }
      var trackHeight = railEl.clientHeight;
      if (trackHeight <= 0) return;
      var maxScroll = Math.max(1, scrollEl.scrollHeight - scrollEl.clientHeight);
      var ratio = scrollEl.clientHeight / scrollEl.scrollHeight;
      var maxThumbHeight = Math.max(18, trackHeight - 16);
      var thumbHeight = Math.max(26, Math.min(maxThumbHeight, Math.round(trackHeight * ratio)));
      var maxTravel = Math.max(0, trackHeight - thumbHeight);
      var progress = Math.max(0, Math.min(1, scrollEl.scrollTop / maxScroll));
      thumbEl.style.height = thumbHeight + "px";
      thumbEl.style.setProperty("--thumb-y", Math.round(progress * maxTravel) + "px");
    }

    function bindHairlineScrollRail(scrollEl, railEl, thumbEl) {
      if (!scrollEl || !railEl || !thumbEl) return;
      var dragging = false;
      var dragPointerId = null;
      var dragStartY = 0;
      var dragStartScrollTop = 0;

      function getScrollMetrics() {
        var maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
        var trackHeight = railEl.clientHeight;
        var thumbHeight = thumbEl.offsetHeight || 28;
        var maxTravel = Math.max(1, trackHeight - thumbHeight);
        return {
          maxScroll: maxScroll,
          trackHeight: trackHeight,
          thumbHeight: thumbHeight,
          maxTravel: maxTravel
        };
      }

      railEl.addEventListener("pointerdown", function (evt) {
        if (evt.button !== 0 && evt.pointerType === "mouse") return;
        var metrics = getScrollMetrics();
        if (metrics.maxScroll <= 0) return;

        evt.preventDefault();
        evt.stopPropagation();

        if (evt.target !== thumbEl) {
          var rect = railEl.getBoundingClientRect();
          var targetCenter = evt.clientY - rect.top - metrics.thumbHeight * 0.5;
          var clamped = Math.max(0, Math.min(metrics.maxTravel, targetCenter));
          scrollEl.scrollTop = (clamped / metrics.maxTravel) * metrics.maxScroll;
          syncScrollFade(scrollEl);
        }

        dragging = true;
        dragPointerId = evt.pointerId;
        dragStartY = evt.clientY;
        dragStartScrollTop = scrollEl.scrollTop;
        railEl.classList.add("is-dragging");
        if (typeof railEl.setPointerCapture === "function") {
          try {
            railEl.setPointerCapture(evt.pointerId);
          } catch (err) {
            // Ignore capture errors on synthetic pointers
          }
        }
      });

      railEl.addEventListener("pointermove", function (evt) {
        if (!dragging || evt.pointerId !== dragPointerId) return;
        var metrics = getScrollMetrics();
        if (metrics.maxScroll <= 0) return;
        var deltaY = evt.clientY - dragStartY;
        var nextTop = dragStartScrollTop + (deltaY / metrics.maxTravel) * metrics.maxScroll;
        scrollEl.scrollTop = Math.max(0, Math.min(metrics.maxScroll, nextTop));
        syncScrollFade(scrollEl);
      });

      function endDrag(evt) {
        if (!dragging) return;
        if (evt && dragPointerId !== null && evt.pointerId !== dragPointerId) return;
        dragging = false;
        dragPointerId = null;
        railEl.classList.remove("is-dragging");
      }

      railEl.addEventListener("pointerup", endDrag);
      railEl.addEventListener("pointercancel", endDrag);
      railEl.addEventListener("lostpointercapture", endDrag);
    }

    function syncScrollFade(el) {
      if (!el) return;
      var overflow = el.scrollHeight - el.clientHeight > 3;
      var canTop = overflow && el.scrollTop > 3;
      var canBottom = overflow && (el.scrollTop + el.clientHeight < el.scrollHeight - 4);
      el.classList.toggle("can-scroll-top", canTop);
      el.classList.toggle("can-scroll-bottom", canBottom);

      if (el === letterBodyScroll) {
        if (letterScrollCueSlot) {
          var alreadyOverflowing = letterScrollCueSlot.classList.contains("is-overflowing");
          if (overflow && !alreadyOverflowing) {
            letterScrollCueSlot.classList.add("is-overflowing");
            // Re-measure thumb after the 30px cue slot settles without layout jump
            global.requestAnimationFrame(function () {
              syncScrollFade(letterBodyScroll);
            });
          } else if (!overflow && alreadyOverflowing) {
            letterScrollCueSlot.classList.remove("is-overflowing");
          }
        }
        if (btnLetterScrollMore) {
          btnLetterScrollMore.classList.toggle("is-visible", canBottom);
          btnLetterScrollMore.tabIndex = canBottom ? 0 : -1;
        }
        updateHairlineScrollRail(letterBodyScroll, letterScrollRail, letterScrollThumb, overflow);
      } else if (el === inputMsg) {
        updateHairlineScrollRail(inputMsg, composeScrollRail, composeScrollThumb, overflow);
      }
    }

    function applyComposeFont(fontName, options) {
      var valid = global.StarlightCodec.sanitizeFont(fontName);
      var changed = appState.composeFont !== valid;
      appState.composeFont = valid;
      applyFontToSheet(composeSheet, valid);

      for (var i = 0; i < fontChoiceBtns.length; i++) {
        var btn = fontChoiceBtns[i];
        btn.setAttribute("aria-checked", btn.getAttribute("data-font-choice") === valid ? "true" : "false");
      }

      if (options && options.announce && changed) {
        audio.playFontSwitch();
      }
      global.requestAnimationFrame(function () {
        syncScrollFade(inputMsg);
      });
    }

    function updateCounter() {
      if (!composeCounter || !inputMsg) return;
      var len = Array.from(inputMsg.value || "").length;
      composeCounter.textContent = "已写 " + len + " 字";
    }

    function clearFieldInvalid(el) {
      if (el) el.classList.remove("is-invalid");
    }

    function flagFieldInvalid(el, message) {
      if (el) {
        el.classList.remove("is-invalid");
        void el.offsetWidth;
        el.classList.add("is-invalid");
        el.focus();
      }
      showToast(message);
    }

    function syncCurtainCopy() {
      if (!introCurtainTitle) return;
      if (appState.isShared && appState.letter && appState.letter.to) {
        introCurtainTitle.textContent = "致 " + appState.letter.to + " · 轻触夜空，迎接星光信使";
      } else {
        introCurtainTitle.textContent = "轻触夜空，开启今夜的来信";
      }
    }

    applyTheme(appState.letter.theme, { announce: false });
    applyComposePaper(appState.composePaper, { announce: false });
    applyComposeFont(appState.composeFont, { announce: false });
    renderWelcomeState(appState);
    syncCurtainCopy();
    syncSoundButton(btnSound, audio.isMuted());

    // If URL carries a deflate-compressed "z." token, hydrate asynchronously right away (completes in < 5ms)
    if (parsed.needsAsync) {
      global.StarlightCodec.parseFromLocationAsync(global.location).then(function (resolved) {
        appState.letter = resolved.letter;
        appState.isShared = resolved.isShared;
        appState.composePaper = resolved.letter.paper;
        appState.composeFont = resolved.letter.font;
        appState.pendingLinkError = resolved.hasError;
        applyTheme(resolved.letter.theme, { announce: false });
        applyComposePaper(resolved.letter.paper, { announce: false });
        applyComposeFont(resolved.letter.font, { announce: false });
        renderWelcomeState(appState);
        syncCurtainCopy();
        if (resolved.hasError && !intro.playing) {
          appState.pendingLinkError = false;
          showToast("分享链接信息不完整，已为你展示默认星光信");
        }
      });
    }

    var btnWitchInteract = document.getElementById("witch-interact-trigger");
    // Initialize 5-second Witch Courier Delivery opening & interactive witch companion
    var intro = new global.StarlightIntroController({
      stageEl: stageEl,
      backdropImgEl: backdropImg,
      witchEl: document.getElementById("witch-actor"),
      interactBtnEl: btnWitchInteract,
      bubbleEl: document.getElementById("witch-speech-bubble"),
      bubbleTextEl: document.getElementById("witch-bubble-text"),
      getScene: function () {
        return appState.currentScene;
      },
      introEnvelopeEl: document.getElementById("intro-envelope"),
      welcomeEnvelopeEl: btnEnvelope,
      skipBtnEl: btnSkipIntro,
      sky: sky,
      audio: audio,
      onComplete: function () {
        if (appState.pendingLinkError) {
          appState.pendingLinkError = false;
          showToast("分享链接信息不完整，已为你展示默认星光信");
        }
      }
    });
    global.StarlightIntro = intro;

    function syncSceneAudioAndCatState(sceneName) {
      if (stageEl) {
        stageEl.classList.toggle("is-game-active", sceneName === "game");
      }
      if (intro && typeof intro.hideWitchBubble === "function") {
        intro.hideWitchBubble(false);
      }
      audio.setSceneMix(sceneName);
    }

    function getActiveSceneEl() {
      if (appState.currentScene === "game") return gameScene;
      if (appState.currentScene === "letter") return letterScene;
      if (appState.currentScene === "compose") return composeScene;
      if (appState.currentScene === "share") return shareScene;
      return welcomeScene;
    }

    function openLetterScene() {
      if (appState.transitioning) return;
      appState.transitioning = true;

      renderLetterState(appState);
      if (letterStage) {
        letterStage.classList.add("is-letter-unfolding");
      }

      var fromEl = getActiveSceneEl();
      transitionScenes(
        fromEl,
        letterScene,
        function () {
          appState.currentScene = "letter";
          stageEl.classList.add("is-letter-reading");
          syncSceneAudioAndCatState("letter");
          if (letterBodyScroll) {
            letterBodyScroll.scrollTop = 0;
            syncScrollFade(letterBodyScroll);
          }
          audio.playLetterUnfold();
          sky.spawnBurstAt(global.innerWidth * 0.5, global.innerHeight * 0.48, 1.15);
        },
        function () {
          if (letterStage) {
            letterStage.classList.remove("is-letter-unfolding");
          }
          syncScrollFade(letterBodyScroll);
          appState.transitioning = false;
        }
      );
    }

    var game = new global.StarlightGameController({
      fieldEl: document.getElementById("star-field"),
      dockEl: document.getElementById("dock-envelope"),
      sealAnchorEl: document.getElementById("dock-seal-anchor"),
      firstHintEl: document.getElementById("game-first-hint"),
      srStatusEl: document.getElementById("game-sr-status"),
      sky: sky,
      audio: audio,
      cat: cat,
      onComplete: openLetterScene
    });
    global.StarlightGame = game;

    function startStarGame(evt) {
      if (appState.transitioning) return;
      if (intro.playing) intro.skip();
      appState.transitioning = true;

      stageEl.classList.remove("is-letter-reading");
      audio.playEnterChime();

      if (evt && typeof evt.clientX === "number" && evt.clientX > 0) {
        sky.spawnBurstAt(evt.clientX, evt.clientY, 1.0);
      } else if (btnEnvelope && appState.currentScene === "welcome") {
        var rect = btnEnvelope.getBoundingClientRect();
        sky.spawnBurstAt(rect.left + rect.width * 0.49, rect.top + rect.height * 0.56, 1.0);
      }

      sky.spawnMeteor(true);

      var fromEl = getActiveSceneEl();
      transitionScenes(fromEl, gameScene, function () {
        appState.currentScene = "game";
        syncSceneAudioAndCatState("game");
        appState.transitioning = false;
        game.start();
      });
    }

    function returnToWelcome(evt, replayIntro) {
      if (evt) evt.preventDefault();
      if (appState.transitioning) return;
      if (appState.currentScene === "welcome" && !replayIntro) return;

      appState.transitioning = true;
      setComposeZoom(false, { silent: true });
      closePresetConfirm(true);
      clearActionToast();
      closeInkPresets(true);
      clearComposeWhispers();
      stageEl.classList.remove("is-letter-reading");
      syncSceneAudioAndCatState("welcome");
      game.stop();

      var fromEl = getActiveSceneEl();
      if (replayIntro) {
        fromEl.classList.add("is-exiting");
        setTimeout(function () {
          fromEl.hidden = true;
          fromEl.classList.remove("is-exiting");
          if (letterStage) {
            letterStage.classList.add("is-letter-unfolding");
          }
          welcomeScene.classList.remove("is-entering", "is-exiting");
          welcomeScene.hidden = false;
          appState.currentScene = "welcome";
          appState.transitioning = false;
          intro.replay();
        }, 240);
        return;
      }

      transitionScenes(fromEl, welcomeScene, function () {
        appState.currentScene = "welcome";
        appState.transitioning = false;
        if (letterStage) {
          letterStage.classList.add("is-letter-unfolding");
        }
      });
    }

    function setComposeZoom(zoomed, options) {
      var next = Boolean(zoomed);
      var silent = options && options.silent;
      var changed = appState.composeZoomed !== next;
      appState.composeZoomed = next;

      if (composeSheet) {
        composeSheet.classList.toggle("is-magic-zoomed", next);
      }
      if (stageEl) {
        stageEl.classList.toggle("is-compose-zoomed", next);
      }
      if (btnComposeZoom) {
        btnComposeZoom.setAttribute("aria-pressed", next ? "true" : "false");
        btnComposeZoom.setAttribute(
          "aria-label",
          next ? "再次轻点星徽，将信纸还原大小" : "轻点星徽，施展魔法放大信纸"
        );
        btnComposeZoom.setAttribute(
          "title",
          next ? "再次轻点，将信纸还原大小" : "轻点施展魔法，放大信纸书写"
        );
      }

      if (silent || !changed) {
        if (composeSpellTimer) {
          clearTimeout(composeSpellTimer);
          composeSpellTimer = null;
        }
        if (composeSheet) {
          composeSheet.classList.remove("is-spell-growing", "is-spell-shrinking");
        }
        return;
      }

      // Cast the parchment enchantment animation + crest/perimeter stardust + airy harp chime!
      markMagicDiscovered("starlight_seen_zoom_magic");
      if (composeZoomWhisper) {
        composeZoomWhisper.classList.remove("is-visible");
      }
      if (composeSheet) {
        composeSheet.classList.remove("is-crest-beckoning", "is-spell-growing", "is-spell-shrinking");
        void composeSheet.offsetWidth;
        composeSheet.classList.add(next ? "is-spell-growing" : "is-spell-shrinking");
        if (composeSpellTimer) clearTimeout(composeSpellTimer);
        composeSpellTimer = setTimeout(function () {
          composeSheet.classList.remove("is-spell-growing", "is-spell-shrinking");
          composeSpellTimer = null;
        }, 680);
      }

      audio.playMagicResize(next);
      syncScrollFade(inputMsg);
      setTimeout(function () {
        syncScrollFade(inputMsg);
      }, 480);

      if (composeSheet && sky && typeof sky.spawnMagicSheetSpell === "function") {
        var sheetRect = composeSheet.getBoundingClientRect();
        var crestRect = btnComposeZoom ? btnComposeZoom.getBoundingClientRect() : null;
        var crestX = crestRect
          ? crestRect.left + crestRect.width * 0.5
          : sheetRect.left + sheetRect.width * 0.5;
        var crestY = crestRect
          ? crestRect.top + crestRect.height * 0.5
          : sheetRect.top + sheetRect.height * 0.034;
        sky.spawnMagicSheetSpell(crestX, crestY, sheetRect, next, appState.composePaper);
      }
    }

    function openInkPresets(withAudio) {
      if (!composeInkPresets) return;
      if (inkCloseTimer) {
        clearTimeout(inkCloseTimer);
        inkCloseTimer = null;
      }
      if (inkRecedeTimer) {
        clearTimeout(inkRecedeTimer);
        inkRecedeTimer = null;
      }
      var wasOpen = composeInkPresets.classList.contains("is-ink-open");
      composeInkPresets.classList.remove("is-ink-receding");
      composeInkPresets.classList.add("is-ink-open");
      if (!wasOpen) {
        inkOpenedAt = Date.now();
        markMagicDiscovered("starlight_seen_ink_magic");
      }
      if (inkStampWhisper) {
        inkStampWhisper.classList.remove("is-visible");
      }
      composeInkPresets.classList.remove("is-ink-beckoning");
      if (btnInkStamp) {
        btnInkStamp.setAttribute("aria-expanded", "true");
      }
      if (!wasOpen && withAudio && audio && typeof audio.playInkBloom === "function") {
        var now = Date.now();
        if (now - inkLastAudioAt > 480) {
          inkLastAudioAt = now;
          audio.playInkBloom();
        }
      }
    }

    function closeInkPresets(silent) {
      if (!composeInkPresets) return;
      if (inkCloseTimer) {
        clearTimeout(inkCloseTimer);
        inkCloseTimer = null;
      }
      var wasOpen = composeInkPresets.classList.contains("is-ink-open");
      composeInkPresets.classList.remove("is-ink-open");
      if (btnInkStamp) {
        btnInkStamp.setAttribute("aria-expanded", "false");
      }
      if (inkRecedeTimer) {
        clearTimeout(inkRecedeTimer);
        inkRecedeTimer = null;
      }
      if (!silent && wasOpen) {
        composeInkPresets.classList.add("is-ink-receding");
        inkRecedeTimer = setTimeout(function () {
          composeInkPresets.classList.remove("is-ink-receding");
          inkRecedeTimer = null;
        }, 400);
      } else {
        composeInkPresets.classList.remove("is-ink-receding");
      }
    }

    function closePresetConfirm(immediate) {
      pendingPresetKey = null;
      if (!presetConfirmNote) return;
      if (presetConfirmHideTimer) {
        clearTimeout(presetConfirmHideTimer);
        presetConfirmHideTimer = null;
      }
      presetConfirmNote.classList.remove("is-open");
      if (immediate) {
        presetConfirmNote.hidden = true;
      } else {
        presetConfirmHideTimer = setTimeout(function () {
          if (presetConfirmNote && !presetConfirmNote.classList.contains("is-open")) {
            presetConfirmNote.hidden = true;
          }
          presetConfirmHideTimer = null;
        }, 200);
      }
    }

    function openPresetConfirm(presetKey) {
      if (!presetConfirmNote || !BLESSING_PRESETS[presetKey] || !inputMsg) return;
      if (presetConfirmHideTimer) {
        clearTimeout(presetConfirmHideTimer);
        presetConfirmHideTimer = null;
      }
      pendingPresetKey = presetKey;
      var label = PRESET_LABELS[presetKey] || "祝福";
      var charCount = Array.from(String(inputMsg.value || "").trim()).length;
      if (presetConfirmText) {
        presetConfirmText.textContent = "套用「" + label + "」范本将替换已写的 " + charCount + " 字？";
      }
      closeInkPresets(false);
      presetConfirmNote.hidden = false;
      global.requestAnimationFrame(function () {
        if (presetConfirmNote && pendingPresetKey) {
          presetConfirmNote.classList.add("is-open");
        }
      });
      if (btnPresetCancel) {
        btnPresetCancel.focus();
      }
    }

    function applyBlessingPreset(presetKey, sourceBtn, withUndoSnapshot) {
      if (!BLESSING_PRESETS[presetKey] || !inputMsg) return;
      var prevText = inputMsg.value;
      var label = PRESET_LABELS[presetKey] || "祝福";

      inputMsg.value = BLESSING_PRESETS[presetKey];
      clearFieldInvalid(inputMsg);
      updateCounter();
      if (sourceBtn) {
        sourceBtn.classList.add("is-ink-chosen");
        setTimeout(function () {
          sourceBtn.classList.remove("is-ink-chosen");
        }, 300);
      }
      audio.playFontSwitch();
      scheduleCloseInkPresets(260);
      inputMsg.focus();
      syncScrollFade(inputMsg);

      if (withUndoSnapshot && prevText && prevText !== inputMsg.value) {
        showToastWithAction(
          "已替换为「" + label + "」范本",
          "撤销",
          function () {
            if (appState.currentScene !== "compose" || !inputMsg) return;
            inputMsg.value = prevText;
            clearFieldInvalid(inputMsg);
            updateCounter();
            syncScrollFade(inputMsg);
            audio.playPaperSwitch(appState.composePaper);
            inputMsg.focus();
            showToast("已恢复刚才手写的正文");
          },
          6200
        );
      }
    }

    function scheduleCloseInkPresets(delayMs) {
      if (!composeInkPresets || !composeInkPresets.classList.contains("is-ink-open")) return;
      if (inkCloseTimer) clearTimeout(inkCloseTimer);
      inkCloseTimer = setTimeout(function () {
        inkCloseTimer = null;
        closeInkPresets(false);
      }, delayMs || 180);
    }

    function hasMagicDiscovered(key) {
      try {
        return Boolean(global.localStorage && global.localStorage.getItem(key) === "1");
      } catch (e) {
        return false;
      }
    }

    function markMagicDiscovered(key) {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(key, "1");
        }
      } catch (e) {
        // Ignore private browsing storage limits
      }
    }

    function clearComposeWhispers() {
      for (var i = 0; i < wakeTimers.length; i++) {
        clearTimeout(wakeTimers[i]);
      }
      wakeTimers = [];
      if (composeZoomWhisper) composeZoomWhisper.classList.remove("is-visible");
      if (inkStampWhisper) inkStampWhisper.classList.remove("is-visible");
      if (composeSheet) composeSheet.classList.remove("is-crest-beckoning");
      if (composeInkPresets) composeInkPresets.classList.remove("is-ink-beckoning");
    }

    function scheduleComposeAwakening() {
      clearComposeWhispers();
      var needZoomHint = !hasMagicDiscovered("starlight_seen_zoom_magic");
      var needInkHint = !hasMagicDiscovered("starlight_seen_ink_magic");
      if (!needZoomHint && !needInkHint) return;

      // Beat 1: Celestial crest wakes with a soft starlight ripple + ephemeral sky whisper
      if (needZoomHint) {
        wakeTimers.push(setTimeout(function () {
          if (appState.currentScene !== "compose" || appState.composeZoomed) return;
          if (composeSheet) {
            composeSheet.classList.remove("is-crest-beckoning");
            void composeSheet.offsetWidth;
            composeSheet.classList.add("is-crest-beckoning");
            wakeTimers.push(setTimeout(function () {
              if (composeSheet) composeSheet.classList.remove("is-crest-beckoning");
            }, 1450));
          }
          if (btnComposeZoom && sky && typeof sky.spawnMagicWakeRing === "function") {
            var r = btnComposeZoom.getBoundingClientRect();
            if (r.width > 0) {
              sky.spawnMagicWakeRing(r.left + r.width * 0.5, r.top + r.height * 0.5, appState.composePaper);
            }
          }
          if (composeZoomWhisper) {
            composeZoomWhisper.classList.add("is-visible");
            wakeTimers.push(setTimeout(function () {
              if (composeZoomWhisper) composeZoomWhisper.classList.remove("is-visible");
            }, 4800));
          }
        }, 620));
      }

      // Beat 2: Witch ink stamp ripples softly + faint cotton-paper marginalia note beside stamp
      if (needInkHint) {
        wakeTimers.push(setTimeout(function () {
          if (
            appState.currentScene !== "compose" ||
            !composeInkPresets ||
            composeInkPresets.classList.contains("is-ink-open")
          ) {
            return;
          }
          composeInkPresets.classList.remove("is-ink-beckoning");
          void composeInkPresets.offsetWidth;
          composeInkPresets.classList.add("is-ink-beckoning");
          wakeTimers.push(setTimeout(function () {
            if (composeInkPresets) composeInkPresets.classList.remove("is-ink-beckoning");
          }, 1150));

          if (inkStampWhisper) {
            inkStampWhisper.classList.add("is-visible");
            wakeTimers.push(setTimeout(function () {
              if (inkStampWhisper) inkStampWhisper.classList.remove("is-visible");
            }, 7200));
          }
        }, needZoomHint ? 1320 : 620));
      }
    }

    function openComposer(mode) {
      if (appState.transitioning) return;
      if (intro.playing) intro.skip();
      appState.transitioning = true;
      setComposeZoom(false, { silent: true });
      closePresetConfirm(true);
      clearActionToast();
      closeInkPresets(true);
      clearComposeWhispers();
      game.stop();

      if (mode !== "edit") {
        appState.composeReturnScene = appState.currentScene === "letter" ? "letter" : "welcome";
      }

      clearFieldInvalid(inputTo);
      clearFieldInvalid(inputMsg);
      clearFieldInvalid(inputFrom);

      if (mode === "reply") {
        var origFrom = appState.letter.from;
        var origTo = appState.letter.to;
        inputTo.value = origFrom && origFrom !== "星光邮局" ? origFrom : "";
        inputFrom.value = origTo && origTo !== "亲爱的你" ? origTo : "";
        inputMsg.value = "";
        applyComposePaper(appState.letter.paper, { announce: false });
        applyComposeFont(appState.letter.font, { announce: false });
      } else if (mode === "edit" && appState.draft) {
        inputTo.value = appState.draft.to;
        inputMsg.value = appState.draft.msg;
        inputFrom.value = appState.draft.from;
        applyTheme(appState.draft.theme, { announce: false });
        applyComposePaper(appState.draft.paper, { announce: false });
        applyComposeFont(appState.draft.font, { announce: false });
      } else if (mode === "new") {
        if (appState.draft) {
          inputTo.value = appState.draft.to;
          inputMsg.value = appState.draft.msg;
          inputFrom.value = appState.draft.from;
          applyComposePaper(appState.draft.paper, { announce: false });
          applyComposeFont(appState.draft.font, { announce: false });
        } else {
          inputTo.value = "";
          inputMsg.value = "";
          inputFrom.value = "";
        }
      }
      updateCounter();

      audio.playLetterUnfold();

      var fromEl = getActiveSceneEl();
      transitionScenes(
        fromEl,
        composeScene,
        function () {
          appState.currentScene = "compose";
          stageEl.classList.add("is-letter-reading");
          syncSceneAudioAndCatState("compose");
          syncScrollFade(inputMsg);
        },
        function () {
          appState.transitioning = false;
          syncScrollFade(inputMsg);
          if (!inputTo.value) {
            inputTo.focus();
          } else if (!inputMsg.value) {
            inputMsg.focus();
          } else {
            inputFrom.focus();
          }
          scheduleComposeAwakening();
        }
      );
    }

    function closeComposer() {
      if (appState.transitioning) return;
      appState.transitioning = true;
      setComposeZoom(false, { silent: true });
      closePresetConfirm(true);
      clearActionToast();
      closeInkPresets(true);
      clearComposeWhispers();

      var targetIsLetter = appState.composeReturnScene === "letter";
      var targetEl = targetIsLetter ? letterScene : welcomeScene;

      transitionScenes(
        composeScene,
        targetEl,
        function () {
          appState.currentScene = targetIsLetter ? "letter" : "welcome";
          stageEl.classList.toggle("is-letter-reading", targetIsLetter);
          syncSceneAudioAndCatState(appState.currentScene);
          if (targetIsLetter && letterStage) {
            letterStage.classList.remove("is-letter-unfolding");
          }
        },
        function () {
          appState.transitioning = false;
        }
      );
    }

    function showCopyShareFeedback(copied, silentHint, isExtraLong, isShort) {
      if (copied) {
        if (btnCopyShareLabel) {
          btnCopyShareLabel.textContent = "已复制分享链接";
          if (copyResetTimer) clearTimeout(copyResetTimer);
          copyResetTimer = setTimeout(function () {
            btnCopyShareLabel.textContent = "复制分享链接";
          }, 2400);
        }
        if (isExtraLong && !isShort) {
          showToast("信件已封缄并复制链接（长信超过2000字，建议发送前先试开确认）");
        } else {
          showToast(
            silentHint
              ? (isShort ? "信件已封缄，极短分享链接已自动复制" : "信件已封缄，分享链接已自动复制")
              : "已复制分享链接，发给 TA 拆封吧"
          );
        }
      } else if (!silentHint) {
        showToast("当前环境暂不支持自动复制，请稍后重试");
      } else {
        showToast("信件已封缄，点击下方按钮即可复制分享链接");
      }
    }

    function performCopyShare(silentHint, isExtraLong) {
      if (!appState.shareUrl) return;
      copyTextToClipboard(appState.shareUrl).then(function (copied) {
        showCopyShareFeedback(copied, silentHint, isExtraLong);
      });
    }

    function hideAnyToast() {
      var toastEl = document.getElementById("toast");
      if (!toastEl) return;
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      toastEl.classList.remove("is-visible", "has-action");
    }

    function clearSealCeremony() {
      for (var i = 0; i < sealCeremonyTimers.length; i++) {
        clearTimeout(sealCeremonyTimers[i]);
      }
      sealCeremonyTimers = [];
      if (sealCeremonyEl) {
        sealCeremonyEl.classList.remove(
          "is-phase-fold",
          "is-phase-fold-active",
          "is-phase-slip",
          "is-phase-flap",
          "is-phase-stamp"
        );
        sealCeremonyEl.hidden = true;
      }
    }

    function measureShareEnvelopeRect() {
      if (shareScene && shareEnvelopeDisplay) {
        var wasComposeHidden = composeScene ? composeScene.hidden : true;
        var prevVis = shareScene.style.visibility;
        var prevPos = shareScene.style.position;
        if (composeScene) composeScene.hidden = true;
        shareScene.style.visibility = "hidden";
        shareScene.hidden = false;
        var rect = shareEnvelopeDisplay.getBoundingClientRect();
        shareScene.hidden = true;
        shareScene.style.visibility = prevVis;
        shareScene.style.position = prevPos;
        if (composeScene) composeScene.hidden = wasComposeHidden;
        if (rect.width > 40 && rect.height > 30) {
          return rect;
        }
      }
      var vw = global.innerWidth || 1280;
      var vh = global.innerHeight || 720;
      var w = Math.min(340, Math.max(240, vw * 0.24));
      var h = w * (1046 / 1708);
      return { left: (vw - w) * 0.5, top: vh * 0.34 - h * 0.5, width: w, height: h };
    }

    function handleSealSubmit(evt) {
      if (evt) evt.preventDefault();
      if (appState.transitioning) return;

      var codec = global.StarlightCodec;
      var toVal = codec.sanitizeLine(inputTo.value, codec.MAX_NAME_LEN, "");
      var msgVal = codec.sanitizeMessage(inputMsg.value, codec.MAX_MSG_LEN, "");
      var fromVal = codec.sanitizeLine(inputFrom.value, codec.MAX_NAME_LEN, "");

      if (!toVal) {
        flagFieldInvalid(inputTo, "请先写上收件人姓名");
        return;
      }
      if (!msgVal) {
        flagFieldInvalid(inputMsg, "请先写下一段祝福内容吧");
        return;
      }
      if (!fromVal) {
        flagFieldInvalid(inputFrom, "别忘了留下你的寄件人落款");
        return;
      }

      var draft = {
        to: toVal,
        from: fromVal,
        msg: msgVal,
        theme: appState.activeTheme,
        paper: appState.composePaper,
        font: appState.composeFont
      };
      var msgLen = Array.from(msgVal).length;
      var isExtraLong = msgLen > 2000;

      appState.transitioning = true;
      appState.draft = draft;
      setComposeZoom(false, { silent: true });
      closePresetConfirm(true);
      hideAnyToast();
      closeInkPresets(true);
      clearComposeWhispers();
      clearSealCeremony();

      // Start generating the 1-line short link (with instant ?d= fallback) in parallel with Beat 1!
      var shareResultPromise = codec.createShortShareUrlAsync(draft, global.location);
      var earlyCopyPromise = shareResultPromise.then(function (result) {
        appState.shareUrl = result.url;
        return copyTextToClipboard(result.url).then(function (copied) {
          return { copied: copied, isShort: Boolean(result.isShort) };
        });
      });

      var paperLabel = (PAPER_CONFIG[draft.paper] || PAPER_CONFIG.vintage).label;
      var fontLabel = (FONT_CONFIG[draft.font] || FONT_CONFIG.serif).label;
      if (shareEnvelopeRecipient) {
        shareEnvelopeRecipient.textContent = "致 " + draft.to;
        shareEnvelopeRecipient.hidden = false;
      }
      if (shareSubtitle) {
        shareSubtitle.textContent =
          "寄给 " + draft.to + " 的「" + paperLabel + " · " + fontLabel + "」星光信已就绪，把专属链接发给 TA 吧。";
      }
      if (btnCopyShareLabel) {
        btnCopyShareLabel.textContent = "复制分享链接";
      }

      var reducedMotion = global.matchMedia
        ? global.matchMedia("(prefers-reduced-motion: reduce)").matches
        : false;

      if (reducedMotion || !sealCeremonyEl || !sealStageAnchorEl) {
        audio.playSealStamp();
        sky.spawnBurstAt(global.innerWidth * 0.5, global.innerHeight * 0.44, 1.35);
        transitionScenes(
          composeScene,
          shareScene,
          function () {
            appState.currentScene = "share";
            stageEl.classList.remove("is-letter-reading");
            syncSceneAudioAndCatState("share");
            if (shareEnvelopeDisplay) {
              shareEnvelopeDisplay.classList.remove("is-seal-stamped");
              void shareEnvelopeDisplay.offsetWidth;
              shareEnvelopeDisplay.classList.add("is-seal-stamped");
            }
          },
          function () {
            appState.transitioning = false;
            earlyCopyPromise.then(function (res) {
              showCopyShareFeedback(res.copied, true, isExtraLong, res.isShort);
            });
          }
        );
        return;
      }

      // Measure exact pixel landing rect of #share-envelope-display for a zero-jump handoff!
      var targetRect = measureShareEnvelopeRect();
      sealCeremonyEl.setAttribute("data-paper", draft.paper);
      sealCeremonyEl.setAttribute("data-letter-font", draft.font);
      if (sealCopyToEl) sealCopyToEl.textContent = "致 " + draft.to + "：";
      if (sealCopyExcerptEl) sealCopyExcerptEl.textContent = draft.msg;
      if (sealCopySigEl) sealCopySigEl.textContent = "来自 " + draft.from;
      if (sealCeremonyRecipientEl) {
        sealCeremonyRecipientEl.textContent = "致 " + draft.to;
      }

      sealStageAnchorEl.style.left = targetRect.left.toFixed(1) + "px";
      sealStageAnchorEl.style.top = targetRect.top.toFixed(1) + "px";
      sealStageAnchorEl.style.width = targetRect.width.toFixed(1) + "px";
      sealStageAnchorEl.style.height = targetRect.height.toFixed(1) + "px";

      // Beat 1 (0–650ms): Compose softly exits while the chosen stationery folds in 3D
      composeScene.classList.add("is-exiting");
      sealCeremonyEl.hidden = false;
      sealCeremonyEl.classList.add("is-phase-fold");

      sealCeremonyTimers.push(setTimeout(function () {
        composeScene.hidden = true;
        composeScene.classList.remove("is-exiting");
        stageEl.classList.remove("is-letter-reading");
      }, 200));

      global.requestAnimationFrame(function () {
        global.requestAnimationFrame(function () {
          if (!sealCeremonyEl || sealCeremonyEl.hidden) return;
          sealCeremonyEl.classList.add("is-phase-fold-active");
          if (typeof audio.playPaperFold === "function") {
            audio.playPaperFold();
          }
        });
      });

      // Beat 2a (650ms): Open cotton envelope rises & folded letter slips smoothly inside pocket
      sealCeremonyTimers.push(setTimeout(function () {
        if (!sealCeremonyEl) return;
        sealCeremonyEl.classList.add("is-phase-slip");
        if (typeof audio.playEnvelopeSlip === "function") {
          audio.playEnvelopeSlip();
        }
      }, 650));

      // Beat 2b (970ms): Triangular cotton flap folds snugly shut
      sealCeremonyTimers.push(setTimeout(function () {
        if (!sealCeremonyEl) return;
        sealCeremonyEl.classList.add("is-phase-flap");
      }, 970));

      // Beat 3 (1300ms): 4K sealed envelope blooms + crimson wax-seal impact + cat & witch celebrate!
      sealCeremonyTimers.push(setTimeout(function () {
        if (!sealCeremonyEl) return;
        sealCeremonyEl.classList.add("is-phase-stamp");
        audio.playSealStamp();

        var sealX = targetRect.left + targetRect.width * 0.49;
        var sealY = targetRect.top + targetRect.height * 0.56;
        sky.spawnBurstAt(sealX, sealY, 1.45);
        sky.spawnMeteor(true);
        if (cat) {
          cat.blink(true);
          cat.twitchEar(true);
        }
        if (intro && typeof intro.celebrateSealDust === "function") {
          intro.celebrateSealDust();
        }
      }, 1300));

      // 1850ms: Seamless zero-jump handoff to #scene-share (copy & buttons fade in below envelope)
      sealCeremonyTimers.push(setTimeout(function () {
        appState.currentScene = "share";
        syncSceneAudioAndCatState("share");
        shareScene.classList.add("is-ceremony-entering");
        shareScene.hidden = false;
        clearSealCeremony();

        global.requestAnimationFrame(function () {
          global.requestAnimationFrame(function () {
            shareScene.classList.remove("is-ceremony-entering");
            appState.transitioning = false;
            earlyCopyPromise.then(function (res) {
              showCopyShareFeedback(res.copied, true, isExtraLong, res.isShort);
            });
          });
        });
      }, 1850));
    }

    function previewAsRecipient() {
      if (appState.transitioning || !appState.draft) return;

      appState.letter = Object.assign({}, appState.draft);
      appState.isShared = true;
      applyTheme(appState.letter.theme, { announce: false });
      renderWelcomeState(appState);

      if (
        appState.shareUrl &&
        global.history &&
        typeof global.history.replaceState === "function" &&
        (global.location.protocol === "http:" || global.location.protocol === "https:")
      ) {
        try {
          // Keep preview URL at root /?m=<id> rather than /m/<id> so relative asset paths stay intact
          var previewUrl = appState.shareUrl;
          var shortMatch = previewUrl.match(/^(https?:\/\/[^/?#]+)\/m\/([a-z0-9]{6,16})\/?$/i);
          if (shortMatch) {
            previewUrl = shortMatch[1] + "/?m=" + shortMatch[2].toLowerCase();
          }
          global.history.replaceState(null, "", previewUrl);
        } catch (e) {
          // Ignore restricted history updates
        }
      }

      returnToWelcome(null, true);
    }

    // Smart Starlight Curtain & first-gesture audio unlock
    var audioUnlocked = false;
    var awaitingIntroCurtain = false;

    function launchIntroFromCurtain(evt, withSound) {
      if (!awaitingIntroCurtain) return;
      awaitingIntroCurtain = false;
      audioUnlocked = true;
      document.removeEventListener("pointerdown", unlockAudioOnce, true);
      document.removeEventListener("keydown", unlockAudioOnce, true);

      if (withSound !== false && !audio.isMuted()) {
        audio.setTheme(appState.activeTheme);
        audio.setSceneMix("welcome");
        audio.unlockForIntro();
      }

      if (evt && typeof evt.clientX === "number" && evt.clientX > 0) {
        sky.spawnBurstAt(evt.clientX, evt.clientY, 0.9);
      } else {
        sky.spawnBurstAt(global.innerWidth * 0.5, global.innerHeight * 0.44, 0.9);
      }

      if (stageEl) {
        stageEl.classList.remove("is-intro-awaiting");
      }
      if (introCurtain) {
        introCurtain.classList.add("is-leaving");
        setTimeout(function () {
          introCurtain.hidden = true;
          introCurtain.classList.remove("is-leaving");
        }, 430);
      }
      intro.start();
    }

    function unlockAudioOnce(evt) {
      if (audioUnlocked || awaitingIntroCurtain) return;
      if (evt && btnSound && btnSound.contains(evt.target)) {
        audioUnlocked = true;
        document.removeEventListener("pointerdown", unlockAudioOnce, true);
        document.removeEventListener("keydown", unlockAudioOnce, true);
        return;
      }
      audioUnlocked = true;
      audio.setTheme(appState.activeTheme);
      audio.setSceneMix(appState.currentScene);
      audio.unlockAndStartAmbient();
      document.removeEventListener("pointerdown", unlockAudioOnce, true);
      document.removeEventListener("keydown", unlockAudioOnce, true);
    }
    document.addEventListener("pointerdown", unlockAudioOnce, { capture: true, passive: true });
    document.addEventListener("keydown", unlockAudioOnce, { capture: true, passive: true });

    if (introCurtain) {
      introCurtain.addEventListener("click", function (evt) {
        launchIntroFromCurtain(evt, true);
      });
    }

    // Event bindings
    if (btnSound) {
      btnSound.addEventListener("click", function () {
        var muted = audio.toggleMute();
        syncSoundButton(btnSound, muted);
        showToast(muted ? "已静音" : "已开启星光氛围与音效");
        if (awaitingIntroCurtain && muted) {
          launchIntroFromCurtain(null, false);
        }
      });
    }

    if (btnCatPet) {
      btnCatPet.addEventListener("click", function (evt) {
        evt.stopPropagation();
        audio.setTheme(appState.activeTheme);
        audio.unlockAndStartAmbient();
        cat.petReact(audio, sky);
      });
    }

    if (btnWitchInteract) {
      btnWitchInteract.addEventListener("click", function (evt) {
        evt.stopPropagation();
        audio.setTheme(appState.activeTheme);
        audio.unlockAndStartAmbient();
        intro.interactWitch();
      });
    }

    for (var ti = 0; ti < themeChoiceBtns.length; ti++) {
      themeChoiceBtns[ti].addEventListener("click", function () {
        applyTheme(this.getAttribute("data-theme-choice"), { announce: true });
      });
    }

    for (var ppi = 0; ppi < paperChoiceBtns.length; ppi++) {
      paperChoiceBtns[ppi].addEventListener("click", function () {
        applyComposePaper(this.getAttribute("data-paper-choice"), { announce: true });
      });
    }

    for (var fi = 0; fi < fontChoiceBtns.length; fi++) {
      fontChoiceBtns[fi].addEventListener("click", function () {
        applyComposeFont(this.getAttribute("data-font-choice"), { announce: true });
      });
    }

    if (btnBrandHome) {
      btnBrandHome.addEventListener("click", function (evt) {
        if (awaitingIntroCurtain) {
          evt.preventDefault();
          launchIntroFromCurtain(evt, true);
          return;
        }
        if (appState.currentScene === "welcome") {
          evt.preventDefault();
          intro.replay();
        } else {
          returnToWelcome(evt, false);
        }
      });
    }

    if (btnEnvelope) {
      btnEnvelope.addEventListener("click", startStarGame);
    }

    if (btnCompose) {
      btnCompose.addEventListener("click", function () {
        openComposer("new");
      });
    }

    if (btnLetterReply) {
      btnLetterReply.addEventListener("click", function () {
        var isFriendLetter = Boolean(
          appState.isShared && appState.letter && appState.letter.from && appState.letter.from !== "星光邮局"
        );
        openComposer(isFriendLetter ? "reply" : "new");
      });
    }

    if (btnLetterReplay) {
      btnLetterReplay.addEventListener("click", function (evt) {
        returnToWelcome(evt, true);
      });
    }

    if (btnComposeCancel) {
      btnComposeCancel.addEventListener("click", closeComposer);
    }

    if (btnComposeZoom) {
      btnComposeZoom.addEventListener("click", function () {
        if (appState.currentScene !== "compose" || appState.transitioning) return;
        setComposeZoom(!appState.composeZoomed, { silent: false });
      });
    }

    document.addEventListener("keydown", function (evt) {
      if (awaitingIntroCurtain && (evt.key === "Enter" || evt.key === " ")) {
        if (!evt.target || evt.target === document.body || evt.target === introCurtain) {
          evt.preventDefault();
          launchIntroFromCurtain(null, true);
          return;
        }
      }
      if (evt.key === "Escape" && appState.currentScene === "compose") {
        if (pendingPresetKey) {
          closePresetConfirm(false);
          if (inputMsg) inputMsg.focus();
        } else if (composeInkPresets && composeInkPresets.classList.contains("is-ink-open")) {
          closeInkPresets(false);
          if (btnInkStamp) btnInkStamp.focus();
        } else if (appState.composeZoomed) {
          setComposeZoom(false, { silent: false });
        }
      }
    });

    if (composeInkPresets && btnInkStamp) {
      btnInkStamp.addEventListener("pointerenter", function (evt) {
        if (evt.pointerType === "touch") return;
        openInkPresets(true);
      });

      btnInkStamp.addEventListener("click", function (evt) {
        evt.stopPropagation();
        if (composeInkPresets.classList.contains("is-ink-open")) {
          if (Date.now() - inkOpenedAt < 350) return;
          closeInkPresets(false);
        } else {
          openInkPresets(true);
        }
      });

      composeInkPresets.addEventListener("pointerenter", function (evt) {
        if (evt.pointerType === "touch") return;
        if (composeInkPresets.classList.contains("is-ink-open") && inkCloseTimer) {
          clearTimeout(inkCloseTimer);
          inkCloseTimer = null;
        }
      });

      composeInkPresets.addEventListener("pointerleave", function (evt) {
        if (evt.pointerType === "touch") return;
        scheduleCloseInkPresets(180);
      });

      composeInkPresets.addEventListener("focusin", function () {
        openInkPresets(false);
      });

      composeInkPresets.addEventListener("focusout", function (evt) {
        if (!composeInkPresets.contains(evt.relatedTarget) && !inkCloseTimer) {
          scheduleCloseInkPresets(220);
        }
      });

      document.addEventListener("pointerdown", function (evt) {
        if (
          pendingPresetKey &&
          presetConfirmNote &&
          !presetConfirmNote.contains(evt.target) &&
          !composeInkPresets.contains(evt.target)
        ) {
          closePresetConfirm(false);
        }
        if (
          composeInkPresets.classList.contains("is-ink-open") &&
          !composeInkPresets.contains(evt.target)
        ) {
          closeInkPresets(false);
        }
      });
    }

    if (btnPresetConfirm) {
      btnPresetConfirm.addEventListener("click", function () {
        var key = pendingPresetKey;
        closePresetConfirm(true);
        if (key) {
          applyBlessingPreset(key, null, true);
        }
      });
    }

    if (btnPresetCancel) {
      btnPresetCancel.addEventListener("click", function () {
        closePresetConfirm(false);
        if (inputMsg) inputMsg.focus();
      });
    }

    if (composeForm) {
      composeForm.addEventListener("submit", handleSealSubmit);
    }

    function handleQuillInput(evt) {
      var inputType = evt && evt.inputType ? evt.inputType : "";
      var isDelete = inputType.indexOf("delete") === 0;
      audio.playQuillStroke(isDelete);
    }

    if (inputTo) {
      inputTo.addEventListener("input", function (evt) {
        clearFieldInvalid(inputTo);
        handleQuillInput(evt);
      });
    }
    bindHairlineScrollRail(letterBodyScroll, letterScrollRail, letterScrollThumb);
    bindHairlineScrollRail(inputMsg, composeScrollRail, composeScrollThumb);

    if (btnLetterScrollMore && letterBodyScroll) {
      btnLetterScrollMore.addEventListener("click", function () {
        var remaining = letterBodyScroll.scrollHeight - (letterBodyScroll.scrollTop + letterBodyScroll.clientHeight);
        if (remaining <= 4) return;
        var step = Math.max(120, Math.round(letterBodyScroll.clientHeight * 0.78));
        var targetTop =
          remaining - step < 48
            ? letterBodyScroll.scrollHeight
            : letterBodyScroll.scrollTop + step;
        if (typeof letterBodyScroll.scrollTo === "function") {
          letterBodyScroll.scrollTo({ top: targetTop, behavior: "smooth" });
        } else {
          letterBodyScroll.scrollTop = targetTop;
        }
      });
    }

    if (typeof global.ResizeObserver === "function") {
      var scrollResizeObserver = new global.ResizeObserver(function () {
        if (appState.currentScene === "letter") {
          syncScrollFade(letterBodyScroll);
        } else if (appState.currentScene === "compose") {
          syncScrollFade(inputMsg);
        }
      });
      if (letterBodyScroll) scrollResizeObserver.observe(letterBodyScroll);
      if (inputMsg) scrollResizeObserver.observe(inputMsg);
    }

    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === "function") {
      document.fonts.ready.then(function () {
        syncScrollFade(letterBodyScroll);
        syncScrollFade(inputMsg);
      });
    }

    if (letterBodyScroll) {
      letterBodyScroll.addEventListener("scroll", function () {
        syncScrollFade(letterBodyScroll);
      }, { passive: true });
    }

    if (inputMsg) {
      inputMsg.addEventListener("input", function (evt) {
        if (pendingPresetKey) {
          closePresetConfirm(false);
        }
        clearFieldInvalid(inputMsg);
        updateCounter();
        syncScrollFade(inputMsg);
        handleQuillInput(evt);
      });
      inputMsg.addEventListener("scroll", function () {
        syncScrollFade(inputMsg);
      }, { passive: true });
    }

    global.addEventListener("resize", function () {
      syncScrollFade(letterBodyScroll);
      syncScrollFade(inputMsg);
    }, { passive: true });
    if (inputFrom) {
      inputFrom.addEventListener("input", function (evt) {
        clearFieldInvalid(inputFrom);
        handleQuillInput(evt);
      });
    }

    for (var pi = 0; pi < presetBtns.length; pi++) {
      presetBtns[pi].addEventListener("click", function () {
        // Ignore accidental click landing under the dissolving stamp while the ink is still mid-blooming
        if (composeInkPresets && (!composeInkPresets.classList.contains("is-ink-open") || Date.now() - inkOpenedAt < 260)) {
          return;
        }
        var btn = this;
        var key = btn.getAttribute("data-preset");
        if (!BLESSING_PRESETS[key] || !inputMsg) return;

        if (shouldConfirmPresetOverwrite(inputMsg.value)) {
          openPresetConfirm(key);
        } else {
          closePresetConfirm(true);
          applyBlessingPreset(key, btn, false);
        }
      });
    }

    if (btnCopyShare) {
      btnCopyShare.addEventListener("click", function () {
        audio.playEnterChime();
        performCopyShare(false, false);
      });
    }

    if (btnPreviewRecipient) {
      btnPreviewRecipient.addEventListener("click", previewAsRecipient);
    }

    if (btnEditLetter) {
      btnEditLetter.addEventListener("click", function () {
        openComposer("edit");
      });
    }

    // Smart Starlight Curtain: play audible 5s witch delivery immediately if browser permits
    // autoplay (or user muted); otherwise show a minimal live-sky curtain so first tap unlocks 100% sound.
    if (audio.probeAutoplayAllowed()) {
      if (!audio.isMuted()) {
        audioUnlocked = true;
        audio.setTheme(appState.activeTheme);
        audio.setSceneMix("welcome");
        audio.unlockForIntro();
      }
      intro.start();
    } else if (introCurtain) {
      awaitingIntroCurtain = true;
      if (stageEl) {
        stageEl.classList.add("is-intro-awaiting");
      }
      if (btnSkipIntro) {
        btnSkipIntro.hidden = true;
      }
      introCurtain.hidden = false;
    } else {
      intro.start();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);

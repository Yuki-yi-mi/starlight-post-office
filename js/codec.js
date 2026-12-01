/* ==========================================================================
   星光邮局 v1.0 — Share Link Codec, Deflate Compression & Input Sanitizer
   Supports unlimited heartfelt blessings via UTF-8 + optional deflate-raw
   compression ("z." prefix) + smart ?d= / #d= routing (zero HTTP 414).
   Payload: { r: to, s: from, m: msg, t: theme, p: paper, f: font }
   ========================================================================== */

(function (global) {
  "use strict";

  var VALID_THEMES = ["midnight", "dawn", "aurora"];
  var LEGACY_THEME_MAP = {
    sakura: "dawn",
    snow: "aurora"
  };

  var VALID_PAPERS = ["vintage", "sakura", "snow"];
  var VALID_FONTS = ["serif", "kai", "hand", "brush"];

  var MAX_NAME_LEN = 40;
  var MAX_MSG_LEN = 12000; // Soft safety ceiling against abusive URLs; no UI maxlength cap
  var QUERY_TOKEN_THRESHOLD = 1600; // Tokens longer than this automatically route to #d=

  var DEFAULT_LETTER = Object.freeze({
    to: "亲爱的你",
    from: "星光邮局",
    msg: "你好呀，我是刚骑着扫帚从海湾飞来的邮差魔女。\n我的工作，是在星河、拂晓与极光之间穿行，替人们把散落在人海里的牵挂与祝福，妥帖地放进收信人的掌心。\n愿你接住的这五颗星光，能替你照亮接下来的路。要是有想寄给某人的心意，随时写给我，我这就替你出发。",
    theme: "midnight",
    paper: "vintage",
    font: "serif"
  });

  function sanitizeLine(value, maxLen, fallback) {
    if (typeof value !== "string") return fallback;
    var cleaned = value
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return fallback;
    return Array.from(cleaned).slice(0, maxLen).join("");
  }

  function sanitizeMessage(value, maxLen, fallback) {
    if (typeof value !== "string") return fallback;
    var cleaned = value
      .replace(/\r\n?/g, "\n")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .trim();
    if (!cleaned) return fallback;
    if (typeof maxLen === "number" && maxLen > 0) {
      return Array.from(cleaned).slice(0, maxLen).join("");
    }
    return cleaned;
  }

  function sanitizeTheme(value) {
    if (VALID_THEMES.indexOf(value) !== -1) return value;
    if (value && LEGACY_THEME_MAP[value]) return LEGACY_THEME_MAP[value];
    return DEFAULT_LETTER.theme;
  }

  function sanitizePaper(value) {
    return VALID_PAPERS.indexOf(value) !== -1 ? value : DEFAULT_LETTER.paper;
  }

  function sanitizeFont(value) {
    return VALID_FONTS.indexOf(value) !== -1 ? value : DEFAULT_LETTER.font;
  }

  function bytesToBase64Url(bytes) {
    var chunks = [];
    var chunkSize = 0x8000;
    for (var i = 0; i < bytes.length; i += chunkSize) {
      var sub = bytes.subarray(i, i + chunkSize);
      chunks.push(String.fromCharCode.apply(null, sub));
    }
    return btoa(chunks.join(""))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }

  function base64UrlToBytes(str) {
    var trimmed = typeof str === "string" ? str.trim().replace(/=+$/, "") : "";
    if (!trimmed || !/^[A-Za-z0-9_-]+$/.test(trimmed)) {
      throw new Error("Invalid Base64URL characters");
    }
    var padded = trimmed.replace(/-/g, "+").replace(/_/g, "/");
    while (padded.length % 4 !== 0) {
      padded += "=";
    }
    var binary = atob(padded);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function readStreamBytes(stream) {
    return new Response(stream).arrayBuffer().then(function (buf) {
      return new Uint8Array(buf);
    });
  }

  function compressBytes(bytes) {
    if (typeof global.CompressionStream !== "function" || typeof global.Response !== "function") {
      return Promise.resolve(null);
    }
    try {
      var cs = new global.CompressionStream("deflate-raw");
      var writer = cs.writable.getWriter();
      writer.write(bytes).catch(function () {});
      writer.close().catch(function () {});
      return readStreamBytes(cs.readable).catch(function () {
        return null;
      });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  function decompressBytes(bytes) {
    if (typeof global.DecompressionStream !== "function" || typeof global.Response !== "function") {
      return Promise.reject(new Error("DecompressionStream unavailable"));
    }
    try {
      var ds = new global.DecompressionStream("deflate-raw");
      var writer = ds.writable.getWriter();
      writer.write(bytes).catch(function () {});
      writer.close().catch(function () {});
      return readStreamBytes(ds.readable);
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function buildPayload(input) {
    var payload = {
      r: sanitizeLine(input && input.to, MAX_NAME_LEN, DEFAULT_LETTER.to),
      s: sanitizeLine(input && input.from, MAX_NAME_LEN, DEFAULT_LETTER.from),
      m: sanitizeMessage(input && input.msg, MAX_MSG_LEN, DEFAULT_LETTER.msg),
      t: sanitizeTheme(input && input.theme)
    };
    var paper = sanitizePaper(input && input.paper);
    var font = sanitizeFont(input && input.font);
    if (paper !== DEFAULT_LETTER.paper) payload.p = paper;
    if (font !== DEFAULT_LETTER.font) payload.f = font;
    return payload;
  }

  function parsePayloadObject(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Decoded payload is not an object");
    }
    // Legacy compatibility: if old share link had t:"sakura"|"snow" without p, infer matching paper too!
    var inferredPaper = parsed.p;
    if (!inferredPaper && (parsed.t === "sakura" || parsed.t === "snow")) {
      inferredPaper = parsed.t;
    }
    return {
      to: sanitizeLine(parsed.r, MAX_NAME_LEN, DEFAULT_LETTER.to),
      from: sanitizeLine(parsed.s, MAX_NAME_LEN, DEFAULT_LETTER.from),
      msg: sanitizeMessage(parsed.m, MAX_MSG_LEN, DEFAULT_LETTER.msg),
      theme: sanitizeTheme(parsed.t),
      paper: sanitizePaper(inferredPaper),
      font: sanitizeFont(parsed.f)
    };
  }

  function encodeLetter(input) {
    var json = JSON.stringify(buildPayload(input));
    var bytes = new TextEncoder().encode(json);
    return bytesToBase64Url(bytes);
  }

  function encodeLetterAsync(input) {
    var json = JSON.stringify(buildPayload(input));
    var rawBytes = new TextEncoder().encode(json);
    var plainToken = bytesToBase64Url(rawBytes);

    if (rawBytes.length < 96) {
      return Promise.resolve(plainToken);
    }

    return compressBytes(rawBytes).then(function (compressed) {
      if (!compressed || compressed.length + 2 >= rawBytes.length) {
        return plainToken;
      }
      var zToken = "z." + bytesToBase64Url(compressed);
      return zToken.length < plainToken.length ? zToken : plainToken;
    });
  }

  function decodeLetter(encoded) {
    if (typeof encoded !== "string" || !encoded || encoded.length > 64000) {
      throw new Error("Encoded payload invalid or too long");
    }
    if (encoded.indexOf("z.") === 0) {
      throw new Error("Compressed payload requires decodeLetterAsync");
    }
    var bytes = base64UrlToBytes(encoded);
    var json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return parsePayloadObject(JSON.parse(json));
  }

  function decodeLetterAsync(encoded) {
    if (typeof encoded !== "string" || !encoded || encoded.length > 64000) {
      return Promise.reject(new Error("Encoded payload invalid or too long"));
    }
    if (encoded.indexOf("z.") === 0) {
      try {
        var compressedBytes = base64UrlToBytes(encoded.slice(2));
        return decompressBytes(compressedBytes).then(function (rawBytes) {
          var json = new TextDecoder("utf-8", { fatal: true }).decode(rawBytes);
          return parsePayloadObject(JSON.parse(json));
        });
      } catch (err) {
        return Promise.reject(err);
      }
    }
    try {
      return Promise.resolve(decodeLetter(encoded));
    } catch (err) {
      return Promise.reject(err);
    }
  }

  function extractTokenFromLocation(loc) {
    var searchParams = new URLSearchParams(loc.search || "");
    if (searchParams.has("d")) {
      return { kind: "data", value: searchParams.get("d") || "" };
    }
    var rawHash = (loc.hash || "").replace(/^#/, "");
    if (rawHash) {
      var hashParams = new URLSearchParams(rawHash);
      if (hashParams.has("d")) {
        return { kind: "data", value: hashParams.get("d") || "" };
      }
    }
    if (searchParams.has("to")) {
      return { kind: "preview_to", value: searchParams.get("to") || "" };
    }
    return { kind: "none", value: "" };
  }

  function formatShareUrlFromToken(token, loc) {
    var source = loc || global.location;
    var base;
    if (source && source.origin && source.origin !== "null") {
      base = source.origin + (source.pathname || "/");
    } else if (source && source.href) {
      base = source.href.split(/[?#]/)[0];
    } else {
      base = "./";
    }
    var separator = token.length > QUERY_TOKEN_THRESHOLD ? "#d=" : "?d=";
    return base + separator + token;
  }

  function buildShareUrl(letter, loc) {
    return formatShareUrlFromToken(encodeLetter(letter), loc);
  }

  function buildShareUrlAsync(letter, loc) {
    return encodeLetterAsync(letter).then(function (token) {
      return formatShareUrlFromToken(token, loc);
    });
  }

  function parseFromLocation(loc) {
    var source = loc || global.location;
    var token = extractTokenFromLocation(source);

    if (token.kind === "none") {
      return {
        letter: Object.assign({}, DEFAULT_LETTER),
        isShared: false,
        hasError: false,
        needsAsync: false
      };
    }

    if (token.kind === "preview_to") {
      var previewName = sanitizeLine(token.value, MAX_NAME_LEN, "");
      if (!previewName) {
        return {
          letter: Object.assign({}, DEFAULT_LETTER),
          isShared: false,
          hasError: false,
          needsAsync: false
        };
      }
      return {
        letter: Object.assign({}, DEFAULT_LETTER, { to: previewName }),
        isShared: true,
        hasError: false,
        needsAsync: false
      };
    }

    if (token.value.indexOf("z.") === 0) {
      return {
        letter: Object.assign({}, DEFAULT_LETTER),
        isShared: true,
        hasError: false,
        needsAsync: true,
        rawToken: token.value
      };
    }

    try {
      var decoded = decodeLetter(token.value);
      return {
        letter: decoded,
        isShared: true,
        hasError: false,
        needsAsync: false
      };
    } catch (err) {
      return {
        letter: Object.assign({}, DEFAULT_LETTER),
        isShared: false,
        hasError: true,
        needsAsync: false
      };
    }
  }

  function parseFromLocationAsync(loc) {
    var syncResult = parseFromLocation(loc);
    if (!syncResult.needsAsync) {
      return Promise.resolve(syncResult);
    }
    return decodeLetterAsync(syncResult.rawToken).then(
      function (decoded) {
        return {
          letter: decoded,
          isShared: true,
          hasError: false,
          needsAsync: false
        };
      },
      function () {
        return {
          letter: Object.assign({}, DEFAULT_LETTER),
          isShared: false,
          hasError: true,
          needsAsync: false
        };
      }
    );
  }

  global.StarlightCodec = {
    DEFAULT_LETTER: DEFAULT_LETTER,
    VALID_THEMES: VALID_THEMES,
    VALID_PAPERS: VALID_PAPERS,
    VALID_FONTS: VALID_FONTS,
    MAX_NAME_LEN: MAX_NAME_LEN,
    MAX_MSG_LEN: MAX_MSG_LEN,
    sanitizeLine: sanitizeLine,
    sanitizeMessage: sanitizeMessage,
    sanitizeTheme: sanitizeTheme,
    sanitizePaper: sanitizePaper,
    sanitizeFont: sanitizeFont,
    encodeLetter: encodeLetter,
    encodeLetterAsync: encodeLetterAsync,
    decodeLetter: decodeLetter,
    decodeLetterAsync: decodeLetterAsync,
    buildShareUrl: buildShareUrl,
    buildShareUrlAsync: buildShareUrlAsync,
    parseFromLocation: parseFromLocation,
    parseFromLocationAsync: parseFromLocationAsync
  };
})(window);

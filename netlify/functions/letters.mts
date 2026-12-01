import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { randomBytes } from "node:crypto";

const VALID_THEMES = new Set(["midnight", "dawn", "aurora"]);
const VALID_PAPERS = new Set(["vintage", "sakura", "snow"]);
const VALID_FONTS = new Set(["serif", "kai", "hand", "brush"]);
const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const ID_LENGTH = 8;
const MAX_NAME_LEN = 40;
const MAX_MSG_LEN = 12000;
const MAX_BODY_BYTES = 64 * 1024;
const ALLOWED_ORIGINS = new Set([
  "https://yuki-yi-mi.github.io",
  "https://starlight-post-office.netlify.app",
]);

interface StoredLetter {
  to: string;
  from: string;
  msg: string;
  theme: string;
  paper: string;
  font: string;
  createdAt: number;
}

function sanitizeLine(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(cleaned).slice(0, maxLen).join("");
}

function sanitizeMessage(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  const cleaned = value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  return Array.from(cleaned).slice(0, maxLen).join("");
}

function generateShortId(): string {
  const bytes = randomBytes(ID_LENGTH);
  let out = "";
  for (let i = 0; i < ID_LENGTH; i++) {
    out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return out;
}

function openLettersStore(context: Context) {
  const isProd = context.deploy?.context === "production";
  const storeName = isProd ? "starlight-letters" : "starlight-letters-preview";
  return getStore({ name: storeName, consistency: "strong" });
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get("origin") || "").trim();
  if (!origin || !ALLOWED_ORIGINS.has(origin)) {
    return {};
  }
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Content-Type, Accept",
    "access-control-max-age": "86400",
  };
}

function jsonResponse(req: Request, data: unknown, status: number, cacheControl: string) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cacheControl,
      "x-content-type-options": "nosniff",
      vary: "Origin",
      ...buildCorsHeaders(req),
    },
  });
}

export default async (req: Request, context: Context) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        vary: "Origin",
        "cache-control": "public, max-age=86400",
        ...buildCorsHeaders(req),
      },
    });
  }

  const store = openLettersStore(context);

  if (req.method === "GET") {
    const rawId = (context.params?.id || "").trim().toLowerCase();
    if (!/^[a-z0-9]{6,16}$/.test(rawId)) {
      return jsonResponse(req, { error: "invalid_id" }, 400, "no-store");
    }

    try {
      const stored = (await store.get(rawId, {
        type: "json",
        consistency: "strong",
      })) as StoredLetter | null;

      if (!stored || typeof stored !== "object") {
        return jsonResponse(req, { error: "not_found" }, 404, "no-store");
      }

      return jsonResponse(
        req,
        {
          letter: {
            to: sanitizeLine(stored.to, MAX_NAME_LEN) || "亲爱的你",
            from: sanitizeLine(stored.from, MAX_NAME_LEN) || "星光邮局",
            msg: sanitizeMessage(stored.msg, MAX_MSG_LEN),
            theme: VALID_THEMES.has(stored.theme) ? stored.theme : "midnight",
            paper: VALID_PAPERS.has(stored.paper) ? stored.paper : "vintage",
            font: VALID_FONTS.has(stored.font) ? stored.font : "serif",
          },
        },
        200,
        "public, max-age=3600"
      );
    } catch (err) {
      console.error("Failed reading Starlight letter blob:", err);
      return jsonResponse(req, { error: "storage_error" }, 500, "no-store");
    }
  }

  if (req.method === "POST") {
    const contentLength = Number(req.headers.get("content-length") || "0");
    if (contentLength > MAX_BODY_BYTES) {
      return jsonResponse(req, { error: "payload_too_large" }, 413, "no-store");
    }

    let rawText = "";
    try {
      rawText = await req.text();
    } catch {
      return jsonResponse(req, { error: "invalid_body" }, 400, "no-store");
    }

    if (!rawText || new TextEncoder().encode(rawText).length > MAX_BODY_BYTES) {
      return jsonResponse(req, { error: "payload_too_large" }, 413, "no-store");
    }

    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return jsonResponse(req, { error: "invalid_json" }, 400, "no-store");
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return jsonResponse(req, { error: "invalid_json" }, 400, "no-store");
    }

    const to = sanitizeLine(body.to, MAX_NAME_LEN);
    const from = sanitizeLine(body.from, MAX_NAME_LEN);
    const msg = sanitizeMessage(body.msg, MAX_MSG_LEN);

    if (!to || !from || !msg) {
      return jsonResponse(req, { error: "missing_fields" }, 400, "no-store");
    }

    const theme = typeof body.theme === "string" && VALID_THEMES.has(body.theme) ? body.theme : "midnight";
    const paper = typeof body.paper === "string" && VALID_PAPERS.has(body.paper) ? body.paper : "vintage";
    const font = typeof body.font === "string" && VALID_FONTS.has(body.font) ? body.font : "serif";

    const record: StoredLetter = {
      to,
      from,
      msg,
      theme,
      paper,
      font,
      createdAt: Date.now(),
    };

    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const id = generateShortId();
        const { modified } = await store.setJSON(id, record, { onlyIfNew: true });
        if (modified) {
          const origin = new URL(req.url).origin;
          return jsonResponse(
            req,
            {
              id,
              shortUrl: `${origin}/m/${id}`,
            },
            201,
            "no-store"
          );
        }
      }
      return jsonResponse(req, { error: "id_generation_failed" }, 500, "no-store");
    } catch (err) {
      console.error("Failed storing Starlight letter blob:", err);
      return jsonResponse(req, { error: "storage_error" }, 500, "no-store");
    }
  }

  return jsonResponse(req, { error: "method_not_allowed" }, 405, "no-store");
};

export const config: Config = {
  path: ["/api/letters", "/api/letters/:id"],
  method: ["GET", "POST", "OPTIONS"],
};

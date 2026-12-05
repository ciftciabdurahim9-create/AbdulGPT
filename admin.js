const express = require("express");
const crypto = require("crypto");

const router = express.Router();

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

const logs = [];
const sessions = new Map();
const loginAttempts = new Map();

const MAX_LOGS = 1000;
const MAX_SESSIONS = 5000;
const MAX_ATTEMPT_KEYS = 10000;

const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_MS = 30 * 60 * 1000;
const LOGIN_WINDOW_MS = 60 * 1000;
const LOGIN_MAX = 5;

const HASH_SALT = crypto.randomBytes(16);

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function passwordMatches(value) {
  const candidate = crypto.scryptSync(
    String(value || ""),
    HASH_SALT,
    64
  );

  const expected = crypto.scryptSync(
    ADMIN_PASSWORD,
    HASH_SALT,
    64
  );

  return crypto.timingSafeEqual(candidate, expected);
}

function cleanOldLogs() {
  const limit = Date.now() - RETENTION_MS;

  while (logs.length && logs[0].time < limit) {
    logs.shift();
  }

  if (logs.length > MAX_LOGS) {
    logs.splice(0, logs.length - MAX_LOGS);
  }
}

function logMiddleware(req, res, next) {
  const p = req.path || "";

  if (
    req.method === "GET" &&
    p !== "/admin.html" &&
    (p === "/" || /\.html$/i.test(p))
  ) {
    logs.push({
      ip: clientIp(req),
      time: Date.now(),
      page: p.slice(0, 200),
      browser: String(
        req.headers["user-agent"] || "Bilinmiyor"
      ).slice(0, 300)
    });

    cleanOldLogs();
  }

  next();
}

function auth(req, res, next) {
  const header = req.headers.authorization || "";

  const token = header.startsWith("Bearer ")
    ? header.slice(7)
    : "";

  const expires = sessions.get(token);

  if (!token || !expires || expires < Date.now()) {
    if (token) sessions.delete(token);

    return res.status(401).json({
      hata: "Oturum sona erdi. Tekrar giriş yap."
    });
  }

  next();
}

router.post("/login", (req, res) => {
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
    return res.status(503).json({
      hata: "ADMIN_PASSWORD tanımlanmalı ve en az 12 karakter olmalı."
    });
  }

  const ip = clientIp(req);
  const now = Date.now();

  let attempt = loginAttempts.get(ip);

  if (!attempt || attempt.resetAt <= now) {
    if (!attempt && loginAttempts.size >= MAX_ATTEMPT_KEYS) {
      for (const [key, value] of loginAttempts) {
        if (value.resetAt <= now) {
          loginAttempts.delete(key);
        }

        if (loginAttempts.size < MAX_ATTEMPT_KEYS) break;
      }

      if (loginAttempts.size >= MAX_ATTEMPT_KEYS) {
        loginAttempts.delete(
          loginAttempts.keys().next().value
        );
      }
    }

    attempt = {
      count: 0,
      resetAt: now + LOGIN_WINDOW_MS
    };

    loginAttempts.set(ip, attempt);
  }

  if (attempt.count >= LOGIN_MAX) {
    res.setHeader(
      "Retry-After",
      String(Math.ceil((attempt.resetAt - now) / 1000))
    );

    return res.status(429).json({
      hata: "Çok fazla giriş denemesi. Bir dakika bekle."
    });
  }

  attempt.count++;

  if (!passwordMatches(req.body?.password)) {
    return res.status(401).json({
      hata: "Şifre yanlış."
    });
  }

  loginAttempts.delete(ip);

  if (sessions.size >= MAX_SESSIONS) {
    for (const [key, expires] of sessions) {
      if (expires <= now) {
        sessions.delete(key);
      }

      if (sessions.size < MAX_SESSIONS) break;
    }

    if (sessions.size >= MAX_SESSIONS) {
      return res.status(503).json({
        hata: "Şu anda yeni yönetici oturumu açılamıyor."
      });
    }
  }

  const token = crypto.randomBytes(32).toString("hex");

  sessions.set(token, now + SESSION_MS);

  return res.json({
    ok: true,
    token,
    expiresIn: SESSION_MS
  });
});

router.get("/logs", auth, (req, res) => {
  cleanOldLogs();

  res.setHeader("Cache-Control", "no-store");

  res.json({
    logs: [...logs].reverse(),
    count: logs.length
  });
});

router.post("/logout", auth, (req, res) => {
  const token = (req.headers.authorization || "").slice(7);

  sessions.delete(token);

  res.json({ ok: true });
});

setInterval(() => {
  const now = Date.now();

  for (const [token, expires] of sessions) {
    if (expires <= now) {
      sessions.delete(token);
    }
  }

  for (const [ip, attempt] of loginAttempts) {
    if (attempt.resetAt <= now) {
      loginAttempts.delete(ip);
    }
  }

  cleanOldLogs();
}, 60_000).unref();

module.exports = {
  router,
  logMiddleware
};

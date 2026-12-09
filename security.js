const crypto = require("crypto");

const rateLimits = new Map();

const MAX_RATE_KEYS = 10000;
const DEFAULT_WINDOW = 60 * 1000;

function clientIp(req) {
  return req.ip ||
    req.socket?.remoteAddress ||
    "unknown";
}

function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(self), geolocation=()"
  );

  next();
}

function cleanExpired(now) {
  for (const [key, entry] of rateLimits) {
    if (entry.resetAt <= now) {
      rateLimits.delete(key);
    }
  }
}

function rateLimit(options = {}) {
  const max = Number.isInteger(options.max)
    ? options.max
    : 10;

  const windowMs = Number.isInteger(options.windowMs)
    ? options.windowMs
    : DEFAULT_WINDOW;

  const prefix = String(options.prefix || "api");

  return function (req, res, next) {
    const now = Date.now();
    const key = prefix + ":" + clientIp(req);

    let entry = rateLimits.get(key);

    if (!entry || entry.resetAt <= now) {
      if (!entry && rateLimits.size >= MAX_RATE_KEYS) {
        cleanExpired(now);
      }

      if (!entry && rateLimits.size >= MAX_RATE_KEYS) {
        return res.status(503).json({
          hata: "İstek kontrol sistemi yoğun. Daha sonra tekrar dene."
        });
      }

      entry = {
        count: 0,
        resetAt: now + windowMs
      };

      rateLimits.set(key, entry);
    }

    entry.count++;

    if (entry.count > max) {
      res.setHeader(
        "Retry-After",
        String(Math.max(
          1,
          Math.ceil((entry.resetAt - now) / 1000)
        ))
      );

      return res.status(429).json({
        hata: "Çok fazla istek gönderdin. Lütfen bekle."
      });
    }

    next();
  };
}

function imageGuard(req, res, next) {
  const SIFRE = process.env.SIFRE || "";

  // Mevcut şifresiz kullanım davranışını korur.
  // SIFRE tanımlanmışsa görsel API'si de şifre ister.
  if (SIFRE) {
    let supplied = "";

    try {
      supplied = decodeURIComponent(
        req.headers["x-sifre"] || ""
      );
    } catch {
      return res.status(401).json({
        hata: "Şifre gerekli veya yanlış."
      });
    }

    const hash = value =>
      crypto.createHash("sha256")
        .update(String(value))
        .digest();

    const expected = hash(SIFRE);
    const actual = hash(supplied);

    if (!crypto.timingSafeEqual(expected, actual)) {
      return res.status(401).json({
        hata: "Şifre gerekli veya yanlış."
      });
    }
  }

  return rateLimit({
    max: 3,
    windowMs: 60 * 1000,
    prefix: "image"
  })(req, res, next);
}

setInterval(() => {
  cleanExpired(Date.now());
}, 60_000).unref();

module.exports = {
  clientIp,
  rateLimit,
  securityHeaders,
  imageGuard
};

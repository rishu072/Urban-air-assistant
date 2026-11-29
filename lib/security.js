const HEADERS = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
  "Cross-Origin-Resource-Policy": "same-origin"
};

export function securityHeaders(req, res, next) {
  res.set(HEADERS);
  next();
}

export function rateLimit({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const rec = hits.get(req.ip);
    if (!rec || rec.reset < now) {
      hits.set(req.ip, { count: 1, reset: now + windowMs });
    } else if (++rec.count > max) {
      res.set("Retry-After", String(Math.ceil((rec.reset - now) / 1000)));
      return res.status(429).json({ error: "Too many requests. Try again in a minute." });
    }
    if (hits.size > 5000) for (const [ip, r] of hits) if (r.reset < now) hits.delete(ip);
    next();
  };
}

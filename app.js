import express from "express";
import { fileURLToPath } from "node:url";
import { securityHeaders, rateLimit } from "./lib/security.js";
import { parseLocation, parseProfile, parseChat } from "./lib/validate.js";
import { createPlan, answerQuestion } from "./lib/service.js";

const publicDir = fileURLToPath(new URL("./public", import.meta.url));

export function createApp({ rateLimitMax = 20 } = {}) {
  const app = express();
  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));
  app.use(securityHeaders);
  app.use(express.json({ limit: "20kb" }));
  app.use(express.static(publicDir, { maxAge: "1h" }));

  app.get("/healthz", (req, res) => res.json({ ok: true }));
  app.use("/api", rateLimit({ windowMs: 60_000, max: rateLimitMax }));

  const route = (handler) => (req, res, next) => handler(req, res).catch(next);

  app.post("/api/plan", route(async (req, res) => {
    const loc = parseLocation(req.body);
    const profile = parseProfile(req.body.profile);
    res.json(await createPlan(loc, profile));
  }));

  app.post("/api/chat", route(async (req, res) => {
    const loc = parseLocation(req.body);
    const profile = parseProfile(req.body.profile);
    const { message, history } = parseChat(req.body);
    res.json({ reply: await answerQuestion(loc, profile, history, message) });
  }));

  app.use((err, req, res, next) => {
    void next;
    const status = err.status && err.status < 600 ? err.status : 500;
    if (status >= 500 && !err.status) console.error(err);
    res.status(status).json({ error: status < 500 || err.status ? err.message : "Something went wrong" });
  });

  return app;
}

const app = createApp();
export default app;

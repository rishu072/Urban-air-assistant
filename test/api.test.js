import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../app.js";
import { clearCaches } from "../lib/service.js";

const realFetch = globalThis.fetch;
const reply = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });

const AIR = {
  current: { time: "2026-11-28T10:00", us_aqi: 180, pm2_5: 90, pm10: 140, nitrogen_dioxide: 30, ozone: 20 },
  hourly: {
    time: ["2026-11-28T10:00", "2026-11-28T11:00", "2026-11-28T12:00", "2026-11-28T13:00"],
    us_aqi: [180, 150, 120, 160]
  }
};
const PLAN = {
  risk: { level: "severe", summary: "AQI 180", most_at_risk: "Children" },
  daily_routine: [{ time: "7 am", action: "Stay in", why: "AQI 180" }],
  indoor_hacks: [{ hack: "Seal gaps", how: "Tape", why: "PM2.5 90" }],
  sustainable_alternatives: [{ change: "Metro", how: "Use it", impact: "2240 g" }],
  mask_advice: "Wear an N95",
  impact_summary: "Saves 58.2 kg"
};

let geminiCalls = 0;
let geminiText = JSON.stringify(PLAN);
let server;
let base;

before(async () => {
  process.env.GEMINI_API_KEY = "test";
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.startsWith("http://127.0.0.1")) return realFetch(url, opts);
    if (u.includes("geocoding-api")) return reply({ results: [{ name: "Vadodara", admin1: "Gujarat", country: "India", latitude: 22.3, longitude: 73.2 }] });
    if (u.includes("air-quality-api")) return reply(AIR);
    if (u.includes("api.open-meteo.com")) return reply({ current: { temperature_2m: 14, relative_humidity_2m: 60, wind_speed_10m: 3 } });
    if (u.includes("generativelanguage")) {
      geminiCalls++;
      return reply({ candidates: [{ content: { parts: [{ text: geminiText }] } }] });
    }
    throw new Error(`unexpected fetch ${u}`);
  };
  server = createApp({ rateLimitMax: 100 }).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  globalThis.fetch = realFetch;
  server.close();
});

beforeEach(() => {
  clearCaches();
  geminiCalls = 0;
  geminiText = JSON.stringify(PLAN);
});

const post = (path, body, url = base) =>
  realFetch(url + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

test("serves health check with security headers", async () => {
  const r = await realFetch(`${base}/healthz`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("x-powered-by"), null);
});

test("plan rejects missing or unsafe city", async () => {
  assert.equal((await post("/api/plan", {})).status, 400);
  assert.equal((await post("/api/plan", { city: "<img src=x>" })).status, 400);
});

test("plan returns data, computed impact and caches the model call", async () => {
  const body = { city: "Vadodara", profile: { commute_mode: "car", commute_km: 8, outdoor_hours: 2 } };
  const r = await post("/api/plan", body);
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.conditions.aqi, 180);
  assert.equal(d.conditions.band.label, "Unhealthy");
  assert.equal(d.impact.commute.daily_g_co2, 2720);
  assert.equal(d.plan.daily_routine.length, 1);
  await post("/api/plan", body);
  assert.equal(geminiCalls, 1);
});

test("plan accepts coordinates", async () => {
  const r = await post("/api/plan", { lat: 22.3, lon: 73.2 });
  assert.equal((await r.json()).location.name, "Your location");
});

test("plan handles invalid model output without crashing", async () => {
  geminiText = "not json";
  const r = await post("/api/plan", { city: "Vadodara" });
  assert.equal(r.status, 502);
  assert.match((await r.json()).error, /unreadable/);
});

test("chat answers and validates input", async () => {
  geminiText = "Wait until 12:00.";
  const ok = await post("/api/chat", { city: "Vadodara", message: "When can kids play outside?" });
  assert.equal((await ok.json()).reply, "Wait until 12:00.");
  assert.equal((await post("/api/chat", { city: "Vadodara", message: "" })).status, 400);
});

test("rate limiter returns 429", async () => {
  const limited = createApp({ rateLimitMax: 2 }).listen(0);
  const url = `http://127.0.0.1:${limited.address().port}`;
  const codes = [];
  for (let i = 0; i < 3; i++) codes.push((await post("/api/plan", {}, url)).status);
  limited.close();
  assert.deepEqual(codes, [400, 400, 429]);
});

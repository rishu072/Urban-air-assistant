import test from "node:test";
import assert from "node:assert/strict";
import { commuteImpact, exposure } from "../lib/impact.js";
import { parseLocation, parseProfile, parseChat } from "../lib/validate.js";
import { normalizePlan } from "../lib/plan-schema.js";
import { createCache } from "../lib/cache.js";
import { planPrompt } from "../lib/prompt.js";
import { generate } from "../lib/gemini.js";

test("commute impact computes round-trip CO2 and ranks alternatives", () => {
  const r = commuteImpact("car", 8);
  assert.equal(r.daily_g_co2, 2720);
  assert.deepEqual(r.options.map((o) => o.mode), ["bicycle", "metro", "bus"]);
  assert.equal(r.options[1].saved_kg_co2_per_month, 58.2);
});

test("commute impact has no options for zero distance or lowest-emission modes", () => {
  assert.deepEqual(commuteImpact("car", 0).options, []);
  assert.deepEqual(commuteImpact("walk", 1).options, []);
  assert.ok(!commuteImpact("car", 20).options.some((o) => o.mode === "bicycle"));
});

test("exposure math and N95 reduction", () => {
  assert.deepEqual(exposure(100, 2), {
    outdoor_hours: 2,
    pm25_inhaled_ug: 200,
    pm25_inhaled_ug_with_n95: 30,
    pm25_avoided_by_n95_ug: 170
  });
  assert.equal(exposure(null, 2), null);
});

test("parseLocation accepts city or rounded coordinates and rejects bad input", () => {
  assert.deepEqual(parseLocation({ city: "  Vadodara " }), { city: "Vadodara" });
  assert.deepEqual(parseLocation({ lat: 22.30712, lon: 73.18119 }), { latitude: 22.31, longitude: 73.18 });
  assert.throws(() => parseLocation({}), { status: 400 });
  assert.throws(() => parseLocation({ city: "<script>alert(1)</script>" }), { status: 400 });
  assert.throws(() => parseLocation({ lat: 200, lon: 0 }), { status: 400 });
});

test("parseProfile clamps and defaults", () => {
  const p = parseProfile({ commute_km: 999, commute_mode: "rocket", budget: "x", language: "fr", respiratory: "yes" });
  assert.equal(p.commute_km, 200);
  assert.equal(p.commute_mode, "car");
  assert.equal(p.budget, "medium");
  assert.equal(p.language, "en");
  assert.equal(p.respiratory, false);
  assert.equal(parseProfile("nope").adults, 1);
});

test("parseChat validates length and trims history to start with a user turn", () => {
  assert.throws(() => parseChat({ message: "" }), { status: 400 });
  assert.throws(() => parseChat({ message: "x".repeat(501) }), { status: 400 });
  const { history } = parseChat({ message: "hi", history: [{ role: "model", text: "a" }, { role: "user", text: "b" }, { role: "model", text: "c" }] });
  assert.deepEqual(history.map((m) => m.role), ["user", "model"]);
});

test("normalizePlan survives malformed model output", () => {
  const p = normalizePlan({ risk: { level: "apocalyptic" }, daily_routine: "oops", indoor_hacks: [{ hack: 5 }] });
  assert.equal(p.risk.level, "moderate");
  assert.deepEqual(p.daily_routine, []);
  assert.deepEqual(p.indoor_hacks, [{ hack: "", how: "", why: "" }]);
  assert.deepEqual(normalizePlan(null).sustainable_alternatives, []);
});

test("cache expires entries", async () => {
  const c = createCache(5);
  c.set("a", 1);
  assert.equal(c.get("a"), 1);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(c.get("a"), undefined);
});

test("plan prompt carries language and data", () => {
  const text = planPrompt({ location: { name: "X" }, conditions: { aqi: 180 }, profile: { language: "hi" }, impact: {} });
  assert.match(text, /LANGUAGE: Hindi/);
  assert.match(text, /"aqi":180/);
});

test("Gemini defaults to the supported Flash-Lite model", async (t) => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.GEMINI_MODEL;
  let requestUrl;
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }) };
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
  });

  assert.equal(await generate({ system: "test", contents: [] }), "ok");
  assert.match(requestUrl, /models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.deepEqual(requestBody.generationConfig, { thinkingConfig: { thinkingLevel: "low" } });
});

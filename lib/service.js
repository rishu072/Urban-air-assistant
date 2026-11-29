import { geocode, getConditions } from "./airdata.js";
import { commuteImpact, exposure } from "./impact.js";
import { generate } from "./gemini.js";
import { PLAN_SYSTEM, CHAT_SYSTEM, planPrompt } from "./prompt.js";
import { normalizePlan } from "./plan-schema.js";
import { createCache, memo } from "./cache.js";
import { HttpError } from "./errors.js";

const geoCache = createCache(24 * 60 * 60 * 1000);
const airCache = createCache(10 * 60 * 1000);
const planCache = createCache(10 * 60 * 1000);

export const clearCaches = () => [geoCache, airCache, planCache].forEach((c) => c.clear());

const coordKey = ({ latitude, longitude }) => `${latitude.toFixed(2)},${longitude.toFixed(2)}`;

const resolveLocation = (loc) =>
  loc.city ? memo(geoCache, loc.city.toLowerCase(), () => geocode(loc.city)) : { name: "Your location", ...loc };

async function buildContext(loc, profile) {
  const location = await resolveLocation(loc);
  const conditions = await memo(airCache, coordKey(location), () => getConditions(location));
  const impact = {
    commute: commuteImpact(profile.commute_mode, profile.commute_km),
    exposure: exposure(conditions.pm2_5, profile.outdoor_hours)
  };
  return { location, conditions, profile, impact };
}

export async function createPlan(loc, profile) {
  const ctx = await buildContext(loc, profile);
  const plan = await memo(planCache, coordKey(ctx.location) + JSON.stringify(profile), async () => {
    const text = await generate({
      system: PLAN_SYSTEM,
      contents: [{ role: "user", parts: [{ text: planPrompt(ctx) }] }],
      json: true
    });
    try {
      return normalizePlan(JSON.parse(text));
    } catch {
      throw new HttpError(502, "The AI returned an unreadable answer. Try again.");
    }
  });
  return { ...ctx, plan };
}

export async function answerQuestion(loc, profile, history, message) {
  const ctx = await buildContext(loc, profile);
  const contents = [...history, { role: "user", text: message }].map(({ role, text }) => ({ role, parts: [{ text }] }));
  return generate({ system: `${CHAT_SYSTEM}\n\nDATA:\n${JSON.stringify(ctx)}`, contents });
}

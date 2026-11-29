import { HttpError } from "./errors.js";

export const MODES = ["suv", "car", "auto_rickshaw", "two_wheeler", "bus", "metro", "bicycle", "walk"];
const LANGUAGES = ["en", "hi", "gu"];
const BUDGETS = ["low", "medium", "high"];

const num = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const round2 = (n) => Math.round(n * 100) / 100;

export function parseLocation(body) {
  const { lat, lon, city } = body ?? {};
  if (lat != null && lon != null) {
    const latitude = Number(lat);
    const longitude = Number(lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      throw new HttpError(400, "Location is invalid");
    }
    return { latitude: round2(latitude), longitude: round2(longitude) };
  }
  const name = typeof city === "string" ? city.trim() : "";
  if (!name) throw new HttpError(400, "Enter a city or use your location");
  if (name.length > 80 || !/^[\p{L}\p{M}\s.,'-]+$/u.test(name)) throw new HttpError(400, "City name has invalid characters");
  return { city: name };
}

export function parseProfile(input) {
  const p = input && typeof input === "object" ? input : {};
  return {
    adults: num(p.adults, 0, 20, 1),
    children: num(p.children, 0, 20, 0),
    elderly: num(p.elderly, 0, 20, 0),
    respiratory: p.respiratory === true,
    commute_mode: MODES.includes(p.commute_mode) ? p.commute_mode : "car",
    commute_km: num(p.commute_km, 0, 200, 0),
    outdoor_hours: num(p.outdoor_hours, 0, 24, 2),
    purifier: p.purifier === true,
    ac: p.ac === true,
    budget: BUDGETS.includes(p.budget) ? p.budget : "medium",
    language: LANGUAGES.includes(p.language) ? p.language : "en"
  };
}

export function parseChat(body) {
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 500) throw new HttpError(400, "Question must be 1 to 500 characters");
  const turns = (Array.isArray(body.history) ? body.history : [])
    .slice(-10)
    .filter((m) => m && typeof m.text === "string")
    .map((m) => ({ role: m.role === "user" ? "user" : "model", text: m.text.slice(0, 1000) }));
  const firstUser = turns.findIndex((m) => m.role === "user");
  return { message, history: firstUser < 0 ? [] : turns.slice(firstUser) };
}

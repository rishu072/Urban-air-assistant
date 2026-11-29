const LEVELS = ["low", "moderate", "high", "severe"];
const str = (v) => (typeof v === "string" ? v.slice(0, 600) : "");
const list = (v, keys) =>
  (Array.isArray(v) ? v : []).slice(0, 8).map((item) => Object.fromEntries(keys.map((k) => [k, str(item?.[k])])));

export function normalizePlan(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    risk: {
      level: LEVELS.includes(p.risk?.level) ? p.risk.level : "moderate",
      summary: str(p.risk?.summary),
      most_at_risk: str(p.risk?.most_at_risk)
    },
    daily_routine: list(p.daily_routine, ["time", "action", "why"]),
    indoor_hacks: list(p.indoor_hacks, ["hack", "how", "why"]),
    sustainable_alternatives: list(p.sustainable_alternatives, ["change", "how", "impact"]),
    mask_advice: str(p.mask_advice),
    impact_summary: str(p.impact_summary)
  };
}

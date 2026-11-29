import { HttpError } from "./errors.js";

const getJson = async (url) => {
  let r;
  try {
    r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  } catch {
    throw new HttpError(504, "Air quality service timed out. Try again.");
  }
  if (!r.ok) throw new HttpError(502, "Air quality service is unavailable. Try again.");
  return r.json();
};

const BANDS = [
  [50, "Good"],
  [100, "Moderate"],
  [150, "Unhealthy for sensitive groups"],
  [200, "Unhealthy"],
  [300, "Very unhealthy"],
  [Infinity, "Hazardous"]
];

const band = (aqi) => {
  const level = BANDS.findIndex(([max]) => aqi <= max);
  return { level, label: BANDS[level][1] };
};

export async function geocode(city) {
  const d = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`);
  if (!d.results?.length) throw new HttpError(404, `Could not find "${city}"`);
  const { name, admin1, country, latitude, longitude } = d.results[0];
  return { name, admin1, country, latitude, longitude };
}

export async function getConditions({ latitude, longitude }) {
  const [air, wx] = await Promise.all([
    getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone&hourly=us_aqi&forecast_days=2&timezone=auto`),
    getJson(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=auto`)
  ]);
  const nowHour = air.current.time.slice(0, 13);
  const upcoming = air.hourly.time
    .map((t, i) => ({ t, aqi: air.hourly.us_aqi[i] }))
    .filter((h) => h.aqi != null && h.t.slice(0, 13) >= nowHour)
    .slice(0, 24);
  const best = [...upcoming].sort((a, b) => a.aqi - b.aqi).slice(0, 3).sort((a, b) => a.t.localeCompare(b.t));
  const worst = [...upcoming].sort((a, b) => b.aqi - a.aqi).slice(0, 3).sort((a, b) => a.t.localeCompare(b.t));
  const aqi = air.current.us_aqi;
  const pm2_5 = air.current.pm2_5;
  return {
    time: air.current.time,
    aqi,
    band: band(aqi),
    pm2_5,
    pm10: air.current.pm10,
    no2: air.current.nitrogen_dioxide,
    ozone: air.current.ozone,
    who_multiple: pm2_5 == null ? null : Math.round((pm2_5 / 15) * 10) / 10,
    temperature: wx.current.temperature_2m,
    humidity: wx.current.relative_humidity_2m,
    wind: wx.current.wind_speed_10m,
    best_hours: best.map((h) => `${h.t.slice(11, 16)} (AQI ${h.aqi})`),
    worst_hours: worst.map((h) => `${h.t.slice(11, 16)} (AQI ${h.aqi})`)
  };
}

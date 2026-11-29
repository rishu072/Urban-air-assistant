const G_CO2_PER_KM = {
  suv: 250,
  car: 170,
  auto_rickshaw: 100,
  two_wheeler: 70,
  bus: 40,
  metro: 30,
  bicycle: 0,
  walk: 0
};

const MAX_KM = { walk: 2, bicycle: 8 };
const WORKDAYS = 26;
const BREATHING_M3_PER_H = 1.0;
const N95_RESIDUAL = 0.15;

const round1 = (n) => Math.round(n * 10) / 10;

export function commuteImpact(mode, km) {
  const base = G_CO2_PER_KM[mode] ?? G_CO2_PER_KM.car;
  const daily = base * km * 2;
  const options = Object.entries(G_CO2_PER_KM)
    .filter(([m, f]) => f < base && km > 0 && km <= (MAX_KM[m] ?? Infinity))
    .map(([m, f]) => {
      const savedDaily = daily - f * km * 2;
      return {
        mode: m,
        saved_g_co2_per_day: Math.round(savedDaily),
        saved_kg_co2_per_month: round1((savedDaily * WORKDAYS) / 1000)
      };
    })
    .sort((a, b) => b.saved_g_co2_per_day - a.saved_g_co2_per_day)
    .slice(0, 3);
  return { mode, km_one_way: km, daily_g_co2: Math.round(daily), options };
}

export function exposure(pm25, hours) {
  if (pm25 == null) return null;
  const dose = pm25 * BREATHING_M3_PER_H * hours;
  return {
    outdoor_hours: hours,
    pm25_inhaled_ug: Math.round(dose),
    pm25_inhaled_ug_with_n95: Math.round(dose * N95_RESIDUAL),
    pm25_avoided_by_n95_ug: Math.round(dose * (1 - N95_RESIDUAL))
  };
}
